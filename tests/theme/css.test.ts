import { buildChromeCss, buildNoteCss, PALETTES, safeColor, panelVars } from '../../src/theme/css';

/** WCAG contrast ratio of two #rrggbb colours. */
function contrast(a: string, b: string): number {
	const lum = (hex: string) => {
		const [r, g, b2] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
			.map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
		return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
	};
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
}

describe('palettes in the notDIRK style', () => {
	test('dark: near-black background, cyan and magenta accents of the style guide', () => {
		expect(PALETTES.dark.bg).toBe('#1A1A1A');
		expect(PALETTES.dark.cyan).toBe('#00F2FF');
		expect(PALETTES.dark.magenta).toBe('#FF00D4');
	});

	for (const name of ['dark', 'light'] as const) {
		const p = PALETTES[name];
		test(`${name}: text is easy to read (contrast at least 7:1 on every background)`, () => {
			for (const bg of [p.bg, p.bg3]) expect(contrast(p.fg, bg)).toBeGreaterThanOrEqual(7);
			expect(contrast(p.sideFg, p.bg2)).toBeGreaterThanOrEqual(7);
		});
		test(`${name}: links and accents readable as text (at least 4.5:1)`, () => {
			expect(contrast(p.cyan, p.bg)).toBeGreaterThanOrEqual(4.5);
			expect(contrast(p.magenta, p.bg)).toBeGreaterThanOrEqual(4.5);
			expect(contrast(p.muted, p.bg)).toBeGreaterThanOrEqual(4.5);
		});
	}
});

test('the sidebar stays dark in both variants: Joplin draws its text light even in the light theme', () => {
	for (const p of [PALETTES.dark, PALETTES.light]) expect(contrast('#DDDDDD', p.bg2)).toBeGreaterThanOrEqual(7);
});

describe('buildChromeCss', () => {
	test('sidebar text gets the sidebar text colour', () => {
		expect(buildChromeCss('light')).toMatch(/\.sidebar[^{]*\{[^}]*color:\s*var\(--nd-side-fg\)/);
	});

	const dark = buildChromeCss('dark');

	test('sets Joplin\'s own colour variables, so other plugins\' panels match', () => {
		expect(dark).toMatch(/--joplin-background-color:\s*#1A1A1A\s*!important/);
		expect(dark).toMatch(/--joplin-color:\s*#[0-9A-F]{6}\s*!important/i);
	});

	test('colours sidebar, note list, title, toolbars and the Markdown editor', () => {
		for (const sel of ['.sidebar', '.rli-noteList', 'input.title-input', '.editor-toolbar', '.cm-editor']) expect(dark).toContain(sel);
	});

	test('links in the Markdown editor are cyan, headings carry the notebook accent', () => {
		expect(dark).toMatch(/\.cm-editor \.tok-link[^{]*\{[^}]*color:\s*var\(--nd-cyan\)/);
		expect(dark).toMatch(/\.cm-editor \.cm-line:has\(\.tok-heading\)[^{]*\{[^}]*inset 3px 0 0 var\(--nd-notebook\)/);
		expect(dark).not.toMatch(/tok-heading[^{]*\{[^}]*text-decoration/);
	});

	test('light uses the light palette', () => {
		const light = buildChromeCss('light');
		expect(light).toMatch(/--joplin-background-color:\s*#FFFFFF\s*!important/);
		expect(light).toMatch(/--nd-cyan:\s*#007C85/);
	});

	test('the notebook accent defaults to cyan and takes the notebook colour if given', () => {
		expect(dark).toMatch(/--nd-notebook:\s*#00F2FF/);
		expect(buildChromeCss('dark', '#e5484d')).toMatch(/--nd-notebook:\s*#e5484d/);
	});

	test('anything but a #hex colour is ignored as accent (no CSS injection)', () => {
		const css = buildChromeCss('dark', 'red;} body{display:none');
		expect(css).not.toContain('display:none');
		expect(css).toMatch(/--nd-notebook:\s*#00F2FF/);
	});
});

describe('buildNoteCss', () => {
	const css = buildNoteCss('dark');

	test('colours only the screen: printing and PDF export stay black on white', () => {
		expect(css.trim().startsWith('@media screen')).toBe(true);
		expect(css.trim().endsWith('}')).toBe(true);
		expect(css.replace(/@media screen\s*\{/, '').includes('@media')).toBe(false);
	});

	test('background, text, links, headings, code and quotes', () => {
		expect(css).toContain(PALETTES.dark.bg);
		for (const sel of ['body', 'a', 'h1', 'code', 'pre', 'blockquote', 'table']) expect(css).toMatch(new RegExp(`(^|[\\s,}])${sel}[\\s,{:]`));
	});

	test('the notebook accent marks the headings', () => {
		expect(buildNoteCss('dark', '#30a46c')).toMatch(/--nd-notebook:\s*#30a46c/);
	});
});

describe('safeColor', () => {
	test('keeps #rgb and #rrggbb, drops the rest', () => {
		expect(safeColor('#abc')).toBe('#abc');
		expect(safeColor('#A1B2C3')).toBe('#A1B2C3');
		expect(safeColor('red')).toBeUndefined();
		expect(safeColor('#12345g')).toBeUndefined();
		expect(safeColor(undefined)).toBeUndefined();
	});
});

describe('panelVars (0.3)', () => {
	test("override Joplin's variables in the panel with the notDIRK palette", () => {
		expect(panelVars('dark')).toMatchObject({ '--joplin-background-color': '#1A1A1A', '--joplin-color': '#E6E6E6' });
		expect(panelVars('light')).toMatchObject({ '--joplin-background-color': '#FFFFFF', '--joplin-color': '#1A1A1A' });
	});

	test('every value is a plain colour, every name a --joplin- variable', () => {
		for (const v of ['dark', 'light'] as const) {
			for (const [name, value] of Object.entries(panelVars(v))) {
				expect(name).toMatch(/^--joplin-[a-z0-9-]+$/);
				expect(value).toMatch(/^(#[0-9A-Fa-f]{6}|rgba?\([0-9., ]+\))$/);
			}
		}
	});
});
