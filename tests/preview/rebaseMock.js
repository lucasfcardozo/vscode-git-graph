/* Mocks the back-end of the Interactive Rebase panel, and opens the scene requested in the URL. */
const sentMessages = [];
function acquireVsCodeApi() {
	return { postMessage: (msg) => { sentMessages.push(msg); } };
}

function openScene() {
	const select = (i) => document.querySelectorAll('.entry')[i].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
	const press = (key) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: key, bubbles: true, cancelable: true }));
	['p', 'r', 'f', 's', 'd', 'e'].forEach((key, i) => { select(i); press(key); });
	select(3);
	if (SCENE === 'menu') document.querySelectorAll('.action-dd-btn')[1].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
	if (SCENE === 'error') window.postMessage({ command: 'error', message: 'error: could not apply a6fbe80... fixup: typo in the token bucket (this message is an example)' }, '*');
}
