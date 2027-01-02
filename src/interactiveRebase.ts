import * as vscode from 'vscode';
import { DataSource, InteractiveRebaseData, InteractiveRebaseTodoEntry } from './dataSource';
import { getNonce } from './utils';

export interface InteractiveRebaseEntryState {
	/** pick, reword, edit, squash, fixup or drop. Or when opened from a git-rebase-todo file, any other command in it (with an empty hash). */
	action: string;
	option?: string;
	hash: string;
	subject: string;
	message?: string;
}

interface WebviewMessage {
	command: string;
	entries?: InteractiveRebaseEntryState[];
}

/**
 * Manages the Visual Interactive Rebase WebView Panel.
 */
export class InteractiveRebasePanel {
	private static currentPanel: InteractiveRebasePanel | undefined;

	private readonly panel: vscode.WebviewPanel;
	private readonly repo: string;
	private readonly obj: string;
	private readonly dataSource: DataSource;
	private readonly todoFilePath: string | null;
	private readonly subscriptions: vscode.Disposable[] = [];

	/**
	 * Launch the Visual Interactive Rebase panel for the given repository and base object.
	 * @param repo The path of the repository.
	 * @param obj The branch or commit to rebase onto.
	 * @param dataSource The DataSource instance.
	 * @param preset Optional preset that pre-fills the actions (e.g. 'squash' marks every commit except the oldest as squash).
	 * @returns An error string if something went wrong, or null on success.
	 */
	public static async launch(repo: string, obj: string, dataSource: DataSource, preset?: 'squash'): Promise<string | null> {
		if (InteractiveRebasePanel.currentPanel) {
			InteractiveRebasePanel.currentPanel.panel.dispose();
		}

		const result = await dataSource.getInteractiveRebaseTodos(repo, obj);
		if (typeof result === 'string') {
			return result;
		}
		if (result.entries.length === 0) {
			return 'There are no commits to rebase.';
		}

		InteractiveRebasePanel.currentPanel = new InteractiveRebasePanel(repo, obj, result, dataSource, null, preset);
		return null;
	}

	/**
	 * Intercept a git-rebase-todo file opened by `git rebase -i` from the terminal.
	 * Parses the file, shows the visual panel, and writes back on save.
	 * @param todoFilePath Absolute path to the git-rebase-todo file.
	 * @param dataSource The DataSource instance.
	 * @returns An error string on failure, or null on success.
	 */
	public static async launchFromFile(todoFilePath: string, dataSource: DataSource): Promise<string | null> {
		if (InteractiveRebasePanel.currentPanel) {
			InteractiveRebasePanel.currentPanel.panel.dispose();
		}

		const result = await dataSource.getInteractiveRebaseTodosFromFile(todoFilePath);
		if (typeof result === 'string') {
			return result;
		}
		if (result.entries.length === 0) {
			return 'There are no commits to rebase.';
		}

		InteractiveRebasePanel.currentPanel = new InteractiveRebasePanel('', '', result, dataSource, todoFilePath);
		return null;
	}

	private constructor(repo: string, obj: string, data: InteractiveRebaseData, dataSource: DataSource, todoFilePath: string | null, preset?: 'squash') {
		this.repo = repo;
		this.obj = obj;
		this.dataSource = dataSource;
		this.todoFilePath = todoFilePath;

		// In file-intercept mode, use the branch name from the todo file metadata
		const displayLabel = data.headName || obj;

		this.panel = vscode.window.createWebviewPanel(
			'git-graph-interactive-rebase',
			'Interactive Rebase',
			vscode.ViewColumn.Active,
			{
				enableScripts: true,
				retainContextWhenHidden: true
			}
		);

		this.panel.webview.html = this.getHtml(data.base, data.entries, displayLabel, preset);

		this.subscriptions.push(
			this.panel.webview.onDidReceiveMessage(async (msg: WebviewMessage) => {
				if (msg.command === 'startRebase' && msg.entries) {
					await this.handleStartRebase(msg.entries);
				} else if (msg.command === 'cancel') {
					if (this.todoFilePath) {
						// In file-intercept mode, also close the todo file tab so
						// `code --wait` exits and git proceeds with the unmodified picks.
						await InteractiveRebasePanel.closeTodoDocument(this.todoFilePath);
					}
					this.panel.dispose();
				}
			})
		);

		this.panel.onDidDispose(() => {
			this.subscriptions.forEach((s) => s.dispose());
			this.subscriptions.length = 0;
			InteractiveRebasePanel.currentPanel = undefined;
		});
	}

	private async handleStartRebase(entries: InteractiveRebaseEntryState[]) {
		if (this.todoFilePath) {
			// File-intercept mode: write back to the todo file, then close the
			// text document so `code --wait` exits and git reads the modified file.
			const error = await this.dataSource.writeRebaseTodoFile(this.todoFilePath, entries);
			if (error) {
				this.panel.webview.postMessage({ command: 'error', message: error });
				return;
			}
			await InteractiveRebasePanel.closeTodoDocument(this.todoFilePath);
			this.panel.dispose();
		} else {
			// Run mode: start the rebase via DataSource.
			const error = await this.dataSource.rebaseInteractiveWithEntries(this.repo, this.obj, entries);
			if (error) {
				this.panel.webview.postMessage({ command: 'error', message: error });
			} else {
				this.panel.dispose();
			}
		}
	}

	/** Close the git-rebase-todo text document tab so `code --wait` can exit. */
	private static async closeTodoDocument(todoFilePath: string): Promise<void> {
		const uri = vscode.Uri.file(todoFilePath);
		const doc = vscode.workspace.textDocuments.find((d) => d.uri.fsPath === uri.fsPath);
		if (!doc) return;
		try {
			await vscode.window.showTextDocument(doc, { preserveFocus: false, preview: false });
			await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
		} catch (_) { /* ignore */ }
	}

	private getHtml(base: InteractiveRebaseTodoEntry, entries: InteractiveRebaseTodoEntry[], displayLabel?: string, preset?: 'squash'): string {
		const nonce = getNonce();

		const initialEntries = entries.map((e, i) => ({
			// 'squash' preset: keep the oldest commit as 'pick' and squash every newer commit into it.
			// Entries from a git-rebase-todo file already have an action.
			action: preset === 'squash' && i > 0 ? 'squash' : e.action || 'pick',
			option: e.option,
			hash: e.hash,
			subject: e.subject,
			relativeDate: e.relativeDate
		}));

		// Safely serialize for embedding in <script>; prevent </script> tag close and <!-- injection.
		const entriesJson = JSON.stringify(initialEntries)
			.replace(/<\/script>/gi, '<\\/script>')
			.replace(/<!--/g, '<\\!--');

		function esc(s: string) {
			return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
		}

		const count = entries.filter((e) => e.hash !== '').length;
		const isMac = process.platform === 'darwin';
		const altKey = isMac ? '\u2325' : 'Alt'; // ⌥ on Mac, Alt elsewhere
		const ctrlKey = isMac ? '\u2318' : 'Ctrl'; // ⌘ on Mac, Ctrl elsewhere
		const rawLabel = displayLabel || this.obj;
		const branchLabel = esc(/^[0-9a-f]{40}$/i.test(rawLabel) ? rawLabel.substring(0, 7) : rawLabel);
		const baseHash = esc(base.hash.substring(0, 7));
		const baseSubject = esc(base.subject);
		const baseDate = esc(base.relativeDate);

		return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<title>Interactive Rebase</title>
<style nonce="${nonce}">
* { box-sizing: border-box; margin: 0; padding: 0; }

/* The same design tokens as the Git Graph View (see web/styles/tokens.css) */
body {
	--gg-border: var(--vscode-panel-border, rgba(128,128,128,0.35));
	--gg-overlay-border: var(--vscode-menu-border, var(--vscode-widget-border, rgba(128,128,128,0.5)));
	--gg-muted: var(--vscode-descriptionForeground, var(--vscode-editor-foreground));
	--gg-fill: rgba(128,128,128,0.15);
	--gg-line: rgba(128,128,128,0.45);
	--gg-hover: var(--vscode-list-hoverBackground, rgba(128,128,128,0.15));
	--gg-selected: var(--vscode-list-inactiveSelectionBackground, rgba(128,128,128,0.25));
	--gg-field: var(--vscode-input-background, rgba(128,128,128,0.1));
	--gg-field-foreground: var(--vscode-input-foreground, var(--vscode-editor-foreground));
	--gg-field-border: var(--vscode-input-border, rgba(128,128,128,0.5));
	--gg-button-border: var(--vscode-button-border, var(--vscode-contrastBorder, transparent));
	--gg-radius-s: 3px;
	--gg-radius-m: 5px;
	--gg-shadow: 0 4px 16px var(--vscode-widget-shadow, transparent);
	--gg-surface-tint: rgba(0,0,0,0.22);
}
body.vscode-light { --gg-surface-tint: rgba(0,0,0,0.03); }
body.vscode-high-contrast { --gg-surface-tint: transparent; }

body {
	font-family: var(--vscode-font-family);
	font-size: 13px;
	color: var(--vscode-editor-foreground);
	background: var(--vscode-editor-background);
	display: flex;
	flex-direction: column;
	height: 100vh;
	overflow: hidden;
}

/* ── Top bar & footer ── */
#topbar, #footer {
	display: flex;
	align-items: center;
	flex-shrink: 0;
	background-image: linear-gradient(var(--gg-surface-tint), var(--gg-surface-tint));
}
#topbar {
	gap: 10px;
	height: 37px;
	padding: 0 8px 0 12px;
	border-bottom: 1px solid var(--gg-border);
	user-select: none;
	white-space: nowrap;
	overflow: hidden;
}
#topbar-title { font-weight: 600; }
#topbar-meta {
	flex: 1;
	color: var(--gg-muted);
	font-size: 12px;
	overflow: hidden;
	text-overflow: ellipsis;
}
code.ref { font-family: var(--vscode-editor-font-family, monospace); color: var(--vscode-editor-foreground); }
#result-meta .result-final { color: var(--vscode-editor-foreground); font-weight: 600; }
#footer {
	justify-content: space-between;
	gap: 12px;
	padding: 8px 12px;
	border-top: 1px solid var(--gg-border);
}
#footer-hints {
	display: flex;
	flex-wrap: wrap;
	gap: 2px 12px;
	color: var(--gg-muted);
	font-size: 12px;
	line-height: 16px;
	user-select: none;
}
.sc { white-space: nowrap; }
.sc u { color: var(--vscode-editor-foreground); text-decoration: underline; text-underline-offset: 2px; }

/* ── Buttons ── */
.roundedBtn {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	height: 26px;
	padding: 0 12px;
	border: 1px solid var(--vscode-button-secondaryBorder, var(--gg-button-border));
	border-radius: var(--gg-radius-s);
	background: var(--vscode-button-secondaryBackground, rgba(128,128,128,0.2));
	color: var(--vscode-button-secondaryForeground, var(--vscode-editor-foreground));
	font-family: inherit;
	font-size: 13px;
	white-space: nowrap;
	cursor: pointer;
	user-select: none;
}
.roundedBtn:hover { background: var(--vscode-button-secondaryHoverBackground, rgba(128,128,128,0.3)); }
.roundedBtn:disabled { opacity: 0.5; cursor: default; pointer-events: none; }
.roundedBtn:focus { outline: none; }
.roundedBtn:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
#sort-btn { height: 24px; padding: 0 10px; font-size: 12px; flex-shrink: 0; }
#startBtn {
	border-color: var(--gg-button-border);
	background: var(--vscode-button-background, transparent);
	color: var(--vscode-button-foreground, var(--vscode-editor-foreground));
}
#startBtn:hover { background: var(--vscode-button-hoverBackground, rgba(128,128,128,0.2)); }
#footer-btns { display: flex; gap: 8px; flex-shrink: 0; }
.kbd-hint { font-size: 11px; opacity: 0.8; }
.spinner {
	display: none;
	width: 10px; height: 10px;
	border: 1.5px solid currentColor;
	border-top-color: transparent;
	border-radius: 50%;
	animation: spin 0.7s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
.roundedBtn.loading .spinner { display: inline-block; }

/* ── Error banner ── */
#error-banner {
	display: none;
	padding: 6px 12px;
	border-bottom: 1px solid var(--vscode-inputValidation-errorBorder, #be1100);
	background-color: var(--vscode-inputValidation-errorBackground, rgba(255,0,0,0.1));
	color: var(--vscode-inputValidation-errorForeground, var(--vscode-editor-foreground));
	font-size: 12px;
	line-height: 17px;
	word-break: break-word;
	flex-shrink: 0;
}

/* ── Entry list ── */
#entry-list {
	flex: 1;
	overflow-y: auto;
	overflow-x: hidden;
	padding: 6px 8px 6px 4px;
}

/* ── Shared row wrapper (timeline + card) ── */
.entry, .base-row {
	display: grid;
	grid-template-columns: 24px 1fr;
	height: 30px;
	user-select: none;
	cursor: default;
}
.base-row { color: var(--gg-muted); }

/* ── Card: action + subject + date + hash ── */
.entry-card, .base-card {
	display: grid;
	align-items: center;
	height: 30px;
	padding-right: 8px;
	border-radius: var(--gg-radius-s);
	position: relative;
	min-width: 0;
}
.entry-card { grid-template-columns: 118px minmax(0,1fr) auto 60px; }
.base-card { grid-template-columns: minmax(0,1fr) auto 60px; }

/* ── Row states ── */
.entry:hover .entry-card { background: var(--gg-hover); }
.entry.selected .entry-card { background: var(--gg-selected); }
body.vscode-high-contrast .entry.selected .entry-card { outline: 1px solid var(--vscode-contrastActiveBorder, transparent); outline-offset: -1px; }
.entry.dragging .entry-card { opacity: 0.3; }
.entry.drag-over .entry-card { box-shadow: inset 0 2px 0 0 var(--vscode-focusBorder); }
.entry[data-action="drop"] .row-subject { color: var(--gg-muted); text-decoration: line-through; }

/* ── The colour of each action, from the theme's chart colours so they are visible in every theme ── */
.entry { --accent: var(--gg-muted); }
.entry[data-action="reword"] { --accent: var(--vscode-charts-blue, #3794ff); }
.entry[data-action="edit"]   { --accent: var(--vscode-charts-orange, #d18616); }
.entry[data-action="squash"] { --accent: var(--vscode-charts-purple, #b180d7); }
.entry[data-action="fixup"]  { --accent: var(--vscode-charts-green, #4ec9b0); }
.entry[data-action="drop"]   { --accent: var(--vscode-charts-red, #f14c4c); }

/* ── Squash/fixup grouping (melded into the next older commit: above in "Oldest first", below in "Newest first") ── */
.entry[data-action="squash"] .entry-card,
.entry[data-action="fixup"] .entry-card { margin-left: 18px; }
.group-indicator {
	display: none;
	position: absolute;
	left: -16px;
	width: 14px;
	text-align: center;
	color: var(--accent);
	pointer-events: none;
}
.entry[data-action="squash"] .group-indicator,
.entry[data-action="fixup"] .group-indicator { display: block; }
#entry-list.newest-first .group-indicator { transform: scaleY(-1); }

/* ── Timeline ── */
.row-timeline {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
}
.row-timeline::before, .row-timeline::after {
	content: '';
	position: absolute;
	left: 50%;
	margin-left: -1px;
	width: 2px;
	background: var(--gg-line);
}
.row-timeline::before { top: 0; bottom: 50%; }
.row-timeline::after { top: 50%; bottom: 0; }
.base-row .row-timeline::before { display: none; }
.base-row.reversed .row-timeline::before { display: block; }
.base-row.reversed .row-timeline::after { display: none; }
.entry:last-child .row-timeline::after { display: none; }
.row-dot {
	width: 10px; height: 10px;
	border-radius: 50%;
	border: 2px solid var(--accent);
	background: var(--vscode-editor-background);
	position: relative; z-index: 1;
}
.base-row .row-dot { border-color: var(--gg-muted); background: var(--gg-muted); }
.entry.selected .row-dot { background: var(--accent); }

/* ── Action ── */
.row-action {
	display: flex;
	align-items: center;
	gap: 4px;
	padding: 0 8px 0 4px;
}
.drag-handle {
	cursor: grab;
	color: var(--gg-muted);
	font-size: 14px;
	line-height: 1;
	flex-shrink: 0;
	opacity: 0.6;
}
.entry:hover .drag-handle { opacity: 1; }
.drag-handle:active { cursor: grabbing; }
.action-dd { position: relative; flex: 1; }
.action-dd-btn {
	display: flex;
	align-items: center;
	height: 22px;
	padding: 0 8px 0 7px;
	background: var(--gg-field);
	border: 1px solid var(--gg-field-border);
	border-radius: var(--gg-radius-s);
	color: var(--gg-field-foreground);
	font-size: 12px;
	cursor: pointer;
}
.action-dd-btn:hover, .action-dd.open .action-dd-btn { border-color: var(--vscode-focusBorder); }
.action-dd-btn::before, .action-dd-list li::before {
	content: '';
	flex-shrink: 0;
	width: 7px; height: 7px;
	margin-right: 7px;
	border-radius: 50%;
	background: var(--accent);
}
.action-dd-label { flex: 1; white-space: nowrap; }
.action-command { padding-left: 8px; font-size: 12px; white-space: nowrap; }
.entry.command .row-subject { font-family: var(--vscode-editor-font-family, monospace); font-size: 12px; white-space: pre; }
.action-dd-caret {
	width: 5px; height: 5px;
	margin-top: -3px;
	border: solid currentColor;
	border-width: 0 1px 1px 0;
	transform: rotate(45deg);
}
.action-dd-list {
	display: none;
	position: fixed;
	min-width: 112px;
	padding: 4px;
	background: var(--vscode-menu-background, var(--vscode-editor-background));
	color: var(--vscode-menu-foreground, var(--vscode-editor-foreground));
	border: 1px solid var(--gg-overlay-border);
	border-radius: var(--gg-radius-m);
	box-shadow: var(--gg-shadow);
	z-index: 9999;
	list-style: none;
}
.action-dd.open .action-dd-list { display: block; }
.action-dd-list li {
	display: flex;
	align-items: center;
	height: 24px;
	padding: 0 8px;
	border-radius: var(--gg-radius-s);
	white-space: nowrap;
	cursor: pointer;
}
.action-dd-list li.active { background: var(--gg-fill); }
.action-dd-list li:hover { background: var(--vscode-menu-selectionBackground, var(--gg-hover)); color: var(--vscode-menu-selectionForeground, inherit); }
body.vscode-high-contrast .action-dd-list li:hover { outline: 1px solid var(--vscode-menu-selectionBorder, transparent); outline-offset: -1px; }
.action-dd-list li { --accent: var(--gg-muted); }
.action-dd-list li[data-action="reword"] { --accent: var(--vscode-charts-blue, #3794ff); }
.action-dd-list li[data-action="edit"]   { --accent: var(--vscode-charts-orange, #d18616); }
.action-dd-list li[data-action="squash"] { --accent: var(--vscode-charts-purple, #b180d7); }
.action-dd-list li[data-action="fixup"]  { --accent: var(--vscode-charts-green, #4ec9b0); }
.action-dd-list li[data-action="drop"]   { --accent: var(--vscode-charts-red, #f14c4c); }

/* ── Subject, date & hash ── */
.row-subject {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	padding-right: 12px;
}
.base-card .row-subject { padding-left: 6px; }
.row-date, .row-hash {
	color: var(--gg-muted);
	font-size: 12px;
	white-space: nowrap;
	text-align: right;
}
.row-hash { font-family: var(--vscode-editor-font-family, monospace); }

/* ── Inline commit message editor (reword) ── */
.row-subject.editable { cursor: text; }
.msg-input {
	display: block;
	width: 100%;
	height: 22px;
	padding: 0 6px;
	border: 1px solid var(--gg-field-border);
	border-radius: var(--gg-radius-s);
	background: var(--gg-field);
	color: var(--gg-field-foreground);
	font-family: inherit;
	font-size: 13px;
	outline: none;
}
.msg-input:focus { border-color: var(--vscode-focusBorder); }
.msg-edited-dot {
	display: inline-block;
	width: 6px; height: 6px;
	border-radius: 50%;
	background: var(--vscode-charts-blue, #3794ff);
	margin-left: 6px;
	vertical-align: middle;
}
</style>
</head>
<body>

<div id="topbar">
	<span id="topbar-title">Interactive Rebase</span>
	<span id="topbar-meta"><code class="ref">${branchLabel}</code>&nbsp;onto&nbsp;<code class="ref">${baseHash}</code>&nbsp;&middot;&nbsp;<span id="result-meta">${count}&nbsp;${count === 1 ? 'commit' : 'commits'}</span></span>
	<button class="roundedBtn" id="sort-btn" title="Toggle commit order">&#x2191;&#x2193;&nbsp;Oldest first</button>
</div>

<div id="error-banner"></div>

<div id="entry-list">
	<div class="base-row">
		<div class="row-timeline"><div class="row-dot"></div></div>
		<div class="base-card">
			<div class="row-subject" title="${baseSubject}">${baseSubject}</div>
			<div class="row-date">${baseDate}</div>
			<div class="row-hash">${baseHash}</div>
		</div>
	</div>
</div>

<div id="footer">
	<div id="footer-hints">
		<span class="sc" title="Keep this commit as is."><u>p</u>ick</span>
		<span class="sc" title="Keep this commit, but edit its message inline."><u>r</u>eword</span>
		<span class="sc" title="Stop during the rebase to amend this commit."><u>e</u>dit</span>
		<span class="sc" data-meld="squash" title="Meld into the commit above, combining both messages."><u>s</u>quash</span>
		<span class="sc" data-meld="fixup" title="Meld into the commit above, discarding this message."><u>f</u>ixup</span>
		<span class="sc" title="Remove this commit entirely."><u>d</u>rop</span>
		<span class="sc">${altKey}+&#x2191;&#x2193;&nbsp;move</span>
		<span class="sc">&#x2191;&#x2193;&nbsp;select</span>
	</div>
	<div id="footer-btns">
		<button class="roundedBtn" id="abortBtn">Abort</button>
		<button class="roundedBtn" id="startBtn"><span class="spinner"></span><span class="btn-label">Start Rebase</span><span class="kbd-hint">&nbsp;${ctrlKey}+Enter</span></button>
	</div>
</div>

<script nonce="${nonce}">
(function() {
	const vscode = acquireVsCodeApi();

	let entries = ${entriesJson}; // In the order they are displayed (see getEntriesOldestFirst)
	let sortNewest = false;
	let draggingIndex = -1;
	let selectedIndex = -1;

	const ACTION_DESC = {
		pick: 'Keep this commit as is.',
		reword: 'Keep this commit, but edit its message (editable inline below).',
		edit: 'Stop during the rebase to amend this commit.',
		drop: 'Remove this commit entirely.'
	};

	// A git-rebase-todo file can have commands that aren't applied to a commit (e.g. exec). They can only be moved.
	function isCommit(entry) {
		return entry.hash !== '';
	}

	function areAllCommitsDropped() {
		return entries.every(function(e) { return !isCommit(e) || e.action === 'drop'; });
	}
	const initiallyAllDropped = areAllCommitsDropped();

	// Squash/fixup meld into the next older commit, so which side it is displayed on depends on the sort order.
	function updateMeldDescriptions() {
		const target = 'the commit ' + (sortNewest ? 'below' : 'above');
		ACTION_DESC.squash = 'Meld into ' + target + ', combining both messages.';
		ACTION_DESC.fixup = 'Meld into ' + target + ', discarding this message.';
		ACTION_DESC['fixup -C'] = 'Meld into ' + target + ', replacing its message with this message.';
		ACTION_DESC['fixup -c'] = 'Meld into ' + target + ', replacing its message with this message (Git will open it to be edited).';
		document.querySelectorAll('.sc[data-meld]').forEach(function(el) { el.title = ACTION_DESC[el.dataset.meld]; });
	}

	// Git applies the todo list from top to bottom, so it must always be sent from the oldest to the newest commit.
	function getEntriesOldestFirst() {
		return sortNewest ? entries.slice().reverse() : entries;
	}

	// Number of commits that will remain after the rebase: squash/fixup meld into an
	// older commit and drop removes the commit, so only pick/reword/edit produce a commit.
	function computeResult() {
		return entries.filter(function(e) { return e.action === 'pick' || e.action === 'reword' || e.action === 'edit'; }).length;
	}

	function updateResult() {
		const total = entries.filter(isCommit).length;
		const final = computeResult();
		const meta = document.getElementById('result-meta');
		if (!meta) return;
		if (final === total) {
			meta.classList.remove('reduces');
			meta.textContent = total + ' ' + (total === 1 ? 'commit' : 'commits');
		} else {
			meta.classList.add('reduces');
			meta.innerHTML = total + ' \\u2192 <span class="result-final">' + final + '</span> ' + (final === 1 ? 'commit' : 'commits');
		}
	}

	function render(keepSel) {
		const list = document.getElementById('entry-list');
		list.querySelectorAll('.entry').forEach(function(el) { el.remove(); });
		entries.forEach(function(entry, i) { list.appendChild(makeRow(entry, i)); });
		// The base is older than every entry, so it is the last row when the newest commit is first
		const baseRow = list.querySelector('.base-row');
		list.classList.toggle('newest-first', sortNewest);
		baseRow.classList.toggle('reversed', sortNewest);
		list.insertBefore(baseRow, sortNewest ? null : list.firstChild);
		if (keepSel && selectedIndex >= 0 && selectedIndex < entries.length) setSelected(selectedIndex);
		updateResult();
	}

	function makeRow(entry, index) {
		const row = document.createElement('div');
		row.className = isCommit(entry) ? 'entry' : 'entry command';
		row.dataset.index = String(index);
		row.dataset.action = entry.action;
		row.draggable = true;

		const timeline = document.createElement('div');
		timeline.className = 'row-timeline';
		const dot = document.createElement('div');
		dot.className = 'row-dot';
		timeline.appendChild(dot);

		const actionCell = document.createElement('div');
		actionCell.className = 'row-action';
		const handle = document.createElement('span');
		handle.className = 'drag-handle';
		handle.textContent = '\\u2807';
		handle.title = 'Drag to reorder';

		const dd = document.createElement('div');
		dd.className = 'action-dd';
		const ddBtn = document.createElement('div');
		ddBtn.className = 'action-dd-btn';
		const ddLabel = document.createElement('span');
		ddLabel.className = 'action-dd-label';
		ddLabel.textContent = entry.option ? entry.action + ' ' + entry.option : entry.action;
		ddBtn.title = ACTION_DESC[ddLabel.textContent] || '';
		const ddCaret = document.createElement('span');
		ddCaret.className = 'action-dd-caret';
		ddBtn.appendChild(ddLabel);
		ddBtn.appendChild(ddCaret);
		const ddList = document.createElement('ul');
		ddList.className = 'action-dd-list';
		['pick', 'reword', 'edit', 'squash', 'fixup', 'drop'].forEach(function(a) {
			const li = document.createElement('li');
			li.textContent = a;
			li.dataset.action = a;
			li.title = ACTION_DESC[a] || '';
			if (a === entry.action) li.classList.add('active');
			li.addEventListener('mousedown', function(e) {
				e.stopPropagation();
				setAction(index, a);
				dd.classList.remove('open');
			});
			ddList.appendChild(li);
		});
		dd.appendChild(ddBtn);
		dd.appendChild(ddList);
		actionCell.appendChild(handle);
		if (isCommit(entry)) {
			actionCell.appendChild(dd);
		} else {
			const command = document.createElement('span');
			command.className = 'action-command';
			command.textContent = entry.action;
			actionCell.appendChild(command);
		}

		const subject = document.createElement('div');
		subject.className = 'row-subject';
		if (entry.action === 'reword') {
			subject.classList.add('editable');
			const input = document.createElement('input');
			input.className = 'msg-input';
			input.type = 'text';
			input.value = (typeof entry.message === 'string' ? entry.message : entry.subject);
			input.placeholder = entry.subject;
			input.title = 'Edit the commit message';
			input.addEventListener('mousedown', function(e) { e.stopPropagation(); });
			input.addEventListener('input', function() { entries[index].message = input.value; });
			input.addEventListener('keydown', function(e) {
				if (e.key === 'Enter' && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); input.blur(); }
			});
			subject.appendChild(input);
		} else {
			subject.textContent = entry.subject;
			subject.title = entry.subject;
			if (typeof entry.message === 'string' && entry.message !== entry.subject) {
				const dot = document.createElement('span');
				dot.className = 'msg-edited-dot';
				dot.title = 'Edited message: ' + entry.message;
				subject.appendChild(dot);
			}
		}

		const groupInd = document.createElement('span');
		groupInd.className = 'group-indicator';
		groupInd.textContent = '\\u2937'; // ⤷ meld-into-above marker (flipped by the styles when the newest commit is first)
		groupInd.title = 'Melds into the commit ' + (sortNewest ? 'below' : 'above');

		const date = document.createElement('div');
		date.className = 'row-date';
		date.textContent = entry.relativeDate || '';

		const hashCell = document.createElement('div');
		hashCell.className = 'row-hash';
		hashCell.textContent = entry.hash.substring(0, 7);

		const card = document.createElement('div');
		card.className = 'entry-card';
		card.appendChild(groupInd);
		card.appendChild(actionCell);
		card.appendChild(subject);
		card.appendChild(date);
		card.appendChild(hashCell);

		row.appendChild(timeline);
		row.appendChild(card);

		row.addEventListener('mousedown', function(e) { if (!e.target.closest('.action-dd')) setSelected(index); });
		ddBtn.addEventListener('mousedown', function(e) {
			e.stopPropagation();
			setSelected(index);
			if (dd.classList.contains('open')) {
				dd.classList.remove('open');
			} else {
				document.querySelectorAll('.action-dd.open').forEach(function(d) { d.classList.remove('open'); });
				const rect = ddBtn.getBoundingClientRect();
				dd.classList.add('open');
				// Open above the button when there isn't enough space below it
				const fitsBelow = rect.bottom + 2 + ddList.offsetHeight <= window.innerHeight;
				ddList.style.top = (fitsBelow ? rect.bottom + 2 : Math.max(rect.top - 2 - ddList.offsetHeight, 2)) + 'px';
				ddList.style.left = rect.left + 'px';
			}
		});

		row.addEventListener('dragstart', function(e) {
			draggingIndex = parseInt(row.dataset.index);
			row.classList.add('dragging');
			e.dataTransfer.effectAllowed = 'move';
		});
		row.addEventListener('dragend', function() {
			row.classList.remove('dragging');
			document.querySelectorAll('.entry').forEach(function(el) { el.classList.remove('drag-over'); });
		});
		row.addEventListener('dragover', function(e) {
			e.preventDefault();
			e.dataTransfer.dropEffect = 'move';
			document.querySelectorAll('.entry').forEach(function(el) { el.classList.remove('drag-over'); });
			row.classList.add('drag-over');
		});
		row.addEventListener('dragleave', function() { row.classList.remove('drag-over'); });
		row.addEventListener('drop', function(e) {
			e.preventDefault();
			row.classList.remove('drag-over');
			const target = parseInt(row.dataset.index);
			if (draggingIndex >= 0 && draggingIndex !== target) {
				const moved = entries.splice(draggingIndex, 1)[0];
				entries.splice(target, 0, moved);
				const newSel = draggingIndex === selectedIndex ? target
					: (selectedIndex > draggingIndex && selectedIndex <= target) ? selectedIndex - 1
					: (selectedIndex < draggingIndex && selectedIndex >= target) ? selectedIndex + 1
					: selectedIndex;
				selectedIndex = -1;
				render(false);
				setSelected(newSel);
			}
		});
		return row;
	}

	function setSelected(i) {
		document.querySelectorAll('.entry.selected').forEach(function(el) { el.classList.remove('selected'); });
		selectedIndex = i;
		if (i < 0 || i >= entries.length) return;
		const rows = document.querySelectorAll('.entry');
		if (rows[i]) { rows[i].classList.add('selected'); rows[i].scrollIntoView({ block: 'nearest' }); }
	}

	function setAction(i, action) {
		if (!isCommit(entries[i])) return;
		entries[i].action = action;
		delete entries[i].option;
		const rows = document.querySelectorAll('.entry');
		if (!rows[i]) return;
		// Rebuild the row so the inline message editor / edited indicator / grouping reflect the new action.
		const newRow = makeRow(entries[i], i);
		rows[i].replaceWith(newRow);
		if (i === selectedIndex) newRow.classList.add('selected');
		updateResult();
	}

	function moveEntry(from, to) {
		if (to < 0 || to >= entries.length) return;
		const moved = entries.splice(from, 1)[0];
		entries.splice(to, 0, moved);
		render(false);
		setSelected(to);
	}

	document.addEventListener('keydown', function(e) {
		const inField = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON');
		if (inField) {
			// Allow starting the rebase from within the inline message editor.
			if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); document.getElementById('startBtn').click(); }
			return;
		}
		if (!e.altKey) {
			if (e.key === 'ArrowDown') { e.preventDefault(); setSelected(Math.min(selectedIndex + 1, entries.length - 1)); return; }
			if (e.key === 'ArrowUp')   { e.preventDefault(); setSelected(Math.max(selectedIndex - 1, 0)); return; }
			if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); document.getElementById('startBtn').click(); return; }
		}
		if (e.altKey) {
			if (e.key === 'ArrowDown' && selectedIndex >= 0) { e.preventDefault(); moveEntry(selectedIndex, selectedIndex + 1); return; }
			if (e.key === 'ArrowUp'   && selectedIndex >= 0) { e.preventDefault(); moveEntry(selectedIndex, selectedIndex - 1); return; }
		}
		if (e.target.closest('.action-dd')) return;
		if (selectedIndex < 0) return;
		const shortcuts = { p: 'pick', r: 'reword', e: 'edit', s: 'squash', f: 'fixup', d: 'drop' };
		const action = shortcuts[e.key];
		if (action) { e.preventDefault(); setAction(selectedIndex, action); }
	});

	document.addEventListener('mousedown', function(e) {
		if (!e.target.closest('.action-dd')) {
			document.querySelectorAll('.action-dd.open').forEach(function(d) { d.classList.remove('open'); });
		}
	});

	function setLoading(loading) {
		document.getElementById('startBtn').classList.toggle('loading', loading);
		document.getElementById('startBtn').disabled = loading;
		document.getElementById('abortBtn').disabled = loading;
	}

	function showError(msg) {
		const b = document.getElementById('error-banner');
		b.textContent = msg; b.style.display = 'block';
	}

	document.getElementById('startBtn').addEventListener('click', function() {
		document.getElementById('error-banner').style.display = 'none';
		if (areAllCommitsDropped() && !initiallyAllDropped) {
			showError('Cannot start rebase: all commits are marked as drop.');
			return;
		}
		setLoading(true);
		vscode.postMessage({
			command: 'startRebase',
			entries: getEntriesOldestFirst().map(function(e) {
				const o = { action: e.action, option: e.option, hash: e.hash, subject: e.subject };
				if (e.action === 'reword' && typeof e.message === 'string' && e.message.trim() !== '') o.message = e.message;
				return o;
			})
		});
	});

	document.getElementById('abortBtn').addEventListener('click', function() {
		vscode.postMessage({ command: 'cancel' });
	});

	window.addEventListener('message', function(event) {
		const msg = event.data;
		if (msg.command === 'error') { setLoading(false); showError(msg.message); }
	});

	updateMeldDescriptions();
	render(false);
	if (entries.length > 0) setSelected(0);

	document.getElementById('sort-btn').addEventListener('click', function() {
		sortNewest = !sortNewest;
		entries.reverse();
		if (selectedIndex >= 0) selectedIndex = entries.length - 1 - selectedIndex;
		document.getElementById('sort-btn').innerHTML = sortNewest
			? '\u2191\u2193&nbsp;Newest first'
			: '\u2191\u2193&nbsp;Oldest first';
		updateMeldDescriptions();
		render(true);
	});
})();
</script>
</body>
</html>`;
	}
}

