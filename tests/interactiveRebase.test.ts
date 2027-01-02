import { mockSpyOnSpawn } from './mocks/spawn';
import * as vscode from './mocks/vscode';
jest.mock('vscode', () => vscode, { virtual: true });
jest.mock('../src/askpass/askpassManager');
jest.mock('../src/logger');

import * as cp from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { DataSource } from '../src/dataSource';
import { InteractiveRebasePanel } from '../src/interactiveRebase';
import { Logger } from '../src/logger';
import { EventEmitter } from '../src/utils/event';

const { JSDOM } = require('jsdom');

const TODO_FILE = '/path/to/repo/.git/rebase-merge/git-rebase-todo';
const ENTRIES = ['aaaa', 'bbbb', 'cccc', 'dddd'].map((hash, i) => ({
	hash: hash.repeat(10), subject: 'Commit ' + (i + 1), author: 'Test Name', relativeDate: (4 - i) + ' days ago'
}));
const DATA = { base: { hash: '0000'.repeat(10), subject: 'Base', author: 'Test Name', relativeDate: '5 days ago' }, entries: ENTRIES };

interface Page {
	readonly document: any;
	readonly start: () => Promise<string[]>;
	readonly toggleSort: () => void;
	readonly select: (row: number) => void;
	readonly press: (key: string, altKey?: boolean) => void;
	readonly pressOnFocus: (key: string, modifiers?: { altKey?: boolean, ctrlKey?: boolean, metaKey?: boolean, shiftKey?: boolean }) => void;
	readonly getFocus: () => string;
	readonly drag: (from: number, to: number) => void;
	readonly getRows: () => string[];
	readonly getActions: () => string[];
}

const MODES: [string, () => Promise<Page>][] = [
	['launched from the extension', async () => {
		const dataSource = { getInteractiveRebaseTodos: async () => DATA, rebaseInteractiveWithEntries: jest.fn(async () => null) };
		expect(await InteractiveRebasePanel.launch('/path/to/repo', 'develop', dataSource as any)).toBe(null);
		return openPage(dataSource.rebaseInteractiveWithEntries, 2);
	}],
	['opened from a git-rebase-todo file', async () => {
		const dataSource = { getInteractiveRebaseTodosFromFile: async () => DATA, writeRebaseTodoFile: jest.fn(() => null) };
		expect(await InteractiveRebasePanel.launchFromFile(TODO_FILE, dataSource as any)).toBe(null);
		return openPage(dataSource.writeRebaseTodoFile, 1);
	}]
];

/** Run the page of the most recent panel, with its messages connected to the extension. */
function openPage(receiver: jest.Mock, entriesArg: number): Page {
	const webview = vscode.getMockedWebviewPanel(0);
	const sent: Promise<void>[] = [];
	const { window } = new JSDOM(webview.panel.webview.html, {
		runScripts: 'dangerously',
		beforeParse: (win: any) => {
			win.acquireVsCodeApi = () => ({
				postMessage: (msg: any) => { sent.push(<any>webview.mocks.panel.webview.onDidReceiveMessage(JSON.parse(JSON.stringify(msg)))); }
			});
			win.Element.prototype.scrollIntoView = () => { };
		}
	});
	const document = window.document;
	const getEntry = (row: number) => document.querySelectorAll('.entry')[row];

	return {
		document: document,
		start: async () => {
			document.getElementById('startBtn').click();
			await Promise.all(sent);
			expect(receiver).toHaveBeenCalledTimes(1);
			return receiver.mock.calls[0][entriesArg].map((entry: any) => entry.action + ' ' + entry.hash.substring(0, 4));
		},
		toggleSort: () => document.getElementById('sort-btn').click(),
		select: (row) => getEntry(row).dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true })),
		press: (key, altKey = false) => document.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: key, altKey: altKey, bubbles: true })),
		pressOnFocus: (key, modifiers = {}) => document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', Object.assign({ key: key, bubbles: true, cancelable: true }, modifiers))),
		getFocus: () => {
			const elem = document.activeElement, row = elem.closest('.entry');
			return (row !== null ? row.querySelector('.row-hash').textContent.substring(0, 4) + ' ' : '') + (elem.dataset.action && elem !== row ? elem.dataset.action : elem.id || elem.classList[0] || elem.tagName);
		},
		drag: (from, to) => {
			const fire = (type: string, row: number) => getEntry(row).dispatchEvent(Object.assign(new window.Event(type, { bubbles: true }), { dataTransfer: {} }));
			fire('dragstart', from);
			fire('drop', to);
		},
		getRows: () => Array.from(document.querySelectorAll('#entry-list .row-hash')).map((cell: any) => cell.textContent.substring(0, 4)),
		getActions: () => Array.from(document.querySelectorAll('.action-dd-label, .action-command')).map((label: any) => label.textContent)
	};
}

describe.each(MODES)('InteractiveRebasePanel (%s)', (_, launch) => {
	let page: Page;
	beforeEach(async () => {
		page = await launch();
	});

	it('Should send the commits from the oldest to the newest in "Oldest first"', async () => {
		expect(page.getRows()).toStrictEqual(['0000', 'aaaa', 'bbbb', 'cccc', 'dddd']);
		expect(await page.start()).toStrictEqual(['pick aaaa', 'pick bbbb', 'pick cccc', 'pick dddd']);
	});

	it('Should send the commits from the oldest to the newest in "Newest first"', async () => {
		page.toggleSort();
		page.select(0);
		page.press('f');

		expect(page.getRows()).toStrictEqual(['dddd', 'cccc', 'bbbb', 'aaaa', '0000']);
		expect(await page.start()).toStrictEqual(['pick aaaa', 'pick bbbb', 'pick cccc', 'fixup dddd']);
	});

	it('Should preserve the commits reordered with the keyboard in "Newest first"', async () => {
		page.toggleSort();
		page.select(0);
		page.press('ArrowDown', true);

		expect(page.getRows()).toStrictEqual(['cccc', 'dddd', 'bbbb', 'aaaa', '0000']);
		expect(await page.start()).toStrictEqual(['pick aaaa', 'pick bbbb', 'pick dddd', 'pick cccc']);
	});

	it('Should preserve the commits reordered by dragging in "Newest first"', async () => {
		page.toggleSort();
		page.drag(3, 0);

		expect(page.getRows()).toStrictEqual(['aaaa', 'dddd', 'cccc', 'bbbb', '0000']);
		expect(await page.start()).toStrictEqual(['pick bbbb', 'pick cccc', 'pick dddd', 'pick aaaa']);
	});

	it('Should preserve the reordered commits when the sort order is toggled', async () => {
		page.select(0);
		page.press('ArrowDown', true);
		page.toggleSort();
		page.drag(0, 1);
		page.toggleSort();

		expect(page.getRows()).toStrictEqual(['0000', 'bbbb', 'aaaa', 'dddd', 'cccc']);
		expect(await page.start()).toStrictEqual(['pick bbbb', 'pick aaaa', 'pick dddd', 'pick cccc']);
	});

	it('Should describe squash and fixup relative to the sort order', () => {
		const getDescriptions = () => Array.from(page.document.querySelectorAll('[data-meld], li[data-action="squash"], li[data-action="fixup"], .group-indicator')).map((elem: any) => elem.title);
		const expectAll = (included: string, excluded: string) => {
			const descriptions = getDescriptions();
			expect(descriptions).toHaveLength(2 + ENTRIES.length * 3);
			expect(descriptions.filter((description) => !description.includes(included) || description.includes(excluded))).toStrictEqual([]);
		};

		expectAll('commit above', 'below');
		page.toggleSort();
		expectAll('commit below', 'above');
		page.toggleSort();
		expectAll('commit above', 'below');
	});
});

describe('InteractiveRebasePanel (keyboard)', () => {
	let page: Page;
	beforeEach(async () => {
		page = await MODES[0][1]();
		page.document.defaultView.dispatchEvent(new page.document.defaultView.Event('focus'));
	});
	const getTabStops = () => Array.from(page.document.querySelectorAll('.entry, .entry button, .entry li, .entry input')).filter((elem: any) => elem.tabIndex === 0).map((elem: any) => elem.closest('.entry').querySelector('.row-hash').textContent.substring(0, 4) + ' ' + elem.classList[0]);

	it('Should not take the focus until the panel is focussed', async () => {
		page = await MODES[0][1]();
		expect(page.getFocus()).toBe('BODY');
		page.document.defaultView.dispatchEvent(new page.document.defaultView.Event('focus'));
		expect(page.getFocus()).toBe('aaaa entry');
	});

	it('Should start at the first commit, and move with the arrow keys, Home and End', () => {
		expect(page.getFocus()).toBe('aaaa entry');
		expect(getTabStops()).toStrictEqual(['aaaa entry', 'aaaa action-dd-btn']);

		['ArrowDown', 'End', 'ArrowDown', 'ArrowUp', 'Home', 'ArrowUp'].forEach((key, i) => {
			page.pressOnFocus(key);
			expect(page.getFocus()).toBe(['bbbb', 'dddd', 'dddd', 'cccc', 'aaaa', 'aaaa'][i] + ' entry');
			expect(page.document.querySelectorAll('.entry[aria-selected="true"]')).toHaveLength(1);
			expect(page.document.activeElement.getAttribute('aria-selected')).toBe('true');
		});
		expect(getTabStops()).toStrictEqual(['aaaa entry', 'aaaa action-dd-btn']);
	});

	it('Should keep the focus on the commit when it is changed or moved', () => {
		page.pressOnFocus('ArrowDown');
		page.pressOnFocus('f');
		expect(page.getFocus()).toBe('bbbb entry');
		expect(page.document.activeElement.getAttribute('aria-label')).toBe('2 of 4, fixup, Commit 2, 3 days ago, bbbbbbb');

		page.pressOnFocus('ArrowDown', { altKey: true });
		expect(page.getRows()).toStrictEqual(['0000', 'aaaa', 'cccc', 'bbbb', 'dddd']);
		expect(page.getFocus()).toBe('bbbb entry');
		expect(page.document.activeElement.getAttribute('aria-label')).toBe('3 of 4, fixup, Commit 2, 3 days ago, bbbbbbb');
	});

	it('Should ignore the keyboard shortcuts of Visual Studio Code', () => {
		['p', 'r', 'e', 's', 'f', 'd'].forEach((key) => {
			page.pressOnFocus(key, { ctrlKey: true });
			page.pressOnFocus(key, { metaKey: true });
			page.pressOnFocus(key, { altKey: true });
			page.pressOnFocus(key, { ctrlKey: true, shiftKey: true });
		});
		expect(page.getActions()).toStrictEqual(['pick', 'pick', 'pick', 'pick']);
	});

	it('Should change the action from its menu', () => {
		page.pressOnFocus('Enter');
		expect(page.getFocus()).toBe('aaaa pick');
		expect(page.document.querySelector('.action-dd-btn').getAttribute('aria-expanded')).toBe('true');

		['ArrowUp', 'ArrowUp', 'Enter'].forEach((key) => page.pressOnFocus(key));
		expect(page.getActions()).toStrictEqual(['fixup', 'pick', 'pick', 'pick']);
		expect(page.getFocus()).toBe('aaaa action-dd-btn');
		expect(page.document.querySelectorAll('.action-dd.open')).toHaveLength(0);

		page.document.activeElement.click();
		expect(page.getFocus()).toBe('aaaa fixup');
		page.pressOnFocus('e');
		expect(page.getActions()).toStrictEqual(['edit', 'pick', 'pick', 'pick']);

		page.document.activeElement.click();
		page.pressOnFocus('Escape');
		expect(page.getActions()).toStrictEqual(['edit', 'pick', 'pick', 'pick']);
		expect(page.getFocus()).toBe('aaaa action-dd-btn');
		expect(page.document.querySelector('.action-dd-btn').getAttribute('aria-expanded')).toBe('false');
	});

	it('Should edit the message of a reworded commit', () => {
		const type = (value: string) => {
			page.document.activeElement.value = value;
			page.document.activeElement.dispatchEvent(new page.document.defaultView.Event('input', { bubbles: true }));
		};
		page.pressOnFocus('r');
		page.pressOnFocus('Enter');
		expect(page.getFocus()).toBe('aaaa msg-input');

		type('New message');
		page.pressOnFocus('d');
		expect(page.getActions()[0]).toBe('reword');
		page.pressOnFocus('Enter');
		expect(page.getFocus()).toBe('aaaa entry');
		expect(page.document.activeElement.getAttribute('aria-label')).toBe('1 of 4, reword, New message, 4 days ago, aaaaaaa');

		page.pressOnFocus('Enter');
		type('Another message');
		page.pressOnFocus('Escape');
		expect(page.getFocus()).toBe('aaaa entry');
		expect(page.document.querySelector('.msg-input').value).toBe('New message');
	});

	it('Should move between the messages with Tab', () => {
		['r', 'ArrowDown', 'ArrowDown', 'r', 'ArrowUp'].forEach((key) => page.pressOnFocus(key));
		expect(getTabStops()).toStrictEqual(['bbbb entry', 'bbbb action-dd-btn']);

		page.pressOnFocus('ArrowUp');
		expect(getTabStops()).toStrictEqual(['aaaa entry', 'aaaa action-dd-btn', 'aaaa msg-input']);
		page.pressOnFocus('Enter');
		page.pressOnFocus('Tab');
		expect(page.getFocus()).toBe('cccc msg-input');
		expect(getTabStops()).toStrictEqual(['cccc entry', 'cccc action-dd-btn', 'cccc msg-input']);
		page.pressOnFocus('Tab', { shiftKey: true });
		expect(page.getFocus()).toBe('aaaa msg-input');
	});

	it('Should move from the button above the commits to the selected commit, without changing it', () => {
		page.pressOnFocus('ArrowDown');
		page.document.getElementById('sort-btn').focus();
		page.pressOnFocus('d');
		page.pressOnFocus('ArrowDown', { altKey: true });
		expect(page.getActions()).toStrictEqual(['pick', 'pick', 'pick', 'pick']);
		expect(page.getFocus()).toBe('sort-btn');
		page.pressOnFocus('ArrowDown');
		expect(page.getFocus()).toBe('bbbb entry');
	});
});

describe('InteractiveRebasePanel (plan in a git-rebase-todo file)', () => {
	const HASHES = ENTRIES.map((entry) => entry.hash);
	let dir: string, todoFile: string, dataSource: DataSource, disposables: { dispose: () => void }[];
	beforeEach(() => {
		dir = fs.mkdtempSync(path.join(os.tmpdir(), 'git-graph-test-'));
		todoFile = path.join(dir, 'git-rebase-todo');
		const onDidChangeConfiguration = new EventEmitter<any>(), onDidChangeGitExecutable = new EventEmitter<any>(), logger = new Logger();
		dataSource = new DataSource({ path: '/path/to/git', version: '2.53.0' }, onDidChangeConfiguration.subscribe, onDidChangeGitExecutable.subscribe, logger);
		disposables = [dataSource, onDidChangeConfiguration, onDidChangeGitExecutable, logger];
	});
	afterEach(() => {
		disposables.forEach((disposable) => disposable.dispose());
		if (fs.existsSync(todoFile)) fs.unlinkSync(todoFile);
		fs.rmdirSync(dir);
	});

	const open = async (plan: string[]) => {
		fs.writeFileSync(todoFile, plan.join('\n') + '\n\n# Rebase 0000000..ddddddd onto 0000000\n#\n# p, pick <commit> = use commit\n');
		const spyOnSpawn = jest.spyOn(cp, 'spawn');
		[ENTRIES, [DATA.base]].forEach((commits) => mockSpyOnSpawn(spyOnSpawn, (onCallbacks, stderrOnCallbacks, stdoutOnCallbacks) => {
			stdoutOnCallbacks['data'](Buffer.from(commits.map((commit) => [commit.hash, commit.subject, commit.author, commit.relativeDate].join('\x01')).join('\n')));
			stdoutOnCallbacks['close']();
			stderrOnCallbacks['close']();
			onCallbacks['exit'](0);
		}));
		expect(await InteractiveRebasePanel.launchFromFile(todoFile, dataSource)).toBe(null);
		return openPage(<any>jest.spyOn(dataSource, 'writeRebaseTodoFile'), 1);
	};
	const getPlan = () => fs.readFileSync(todoFile, 'utf8').trim().split('\n');

	const PLAN = ['pick aaaaaaa # Commit 1', 'fixup bbbbbbb # Commit 2', 'exec echo "a   b"', 'reword ccccccc # Commit 3', 'fixup -C ddddddd # Commit 4', 'update-ref refs/heads/other', 'break'];
	const WRITTEN_PLAN = ['pick ' + HASHES[0] + ' Commit 1', 'fixup ' + HASHES[1] + ' Commit 2', 'exec echo "a   b"', 'reword ' + HASHES[2] + ' Commit 3', 'fixup -C ' + HASHES[3] + ' Commit 4', 'update-ref refs/heads/other', 'break'];

	it('Should open with the actions in the file, and preserve them when nothing is changed', async () => {
		const page = await open(PLAN);

		expect(page.getActions()).toStrictEqual(['pick', 'fixup', 'exec', 'reword', 'fixup -C', 'update-ref', 'break']);
		expect(page.document.getElementById('result-meta').textContent).toBe('4 \u2192 2 commits');
		await page.start();
		expect(getPlan()).toStrictEqual(WRITTEN_PLAN);
	});

	it('Should preserve the plan in "Newest first"', async () => {
		const page = await open(PLAN);
		page.toggleSort();

		expect(page.getActions()).toStrictEqual(['break', 'update-ref', 'fixup -C', 'reword', 'exec', 'fixup', 'pick']);
		await page.start();
		expect(getPlan()).toStrictEqual(WRITTEN_PLAN);
	});

	it('Should be able to move, but not change, a command that isn\'t applied to a commit', async () => {
		const page = await open(['pick aaaaaaa # Commit 1', 'exec make', 'pick bbbbbbb # Commit 2']);
		page.select(1);
		page.press('d');
		page.press('ArrowDown', true);
		page.press('s');

		expect(page.document.querySelectorAll('.entry.command .action-dd')).toHaveLength(0);
		await page.start();
		expect(getPlan()).toStrictEqual(['pick ' + HASHES[0] + ' Commit 1', 'pick ' + HASHES[1] + ' Commit 2', 'exec make']);
	});

	it('Should remove the option of a fixup when its action is changed', async () => {
		const page = await open(['pick aaaaaaa # Commit 1', 'fixup -C bbbbbbb # Commit 2', 'fixup -c ccccccc # Commit 3']);
		page.select(1);
		page.press('f');
		page.select(2);
		page.press('s');

		expect(page.getActions()).toStrictEqual(['pick', 'fixup', 'squash']);
		await page.start();
		expect(getPlan()).toStrictEqual(['pick ' + HASHES[0] + ' Commit 1', 'fixup ' + HASHES[1] + ' Commit 2', 'squash ' + HASHES[2] + ' Commit 3']);
	});

	it('Should send the message entered for a reworded commit', async () => {
		const page = await open(['pick aaaaaaa # Commit 1', 'reword bbbbbbb # Commit 2']);
		const writeRebaseTodoFile = jest.spyOn(dataSource, 'writeRebaseTodoFile').mockResolvedValueOnce(null);
		const input = page.document.querySelector('.msg-input');
		input.value = 'New message';
		input.dispatchEvent(new page.document.defaultView.Event('input'));

		await page.start();
		expect(writeRebaseTodoFile).toHaveBeenCalledWith(todoFile, [
			{ action: 'pick', hash: HASHES[0], subject: 'Commit 1' },
			{ action: 'reword', hash: HASHES[1], subject: 'Commit 2', message: 'New message' }
		]);
	});

	it('Should preserve a plan that already drops every commit', async () => {
		const page = await open(['drop aaaaaaa # Commit 1', 'exec make']);
		await page.start();
		expect(getPlan()).toStrictEqual(['drop ' + HASHES[0] + ' Commit 1', 'exec make']);
	});

	it('Should show an error when every commit is changed to be dropped', async () => {
		const page = await open(['pick aaaaaaa # Commit 1', 'exec make']);
		page.press('d');
		page.document.getElementById('startBtn').click();
		expect(page.document.getElementById('error-banner').textContent).toBe('Cannot start rebase: all commits are marked as drop.');
		expect(dataSource.writeRebaseTodoFile).toHaveBeenCalledTimes(0);
	});
});
