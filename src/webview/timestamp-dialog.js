// Live preview and example buttons of the template dialog. The plugin
// renders the preview (same code and values as the real stamp).
(function () {
	const input = document.getElementById('its-template');
	const preview = document.getElementById('its-preview');
	if (!input || !preview) return;

	let pending = 0;
	const update = async () => {
		const ticket = ++pending;
		try {
			const text = await webviewApi.postMessage({ type: 'preview', template: input.value });
			if (ticket === pending && typeof text === 'string') preview.textContent = text;
		} catch (error) {
			console.warn('notebook-multitool: preview failed', error);
		}
	};

	input.addEventListener('input', update);
	for (const button of document.querySelectorAll('.example')) {
		button.addEventListener('click', () => {
			input.value = button.getAttribute('data-template') || '';
			input.focus();
			update();
		});
	}
	input.focus();
	input.setSelectionRange(input.value.length, input.value.length);
})();
