import { messagesFor, languageOf } from '../../src/timestamp/messages';
import { TOKEN_NAMES } from '../../src/timestamp/formatTimestamp';
import { NAMED } from '../../src/timestamp/stamp';

describe('messagesFor', () => {
	test('German locale gives German texts', () => {
		expect(messagesFor('de_DE').commandLabel).toBe('Zeitstempel einfügen');
	});

	test('German without region and other German regions also give German', () => {
		expect(messagesFor('de').commandLabel).toBe('Zeitstempel einfügen');
		expect(messagesFor('de_CH').commandLabel).toBe('Zeitstempel einfügen');
	});

	test('English locale gives English texts', () => {
		expect(messagesFor('en_GB').commandLabel).toBe('Insert timestamp');
	});

	test('unsupported or missing locale falls back to English', () => {
		expect(messagesFor('fr_FR').commandLabel).toBe('Insert timestamp');
		expect(messagesFor('').commandLabel).toBe('Insert timestamp');
		expect(messagesFor(undefined).commandLabel).toBe('Insert timestamp');
	});

	test('German and English define the same keys, none of them empty', () => {
		const en = messagesFor('en_GB');
		const de = messagesFor('de_DE');
		expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
		for (const m of [en, de]) {
			for (const value of Object.values(m)) {
				const texts = Array.isArray(value) ? value.map(v => (typeof v === 'string' ? v : v.code + v.text)) : [value];
				for (const text of texts) expect(text.trim()).not.toBe('');
			}
		}
		expect(de.placeholders.length).toBe(en.placeholders.length);
		expect(de.dateTokens.map(r => r.code).slice(0, -1)).toEqual(en.dateTokens.map(r => r.code).slice(0, -1));
	});

	test('the template description names the default template', () => {
		for (const l of ['en_GB', 'de_DE']) expect(messagesFor(l).templateDescription).toContain('*** {YYYY-MM-DD HH:mm:ss} ***');
	});

	test('the help lists every date token and every named placeholder', () => {
		for (const l of ['en_GB', 'de_DE']) {
			const m = messagesFor(l);
			const tokens = m.dateTokens.map(r => r.code);
			for (const token of TOKEN_NAMES) expect(tokens).toContain(token);
			const placeholders = m.placeholders.map(r => r.code).join(' ');
			for (const name of Object.keys(NAMED)) expect(placeholders).toContain(`{${name}}`);
		}
	});

	test('languageOf takes the language part of a locale', () => {
		expect(languageOf('de_DE')).toBe('de');
		expect(languageOf('en-US')).toBe('en');
		expect(languageOf(undefined)).toBe('en');
	});
});
