/**
 * The notDIRK style: a colour layer on top of Joplin's own light or dark theme.
 * Joplin's theme keeps everything we do not touch consistent; this layer sets
 * the notDIRK palette (near-black, cyan, magenta) on the main areas.
 */

export type Variant = 'dark' | 'light';

export interface Palette {
	/** Editor, note and title background. */
	bg: string;
	/** Sidebar: dark in both variants, as Joplin draws its text light. */
	bg2: string;
	sideFg: string;
	/** Note list and toolbars. */
	bg3: string;
	fg: string;
	muted: string;
	divider: string;
	cyan: string;
	magenta: string;
	/** Selected notebook and editor selection. */
	select: string;
	/** Selected note. */
	selectAlt: string;
	codeBg: string;
}

export const PALETTES: Record<Variant, Palette> = {
	dark: {
		bg: '#1A1A1A', bg2: '#141414', sideFg: '#E6E6E6', bg3: '#2A2A2A', fg: '#E6E6E6', muted: '#9E9E9E', divider: '#333333',
		cyan: '#00F2FF', magenta: '#FF00D4', select: 'rgba(0, 242, 255, 0.18)', selectAlt: 'rgba(255, 0, 212, 0.18)', codeBg: '#242424',
	},
	light: {
		bg: '#FFFFFF', bg2: '#1A1A1A', sideFg: '#E6E6E6', bg3: '#F7F7F8', fg: '#1A1A1A', muted: '#5E5E66', divider: '#DCDCE0',
		cyan: '#007C85', magenta: '#B8009A', select: 'rgba(0, 160, 175, 0.16)', selectAlt: 'rgba(184, 0, 154, 0.12)', codeBg: '#F2F2F4',
	},
};

/** A #rgb or #rrggbb colour, else undefined: nothing else gets into the CSS. */
export function safeColor(value: string | undefined): string | undefined {
	return typeof value === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : undefined;
}

const variables = (p: Palette, accent: string | undefined) => `
	--nd-bg: ${p.bg};
	--nd-bg2: ${p.bg2};
	--nd-side-fg: ${p.sideFg};
	--nd-bg3: ${p.bg3};
	--nd-fg: ${p.fg};
	--nd-muted: ${p.muted};
	--nd-divider: ${p.divider};
	--nd-cyan: ${p.cyan};
	--nd-magenta: ${p.magenta};
	--nd-select: ${p.select};
	--nd-select-alt: ${p.selectAlt};
	--nd-code-bg: ${p.codeBg};
	--nd-notebook: ${safeColor(accent) ?? p.cyan};`;

/** Stylesheet for Joplin's window (loadChromeCssFile). */
export function buildChromeCss(variant: Variant, accent?: string): string {
	const p = PALETTES[variant];
	return `/* Notebook Multitool: notDIRK style (${variant}) */
:root {${variables(p, accent)}
	--joplin-background-color: ${p.bg} !important;
	--joplin-color: ${p.fg} !important;
	--joplin-color-faded: ${p.muted} !important;
	--joplin-divider-color: ${p.divider} !important;
	--joplin-url-color: ${p.cyan} !important;
	--joplin-background-color3: ${p.bg3} !important;
	--joplin-background-color-hover3: ${p.select} !important;
}
::selection { background-color: var(--nd-select); }

.sidebar, .rli-sideBar { background-color: var(--nd-bg2) !important; color: var(--nd-side-fg) !important; }
.sidebar .list-item-container.-selected {
	background-color: var(--nd-select) !important;
	box-shadow: inset 3px 0 0 var(--nd-cyan) !important;
}

.rli-noteList div:has(> .note-list) > div, .note-list { background-color: var(--nd-bg3) !important; }
.note-list .content.-selected {
	background-color: var(--nd-select-alt) !important;
	box-shadow: inset 3px 0 0 var(--nd-magenta) !important;
}

input.title-input {
	background-color: var(--nd-bg) !important;
	color: var(--nd-fg) !important;
	border-bottom: 2px solid var(--nd-notebook) !important;
}
.editor-toolbar { background-color: var(--nd-bg) !important; }
.editor-toolbar.-scrollable { background-color: var(--nd-bg3) !important; }

.cm-editor { background-color: var(--nd-bg) !important; color: var(--nd-fg) !important; }
.cm-editor .cm-gutters { background-color: var(--nd-bg) !important; border-color: var(--nd-divider) !important; }
.cm-editor .cm-cursor { border-left-color: var(--nd-cyan) !important; }
.cm-editor .tok-link, .cm-editor .tok-url { color: var(--nd-cyan) !important; }
.cm-editor .cm-line:has(.tok-heading) { box-shadow: inset 3px 0 0 var(--nd-notebook); }
.cm-editor .cm-selectionBackground, .cm-editor .cm-content ::selection { background-color: var(--nd-select) !important; }
`;
}

/**
 * Stylesheet for the rendered note (loadNoteCssFile). Joplin also uses it for
 * printing and export, so everything is inside @media screen: a PDF stays
 * black on white.
 */
export function buildNoteCss(variant: Variant, accent?: string): string {
	const p = PALETTES[variant];
	return `@media screen {
:root {${variables(p, accent)}
}
body, #rendered-md { background-color: var(--nd-bg) !important; color: var(--nd-fg) !important; }
a, a:visited { color: var(--nd-cyan) !important; }
h1, h2, h3, h4, h5, h6 { color: var(--nd-fg) !important; }
h1, h2 { border-bottom-color: var(--nd-notebook) !important; }
h1 { box-shadow: inset 4px 0 0 var(--nd-notebook); padding-left: 10px; }
code, pre { background-color: var(--nd-code-bg) !important; border-color: var(--nd-divider) !important; color: var(--nd-fg) !important; }
blockquote { border-left-color: var(--nd-magenta) !important; color: var(--nd-muted) !important; }
table, th, td { border-color: var(--nd-divider) !important; }
th { background-color: var(--nd-bg3) !important; }
hr { border-color: var(--nd-divider) !important; background-color: var(--nd-divider) !important; }
mark { background-color: var(--nd-magenta) !important; color: #FFFFFF !important; }
input[type="checkbox"] { accent-color: var(--nd-cyan); }
::selection { background-color: var(--nd-select); }
}
`;
}

/**
 * Colours for the tree panel (0.3). The panel is a webview that gets Joplin's
 * --joplin-* variables; these values replace them there, so the panel matches
 * the notDIRK style.
 */
export function panelVars(variant: Variant): Record<string, string> {
	const p = PALETTES[variant];
	return {
		'--joplin-background-color': p.bg,
		'--joplin-color': p.fg,
		'--joplin-divider-color': p.divider,
		'--joplin-selected-color': p.select,
		'--joplin-background-color-hover3': p.codeBg,
		'--joplin-warning-background-color': p.selectAlt,
	};
}
