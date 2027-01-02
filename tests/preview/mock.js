/* Mocks the initial state & messages that are provided by the back-end, and opens the scene requested in the URL. All of the data is made up. */
const REPO = '/home/dev/acme-api', HOUR = 3600, NOW = Date.UTC(2027, 0, 1, 18, 0) / 1000;
const ALL_VISIBLE = new Proxy({}, { get: () => new Proxy({}, { get: () => true }) });

const mockRepoState = () => ({
	cdvDivider: 0.5, cdvHeight: 260, columnWidths: null, commitOrdering: 'default', fileViewType: 0, hideRemotes: [], includeCommitsMentionedByReflogs: 0, issueLinkingConfig: null,
	lastImportAt: 0, mainRepoRoot: null, name: null, onlyFollowFirstParent: 0, onRepoLoadShowCheckedOutBranch: 0, onRepoLoadShowSpecificBranches: null, pullRequestConfig: null,
	showRemoteBranches: true, showRemoteBranchesV2: 0, showStashes: 0, showTags: 0, workspaceFolderIndex: null, workspaceFolderName: null
});

// These must be global variables, as they are in the Webview
var initialState = {
	config: {
		commitDetailsView: { autoCenter: false, fileTreeCompactFolders: true, fileViewType: 1, location: SCENE === 'docked' ? 1 : 0 },
		commitOrdering: 'date', contextMenuActionsVisibility: ALL_VISIBLE, customBranchGlobPatterns: [], customEmojiShortcodeMappings: [], customPullRequestProviders: [],
		dateFormat: { type: 0, iso: false }, defaultColumnVisibility: { date: true, author: true, commit: true },
		dialogDefaults: {
			addTag: { pushToRemote: false, type: 0 }, applyStash: { reinstateIndex: false }, cherryPick: { noCommit: false, recordOrigin: false }, createBranch: { checkout: true }, deleteBranch: { forceDelete: false },
			fetchIntoLocalBranch: { forceFetch: false }, fetchRemote: { prune: false, pruneTags: false }, general: { referenceInputSpaceSubstitution: null }, merge: { noCommit: false, noFastForward: true, squash: false },
			popStash: { reinstateIndex: false }, pullBranch: { noFastForward: false, squash: false }, rebase: { ignoreDate: true, interactive: true }, resetCommit: { mode: 'mixed' }, resetUncommitted: { mode: 'mixed' }, stashUncommittedChanges: { includeUntracked: true }
		},
		enhancedAccessibility: SCENE === 'list', fetchAndPrune: false, fetchAndPruneTags: false, fetchAvatars: false, showAvatarsInGraph: false,
		graph: { colours: COLOURS, style: 0, grid: { x: 16, y: 24, offsetX: 16, offsetY: 12, expandY: 250 }, uncommittedChanges: 0 },
		includeCommitsMentionedByReflogs: false, initialLoadCommits: 300, keybindings: { find: 'f', refresh: 'r', scrollToHead: 'h', scrollToStash: 's' }, loadMoreCommits: 100, loadMoreCommitsAutomatically: false, markdown: true,
		mute: { commitsNotAncestorsOfHead: false, mergeCommits: true }, onlyFollowFirstParent: false, onRepoLoad: { scrollToHead: false, showCheckedOutBranch: false, showSpecificBranches: [] },
		referenceLabels: { branchLabelsAlignedToGraph: false, combineLocalAndRemoteBranchLabels: true, tagLabelsOnRight: false }, repoDropdownGroupWorktrees: true, repoDropdownOrder: 2, showRemoteBranches: true, showStashes: true, showTags: true
	},
	lastActiveRepo: REPO, loadViewTo: null, repos: { [REPO]: mockRepoState(), '/home/dev/acme-web': mockRepoState() }, loadRepoInfoRefreshId: 0, loadCommitsRefreshId: 0
};
if (SCENE === 'labels') {
	// The alternative positions of the reference labels, and avatars next to the author names
	initialState.config.referenceLabels = { branchLabelsAlignedToGraph: true, combineLocalAndRemoteBranchLabels: true, tagLabelsOnRight: true };
	initialState.config.fetchAvatars = true;
}
var globalState = { alwaysAcceptCheckoutCommit: false, issueLinkingConfig: null, pushTagSkipRemoteCheck: false };
var workspaceState = { findIsCaseSensitive: false, findIsRegex: false, findOpenCommitDetailsView: false };

const mockHash = (i) => {
	let hash = '', x = (i + 1) * 2654435761 >>> 0;
	while (hash.length < 40) {
		x = (x * 1103515245 + 12345) >>> 0;
		hash += x.toString(16).padStart(8, '0');
	}
	return hash.substring(0, 40);
};
const AUTHORS = [['Ana Prado', 'ana@example.com'], ['Rui Costa', 'rui@example.com'], ['Mia Chen', 'mia@example.com']];
const mockCommit = (i, parents, author, message, refs) => Object.assign({
	hash: mockHash(i), parents: parents.map(mockHash), author: AUTHORS[author][0], email: AUTHORS[author][1], date: NOW - i * 9 * HOUR, message: message, heads: [], tags: [], remotes: [], stash: null
}, refs);
const remote = (name) => ({ name: name, remote: 'origin' }), tag = (name) => ({ name: name, annotated: true });

const COMMITS = [
	{ hash: '*', parents: [mockHash(1)], author: '*', email: '', date: NOW, message: 'Uncommitted Changes (3)', heads: [], tags: [], remotes: [], stash: null },
	mockCommit(1, [2], 0, 'feat: add rate limiting to the public API', { heads: ['feature/rate-limit'] }),
	mockCommit(2, [4], 0, 'refactor: extract the token bucket into its own module'),
	mockCommit(3, [5, 6], 1, 'Merge branch \'feature/webhooks\' into develop', { heads: ['develop'], remotes: [remote('origin/develop')] }),
	mockCommit(4, [5], 0, 'test: cover burst traffic with `fakeTimers`'),
	mockCommit(5, [8], 2, 'fix: retry idempotent requests only', { remotes: [remote('origin/fix/retry')] }),
	mockCommit(6, [7], 1, 'feat: sign webhook payloads with HMAC', { heads: ['feature/webhooks'] }),
	mockCommit(7, [8], 1, 'feat: webhook delivery queue', SCENE === 'labels' ? { stash: { selector: 'stash@{0}', baseHash: mockHash(8), untrackedFilesHash: null } } : {}),
	mockCommit(8, [9, 10], 2, 'Merge branch \'hotfix/2.4.1\' into develop'),
	mockCommit(9, [11], 0, 'docs: describe the pagination cursor format'),
	mockCommit(10, [12], 2, 'fix: close idle connections on shutdown', { heads: ['main'], remotes: [remote('origin/main')], tags: [tag('v2.4.1')] }),
	mockCommit(11, [12], 1, 'chore: bump the HTTP client to 5.2'),
	mockCommit(12, [13], 0, 'release: 2.4.0', { tags: [tag('v2.4.0')] }),
	...['feat: cursor pagination on list endpoints', 'perf: batch the permission lookups', 'fix: reject expired tokens before routing', 'feat: structured request logs', 'refactor: one error format for every endpoint', 'ci: run the integration suite on every push', 'feat: health and readiness probes', 'chore: initial project layout']
		.map((message, i, messages) => mockCommit(13 + i, i < messages.length - 1 ? [14 + i] : [], i % 3, message))
];
const FILE_CHANGES = [['src/api/rateLimit.ts', 'A', 124, 0], ['src/api/router.ts', 'M', 18, 6], ['src/core/tokenBucket.ts', 'A', 86, 0], ['src/core/legacyLimiter.ts', 'D', 0, 71], ['tests/rateLimit.test.ts', 'A', 142, 0], ['README.md', 'M', 12, 2]]
	.map((file) => ({ oldFilePath: file[0], newFilePath: file[0], type: file[1], additions: file[2], deletions: file[3] }));

// A merge made on a hosting service: another committer, two parents, a signature, an avatar, and a message with links
const MERGE_DETAILS = {
	authorDate: COMMITS[3].date - 2 * HOUR, committer: 'Acme Hosting', committerEmail: 'noreply@example.com', signature: { key: '4AEE18F83AFDEB23', signer: 'Acme Hosting', status: 'G' },
	body: COMMITS[3].message + '\n\nDeliveries are signed, queued and retried. The **secret** is read from `WEBHOOK_SECRET`.\n\n- See https://example.com/docs/webhooks for the payloads\n- Follows ' + mockHash(7).substring(0, 8)
		+ '\n\nReceivers must answer within ten seconds. Any other answer counts as a failure, and the delivery is attempted again after one, five and thirty minutes.'
};

const RESPONSES = {
	loadRepoInfo: (msg) => ({
		refreshId: msg.refreshId, branches: ['feature/rate-limit', 'develop', 'feature/webhooks', 'main', 'remotes/origin/develop', 'remotes/origin/fix/retry', 'remotes/origin/main'], head: 'feature/rate-limit',
		remotes: ['origin'], stashes: [], worktrees: { 'feature/webhooks': '/home/dev/acme-webhooks' }, isRepo: true, rebaseInProgress: SCENE === 'rebase'
	}),
	loadCommits: (msg) => ({ refreshId: msg.refreshId, commits: COMMITS, head: mockHash(1), tags: ['v2.4.0', 'v2.4.1'], moreCommitsAvailable: true, onlyFollowFirstParent: false }),
	loadConfig: () => ({
		repo: REPO, config: {
			branches: {}, diffTool: null, guiDiffTool: null, pushDefault: null, remotes: [{ name: 'origin', url: 'git@example.com:acme/api.git', pushUrl: null }],
			user: { name: { local: null, global: 'Ana Prado' }, email: { local: null, global: 'ana@example.com' } }
		}
	}),
	fetchAvatar: (msg) => ({ email: msg.email, image: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><rect width="36" height="36" fill="' + COLOURS[AUTHORS.findIndex((author) => author[1] === msg.email) + 1] + '"/></svg>') }),
	commitDetails: (msg) => {
		const commit = COMMITS.find((commit) => commit.hash === msg.commitHash);
		return {
			commitDetails: Object.assign({
				hash: commit.hash, parents: commit.parents, author: commit.author, authorEmail: commit.email, authorDate: commit.date, committer: commit.author, committerEmail: commit.email, committerDate: commit.date, signature: null,
				body: commit.message + '\n\nRequests above the limit get a 429 with a Retry-After header.\nLimits are set per key and default to 600 requests per minute.', fileChanges: FILE_CHANGES
			}, SCENE === 'merge' ? MERGE_DETAILS : {}), avatar: SCENE === 'merge' ? RESPONSES.fetchAvatar({ email: commit.email }).image : null, codeReview: null, refresh: msg.refresh
		};
	},
	compareCommits: (msg) => ({ commitHash: msg.commitHash, compareWithHash: msg.compareWithHash, fileChanges: FILE_CHANGES, codeReview: null, refresh: msg.refresh }),
	startCodeReview: (msg) => ({
		commitHash: msg.commitHash, compareWithHash: msg.compareWithHash, codeReview: { id: msg.id, lastActive: NOW, lastViewedFile: null, remainingFiles: msg.files }
	})
};

let webviewState = null;
function acquireVsCodeApi() {
	return {
		getState: () => webviewState,
		setState: (state) => { webviewState = state; },
		postMessage: (msg) => {
			if (RESPONSES[msg.command]) setTimeout(() => window.postMessage(Object.assign({ command: msg.command, error: null }, RESPONSES[msg.command](msg)), '*'), 0);
		}
	};
}

const trigger = (elem, type) => elem.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: 420, clientY: 170, button: type === 'contextmenu' ? 2 : 0 }));
const description = (id) => document.querySelector('tr.commit[data-id="' + id + '"]').children[1];
const selectAction = (title) => trigger(Array.from(document.getElementsByClassName('contextMenuItem')).find((item) => item.textContent.startsWith(title)), 'click');
const openDetails = (id, controlId) => {
	trigger(description(id), 'click');
	if (controlId) setTimeout(() => trigger(document.getElementById(controlId), 'click'), 100);
};
const OPEN_SCENE = {
	details: () => openDetails(1),
	merge: () => openDetails(3),
	uncommitted: () => openDetails(0),
	comparison: () => {
		openDetails(5);
		setTimeout(() => description(1).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })), 100);
	},
	review: () => {
		openDetails(1, 'cdvCodeReview');
		setTimeout(() => document.querySelectorAll('.fileTreeFile').forEach((file, i) => i > 0 && i < 4 && trigger(file, 'click')), 200);
	},
	list: () => openDetails(1, 'cdvFileViewTypeList'),
	docked: () => trigger(description(1), 'click'),
	menu: () => trigger(description(4), 'contextmenu'),
	dialog: () => { trigger(description(1), 'contextmenu'); selectAction('Add Tag'); },
	select: () => {
		trigger(description(1), 'contextmenu');
		selectAction('Add Tag');
		trigger(document.querySelector('.customSelectCurrent'), 'click');
	},
	tag: () => window.postMessage({
		command: 'tagDetails', tagName: 'v2.4.1', commitHash: mockHash(10), error: null,
		details: { hash: mockHash(99), taggerName: AUTHORS[2][0], taggerEmail: AUTHORS[2][1], taggerDate: NOW - 80 * HOUR, message: 'Hotfix 2.4.1\n\nCloses idle connections on shutdown.', signature: { key: '4AEE18F83AFDEB23', signer: AUTHORS[2][0], status: 'G' } }
	}, '*'),
	confirm: () => { trigger(description(4), 'contextmenu'); selectAction('Rebase current branch'); },
	running: () => trigger(document.getElementById('fetchBtn'), 'click'),
	error: () => window.postMessage({ command: 'dropCommit', error: 'error: could not apply a6fbe80... test: cover burst traffic\nThis message is an example.' }, '*'),
	dropdown: () => trigger(document.querySelector('#branchDropdown .dropdownCurrentValue'), 'click'),
	find: () => trigger(document.getElementById('findBtn'), 'click'),
	settings: () => trigger(document.getElementById('settingsBtn'), 'click'),
	tooltip: () => trigger(document.querySelector('#commitGraph circle[data-id="10"]'), 'mouseover')
};
window.addEventListener('load', () => setTimeout(() => {
	if (OPEN_SCENE[SCENE]) OPEN_SCENE[SCENE]();
}, 250));
