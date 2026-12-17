import * as os from 'os';
import * as vscode from 'vscode';
import { AvatarManager } from './avatarManager';
import { getConfig } from './config';
import { DataSource } from './dataSource';
import { DiffDocProvider, decodeDiffDocUri } from './diffDocProvider';
import { CodeReviewData, CodeReviews, ExtensionState } from './extensionState';
import { GitGraphView } from './gitGraphView';
import { Logger } from './logger';
import { RepoManager } from './repoManager';
import { ErrorInfo, GitFileHistoryEntry, GitFileStatus, GitRefName } from './types';
import { GitExecutable, UNABLE_TO_FIND_GIT_MSG, UNCOMMITTED, VsCodeVersionRequirement, abbrevCommit, abbrevText, copyToClipboard, doesVersionMeetRequirement, getExtensionVersion, getPathFromUri, getRelativeTimeDiff, getRepoName, getSortedRepositoryPaths, isPathInWorkspace, openFile, pathWithTrailingSlash, resolveToSymbolicPath, showErrorMessage, showInformationMessage, viewDiff, viewDiffWithRef, viewFileAtRevision } from './utils';
import { Disposable } from './utils/disposable';
import { Event } from './utils/event';

/**
 * Manages the registration and execution of Git Graph Commands.
 */
export class CommandManager extends Disposable {
	private readonly context: vscode.ExtensionContext;
	private readonly avatarManager: AvatarManager;
	private readonly dataSource: DataSource;
	private readonly extensionState: ExtensionState;
	private readonly logger: Logger;
	private readonly repoManager: RepoManager;
	private gitExecutable: GitExecutable | null;

	/**
	 * Creates the Git Graph Command Manager.
	 * @param extensionPath The absolute file path of the directory containing the extension.
	 * @param avatarManger The Git Graph AvatarManager instance.
	 * @param dataSource The Git Graph DataSource instance.
	 * @param extensionState The Git Graph ExtensionState instance.
	 * @param repoManager The Git Graph RepoManager instance.
	 * @param gitExecutable The Git executable available to Git Graph at startup.
	 * @param onDidChangeGitExecutable The Event emitting the Git executable for Git Graph to use.
	 * @param logger The Git Graph Logger instance.
	 */
	constructor(context: vscode.ExtensionContext, avatarManger: AvatarManager, dataSource: DataSource, extensionState: ExtensionState, repoManager: RepoManager, gitExecutable: GitExecutable | null, onDidChangeGitExecutable: Event<GitExecutable>, logger: Logger) {
		super();
		this.context = context;
		this.avatarManager = avatarManger;
		this.dataSource = dataSource;
		this.extensionState = extensionState;
		this.logger = logger;
		this.repoManager = repoManager;
		this.gitExecutable = gitExecutable;

		// Register Extension Commands
		this.registerCommand('git-graph-plus.view', (arg) => this.view(arg));
		this.registerCommand('git-graph-plus.addGitRepository', () => this.addGitRepository());
		this.registerCommand('git-graph-plus.removeGitRepository', () => this.removeGitRepository());
		this.registerCommand('git-graph-plus.clearAvatarCache', () => this.clearAvatarCache());
		this.registerCommand('git-graph-plus.fetch', () => this.fetch());
		this.registerCommand('git-graph-plus.endAllWorkspaceCodeReviews', () => this.endAllWorkspaceCodeReviews());
		this.registerCommand('git-graph-plus.endSpecificWorkspaceCodeReview', () => this.endSpecificWorkspaceCodeReview());
		this.registerCommand('git-graph-plus.resumeWorkspaceCodeReview', () => this.resumeWorkspaceCodeReview());
		this.registerCommand('git-graph-plus.version', () => this.version());
		this.registerCommand('git-graph-plus.openFile', (arg) => this.openFile(arg));
		this.registerCommand('git-graph-plus.openChangesWithPrevious', (arg) => this.openChangesWithPrevious(arg));
		this.registerCommand('git-graph-plus.openChangesWithRevision', (arg) => this.openChangesWithRevision(arg));
		this.registerCommand('git-graph-plus.openChangesWithRef', (arg) => this.openChangesWithRef(arg));
		this.registerCommand('git-graph-plus.openFileAtRevision', (arg) => this.openFileAtRevision(arg));
		this.registerCommand('git-graph-plus.showFileHistory', (arg) => this.showFileHistory(arg));

		this.registerDisposable(
			onDidChangeGitExecutable((gitExecutable) => {
				this.gitExecutable = gitExecutable;
			})
		);

		// Register Extension Contexts
		try {
			this.registerContext('git-graph-plus:codiconsSupported', doesVersionMeetRequirement(vscode.version, VsCodeVersionRequirement.Codicons));
		} catch (_) {
			this.logger.logError('Unable to set Visual Studio Code Context "git-graph-plus:codiconsSupported"');
		}
	}

	/**
	 * Register a Git Graph command with Visual Studio Code.
	 * @param command A unique identifier for the command.
	 * @param callback A command handler function.
	 */
	private registerCommand(command: string, callback: (...args: any[]) => any) {
		this.registerDisposable(
			vscode.commands.registerCommand(command, (...args: any[]) => {
				this.logger.log('Command Invoked: ' + command);
				callback(...args);
			})
		);
	}

	/**
	 * Register a context with Visual Studio Code.
	 * @param key The Context Key.
	 * @param value The Context Value.
	 */
	private registerContext(key: string, value: any) {
		return vscode.commands.executeCommand('setContext', key, value).then(
			() => this.logger.log('Successfully set Visual Studio Code Context "' + key + '" to "' + JSON.stringify(value) + '"'),
			() => this.logger.logError('Failed to set Visual Studio Code Context "' + key + '" to "' + JSON.stringify(value) + '"')
		);
	}


	/* Commands */

	/**
	 * The method run when the `git-graph-plus.view` command is invoked.
	 * @param arg An optional argument passed to the command (when invoked from the Visual Studio Code Git Extension).
	 */
	private async view(arg: any) {
		let loadRepo: string | null = null;

		if (typeof arg === 'object' && arg.rootUri) {
			// If command is run from the Visual Studio Code Source Control View, load the specific repo
			const repoPath = getPathFromUri(arg.rootUri);
			loadRepo = await this.repoManager.getKnownRepo(repoPath);
			if (loadRepo === null) {
				// The repo is not currently known, add it
				loadRepo = (await this.repoManager.registerRepo(await resolveToSymbolicPath(repoPath), true)).root;
			}
		} else if (getConfig().openToTheRepoOfTheActiveTextEditorDocument && vscode.window.activeTextEditor) {
			// If the config setting is enabled, load the repo containing the active text editor document
			loadRepo = this.repoManager.getRepoContainingFile(getPathFromUri(vscode.window.activeTextEditor.document.uri));
		}

		// Fallback: if no known repos are loaded, attempt to auto-register one from the active editor or workspace roots.
		if (loadRepo === null && this.repoManager.getNumRepos() === 0) {
			const candidatePaths: string[] = [];

			if (vscode.window.activeTextEditor) {
				candidatePaths.push(getPathFromUri(vscode.window.activeTextEditor.document.uri));
			}

			const workspaceFolders = vscode.workspace.workspaceFolders;
			if (workspaceFolders) {
				for (let i = 0; i < workspaceFolders.length; i++) {
					candidatePaths.push(getPathFromUri(workspaceFolders[i].uri));
				}
			}

			for (let i = 0; i < candidatePaths.length && loadRepo === null; i++) {
				const path = candidatePaths[i];
				if (!isPathInWorkspace(path)) continue;
				loadRepo = (await this.repoManager.registerRepo(await resolveToSymbolicPath(path), true)).root;
			}
		}

		GitGraphView.createOrShow(this.context.extensionPath, this.dataSource, this.extensionState, this.avatarManager, this.repoManager, this.logger, loadRepo !== null ? { repo: loadRepo } : null);
	}

	/**
	 * The method run when the `git-graph-plus.addGitRepository` command is invoked.
	 */
	private addGitRepository() {
		if (this.gitExecutable === null) {
			showErrorMessage(UNABLE_TO_FIND_GIT_MSG);
			return;
		}

		vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, canSelectMany: false }).then(uris => {
			if (uris && uris.length > 0) {
				let path = getPathFromUri(uris[0]);
				if (isPathInWorkspace(path)) {
					this.repoManager.registerRepo(path, false).then(status => {
						if (status.error === null) {
							showInformationMessage('The repository "' + status.root! + '" was added to Git Graph.');
						} else {
							showErrorMessage(status.error + ' Therefore it could not be added to Git Graph.');
						}
					});
				} else {
					showErrorMessage('The folder "' + path + '" is not within the opened Visual Studio Code workspace, and therefore could not be added to Git Graph.');
				}
			}
		}, () => { });
	}

	/**
	 * The method run when the `git-graph-plus.removeGitRepository` command is invoked.
	 */
	private removeGitRepository() {
		if (this.gitExecutable === null) {
			showErrorMessage(UNABLE_TO_FIND_GIT_MSG);
			return;
		}

		const repos = this.repoManager.getRepos();
		const items: vscode.QuickPickItem[] = getSortedRepositoryPaths(repos, getConfig().repoDropdownOrder).map((path) => ({
			label: repos[path].name || getRepoName(path),
			description: path
		}));

		vscode.window.showQuickPick(items, {
			placeHolder: 'Select a repository to remove from Git Graph:',
			canPickMany: false
		}).then((item) => {
			if (item && item.description !== undefined) {
				if (this.repoManager.ignoreRepo(item.description)) {
					showInformationMessage('The repository "' + item.label + '" was removed from Git Graph.');
				} else {
					showErrorMessage('The repository "' + item.label + '" is not known to Git Graph.');
				}
			}
		}, () => { });
	}

	/**
	 * The method run when the `git-graph-plus.clearAvatarCache` command is invoked.
	 */
	private clearAvatarCache() {
		this.avatarManager.clearCache().then((errorInfo) => {
			if (errorInfo === null) {
				showInformationMessage('The Avatar Cache was successfully cleared.');
			} else {
				showErrorMessage(errorInfo);
			}
		}, () => {
			showErrorMessage('An unexpected error occurred while running the command "Clear Avatar Cache".');
		});
	}

	/**
	 * The method run when the `git-graph-plus.fetch` command is invoked.
	 */
	private fetch() {
		const repos = this.repoManager.getRepos();
		const repoPaths = getSortedRepositoryPaths(repos, getConfig().repoDropdownOrder);

		if (repoPaths.length > 1) {
			const items: vscode.QuickPickItem[] = repoPaths.map((path) => ({
				label: repos[path].name || getRepoName(path),
				description: path
			}));

			const lastActiveRepo = this.extensionState.getLastActiveRepo();
			if (lastActiveRepo !== null) {
				let lastActiveRepoIndex = items.findIndex((item) => item.description === lastActiveRepo);
				if (lastActiveRepoIndex > -1) {
					const item = items.splice(lastActiveRepoIndex, 1)[0];
					items.unshift(item);
				}
			}

			vscode.window.showQuickPick(items, {
				placeHolder: 'Select the repository you want to open in Git Graph, and fetch from remote(s):',
				canPickMany: false
			}).then((item) => {
				if (item && item.description) {
					GitGraphView.createOrShow(this.context.extensionPath, this.dataSource, this.extensionState, this.avatarManager, this.repoManager, this.logger, {
						repo: item.description,
						runCommandOnLoad: 'fetch'
					});
				}
			}, () => {
				showErrorMessage('An unexpected error occurred while running the command "Fetch from Remote(s)".');
			});
		} else if (repoPaths.length === 1) {
			GitGraphView.createOrShow(this.context.extensionPath, this.dataSource, this.extensionState, this.avatarManager, this.repoManager, this.logger, {
				repo: repoPaths[0],
				runCommandOnLoad: 'fetch'
			});
		} else {
			GitGraphView.createOrShow(this.context.extensionPath, this.dataSource, this.extensionState, this.avatarManager, this.repoManager, this.logger, null);
		}
	}

	/**
	 * The method run when the `git-graph-plus.endAllWorkspaceCodeReviews` command is invoked.
	 */
	private endAllWorkspaceCodeReviews() {
		this.extensionState.endAllWorkspaceCodeReviews();
		showInformationMessage('Ended All Code Reviews in Workspace');
	}

	/**
	 * The method run when the `git-graph-plus.endSpecificWorkspaceCodeReview` command is invoked.
	 */
	private endSpecificWorkspaceCodeReview() {
		const codeReviews = this.extensionState.getCodeReviews();
		if (Object.keys(codeReviews).length === 0) {
			showErrorMessage('There are no Code Reviews in progress within the current workspace.');
			return;
		}

		vscode.window.showQuickPick(this.getCodeReviewQuickPickItems(codeReviews), {
			placeHolder: 'Select the Code Review you want to end:',
			canPickMany: false
		}).then((item) => {
			if (item) {
				this.extensionState.endCodeReview(item.codeReviewRepo, item.codeReviewId).then((errorInfo) => {
					if (errorInfo === null) {
						showInformationMessage('Successfully ended Code Review "' + item.label + '".');
					} else {
						showErrorMessage(errorInfo);
					}
				}, () => { });
			}
		}, () => {
			showErrorMessage('An unexpected error occurred while running the command "End a specific Code Review in Workspace...".');
		});
	}

	/**
	 * The method run when the `git-graph-plus.resumeWorkspaceCodeReview` command is invoked.
	 */
	private resumeWorkspaceCodeReview() {
		const codeReviews = this.extensionState.getCodeReviews();
		if (Object.keys(codeReviews).length === 0) {
			showErrorMessage('There are no Code Reviews in progress within the current workspace.');
			return;
		}

		vscode.window.showQuickPick(this.getCodeReviewQuickPickItems(codeReviews), {
			placeHolder: 'Select the Code Review you want to resume:',
			canPickMany: false
		}).then((item) => {
			if (item) {
				const commitHashes = item.codeReviewId.split('-');
				GitGraphView.createOrShow(this.context.extensionPath, this.dataSource, this.extensionState, this.avatarManager, this.repoManager, this.logger, {
					repo: item.codeReviewRepo,
					commitDetails: {
						commitHash: commitHashes[commitHashes.length > 1 ? 1 : 0],
						compareWithHash: commitHashes.length > 1 ? commitHashes[0] : null
					}
				});
			}
		}, () => {
			showErrorMessage('An unexpected error occurred while running the command "Resume a specific Code Review in Workspace...".');
		});
	}

	/**
	 * The method run when the `git-graph-plus.version` command is invoked.
	 */
	private async version() {
		try {
			const gitGraphVersion = await getExtensionVersion(this.context);
			const information = 'Git Graph: ' + gitGraphVersion + '\nVisual Studio Code: ' + vscode.version + '\nOS: ' + os.type() + ' ' + os.arch() + ' ' + os.release() + '\nGit: ' + (this.gitExecutable !== null ? this.gitExecutable.version : '(none)');
			vscode.window.showInformationMessage(information, { modal: true }, 'Copy').then((selectedItem) => {
				if (selectedItem === 'Copy') {
					copyToClipboard(information).then((result) => {
						if (result !== null) {
							showErrorMessage(result);
						}
					});
				}
			}, () => { });
		} catch (_) {
			showErrorMessage('An unexpected error occurred while retrieving version information.');
		}
	}

	/**
	 * Opens a file in Visual Studio Code, based on a Git Graph URI (from the Diff View).
	 * The method run when the `git-graph-plus.openFile` command is invoked.
	 * @param arg The Git Graph URI.
	 */
	private openFile(arg?: vscode.Uri) {
		const uri = arg || vscode.window.activeTextEditor?.document.uri;
		if (typeof uri === 'object' && uri && uri.scheme === DiffDocProvider.scheme) {
			// A Git Graph URI has been provided
			const request = decodeDiffDocUri(uri);
			return openFile(request.repo, request.filePath, request.commit, this.dataSource, vscode.ViewColumn.Active).then((errorInfo) => {
				if (errorInfo !== null) {
					return showErrorMessage('Unable to Open File: ' + errorInfo);
				}
			});
		} else {
			return showErrorMessage('Unable to Open File: The command was not called with the required arguments.');
		}
	}

	/**
	 * Opens the changes of a file against its previous revision: HEAD ↔ working file when the file has changes against HEAD,
	 * otherwise the change made by the last commit that touched the file.
	 * The method run when the `git-graph-plus.openChangesWithPrevious` command is invoked.
	 * @param arg The URI of the file (from a context menu), otherwise the active text editor's file is used.
	 */
	private openChangesWithPrevious(arg?: vscode.Uri) {
		return this.runFileCommand(arg, 'Open Changes with Previous Revision', async (file) => {
			const history = await this.getFileHistory(file, 1);
			if (await this.dataSource.hasChangesAgainstHead(file.repo, file.filePath)) {
				return viewDiff(file.repo, 'HEAD', UNCOMMITTED, file.filePath, file.filePath, GitFileStatus.Modified);
			}
			return viewChangeInCommit(file.repo, history[0]);
		});
	}

	/**
	 * Opens the changes of a file between a revision picked from its history and the working file.
	 * The method run when the `git-graph-plus.openChangesWithRevision` command is invoked.
	 * @param arg The URI of the file (from a context menu), otherwise the active text editor's file is used.
	 */
	private openChangesWithRevision(arg?: vscode.Uri) {
		return this.runFileCommand(arg, 'Open Changes with Revision', async (file) => {
			const entry = await this.pickFileRevision(file, 'Select the revision to compare with the working file:');
			if (entry === null) return null;
			return viewRevisionWithWorkingFile(file, entry);
		});
	}

	/**
	 * Opens the changes of a file between a picked branch or tag and the working file.
	 * The method run when the `git-graph-plus.openChangesWithRef` command is invoked.
	 * @param arg The URI of the file (from a context menu), otherwise the active text editor's file is used.
	 */
	private openChangesWithRef(arg?: vscode.Uri) {
		return this.runFileCommand(arg, 'Open Changes with Branch or Tag', async (file) => {
			const refs = await this.dataSource.getRefNames(file.repo);
			if (refs.length === 0) return 'The repository has no branches or tags.';

			const item = await vscode.window.showQuickPick(refs.map((ref) => ({ label: ref.name, description: REF_KIND_LABELS[ref.kind] })), {
				placeHolder: 'Select the branch or tag to compare with the working file:',
				canPickMany: false,
				matchOnDescription: true
			});
			if (!item) return null;
			return viewDiffWithRef(file.repo, item.label, file.filePath);
		});
	}

	/**
	 * Opens a file (readonly) at a revision picked from its history.
	 * The method run when the `git-graph-plus.openFileAtRevision` command is invoked.
	 * @param arg The URI of the file (from a context menu), otherwise the active text editor's file is used.
	 */
	private openFileAtRevision(arg?: vscode.Uri) {
		return this.runFileCommand(arg, 'Open File at Revision', async (file) => {
			const entry = await this.pickFileRevision(file, 'Select the revision of the file to open:');
			if (entry === null) return null;
			return viewFileAtRevision(file.repo, entry.hash, entry.newFilePath);
		});
	}

	/**
	 * Shows the commits that changed a file, then the actions available for the picked commit.
	 * The method run when the `git-graph-plus.showFileHistory` command is invoked.
	 * @param arg The URI of the file (from a context menu), otherwise the active text editor's file is used.
	 */
	private showFileHistory(arg?: vscode.Uri) {
		return this.runFileCommand(arg, 'Show File History', async (file) => {
			const entry = await this.pickFileRevision(file, 'Select a commit that changed ' + file.filePath + ':');
			if (entry === null) return null;

			const actions: FileHistoryActionQuickPickItem[] = [
				{ label: 'Open Changes', run: () => viewChangeInCommit(file.repo, entry) },
				{ label: 'Open Changes with Working File', run: () => viewRevisionWithWorkingFile(file, entry) },
				{ label: 'Open File at Revision', run: () => viewFileAtRevision(file.repo, entry.hash, entry.newFilePath) },
				{ label: 'View Commit in Git Graph', run: () => this.viewCommitInGitGraph(file.repo, entry.hash) }
			];
			const action = await vscode.window.showQuickPick(actions, {
				placeHolder: abbrevCommit(entry.hash) + ': ' + entry.subject,
				canPickMany: false
			});
			if (!action) return null;
			return action.run();
		});
	}


	/* Helper Methods */

	/**
	 * Run a command on a repository file, showing an error message when the file can't be resolved or the action fails.
	 * @param arg The URI of the file (from a context menu), otherwise the active text editor's file is used.
	 * @param name The name of the command, used in error messages.
	 * @param action The action to run on the file. It resolves to the ErrorInfo of the action, and may reject with an error message or an Error.
	 */
	private async runFileCommand(arg: vscode.Uri | undefined, name: string, action: (file: RepoFile) => Promise<ErrorInfo>) {
		const file = this.resolveFile(arg);
		if (file === null) {
			return showErrorMessage('Unable to ' + name + ': The command needs a file in a repository known to Git Graph.');
		}

		let errorInfo: ErrorInfo;
		try {
			errorInfo = await action(file);
		} catch (error) {
			errorInfo = error instanceof Error ? error.message : String(error);
		}
		if (errorInfo !== null) {
			return showErrorMessage('Unable to ' + name + ': ' + errorInfo);
		}
	}

	/**
	 * Resolve the repository and the repository-relative path of a file.
	 * @param arg The URI of the file (from a context menu), otherwise the active text editor's file is used.
	 * @returns The repository file, or NULL when there is no file on disk or it isn't in a repository known to Git Graph.
	 */
	private resolveFile(arg: vscode.Uri | undefined): RepoFile | null {
		const uri = arg || vscode.window.activeTextEditor?.document.uri;
		if (!uri || uri.scheme !== 'file') return null;

		const absolutePath = getPathFromUri(uri);
		const repo = this.repoManager.getRepoContainingFile(absolutePath);
		if (repo === null) return null;

		return { repo: repo, filePath: absolutePath.substring(pathWithTrailingSlash(repo).length) };
	}

	/**
	 * Get the history of a file, rejecting when it has none.
	 * @param file The repository file.
	 * @param maxCommits The maximum number of commits to return.
	 * @returns The history entries of the file, newest first.
	 */
	private async getFileHistory(file: RepoFile, maxCommits: number) {
		const history = await this.dataSource.getFileHistory(file.repo, file.filePath, maxCommits);
		if (history.length === 0) {
			throw new Error('The file ' + file.filePath + ' has no committed history.');
		}
		return history;
	}

	/**
	 * Let the user pick a commit from the history of a file.
	 * @param file The repository file.
	 * @param placeHolder The placeholder of the Quick Pick.
	 * @returns The picked history entry, or NULL when the Quick Pick was dismissed.
	 */
	private async pickFileRevision(file: RepoFile, placeHolder: string) {
		const history = await this.getFileHistory(file, getConfig().initialLoadCommits);
		const item = await vscode.window.showQuickPick(history.map((entry) => ({
			label: entry.subject,
			description: entry.author + ', ' + getRelativeTimeDiff(entry.date),
			detail: abbrevCommit(entry.hash),
			entry: entry
		})), {
			placeHolder: placeHolder,
			canPickMany: false,
			matchOnDescription: true,
			matchOnDetail: true
		});
		return item ? item.entry : null;
	}

	/**
	 * Open the Git Graph View with the details of a commit open.
	 * @param repo The repository of the commit.
	 * @param commitHash The hash of the commit.
	 * @returns NULL, as opening the view can't fail.
	 */
	private viewCommitInGitGraph(repo: string, commitHash: string): Promise<ErrorInfo> {
		GitGraphView.createOrShow(this.context.extensionPath, this.dataSource, this.extensionState, this.avatarManager, this.repoManager, this.logger, {
			repo: repo,
			commitDetails: { commitHash: commitHash, compareWithHash: null }
		});
		return Promise.resolve(null);
	}

	/**
	 * Transform a set of Code Reviews into a list of Quick Pick items for use with `vscode.window.showQuickPick`.
	 * @param codeReviews A set of Code Reviews.
	 * @returns A list of Quick Pick items.
	 */
	private getCodeReviewQuickPickItems(codeReviews: CodeReviews): Promise<CodeReviewQuickPickItem[]> {
		const repos = this.repoManager.getRepos();
		const enrichedCodeReviews: { repo: string, id: string, review: CodeReviewData, fromCommitHash: string, toCommitHash: string }[] = [];
		const fetchCommits: { repo: string, commitHash: string }[] = [];

		Object.keys(codeReviews).forEach((repo) => {
			if (typeof repos[repo] === 'undefined') return;
			Object.keys(codeReviews[repo]).forEach((id) => {
				const commitHashes = id.split('-');
				commitHashes.forEach((commitHash) => fetchCommits.push({ repo: repo, commitHash: commitHash }));
				enrichedCodeReviews.push({
					repo: repo, id: id, review: codeReviews[repo][id],
					fromCommitHash: commitHashes[0], toCommitHash: commitHashes[commitHashes.length > 1 ? 1 : 0]
				});
			});
		});

		return Promise.all(fetchCommits.map((fetch) => this.dataSource.getCommitSubject(fetch.repo, fetch.commitHash))).then(
			(subjects) => {
				const commitSubjects: { [repo: string]: { [commitHash: string]: string } } = {};
				subjects.forEach((subject, i) => {
					if (typeof commitSubjects[fetchCommits[i].repo] === 'undefined') {
						commitSubjects[fetchCommits[i].repo] = {};
					}
					commitSubjects[fetchCommits[i].repo][fetchCommits[i].commitHash] = subject !== null ? subject : '<Unknown Commit Subject>';
				});

				return enrichedCodeReviews.sort((a, b) => b.review.lastActive - a.review.lastActive).map((codeReview) => {
					const fromSubject = commitSubjects[codeReview.repo][codeReview.fromCommitHash];
					const toSubject = commitSubjects[codeReview.repo][codeReview.toCommitHash];
					const isComparison = codeReview.fromCommitHash !== codeReview.toCommitHash;
					return {
						codeReviewRepo: codeReview.repo,
						codeReviewId: codeReview.id,
						label: (repos[codeReview.repo].name || getRepoName(codeReview.repo)) + ': ' + abbrevCommit(codeReview.fromCommitHash) + (isComparison ? ' ↔ ' + abbrevCommit(codeReview.toCommitHash) : ''),
						description: getRelativeTimeDiff(Math.round(codeReview.review.lastActive / 1000)),
						detail: isComparison
							? abbrevText(fromSubject, 50) + ' ↔ ' + abbrevText(toSubject, 50)
							: fromSubject
					};
				});
			}
		);
	}
}

interface CodeReviewQuickPickItem extends vscode.QuickPickItem {
	codeReviewRepo: string;
	codeReviewId: string;
}

interface FileHistoryActionQuickPickItem extends vscode.QuickPickItem {
	run: () => Thenable<ErrorInfo>;
}

interface RepoFile {
	readonly repo: string;
	readonly filePath: string;
}

const REF_KIND_LABELS: { readonly [kind in GitRefName['kind']]: string } = {
	branch: 'Branch',
	remote: 'Remote Branch',
	tag: 'Tag'
};

/**
 * Open the Diff View of the change a commit made to a file (commit^ ↔ commit), following a rename made in that commit.
 * @param repo The repository the file is contained in.
 * @param entry The history entry of the commit.
 * @returns A promise resolving to the ErrorInfo of the executed command.
 */
function viewChangeInCommit(repo: string, entry: GitFileHistoryEntry) {
	return viewDiff(repo, entry.hash, entry.hash, entry.oldFilePath, entry.newFilePath, entry.status);
}

/**
 * Open the Diff View between a file at a commit and the working file, whose path may differ after a rename.
 * @param file The repository file in the working tree.
 * @param entry The history entry of the commit.
 * @returns A promise resolving to the ErrorInfo of the executed command.
 */
function viewRevisionWithWorkingFile(file: RepoFile, entry: GitFileHistoryEntry) {
	const status = entry.newFilePath === file.filePath ? GitFileStatus.Modified : GitFileStatus.Renamed;
	return viewDiff(file.repo, entry.hash, UNCOMMITTED, entry.newFilePath, file.filePath, status);
}
