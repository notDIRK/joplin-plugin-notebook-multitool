// Panel of Notebook Multitool: draws the tree the plugin sends and reports
// clicks, drops and keys back. All logic and every write live in the plugin.
// User text is only ever set via textContent.
(function () {
	const root = document.getElementById('nm-root');
	if (!root) return;

	let state = null;
	let focusedId = '';
	let dragId = '';
	/** 'folder' or 'note': what is being dragged. */
	let dragKind = '';
	let menu = null;
	/** A state that came in while dragging; drawn when the drag ends. */
	let pending = null;

	const el = (tag, cls, text) => {
		const node = document.createElement(tag);
		if (cls) node.className = cls;
		if (text !== undefined) node.textContent = text;
		return node;
	};

	const send = async (message) => {
		try {
			const next = await webviewApi.postMessage(message);
			if (next) render(next);
		} catch (error) {
			console.warn('notebook-multitool:', error);
		}
	};

	const rowsById = () => new Map((state ? state.rows : []).map((r, i) => [r.id, { row: r, index: i }]));

	// ---- Drawing -----------------------------------------------------------
	// Header and filter are built once, so typing in the filter keeps focus and
	// caret; everything below them is redrawn from each state.
	const header = el('div', 'nm-header');
	const titleNode = el('span', 'nm-title');
	const undoButton = el('button', 'nm-undo', '↶');
	undoButton.type = 'button';
	undoButton.disabled = true;
	undoButton.addEventListener('click', () => send({ type: 'undo' }));
	header.appendChild(titleNode);
	header.appendChild(undoButton);
	const filterInput = el('input', 'nm-filter');
	filterInput.type = 'search';
	filterInput.autocomplete = 'off';
	filterInput.spellcheck = false;
	let filterTimer = 0;
	filterInput.addEventListener('input', () => {
		clearTimeout(filterTimer);
		filterTimer = setTimeout(() => send({ type: 'filter', text: filterInput.value }), 150);
	});
	filterInput.addEventListener('keydown', (e) => {
		if (e.key === 'Escape' && filterInput.value) { filterInput.value = ''; send({ type: 'filter', text: '' }); e.preventDefault(); }
		else if (e.key === 'ArrowDown') { const first = root.querySelector('.nm-row'); if (first) focusRow(first.dataset.id); e.preventDefault(); }
	});
	const body = el('div', 'nm-body');
	root.appendChild(header);
	root.appendChild(filterInput);
	root.appendChild(body);

	function render(next) {
		pending = null;
		const active = document.activeElement;
		const hadFocus = !!(active && active.classList && active.classList.contains('nm-row') && root.contains(active));
		state = next;
		const t = state.t;
		titleNode.textContent = t.panelTitle;
		undoButton.title = t.undo;
		undoButton.setAttribute('aria-label', t.undo);
		undoButton.disabled = !state.canUndo;
		filterInput.placeholder = t.filterPlaceholder;
		filterInput.setAttribute('aria-label', t.filterPlaceholder);
		if (document.activeElement !== filterInput && filterInput.value !== (state.filter || '')) filterInput.value = state.filter || '';
		body.textContent = '';

		const notice = el('div', 'nm-notice');
		notice.setAttribute('role', 'status');
		if (state.notice) {
			notice.textContent = state.notice;
			notice.classList.add('nm-visible');
			notice.addEventListener('click', () => notice.classList.remove('nm-visible'));
		}
		body.appendChild(notice);

		if (state.favorites.length) {
			const section = el('div', 'nm-favorites');
			section.appendChild(el('div', 'nm-section', t.favorites));
			const list = el('ul', 'nm-fav-list');
			list.setAttribute('aria-label', t.favorites);
			for (const fav of state.favorites) {
				const item = el('li', 'nm-fav');
				const button = el('button', 'nm-fav-button');
				button.type = 'button';
				button.appendChild(mark(fav.color, fav.icon));
				button.appendChild(el('span', 'nm-label', fav.title));
				if (fav.path) button.appendChild(el('span', 'nm-path', fav.path));
				button.title = fav.path ? `${fav.path} / ${fav.title}` : fav.title;
				button.addEventListener('click', () => send({ type: 'open', id: fav.id }));
				button.addEventListener('contextmenu', (e) => { e.preventDefault(); openMenu(fav.id, e.clientX, e.clientY); });
				item.appendChild(button);
				list.appendChild(item);
			}
			section.appendChild(list);
			body.appendChild(section);
		}

		const tree = el('ul', 'nm-tree');
		tree.setAttribute('role', 'tree');
		tree.setAttribute('aria-label', t.treeLabel);
		if (!state.rows.length) body.appendChild(el('div', 'nm-empty', state.filter ? t.noMatch : t.empty));
		const ids = new Set(state.rows.map(r => r.id));
		if (!ids.has(focusedId)) focusedId = (state.rows.find(r => r.selected) || state.rows[0] || {}).id || '';
		state.rows.forEach((row, index) => tree.appendChild(treeItem(row, index)));
		body.appendChild(tree);
		body.appendChild(el('div', 'nm-help', t.keyboardHelp));

		if (hadFocus) focusRow(focusedId);
	}

	function dot(color) {
		const d = el('span', 'nm-dot');
		if (color && state.colors[color]) d.style.background = state.colors[color];
		else d.classList.add('nm-dot-none');
		d.setAttribute('aria-hidden', 'true');
		return d;
	}

	/** The icon if one is set, otherwise the color dot. */
	function mark(color, icon) {
		if (!icon) return dot(color);
		const span = el('span', 'nm-icon', icon);
		span.setAttribute('aria-hidden', 'true');
		return span;
	}

	function treeItem(row, index) {
		const li = el('li', 'nm-row');
		li.setAttribute('role', 'treeitem');
		li.setAttribute('aria-level', String(row.depth + 1));
		li.setAttribute('aria-selected', row.selected ? 'true' : 'false');
		if (row.hasChildren) li.setAttribute('aria-expanded', row.expanded ? 'true' : 'false');
		li.dataset.id = row.id;
		li.dataset.index = String(index);
		li.tabIndex = row.id === focusedId ? 0 : -1;
		li.draggable = true;
		li.style.paddingLeft = `${4 + row.depth * 14}px`;
		if (row.selected) li.classList.add('nm-selected');
		if (row.match) li.classList.add('nm-match');
		if (row.color && state.colors[row.color]) li.style.setProperty('--nm-color', state.colors[row.color]);
		if (row.kind === 'note') return noteItem(li, row);

		const twisty = el('span', 'nm-twisty', row.hasChildren ? (row.expanded ? '▾' : '▸') : '');
		twisty.setAttribute('aria-hidden', 'true');
		twisty.addEventListener('click', (e) => { e.stopPropagation(); if (row.hasChildren) send({ type: 'toggle', id: row.id }); });
		li.appendChild(twisty);
		li.appendChild(mark(row.color, row.icon));
		li.appendChild(el('span', 'nm-label', row.title));
		if (row.favorite) {
			const star = el('span', 'nm-star', '★');
			star.setAttribute('aria-hidden', 'true');
			li.appendChild(star);
		}

		li.addEventListener('click', () => { focusedId = row.id; send({ type: 'open', id: row.id }); });
		li.addEventListener('focus', () => { focusedId = row.id; });
		li.addEventListener('contextmenu', (e) => { e.preventDefault(); focusedId = row.id; openMenu(row.id, e.clientX, e.clientY); });

		li.addEventListener('dragstart', (e) => {
			dragId = row.id;
			dragKind = 'folder';
			e.dataTransfer.effectAllowed = 'move';
			e.dataTransfer.setData('text/plain', row.id);
			li.classList.add('nm-dragging');
		});
		li.addEventListener('dragend', () => {
			dragId = '';
			clearDropMarks();
			if (pending) { const next = pending; pending = null; render(next); }
		});
		li.addEventListener('dragover', (e) => {
			if (!dragId || dragId === row.id) return;
			e.preventDefault();
			e.dataTransfer.dropEffect = 'move';
			const where = dragKind === 'note' ? 'inside' : zone(li, e.clientY);
			if (li.dataset.where !== where) {
				clearDropMarks();
				li.dataset.where = where;
				li.classList.add(`nm-drop-${where}`);
			}
		});
		li.addEventListener('dragleave', (e) => {
			if (!li.contains(e.relatedTarget)) { li.classList.remove('nm-drop-before', 'nm-drop-after', 'nm-drop-inside'); delete li.dataset.where; }
		});
		li.addEventListener('drop', (e) => {
			e.preventDefault();
			const id = dragId;
			const kind = dragKind;
			const where = zone(li, e.clientY);
			dragId = '';
			dragKind = '';
			clearDropMarks();
			if (id && kind === 'note') send({ type: 'moveNote', noteId: id, targetId: row.id });
			else if (id && id !== row.id) send({ type: 'drop', dragId: id, targetId: row.id, where });
		});
		return li;
	}

	/** A note: opens on click, can be dragged onto a notebook, is not a drop target. */
	function noteItem(li, row) {
		li.classList.add('nm-note');
		li.appendChild(el('span', 'nm-twisty', ''));
		const icon = el('span', 'nm-icon nm-note-icon', row.todo ? (row.done ? '☑' : '☐') : '📄');
		icon.setAttribute('aria-hidden', 'true');
		li.appendChild(icon);
		const label = el('span', 'nm-label', row.title || state.t.untitled);
		if (row.done) label.classList.add('nm-done');
		li.appendChild(label);
		li.addEventListener('click', () => { focusedId = row.id; send({ type: 'openNote', id: row.id }); });
		li.addEventListener('focus', () => { focusedId = row.id; });
		li.addEventListener('contextmenu', (e) => e.preventDefault());
		li.addEventListener('dragstart', (e) => {
			dragId = row.id;
			dragKind = 'note';
			e.dataTransfer.effectAllowed = 'move';
			e.dataTransfer.setData('text/plain', row.id);
			li.classList.add('nm-dragging');
		});
		li.addEventListener('dragend', () => {
			dragId = '';
			dragKind = '';
			clearDropMarks();
			if (pending) { const next = pending; pending = null; render(next); }
		});
		return li;
	}

	/** Upper quarter: before, lower quarter: after, middle: into the notebook. */
	function zone(li, clientY) {
		const box = li.getBoundingClientRect();
		const y = (clientY - box.top) / Math.max(box.height, 1);
		return y < 0.25 ? 'before' : y > 0.75 ? 'after' : 'inside';
	}

	function clearDropMarks() {
		for (const node of root.querySelectorAll('.nm-row')) {
			node.classList.remove('nm-drop-before', 'nm-drop-after', 'nm-drop-inside', 'nm-dragging');
			delete node.dataset.where;
		}
	}

	function focusRow(id) {
		const node = id && root.querySelector(`.nm-row[data-id="${CSS.escape(id)}"]`);
		if (!node) return;
		for (const other of root.querySelectorAll('.nm-row')) other.tabIndex = -1;
		node.tabIndex = 0;
		node.focus();
		focusedId = id;
	}

	// ---- Keyboard ------------------------------------------------------------
	root.addEventListener('keydown', (e) => {
		if (menu || !state) return;
		const target = e.target.closest && e.target.closest('.nm-row');
		if (!target) return;
		const map = rowsById();
		const current = map.get(target.dataset.id);
		if (!current) return;
		const { row, index } = current;
		const rows = state.rows;
		const parentIndex = () => { for (let i = index - 1; i >= 0; i--) if (rows[i].depth < row.depth) return i; return -1; };
		const sibling = (step) => {
			for (let i = index + step; i >= 0 && i < rows.length; i += step) {
				if (rows[i].depth < row.depth) return null;
				if (rows[i].depth === row.depth && rows[i].kind !== 'note') return rows[i];
			}
			return null;
		};
		let handled = true;
		if (row.kind === 'note') {
			if (e.key === 'Enter' || e.key === ' ') send({ type: 'openNote', id: row.id });
			else if (e.key === 'ArrowDown' && rows[index + 1]) focusRow(rows[index + 1].id);
			else if (e.key === 'ArrowUp' && rows[index - 1]) focusRow(rows[index - 1].id);
			else if (e.key === 'ArrowLeft') { const p = parentIndex(); if (p >= 0) focusRow(rows[p].id); }
			else if (e.key === 'Home') focusRow(rows[0].id);
			else if (e.key === 'End') focusRow(rows[rows.length - 1].id);
			else handled = false;
			if (handled) e.preventDefault();
			return;
		}
		if (e.altKey && e.key === 'ArrowUp') {
			const prev = sibling(-1);
			if (prev) send({ type: 'drop', dragId: row.id, targetId: prev.id, where: 'before' });
		} else if (e.altKey && e.key === 'ArrowDown') {
			const next = sibling(1);
			if (next) send({ type: 'drop', dragId: row.id, targetId: next.id, where: 'after' });
		} else if (e.key === 'ArrowDown') {
			if (rows[index + 1]) focusRow(rows[index + 1].id);
		} else if (e.key === 'ArrowUp') {
			if (rows[index - 1]) focusRow(rows[index - 1].id);
		} else if (e.key === 'Home') {
			focusRow(rows[0].id);
		} else if (e.key === 'End') {
			focusRow(rows[rows.length - 1].id);
		} else if (e.key === 'ArrowRight') {
			if (row.hasChildren && !row.expanded) send({ type: 'toggle', id: row.id });
			else if (row.expanded && rows[index + 1]) focusRow(rows[index + 1].id);
		} else if (e.key === 'ArrowLeft') {
			if (row.expanded) send({ type: 'toggle', id: row.id });
			else { const p = parentIndex(); if (p >= 0) focusRow(rows[p].id); }
		} else if (e.key === 'Enter' || e.key === ' ') {
			send({ type: 'open', id: row.id });
		} else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
			const box = target.getBoundingClientRect();
			openMenu(row.id, box.left + 20, box.bottom);
		} else {
			handled = false;
		}
		if (handled) e.preventDefault();
	});

	// ---- Context menu ----------------------------------------------------------
	function openMenu(id, x, y) {
		closeMenu();
		const t = state.t;
		const meta = state.rows.find(r => r.id === id) || state.favorites.find(f => f.id === id);
		if (!meta) return;
		const isFavorite = !!(state.rows.find(r => r.id === id) || {}).favorite || state.favorites.some(f => f.id === id);
		const ownColor = (state.rows.find(r => r.id === id) || {}).ownColor;

		menu = el('div', 'nm-menu');
		menu.setAttribute('role', 'menu');
		const items = [];
		const add = (label, action, extra) => {
			const item = el('button', 'nm-menu-item');
			item.type = 'button';
			item.setAttribute('role', 'menuitem');
			if (extra) item.prepend(extra);
			item.appendChild(el('span', '', label));
			item.addEventListener('click', () => { closeMenu(true); action(); });
			menu.appendChild(item);
			items.push(item);
			return item;
		};
		add(isFavorite ? t.removeFavorite : t.addFavorite, () => send({ type: 'favorite', id }));
		menu.appendChild(el('div', 'nm-menu-section', t.color));
		for (const name of Object.keys(state.colors)) {
			const item = add(t.colorNames[name] || name, () => send({ type: 'color', id, color: name }), dot(name));
			if (ownColor === name) item.setAttribute('aria-current', 'true');
		}
		add(t.noColor, () => send({ type: 'color', id, color: null }), dot(''));

		const row = state.rows.find(r => r.id === id) || state.favorites.find(f => f.id === id) || {};
		menu.appendChild(el('div', 'nm-menu-section', t.icon));
		const grid = el('div', 'nm-icon-grid');
		for (const icon of state.icons || []) {
			const item = el('button', 'nm-icon-item', icon);
			item.type = 'button';
			item.setAttribute('role', 'menuitem');
			item.setAttribute('aria-label', icon);
			if (row.icon === icon) item.setAttribute('aria-current', 'true');
			item.addEventListener('click', () => { closeMenu(true); send({ type: 'icon', id, icon }); });
			grid.appendChild(item);
			items.push(item);
		}
		menu.appendChild(grid);
		add(t.noIcon, () => send({ type: 'icon', id, icon: null }));

		document.body.appendChild(menu);
		const box = menu.getBoundingClientRect();
		menu.style.left = `${Math.max(0, Math.min(x, window.innerWidth - box.width - 4))}px`;
		menu.style.top = `${Math.max(0, Math.min(y, window.innerHeight - box.height - 4))}px`;
		let pos = 0;
		items[0].focus();
		menu.addEventListener('keydown', (e) => {
			if (e.key === 'Escape') { closeMenu(true); e.preventDefault(); return; }
			if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
				pos = (pos + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
				items[pos].focus();
				e.preventDefault();
			} else if (e.key === 'Tab') {
				e.preventDefault();
			}
		});
	}

	function closeMenu(refocus) {
		if (!menu) return;
		menu.remove();
		menu = null;
		if (refocus) focusRow(focusedId);
	}

	document.addEventListener('mousedown', (e) => { if (menu && !menu.contains(e.target)) closeMenu(false); });
	window.addEventListener('blur', () => closeMenu(false));

	// ---- Updates from the plugin (sync, changes in Joplin's sidebar) ------------
	webviewApi.onMessage((data) => {
		const message = data && data.message;
		if (!message || message.type !== 'state') return;
		if (dragId) pending = message.state;
		else render(message.state);
	});

	send({ type: 'ready' });
})();
