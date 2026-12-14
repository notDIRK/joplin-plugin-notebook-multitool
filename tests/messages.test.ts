import { messagesFor, Messages } from '../src/messages';

describe('messagesFor', () => {
	test('German for German locales, English otherwise', () => {
		expect(messagesFor('de_DE').undo).toBe('Rückgängig');
		expect(messagesFor('de').undo).toBe('Rückgängig');
		expect(messagesFor('fr_FR').undo).toBe('Undo');
		expect(messagesFor(undefined).undo).toBe('Undo');
	});

	test('both languages have every text, none empty', () => {
		const en = messagesFor('en');
		const de = messagesFor('de');
		expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
		for (const t of [en, de] as Messages[]) {
			for (const [key, value] of Object.entries(t)) {
				if (typeof value === 'function') expect((value as any)('X', 'Y').length).toBeGreaterThan(0);
				else if (typeof value === 'object') expect(Object.values(value).every(v => typeof v === 'string' && v.length > 0)).toBe(true);
				else expect(`${key}=${value}`.length).toBeGreaterThan(key.length + 1);
			}
		}
	});

	test('the confirmation names both notebooks', () => {
		expect(messagesFor('de').confirmMove('Alpha', 'Beta')).toMatch(/Alpha[^]*Beta/);
		expect(messagesFor('en').confirmMove('Alpha', '')).toMatch(/Alpha/);
	});
});

test('icon texts exist (0.3)', () => {
	expect(messagesFor('de').icon).toBe('Symbol');
	expect(messagesFor('en').noIcon).toBe('No icon');
});
