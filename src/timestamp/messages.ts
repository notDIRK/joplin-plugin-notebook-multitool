import { DEFAULT_TEMPLATE } from './stamp';

export interface HelpRow {
	/** What to type, e.g. "{user}" or "YYYY". */
	code: string;
	text: string;
}

export interface Messages {
	commandLabel: string;
	editLabel: string;
	resetLabel: string;
	resetDone: string;
	sectionLabel: string;
	sectionDescription: string;
	templateLabel: string;
	templateDescription: string;
	userLabel: string;
	userDescription: string;
	dialogTitle: string;
	dialogIntro: string;
	previewLabel: string;
	save: string;
	reset: string;
	cancel: string;
	helpPlaceholders: string;
	helpDateTokens: string;
	helpRules: string;
	placeholders: HelpRow[];
	dateTokens: HelpRow[];
	rules: string[];
	examplesLabel: string;
	examples: string[];
}

const dateTokens = (t: Record<string, string>): HelpRow[] => Object.entries(t).map(([code, text]) => ({ code, text }));

const en: Messages = {
	commandLabel: 'Insert timestamp',
	editLabel: 'Edit timestamp template…',
	resetLabel: 'Reset timestamp template',
	resetDone: `Timestamp template reset to ${DEFAULT_TEMPLATE}`,
	sectionLabel: 'Insert Timestamp',
	sectionDescription: 'Tools > Edit timestamp template… opens an editor with a live preview, the full list of placeholders and a Reset button.',
	templateLabel: 'Timestamp: stamp template',
	templateDescription: `Text with placeholders in {braces}: a date format such as {YYYY-MM-DD HH:mm:ss}, or {user}, {note}, {notebook}, {iso}, {unix}, {br} (line break), {b}bold{/b}, {i}italic{/i}. Empty = default ${DEFAULT_TEMPLATE}.`,
	userLabel: 'Timestamp: name for {user}',
	userDescription: 'Empty = login name of this computer (desktop only; on mobile {user} stays empty).',
	dialogTitle: 'Timestamp template',
	dialogIntro: 'Type any text. Placeholders in {braces} are replaced when the stamp is inserted.',
	previewLabel: 'Preview',
	save: 'Save',
	reset: 'Reset to default',
	cancel: 'Cancel',
	helpPlaceholders: 'Placeholders',
	helpDateTokens: 'Date and time inside {…}',
	helpRules: 'Rules',
	placeholders: [
		{ code: '{YYYY-MM-DD HH:mm:ss}', text: 'date/time in any format (building blocks: see table)' },
		{ code: '{user}', text: 'your name (setting "Name for {user}", else login name)' },
		{ code: '{note}', text: 'title of the current note' },
		{ code: '{notebook}', text: 'notebook of the current note' },
		{ code: '{path}', text: 'notebook path, e.g. Work / Projects' },
		{ code: '{notelink}', text: 'link to the current note, e.g. [Meeting](:/…)' },
		{ code: '{noteid}', text: 'id of the current note' },
		{ code: '{notebookid}', text: 'id of its notebook' },
		{ code: '{tz}', text: 'time zone, e.g. Europe/Berlin' },
		{ code: '{host}', text: 'computer name (desktop only)' },
		{ code: '{iso}', text: 'ISO 8601, e.g. 2026-12-11T14:35:07+01:00' },
		{ code: '{unix}', text: 'seconds since 1970 (Unix time)' },
		{ code: '{br}', text: 'line break' },
		{ code: '{b}…{/b}', text: 'bold' },
		{ code: '{i}…{/i}', text: 'italic' },
		{ code: '{{ }}', text: 'a literal { or }' },
	],
	dateTokens: dateTokens({
		YYYY: 'year 2026', YY: 'year 26', MMMM: 'month December', MMM: 'month Dec', MM: 'month 01–12', M: 'month 1–12',
		DD: 'day 01–31', D: 'day 1–31', dddd: 'weekday Friday', ddd: 'weekday Fri', HH: 'hour 00–23', H: 'hour 0–23',
		hh: 'hour 01–12', h: 'hour 1–12', A: 'AM/PM', a: 'am/pm', mm: 'minute 00–59', m: 'minute 0–59',
		ss: 'second 00–59', s: 'second 0–59', WW: 'ISO week 01–53', W: 'ISO week 1–53', Q: 'quarter 1–4',
		Z: 'UTC offset +01:00', ZZ: 'UTC offset +0100', '[text]': 'text kept as is, e.g. [week] WW',
	}),
	rules: [
		'Upper and lower case matter: MM is the month, mm the minute.',
		'Text outside braces is inserted exactly as typed.',
		'An unknown {placeholder} stays visible, so typos show up in the preview.',
		'Bold and italic are Markdown (** and *).',
		'The shortcut Ctrl+Alt+D can be changed under Tools > Options > Keyboard Shortcuts.',
	],
	examplesLabel: 'Examples',
	examples: [DEFAULT_TEMPLATE, '{b}{dddd, D MMMM YYYY}{/b} – {user}', '## {YYYY-MM-DD}{br}', '[{HH:mm}] ', 'Week {WW}/{YYYY}'],
};

const de: Messages = {
	commandLabel: 'Zeitstempel einfügen',
	editLabel: 'Zeitstempel-Vorlage bearbeiten…',
	resetLabel: 'Zeitstempel-Vorlage zurücksetzen',
	resetDone: `Zeitstempel-Vorlage zurückgesetzt auf ${DEFAULT_TEMPLATE}`,
	sectionLabel: 'Zeitstempel einfügen',
	sectionDescription: 'Werkzeuge > Zeitstempel-Vorlage bearbeiten… öffnet einen Editor mit Live-Vorschau, allen Platzhaltern und einem Knopf zum Zurücksetzen.',
	templateLabel: 'Zeitstempel: Stempel-Vorlage',
	templateDescription: `Text mit Platzhaltern in {geschweiften Klammern}: ein Datumsformat wie {YYYY-MM-DD HH:mm:ss} oder {user}, {note}, {notebook}, {iso}, {unix}, {br} (Zeilenumbruch), {b}fett{/b}, {i}kursiv{/i}. Leer = Standard ${DEFAULT_TEMPLATE}.`,
	userLabel: 'Zeitstempel: Name für {user}',
	userDescription: 'Leer = Anmeldename dieses Computers (nur Desktop; auf dem Handy bleibt {user} leer).',
	dialogTitle: 'Zeitstempel-Vorlage',
	dialogIntro: 'Beliebigen Text eingeben. Platzhalter in {geschweiften Klammern} werden beim Einfügen ersetzt.',
	previewLabel: 'Vorschau',
	save: 'Speichern',
	reset: 'Standard wiederherstellen',
	cancel: 'Abbrechen',
	helpPlaceholders: 'Platzhalter',
	helpDateTokens: 'Datum und Uhrzeit in {…}',
	helpRules: 'Regeln',
	placeholders: [
		{ code: '{YYYY-MM-DD HH:mm:ss}', text: 'Datum/Uhrzeit in beliebigem Format (Bausteine: siehe Tabelle)' },
		{ code: '{user}', text: 'dein Name (Einstellung „Name für {user}“, sonst Anmeldename)' },
		{ code: '{note}', text: 'Titel der aktuellen Notiz' },
		{ code: '{notebook}', text: 'Notizbuch der aktuellen Notiz' },
		{ code: '{path}', text: 'Notizbuch-Pfad, z. B. Arbeit / Projekte' },
		{ code: '{notelink}', text: 'Link auf die aktuelle Notiz, z. B. [Besprechung](:/…)' },
		{ code: '{noteid}', text: 'ID der aktuellen Notiz' },
		{ code: '{notebookid}', text: 'ID ihres Notizbuchs' },
		{ code: '{tz}', text: 'Zeitzone, z. B. Europe/Berlin' },
		{ code: '{host}', text: 'Rechnername (nur Desktop)' },
		{ code: '{iso}', text: 'ISO 8601, z. B. 2026-12-11T14:35:07+01:00' },
		{ code: '{unix}', text: 'Sekunden seit 1970 (Unix-Zeit)' },
		{ code: '{br}', text: 'Zeilenumbruch' },
		{ code: '{b}…{/b}', text: 'fett' },
		{ code: '{i}…{/i}', text: 'kursiv' },
		{ code: '{{ }}', text: 'eine echte { oder }' },
	],
	dateTokens: dateTokens({
		YYYY: 'Jahr 2026', YY: 'Jahr 26', MMMM: 'Monat Dezember', MMM: 'Monat Dez.', MM: 'Monat 01–12', M: 'Monat 1–12',
		DD: 'Tag 01–31', D: 'Tag 1–31', dddd: 'Wochentag Freitag', ddd: 'Wochentag Fr.', HH: 'Stunde 00–23', H: 'Stunde 0–23',
		hh: 'Stunde 01–12', h: 'Stunde 1–12', A: 'AM/PM', a: 'am/pm', mm: 'Minute 00–59', m: 'Minute 0–59',
		ss: 'Sekunde 00–59', s: 'Sekunde 0–59', WW: 'Kalenderwoche 01–53', W: 'Kalenderwoche 1–53', Q: 'Quartal 1–4',
		Z: 'Abstand zu UTC +01:00', ZZ: 'Abstand zu UTC +0100', '[Text]': 'Text unverändert, z. B. [KW] WW',
	}),
	rules: [
		'Groß- und Kleinschreibung zählt: MM ist der Monat, mm die Minute.',
		'Text außerhalb der Klammern wird genau so eingefügt.',
		'Ein unbekannter {Platzhalter} bleibt sichtbar, so fallen Tippfehler in der Vorschau auf.',
		'Fett und kursiv sind Markdown (** und *).',
		'Das Kürzel Strg+Alt+D lässt sich unter Werkzeuge > Optionen > Tastenkürzel ändern.',
	],
	examplesLabel: 'Beispiele',
	examples: [DEFAULT_TEMPLATE, '{b}{dddd, D. MMMM YYYY}{/b} – {user}', '## {YYYY-MM-DD}{br}', '[{HH:mm}] ', 'KW {WW}/{YYYY}'],
};

/** Language code ("de", "en") of a Joplin locale such as "de_DE". */
export function languageOf(locale: string | undefined): string {
	return (locale || '').split(/[_-]/)[0].toLowerCase() || 'en';
}

/** Picks the texts for a Joplin locale such as "de_DE"; English is the fallback. */
export function messagesFor(locale: string | undefined): Messages {
	return languageOf(locale) === 'de' ? de : en;
}
