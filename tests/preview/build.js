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
const SCENES = ['graph', 'labels', 'details', 'merge', 'uncommitted', 'comparison', 'review', 'list', 'docked', 'rebase', 'menu', 'dialog', 'error', 'dropdown', 'find', 'settings', 'tooltip'];

['out.min.css', 'out.min.js'].forEach((file) => {
	if (!fs.existsSync(path.join(ROOT, 'media', file))) {
		throw new Error('media/' + file + ' does not exist. Run `npm run compile` first.');
	}
});

// Load the compiled back-end utilities (they depend on the `vscode` module, which is only available inside VS Code)
function loadUtils() {
	const Module = require('module'), load = Module._load;
	const vscode = new Proxy({}, { get: () => vscode });
	Module._load = (request, ...args) => request === 'vscode' ? vscode : load(request, ...args);
	try {
		return require(path.join(ROOT, 'out', 'utils.js'));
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
const { getContrastingTextColour } = loadUtils();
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

const index = `<!DOCTYPE html>
<html lang="en">
	<head><meta charset="UTF-8"><title>Git Graph Previews</title><style>body{font:14px sans-serif;margin:24px;} td,th{padding:4px 14px 4px 0;text-align:left;}</style></head>
	<body><table><tr>${THEMES.map((theme) => '<th>' + theme + '</th>').join('')}</tr>
	${SCENES.map((scene) => '<tr>' + THEMES.map((theme) => '<td><a href="preview.html?theme=' + theme + '&amp;scene=' + scene + '">' + scene + '</a></td>').join('') + '</tr>').join('\n\t')}
	</table></body>
</html>`;

if (!fs.existsSync(DIST)) fs.mkdirSync(DIST);
fs.writeFileSync(path.join(DIST, 'preview.html'), preview);
fs.writeFileSync(path.join(DIST, 'index.html'), index);
console.log('Open ' + path.join(DIST, 'index.html'));
