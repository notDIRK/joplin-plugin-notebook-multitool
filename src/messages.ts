export interface Messages {
	sectionLabel: string;
	sectionDescription: string;
	panelTitle: string;
	togglePanel: string;
	undo: string;
	undoNothing: string;
	undoStale: string;
	removeData: string;
	removeDataConfirm: string;
	removeDataDone: (count: string) => string;
	featureTreeLabel: string;
	featureTreeDescription: string;
	featureTimestampLabel: string;
	featureTimestampDescription: string;
	featureStyleLabel: string;
	featureStyleDescription: string;
	styleAccentLabel: string;
	styleAccentDescription: string;
	toggleStyle: string;
	confirmMoveLabel: string;
	confirmMoveDescription: string;
	confirmMove: (notebook: string, target: string) => string;
	topLevel: string;
	noticeShared: string;
	noticeReadonly: string;
	noticeInvalid: string;
	noticeError: (detail: string) => string;
	favorites: string;
	addFavorite: string;
	removeFavorite: string;
	color: string;
	noColor: string;
	icon: string;
	showNotesLabel: string;
	untitled: string;
	showTagsLabel: string;
	showTagsDescription: string;
	sidebarModeLabel: string;
	sidebarModeDescription: string;
	toggleSidebarMode: string;
	sidebarMoveHint: string;
	trash: string;
	newNotebook: string;
	synchronise: string;
	allNotes: string;
	showMore: string;
	noNotes: string;
	tags: string;
	virtualNotebooks: string;
	addSearch: string;
	editSearch: string;
	deleteSearch: string;
	deleteSearchConfirm: (name: string) => string;
	searchFromTag: string;
	searchName: string;
	searchQuery: string;
	searchHelp: string;
	noSearches: string;
	noTags: string;
	noticeTooMany: string;
	combineTitle: string;
	combineIntro: (target: string, source: string) => string;
	combineNewTitle: string;
	combineTrash: string;
	combineButton: string;
	combineWithOpen: string;
	subpagesLabel: string;
	subpagesDescription: string;
	confirmMoveWithSubpages: (note: string, target: string, count: string) => string;
	newSubpage: string;
	outdent: string;
	insertAsSubpage: string;
	combineMenu: string;
	subpageOf: string;
	subpageOfTitle: (note: string) => string;
	topLevelNote: string;
	noticeHtmlNote: string;
	save: string;
	cancel: string;
	filterPlaceholder: string;
	noMatch: string;
	showNotesDescription: string;
	noIcon: string;
	colorNames: Record<string, string>;
	empty: string;
	treeLabel: string;
	keyboardHelp: string;
}

const en: Messages = {
	sectionLabel: 'Notebook Multitool',
	sectionDescription: 'Notebook tree with an order, favorites and colors that sync to all your devices.',
	panelTitle: 'Notebooks',
	togglePanel: 'Toggle Notebook Multitool panel',
	undo: 'Undo',
	undoNothing: 'Nothing to undo.',
	undoStale: 'Cannot undo: the notebook was changed in the meantime (for example by a sync).',
	removeData: 'Remove Notebook Multitool data from all notebooks…',
	removeDataConfirm: 'Remove the order, favorites, colors and icons of Notebook Multitool from all notebooks, and delete its virtual notebooks? This syncs to all devices. Notebooks and notes are not touched.',
	removeDataDone: count => `Removed ${count} entries.`,
	featureTreeLabel: 'Notebook tree',
	featureTreeDescription: 'Panel with your own notebook order, favorites and colors (desktop only). Takes effect after restarting Joplin.',
	featureTimestampLabel: 'Timestamp',
	featureTimestampDescription: 'Inserts a configurable stamp at the cursor: toolbar button, Ctrl+Alt+D, Edit menu. Works on desktop and mobile. Takes effect after restarting Joplin. Uninstall the plugin Insert Timestamp first, it does the same.',
	featureStyleLabel: 'notDIRK style',
	featureStyleDescription: 'Colours Joplin in the notDIRK style: near-black, cyan and magenta (desktop only). Follows Joplin\'s light or dark theme; for "follow the system" turn on Joplin\'s Appearance setting "Automatically switch theme to match system theme". Changes at once, no restart. Do not combine with other theme plugins.',
	styleAccentLabel: 'notDIRK style: accent from the notebook colour',
	styleAccentDescription: 'The note title line and headings take the colour of the note\'s notebook (set in the notebook tree).',
	toggleStyle: 'notDIRK style on/off',
	confirmMoveLabel: 'Ask before moving a notebook or a note into another notebook',
	confirmMoveDescription: 'Changing the order never asks. Every change can be undone.',
	confirmMove: (notebook, target) => (target ? `Move "${notebook}" into "${target}"?` : `Move "${notebook}" to the top level?`),
	topLevel: 'top level',
	noticeShared: 'Not moved: a notebook cannot be moved into or out of a shared notebook here. Use Joplin\'s sharing instead.',
	noticeReadonly: 'Not changed: this notebook has data from a newer version of Notebook Multitool. Please update the plugin.',
	noticeInvalid: 'Not moved: a notebook cannot be moved into itself or one of its sub-notebooks.',
	noticeError: detail => `Could not save the change: ${detail}`,
	favorites: 'Favorites',
	addFavorite: 'Add to favorites',
	removeFavorite: 'Remove from favorites',
	color: 'Color',
	noColor: 'No color',
	icon: 'Icon',
	showNotesLabel: 'Show notes in the tree',
	untitled: 'Untitled',
	showTagsLabel: 'Show tags in the panel',
	showTagsDescription: 'Tags as a tree below the notebooks: "project/alpha" goes below "project". Click a tag to list its notes in Joplin.',
	sidebarModeLabel: 'Use the panel instead of Joplin\'s sidebar',
	sidebarModeDescription: 'Hides Joplin\'s sidebar and shows the panel with trash, new notebook and sync. Move the panel to the left once in Joplin\'s layout mode (View → Change application layout); Joplin keeps it there.',
	toggleSidebarMode: 'Notebook Multitool instead of the sidebar',
	sidebarMoveHint: 'Joplin\'s sidebar is now hidden. Plugins cannot move their panel themselves, so please do it once:\n\nIn the layout mode that opens next, click the left arrow (←) on the "Notebook Multitool" panel again and again until the panel is the leftmost column. On the way it sometimes sits above or below a neighbour; just keep clicking. Then press Escape. Joplin keeps the layout.',
	trash: 'Trash',
	newNotebook: 'New notebook',
	synchronise: 'Synchronise',
	allNotes: 'All notes',
	showMore: 'Show more',
	noNotes: 'No notes',
	tags: 'Tags',
	virtualNotebooks: 'Virtual notebooks',
	addSearch: 'New virtual notebook',
	editSearch: 'Edit virtual notebook',
	deleteSearch: 'Delete virtual notebook',
	deleteSearchConfirm: name => `Delete the virtual notebook "${name}"? No note is deleted.`,
	searchFromTag: 'Virtual notebook from this tag…',
	searchName: 'Name',
	searchQuery: "Search (Joplin's search syntax)",
	searchHelp: 'Examples: tag:project tag:open (notes with both tags) · notebook:Work type:todo iscompleted:0 · updated:day-7. Shows up to 100 notes. Synced to all your devices.',
	noSearches: 'No virtual notebook yet.',
	noTags: 'No tags.',
	noticeTooMany: 'There are already 100 virtual notebooks.',
	combineTitle: 'Combine notes',
	combineIntro: (target, source) => `A new note in the notebook of "${target}" gets the text of "${target}" and below it the text of "${source}", each under its title. Tags are merged. Undo is in the panel.`,
	combineNewTitle: 'Title of the new note',
	combineTrash: 'Move both originals to the trash',
	combineButton: 'Combine',
	combineWithOpen: 'Combine with the open note…',
	subpagesLabel: 'Subpages: notes below notes',
	subpagesDescription: 'In the panel, a note can be put below another note (Tab, Shift+Tab, drag a note onto a note, or the menu of a note). Joplin\'s own note list stays flat. The hierarchy is stored with the notebook and syncs.',
	confirmMoveWithSubpages: (note, target, count) => `Move "${note}" and its ${count} subpage(s) into "${target}"?`,
	newSubpage: 'New subpage',
	outdent: 'Move up one level',
	insertAsSubpage: 'Insert as subpage',
	combineMenu: 'Combine…',
	subpageOf: 'Make subpage of…',
	subpageOfTitle: note => `Put "${note}" below:`,
	topLevelNote: '(top level of the notebook)',
	noticeHtmlNote: 'HTML notes cannot be combined.',
	save: 'Save',
	cancel: 'Cancel',
	filterPlaceholder: 'Filter notebooks…',
	noMatch: 'Nothing matches the filter.',
	showNotesDescription: 'An expanded notebook lists its notes below its sub-notebooks, sorted like Joplin\'s note list. Click a note to open it.',
	noIcon: 'No icon',
	colorNames: {
		red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', teal: 'Teal',
		blue: 'Blue', purple: 'Purple', pink: 'Pink', grey: 'Grey',
	},
	empty: 'No notebooks yet.',
	treeLabel: 'Notebooks',
	keyboardHelp: 'Arrow keys: move · Enter: open · Alt+Up/Down: reorder · Tab/Shift+Tab: subpage · Shift+F10: menu',
};

const de: Messages = {
	sectionLabel: 'Notebook Multitool',
	sectionDescription: 'Notizbuch-Baum mit Reihenfolge, Favoriten und Farben, die auf alle Geräte synchronisieren.',
	panelTitle: 'Notizbücher',
	togglePanel: 'Notebook-Multitool-Panel ein/aus',
	undo: 'Rückgängig',
	undoNothing: 'Nichts rückgängig zu machen.',
	undoStale: 'Rückgängig nicht möglich: Das Notizbuch wurde inzwischen geändert (zum Beispiel durch eine Synchronisation).',
	removeData: 'Notebook-Multitool-Daten aus allen Notizbüchern entfernen …',
	removeDataConfirm: 'Reihenfolge, Favoriten, Farben und Symbole von Notebook Multitool aus allen Notizbüchern entfernen und seine virtuellen Notizbücher löschen? Das synchronisiert auf alle Geräte. Notizbücher und Notizen bleiben unberührt.',
	removeDataDone: count => `${count} Einträge entfernt.`,
	featureTreeLabel: 'Notizbuch-Baum',
	featureTreeDescription: 'Panel mit eigener Notizbuch-Reihenfolge, Favoriten und Farben (nur Desktop). Wirkt nach einem Neustart von Joplin.',
	featureTimestampLabel: 'Zeitstempel',
	featureTimestampDescription: 'Fügt einen einstellbaren Stempel an der Cursorposition ein: Knopf in der Werkzeugleiste, Strg+Alt+D, Menü Bearbeiten. Läuft auf Desktop und Handy. Wirkt nach einem Neustart von Joplin. Vorher das Plugin Insert Timestamp deinstallieren, es macht dasselbe.',
	featureStyleLabel: 'notDIRK-Stil',
	featureStyleDescription: 'Färbt Joplin im notDIRK-Stil: fast Schwarz, Cyan und Magenta (nur Desktop). Folgt Joplins hellem oder dunklem Thema; für „dem System folgen“ in Joplin unter Erscheinungsbild „Automatisch das Erscheinungsbild ändern, damit es mit dem Systemthema übereinstimmt“ einschalten. Wirkt sofort, ohne Neustart. Nicht mit anderen Theme-Plugins kombinieren.',
	styleAccentLabel: 'notDIRK-Stil: Akzent aus der Notizbuchfarbe',
	styleAccentDescription: 'Titelzeile und Überschriften der Notiz bekommen die Farbe ihres Notizbuchs (im Notizbuch-Baum gesetzt).',
	toggleStyle: 'notDIRK-Stil ein/aus',
	confirmMoveLabel: 'Nachfragen, bevor ein Notizbuch oder eine Notiz in ein anderes Notizbuch verschoben wird',
	confirmMoveDescription: 'Beim Umsortieren wird nie gefragt. Jede Änderung lässt sich rückgängig machen.',
	confirmMove: (notebook, target) => (target ? `„${notebook}“ nach „${target}“ verschieben?` : `„${notebook}“ auf die oberste Ebene verschieben?`),
	topLevel: 'oberste Ebene',
	noticeShared: 'Nicht verschoben: Ein Notizbuch lässt sich hier nicht in ein geteiltes Notizbuch hinein oder heraus verschieben. Bitte Joplins Freigabe nutzen.',
	noticeReadonly: 'Nicht geändert: Dieses Notizbuch hat Daten einer neueren Version von Notebook Multitool. Bitte das Plugin aktualisieren.',
	noticeInvalid: 'Nicht verschoben: Ein Notizbuch kann nicht in sich selbst oder eines seiner Unternotizbücher.',
	noticeError: detail => `Änderung konnte nicht gespeichert werden: ${detail}`,
	favorites: 'Favoriten',
	addFavorite: 'Zu Favoriten hinzufügen',
	removeFavorite: 'Aus Favoriten entfernen',
	color: 'Farbe',
	noColor: 'Keine Farbe',
	icon: 'Symbol',
	showNotesLabel: 'Notizen im Baum zeigen',
	untitled: 'Ohne Titel',
	showTagsLabel: 'Schlagwörter im Panel zeigen',
	showTagsDescription: 'Schlagwörter als Baum unter den Notizbüchern: „projekt/alpha“ steht unter „projekt“. Ein Klick zeigt die Notizen in Joplins Notizliste.',
	sidebarModeLabel: 'Panel statt Joplins Seitenleiste verwenden',
	sidebarModeDescription: 'Blendet Joplins Seitenleiste aus und zeigt das Panel mit Papierkorb, neuem Notizbuch und Synchronisieren. Das Panel einmal im Layout-Modus von Joplin nach links verschieben (Ansicht → Anwendungslayout ändern); Joplin merkt es sich.',
	toggleSidebarMode: 'Notebook Multitool statt Seitenleiste',
	sidebarMoveHint: 'Joplins Seitenleiste ist jetzt ausgeblendet. Plugins können ihr Panel nicht selbst verschieben, deshalb bitte einmal von Hand:\n\nIm Layout-Modus, der sich gleich öffnet, beim Panel „Notebook Multitool“ so oft auf den Pfeil nach links (←) klicken, bis das Panel die Spalte ganz links ist. Unterwegs steht es manchmal über oder unter einer Nachbarspalte; einfach weiterklicken. Dann Escape drücken. Joplin merkt sich das Layout.',
	trash: 'Papierkorb',
	newNotebook: 'Neues Notizbuch',
	synchronise: 'Synchronisieren',
	allNotes: 'Alle Notizen',
	showMore: 'Mehr anzeigen',
	noNotes: 'Keine Notizen',
	tags: 'Schlagwörter',
	virtualNotebooks: 'Virtuelle Notizbücher',
	addSearch: 'Neues virtuelles Notizbuch',
	editSearch: 'Virtuelles Notizbuch bearbeiten',
	deleteSearch: 'Virtuelles Notizbuch löschen',
	deleteSearchConfirm: name => `Virtuelles Notizbuch „${name}“ löschen? Es wird keine Notiz gelöscht.`,
	searchFromTag: 'Virtuelles Notizbuch aus diesem Schlagwort…',
	searchName: 'Name',
	searchQuery: 'Suche (Joplins Suchsprache)',
	searchHelp: 'Beispiele: tag:projekt tag:offen (Notizen mit beiden Schlagwörtern) · notebook:Arbeit type:todo iscompleted:0 · updated:day-7. Zeigt bis zu 100 Notizen. Wird auf alle Geräte synchronisiert.',
	noSearches: 'Noch kein virtuelles Notizbuch.',
	noTags: 'Keine Schlagwörter.',
	noticeTooMany: 'Es gibt schon 100 virtuelle Notizbücher.',
	combineTitle: 'Notizen kombinieren',
	combineIntro: (target, source) => `Eine neue Notiz im Notizbuch von „${target}“ bekommt den Text von „${target}“ und darunter den von „${source}“, jeweils unter dem Titel. Die Schlagwörter werden zusammengeführt. Rückgängig geht im Panel.`,
	combineNewTitle: 'Titel der neuen Notiz',
	combineTrash: 'Beide Originale in den Papierkorb legen',
	combineButton: 'Kombinieren',
	combineWithOpen: 'Mit der geöffneten Notiz kombinieren …',
	subpagesLabel: 'Unterseiten: Notizen unter Notizen',
	subpagesDescription: 'Im Panel lässt sich eine Notiz unter eine andere hängen (Tab, Umschalt+Tab, Notiz auf Notiz ziehen oder das Menü einer Notiz). Joplins eigene Notizliste bleibt flach. Die Gliederung wird am Notizbuch gespeichert und synchronisiert.',
	confirmMoveWithSubpages: (note, target, count) => `„${note}“ samt ${count} Unterseite(n) nach „${target}“ verschieben?`,
	newSubpage: 'Neue Unterseite',
	outdent: 'Eine Ebene höher',
	insertAsSubpage: 'Als Unterseite einfügen',
	combineMenu: 'Kombinieren …',
	subpageOf: 'Unterseite von …',
	subpageOfTitle: note => `„${note}“ einordnen unter:`,
	topLevelNote: '(oberste Ebene des Notizbuchs)',
	noticeHtmlNote: 'HTML-Notizen lassen sich nicht kombinieren.',
	save: 'Speichern',
	cancel: 'Abbrechen',
	filterPlaceholder: 'Notizbücher filtern…',
	noMatch: 'Nichts passt zum Filter.',
	showNotesDescription: 'Ein aufgeklapptes Notizbuch zeigt seine Notizen unter den Unter-Notizbüchern, sortiert wie Joplins Notizliste. Ein Klick öffnet die Notiz.',
	noIcon: 'Kein Symbol',
	colorNames: {
		red: 'Rot', orange: 'Orange', yellow: 'Gelb', green: 'Grün', teal: 'Türkis',
		blue: 'Blau', purple: 'Lila', pink: 'Pink', grey: 'Grau',
	},
	empty: 'Noch keine Notizbücher.',
	treeLabel: 'Notizbücher',
	keyboardHelp: 'Pfeiltasten: bewegen · Enter: öffnen · Alt+Hoch/Runter: umsortieren · Tab/Umschalt+Tab: Unterseite · Umschalt+F10: Menü',
};

export function languageOf(locale: string | undefined): string {
	return (locale || '').split(/[_-]/)[0].toLowerCase() || 'en';
}

/** Picks the texts for a Joplin locale such as "de_DE"; English is the fallback. */
export function messagesFor(locale: string | undefined): Messages {
	return languageOf(locale) === 'de' ? de : en;
}
