/*
 * Builds a static preview of the Git Graph View, so that its styles can be checked in a browser (without launching VS Code).
 * Usage: `npm run preview` (after `npm run compile`), then open tests/preview/dist/index.html in a Chromium-based browser.
 * The markup is read from src/gitGraphView.ts, and the styles & scripts are the compiled files in ./media. All of the data is made up.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DIST = path.join(__dirname, 'dist');
const THEMES = ['dark-2026', 'light-2026', 'dark', 'light', 'hc-dark', 'hc-light', 'minimal'];
const SCENES = ['graph', 'labels', 'details', 'merge', 'uncommitted', 'comparison', 'review', 'list', 'docked', 'rebase', 'menu', 'dialog', 'select', 'tag', 'confirm', 'running', 'error', 'dropdown', 'find', 'settings', 'tooltip'];
const REBASE_SCENES = ['actions', 'menu', 'error'];

['out.min.css', 'out.min.js'].forEach((file) => {
	if (!fs.existsSync(path.join(ROOT, 'media', file))) {
		throw new Error('media/' + file + ' does not exist. Run `npm run compile` first.');
	}
});

// Load a compiled back-end module (they depend on the `vscode` module, which is only available inside VS Code)
function loadBackEnd(file) {
	const Module = require('module'), load = Module._load;
	const vscode = new Proxy({}, { get: () => vscode });
	Module._load = (request, ...args) => request === 'vscode' ? vscode : load(request, ...args);
	try {
		return require(path.join(ROOT, 'out', file));
	} finally {
		Module._load = load;
	}
}

// Extract the markup of the view from the back-end
const source = fs.readFileSync(path.join(ROOT, 'src', 'gitGraphView.ts')).toString();
const start = source.indexOf('<div id="view" tabindex="-1">'), endMarker = '<div id="scrollShadow"></div>', end = source.indexOf(endMarker, start);
if (start === -1 || end === -1) throw new Error('Unable to find the markup of the view in src/gitGraphView.ts.');
const markup = source.substring(start, end + endMarker.length);
if (markup.includes('${')) throw new Error('The markup of the view in src/gitGraphView.ts now contains template expressions, which the preview does not support.');

const colours = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json')).toString()).contributes.configuration.properties['git-graph-plus.graph.colours'].default;
const colourVars = colours.map((colour, i) => '--git-graph-color' + i + ':' + colour + ';').join(' ');
const { getContrastingTextColour } = loadBackEnd('utils.js');
const colourParams = colours.map((colour, i) => '[data-color="' + i + '"]{--git-graph-color:var(--git-graph-color' + i + '); --git-graph-color-text:' + getContrastingTextColour(colour) + ';}').join(' ');

const preview = `<!DOCTYPE html>
<html lang="en">
	<head>
		<meta charset="UTF-8">
		<meta name="viewport" content="width=device-width, initial-scale=1.0">
		<style>body{background-color:transparent;color:var(--vscode-editor-foreground);font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);margin:0;padding:0 20px;} code{font-family:var(--vscode-editor-font-family);color:var(--vscode-textPreformat-foreground);background-color:var(--vscode-textPreformat-background);padding:1px 3px;border-radius:4px;}</style>
		<link rel="stylesheet" type="text/css" href="../../../media/out.min.css">
		<title>Git Graph Preview</title>
		<style>body{${colourVars}} ${colourParams} .findWidget.transition, #settingsWidget.transition{transition:none;}</style>
	</head>
	<body>
	${markup}
	<script>const COLOURS = ${JSON.stringify(colours)};</script>
	<script src="../themes.js"></script>
	<script src="../mock.js"></script>
	<script src="../../../media/out.min.js"></script>
	</body>
</html>`;

// The Interactive Rebase panel generates its own page. Its Content Security Policy is removed, so that the theme can be applied.
const rebaseEntries = [
	['a931ac80', 'feat: add rate limiting to the public API', '3 days ago'], ['fdca6c00', 'refactor: extract the token bucket into its own module', '2 days ago'], ['a6fbe800', 'fixup: typo in the token bucket', '2 days ago'],
	['502d6500', 'test: cover burst traffic with a long subject that does not fit in a narrow panel, so that it has to be truncated', '26 hours ago'], ['4df79f80', 'wip: try another header name', '5 hours ago'], ['f7291c00', 'docs: describe the limits', '12 minutes ago']
].map((entry) => ({ hash: entry[0].repeat(5), subject: entry[1], author: 'Ana Prado', relativeDate: entry[2] }));
const rebasePanel = loadBackEnd('interactiveRebase.js').InteractiveRebasePanel.prototype.getHtml.call({ obj: 'develop' }, { hash: '52632900'.repeat(5), subject: 'Merge branch \'feature/webhooks\' into develop', author: 'Rui Costa', relativeDate: '4 days ago' }, rebaseEntries, 'develop')
	.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
	.replace('<body>', '<body>\n<script src="../themes.js"></script>\n<script src="../rebaseMock.js"></script>')
	.replace('</body>', '<script>openScene();</script>\n</body>');

const index = `<!DOCTYPE html>
<html lang="en">
	<head><meta charset="UTF-8"><title>Git Graph Previews</title><style>body{font:14px sans-serif;margin:24px;} td,th{padding:4px 14px 4px 0;text-align:left;}</style></head>
	<body><table><tr>${THEMES.map((theme) => '<th>' + theme + '</th>').join('')}</tr>
	${SCENES.map((scene) => '<tr>' + THEMES.map((theme) => '<td><a href="preview.html?theme=' + theme + '&amp;scene=' + scene + '">' + scene + '</a></td>').join('') + '</tr>').join('\n\t')}
	${REBASE_SCENES.map((scene) => '<tr>' + THEMES.map((theme) => '<td><a href="rebase.html?theme=' + theme + '&amp;scene=' + scene + '">rebase panel: ' + scene + '</a></td>').join('') + '</tr>').join('\n\t')}
	</table></body>
</html>`;

if (!fs.existsSync(DIST)) fs.mkdirSync(DIST);
fs.writeFileSync(path.join(DIST, 'preview.html'), preview);
fs.writeFileSync(path.join(DIST, 'rebase.html'), rebasePanel);
fs.writeFileSync(path.join(DIST, 'index.html'), index);
console.log('Open ' + path.join(DIST, 'index.html'));
