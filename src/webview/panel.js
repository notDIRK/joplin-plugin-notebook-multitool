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

	/** Rows are found by list and key: the same note can be in several lists. */
	const keyOf = (row) => row.key || row.id;
	const fkOf = (list, row) => `${list}|${keyOf(row)}`;

	// ---- Drawing -----------------------------------------------------------
	// Header and filter are built once, so typing in the filter keeps focus and
	// caret; everything below them is redrawn from each state.
	const header = el('div', 'nm-header');
	const titleNode = el('span', 'nm-title');
	const undoButton = el('button', 'nm-undo', '↶');
	undoButton.type = 'button';
	undoButton.disabled = true;
	undoButton.addEventListener('click', () => send({ type: 'undo' }));
	// Only in sidebar mode: a new notebook button, as in Joplin's sidebar.
	const newFolderButton = el('button', 'nm-undo nm-new-folder', '+');
	newFolderButton.type = 'button';
	newFolderButton.hidden = true;
	newFolderButton.addEventListener('click', () => send({ type: 'newFolder' }));
	const tools = el('span', 'nm-tools');
	tools.appendChild(newFolderButton);
	tools.appendChild(undoButton);
	header.appendChild(titleNode);
	header.appendChild(tools);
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
		else if (e.key === 'ArrowDown') { const first = root.querySelector('.nm-row'); if (first) focusRow(first.dataset.fk); e.preventDefault(); }
	});
	const body = el('div', 'nm-body');
	root.appendChild(header);
	root.appendChild(filterInput);
	root.appendChild(body);

	/** notDIRK colours: set on the document so the context menu gets them too. */
	let appliedVars = [];
	function applyVars(vars) {
		const style = document.documentElement.style;
		for (const name of appliedVars) style.removeProperty(name);
		appliedVars = [];
		if (!vars) return;
		for (const [name, value] of Object.entries(vars)) {
			if (!/^--joplin-[a-z0-9-]+$/.test(name)) continue;
			style.setProperty(name, String(value));
			appliedVars.push(name);
		}
	}

	function render(next) {
		pending = null;
		const active = document.activeElement;
		const hadFocus = !!(active && active.classList && active.classList.contains('nm-row') && root.contains(active));
		state = next;
		const t = state.t;
		applyVars(state.panelVars);
		titleNode.textContent = t.panelTitle;
		undoButton.title = t.undo;
		undoButton.setAttribute('aria-label', t.undo);
		undoButton.disabled = !state.canUndo;
		newFolderButton.hidden = !state.sidebarMode;
		newFolderButton.title = t.newNotebook;
		newFolderButton.setAttribute('aria-label', t.newNotebook);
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

		body.appendChild(extraSection('all', 'allRows', t.allNotes, t.noNotes));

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
		tree.dataset.list = 'rows';
		const all = new Set();
		for (const list of ['rows', 'allRows', 'tagRows', 'searchRows']) for (const r of state[list] || []) all.add(fkOf(list, r));
		if (!all.has(focusedId)) {
			const first = state.rows.find(r => r.selected) || state.rows[0];
			focusedId = first ? fkOf('rows', first) : '';
		}
		state.rows.forEach((row, index) => tree.appendChild(treeItem(row, index, 'rows')));
		body.appendChild(tree);
		if (state.sidebarMode) {
			const trash = el('button', 'nm-fav-button nm-trash');
			trash.type = 'button';
			trash.appendChild(el('span', 'nm-icon', '🗑'));
			trash.appendChild(el('span', 'nm-label', t.trash));
			trash.addEventListener('click', () => send({ type: 'openTrash' }));
			body.appendChild(trash);
		}
		body.appendChild(extraSection('searches', 'searchRows', t.virtualNotebooks, t.noSearches));
		if (state.showTags) body.appendChild(extraSection('tags', 'tagRows', t.tags, t.noTags));
		body.appendChild(el('div', 'nm-help', t.keyboardHelp));
		if (state.sidebarMode) {
			const bar = el('div', 'nm-syncbar');
			const sync = el('button', 'nm-sync', `⟳ ${t.synchronise}`);
			sync.type = 'button';
			sync.addEventListener('click', () => send({ type: 'sync' }));
			bar.appendChild(sync);
			body.appendChild(bar);
		}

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

	/** A collapsible section below the notebooks: tags or virtual notebooks. */
	function extraSection(name, list, label, emptyText) {
		const t = state.t;
		const section = el('div', 'nm-extra');
		const head = el('div', 'nm-extra-head');
		const toggle = el('button', 'nm-extra-toggle');
		toggle.type = 'button';
		const open = !!state.sections[name];
		toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
		toggle.appendChild(el('span', 'nm-twisty', open ? '▾' : '▸'));
		toggle.appendChild(el('span', 'nm-section-label', label));
		toggle.addEventListener('click', () => send({ type: 'toggleExtra', key: `section:${name}` }));
		head.appendChild(toggle);
		if (name === 'searches') {
			const add = el('button', 'nm-add', '+');
			add.type = 'button';
			add.title = t.addSearch;
			add.setAttribute('aria-label', t.addSearch);
			add.addEventListener('click', () => send({ type: 'addSearch' }));
			head.appendChild(add);
		}
		section.appendChild(head);
		if (!open) return section;
		const rows = state[list] || [];
		if (!rows.length) section.appendChild(el('div', 'nm-empty', state.filter ? t.noMatch : emptyText));
		const ul = el('ul', 'nm-tree');
		ul.setAttribute('role', 'tree');
		ul.setAttribute('aria-label', label);
		ul.dataset.list = list;
		rows.forEach((row, index) => ul.appendChild(treeItem(row, index, list)));
		section.appendChild(ul);
		if (name === 'all' && state.allMore) {
			const more = el('button', 'nm-more', t.showMore);
			more.type = 'button';
			more.addEventListener('click', () => send({ type: 'moreAll' }));
			section.appendChild(more);
		}
		return section;
	}

	/** Tag, group of tags or virtual notebook. */
	function extraItem(li, row, list) {
		const twisty = el('span', 'nm-twisty', row.hasChildren ? (row.expanded ? '▾' : '▸') : '');
		twisty.setAttribute('aria-hidden', 'true');
		twisty.addEventListener('click', (e) => { e.stopPropagation(); if (row.hasChildren) send({ type: 'toggleExtra', key: row.key }); });
		li.appendChild(twisty);
		const icon = el('span', 'nm-icon nm-extra-icon', row.kind === 'search' ? '🔍' : '#');
		icon.setAttribute('aria-hidden', 'true');
		li.appendChild(icon);
		li.appendChild(el('span', 'nm-label', row.title));
		if (row.kind === 'search') li.title = row.query || '';
		li.draggable = false;
		li.addEventListener('click', () => { focusedId = li.dataset.fk; activate(row); });
		li.addEventListener('focus', () => { focusedId = li.dataset.fk; });
		li.addEventListener('contextmenu', (e) => { e.preventDefault(); focusedId = li.dataset.fk; openExtraMenu(row, e.clientX, e.clientY); });
		return li;
	}

	/** Click or Enter on a tag or virtual notebook. */
	function activate(row) {
		if (row.kind === 'tag' && row.id) send({ type: 'openTag', id: row.id });
		else if (row.hasChildren) send({ type: 'toggleExtra', key: row.key });
	}

	function treeItem(row, index, list) {
		const li = el('li', 'nm-row');
		li.setAttribute('role', 'treeitem');
		li.setAttribute('aria-level', String(row.depth + 1));
		li.setAttribute('aria-selected', row.selected ? 'true' : 'false');
		if (row.hasChildren) li.setAttribute('aria-expanded', row.expanded ? 'true' : 'false');
		li.dataset.id = row.id;
		li.dataset.fk = fkOf(list, row);
		li.dataset.index = String(index);
		li.tabIndex = li.dataset.fk === focusedId ? 0 : -1;
		li.draggable = true;
		li.style.paddingLeft = `${4 + row.depth * 14}px`;
		if (row.selected) li.classList.add('nm-selected');
		if (row.match) li.classList.add('nm-match');
		if (row.color && state.colors[row.color]) li.style.setProperty('--nm-color', state.colors[row.color]);
		if (row.kind === 'note') return noteItem(li, row);
		if (row.kind === 'tag' || row.kind === 'search') return extraItem(li, row, list);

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

		li.addEventListener('click', () => { focusedId = li.dataset.fk; send({ type: 'open', id: row.id }); });
		li.addEventListener('focus', () => { focusedId = li.dataset.fk; });
		li.addEventListener('contextmenu', (e) => { e.preventDefault(); focusedId = li.dataset.fk; openMenu(row.id, e.clientX, e.clientY); });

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

	/** A note: opens on click; dragged onto a notebook it moves, onto another note it combines. */
	function noteItem(li, row) {
		li.classList.add('nm-note');
		// Subpages (0.4): a note with subpages opens and closes like a notebook.
		const twisty = el('span', 'nm-twisty', row.hasChildren ? (row.expanded ? '▾' : '▸') : '');
		twisty.setAttribute('aria-hidden', 'true');
		twisty.addEventListener('click', (e) => { e.stopPropagation(); if (row.hasChildren) send({ type: 'toggle', id: row.id }); });
		li.appendChild(twisty);
		const icon = el('span', 'nm-icon nm-note-icon', row.todo ? (row.done ? '☑' : '☐') : '📄');
		icon.setAttribute('aria-hidden', 'true');
		li.appendChild(icon);
		const label = el('span', 'nm-label', row.title || state.t.untitled);
		if (row.done) label.classList.add('nm-done');
		li.appendChild(label);
		// Subpages in tags, virtual notebooks and all notes: the notes above it (0.4).
		if (row.path) {
			li.appendChild(el('span', 'nm-path', row.path));
			li.title = `${row.path} › ${row.title || state.t.untitled}`;
		}
		li.addEventListener('click', () => { focusedId = li.dataset.fk; send({ type: 'openNote', id: row.id }); });
		li.addEventListener('focus', () => { focusedId = li.dataset.fk; });
		li.addEventListener('contextmenu', (e) => { e.preventDefault(); focusedId = li.dataset.fk; openExtraMenu(row, e.clientX, e.clientY); });
		li.addEventListener('dragover', (e) => {
			if (!dragId || dragKind !== 'note' || dragId === row.id) return;
			e.preventDefault();
			e.dataTransfer.dropEffect = 'copy';
			if (li.dataset.where !== 'combine') {
				clearDropMarks();
				li.dataset.where = 'combine';
				li.classList.add('nm-drop-combine');
				li.title = state.subpages ? `${state.t.insertAsSubpage} / ${state.t.combineTitle}` : state.t.combineTitle;
			}
		});
		li.addEventListener('dragleave', (e) => {
			if (!li.contains(e.relatedTarget)) { li.classList.remove('nm-drop-combine'); delete li.dataset.where; li.removeAttribute('title'); }
		});
		li.addEventListener('drop', (e) => {
			e.preventDefault();
			const id = dragId;
			const kind = dragKind;
			dragId = '';
			dragKind = '';
			clearDropMarks();
			if (!id || kind !== 'note' || id === row.id) return;
			// With subpages on, the user picks: subpage or combine (D-b63).
			if (state.subpages) {
				const t = state.t;
				showMenu([
					[t.insertAsSubpage, () => send({ type: 'subpage', childId: id, parentId: row.id })],
					[t.combineMenu, () => send({ type: 'combineNotes', sourceId: id, targetId: row.id })],
					[t.cancel, () => undefined],
				], e.clientX, e.clientY);
			} else send({ type: 'combineNotes', sourceId: id, targetId: row.id });
		});
		li.addEventListener('dragstart', (e) => {
			dragId = row.id;
			dragKind = 'note';
			// Move onto a notebook, copy (combine) onto a note: both must be allowed,
			// or the browser drops the drop silently.
			e.dataTransfer.effectAllowed = 'copyMove';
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
			node.classList.remove('nm-drop-before', 'nm-drop-after', 'nm-drop-inside', 'nm-drop-combine', 'nm-dragging');
			delete node.dataset.where;
		}
	}

	function focusRow(fk) {
		const node = fk && root.querySelector(`.nm-row[data-fk="${CSS.escape(fk)}"]`);
		if (!node) return;
		for (const other of root.querySelectorAll('.nm-row')) other.tabIndex = -1;
		node.tabIndex = 0;
		node.focus();
		focusedId = fk;
	}

	// ---- Keyboard ------------------------------------------------------------
	root.addEventListener('keydown', (e) => {
		if (menu || !state) return;
		const target = e.target.closest && e.target.closest('.nm-row');
		if (!target) return;
		const listNode = target.closest('[data-list]');
		const list = listNode ? listNode.dataset.list : 'rows';
		const rows = state[list] || [];
		const index = rows.findIndex(r => fkOf(list, r) === target.dataset.fk);
		if (index < 0) return;
		const row = rows[index];
		const go = (i) => { if (rows[i]) focusRow(fkOf(list, rows[i])); };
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
			else if (e.key === 'Tab' && list === 'rows' && state.subpages && !e.ctrlKey && !e.altKey) send({ type: e.shiftKey ? 'outdent' : 'indent', id: row.id });
			else if (e.key === 'ArrowDown') go(index + 1);
			else if (e.key === 'ArrowUp') go(index - 1);
			else if (e.key === 'ArrowRight') { if (row.hasChildren && !row.expanded) send({ type: 'toggle', id: row.id }); else if (row.expanded) go(index + 1); }
			else if (e.key === 'ArrowLeft') { if (row.expanded) send({ type: 'toggle', id: row.id }); else { const p = parentIndex(); if (p >= 0) go(p); } }
			else if (e.key === 'Home') go(0);
			else if (e.key === 'End') go(rows.length - 1);
			else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { const box = target.getBoundingClientRect(); openExtraMenu(row, box.left + 20, box.bottom); }
			else handled = false;
			if (handled) e.preventDefault();
			return;
		}
		if (row.kind === 'tag' || row.kind === 'search') {
			if (e.key === 'Enter' || e.key === ' ') activate(row);
			else if (e.key === 'ArrowDown') go(index + 1);
			else if (e.key === 'ArrowUp') go(index - 1);
			else if (e.key === 'ArrowRight') { if (row.hasChildren && !row.expanded) send({ type: 'toggleExtra', key: row.key }); else if (row.expanded) go(index + 1); }
			else if (e.key === 'ArrowLeft') { if (row.expanded) send({ type: 'toggleExtra', key: row.key }); else { const p = parentIndex(); if (p >= 0) go(p); } }
			else if (e.key === 'Home') go(0);
			else if (e.key === 'End') go(rows.length - 1);
			else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { const box = target.getBoundingClientRect(); openExtraMenu(row, box.left + 20, box.bottom); }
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
			go(index + 1);
		} else if (e.key === 'ArrowUp') {
			go(index - 1);
		} else if (e.key === 'Home') {
			go(0);
		} else if (e.key === 'End') {
			go(rows.length - 1);
		} else if (e.key === 'ArrowRight') {
			if (row.hasChildren && !row.expanded) send({ type: 'toggle', id: row.id });
			else if (row.expanded) go(index + 1);
		} else if (e.key === 'ArrowLeft') {
			if (row.expanded) send({ type: 'toggle', id: row.id });
			else { const p = parentIndex(); if (p >= 0) go(p); }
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

	/** Context menu of a tag, virtual notebook or note. */
	function openExtraMenu(row, x, y) {
		const t = state.t;
		const entries = [];
		if (row.kind === 'search') {
			entries.push([t.editSearch, () => send({ type: 'editSearch', id: row.id })]);
			entries.push([t.deleteSearch, () => send({ type: 'deleteSearch', id: row.id })]);
		} else if (row.kind === 'tag' && row.id) {
			entries.push([t.searchFromTag, () => send({ type: 'searchFromTag', id: row.id })]);
		} else if (row.kind === 'note') {
			if (state.subpages) {
				entries.push([t.newSubpage, () => send({ type: 'newSubpage', id: row.id })]);
				entries.push([t.subpageOf, () => send({ type: 'subpageOf', id: row.id })]);
				if (row.parentNoteId) entries.push([t.outdent, () => send({ type: 'outdent', id: row.id })]);
			}
			// The open note is the target: it comes first, this one below it.
			if (state.selectedNoteId && state.selectedNoteId !== row.id) entries.push([t.combineWithOpen, () => send({ type: 'combineNotes', sourceId: row.id, targetId: state.selectedNoteId })]);
		}
		showMenu(entries, x, y);
	}

	/** A small menu of [label, action] entries at x, y. */
	function showMenu(entries, x, y) {
		if (!entries.length) return;
		closeMenu();
		menu = el('div', 'nm-menu');
		menu.setAttribute('role', 'menu');
		const items = entries.map(([label, action]) => {
			const item = el('button', 'nm-menu-item');
			item.type = 'button';
			item.setAttribute('role', 'menuitem');
			item.appendChild(el('span', '', label));
			item.addEventListener('click', () => { closeMenu(true); action(); });
			menu.appendChild(item);
			return item;
		});
		document.body.appendChild(menu);
		const box = menu.getBoundingClientRect();
		menu.style.left = `${Math.max(0, Math.min(x, window.innerWidth - box.width - 4))}px`;
		menu.style.top = `${Math.max(0, Math.min(y, window.innerHeight - box.height - 4))}px`;
		let pos = 0;
		items[0].focus();
		menu.addEventListener('keydown', (e) => {
			if (e.key === 'Escape') { closeMenu(true); e.preventDefault(); }
			else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { pos = (pos + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; items[pos].focus(); e.preventDefault(); }
			else if (e.key === 'Tab') e.preventDefault();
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
