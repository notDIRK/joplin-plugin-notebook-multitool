import { formatTimestamp, DEFAULT_FORMAT } from '../../src/timestamp/formatTimestamp';

// Tests run with TZ=Europe/Berlin (see "test" script in package.json), so
// daylight-saving transitions are deterministic. Instants are given in UTC.
const utc = (iso: string) => new Date(iso);

describe('formatTimestamp with the default format', () => {
	test('the time zone of the test run is Europe/Berlin', () => {
		// Guard: if TZ is not applied, the DST tests below would be meaningless.
		expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Europe/Berlin');
	});

	test('default format is YYYY-MM-DD-HH-mm-ss', () => {
		expect(DEFAULT_FORMAT).toBe('YYYY-MM-DD-HH-mm-ss');
	});

	test('formats the example from the specification', () => {
		// 13:35:07 UTC = 14:35:07 CET
		expect(formatTimestamp(utc('2026-12-11T13:35:07Z'))).toBe('2026-12-11-14-35-07');
	});
});

describe('formatTimestamp edge cases (default format, Europe/Berlin)', () => {
	test('pads single-digit month, day, hour, minute and second with zeros', () => {
		// 2026-01-02 03:04:05 CET
		expect(formatTimestamp(utc('2026-01-02T02:04:05Z'))).toBe('2026-01-02-03-04-05');
	});

	test('midnight is 00-00-00 of the new day, not 24-00-00 of the old one', () => {
		expect(formatTimestamp(utc('2026-06-14T22:00:00Z'))).toBe('2026-06-15-00-00-00');
	});

	test('last second of the year', () => {
		expect(formatTimestamp(utc('2026-12-31T22:59:59Z'))).toBe('2026-12-31-23-59-59');
	});

	test('first second of the new year', () => {
		expect(formatTimestamp(utc('2026-12-31T23:00:00Z'))).toBe('2027-01-01-00-00-00');
	});

	test('start of summer time: 01:59:59 CET is followed by 03:00:00 CEST', () => {
		expect(formatTimestamp(utc('2026-03-29T00:59:59Z'))).toBe('2026-03-29-01-59-59');
		expect(formatTimestamp(utc('2026-03-29T01:00:00Z'))).toBe('2026-03-29-03-00-00');
	});

	test('end of summer time: local 02:30 occurs twice and is shown as wall-clock time both times', () => {
		expect(formatTimestamp(utc('2026-10-25T00:30:00Z'))).toBe('2026-10-25-02-30-00'); // CEST
		expect(formatTimestamp(utc('2026-10-25T01:30:00Z'))).toBe('2026-10-25-02-30-00'); // CET
	});
});

describe('formatTimestamp with custom formats', () => {
	const t = utc('2026-01-02T02:04:05Z'); // 2026-01-02 03:04:05 CET

	test('compact format without separators', () => {
		expect(formatTimestamp(t, 'YYYYMMDD_HHmmss')).toBe('20260102_030405');
	});

	test('a token may appear more than once', () => {
		expect(formatTimestamp(t, 'HH:mm HH:mm')).toBe('03:04 03:04');
	});

	test('YY is the two-digit year', () => {
		expect(formatTimestamp(t, 'YY-MM-DD')).toBe('26-01-02');
	});

	test('text in square brackets is inserted literally', () => {
		expect(formatTimestamp(t, '[Log] YYYY-MM-DD [at] HH:mm')).toBe('Log 2026-01-02 at 03:04');
	});

	test('characters that are not tokens are kept as they are', () => {
		expect(formatTimestamp(t, 'YYYY/MM/DD T')).toBe('2026/01/02 T');
	});

	test('an empty or blank format falls back to the default', () => {
		expect(formatTimestamp(t, '')).toBe('2026-01-02-03-04-05');
		expect(formatTimestamp(t, '   ')).toBe('2026-01-02-03-04-05');
	});
});

describe('formatTimestamp: additional tokens (moment.js convention)', () => {
	const t = utc('2026-01-02T02:04:05Z'); // Friday 2026-01-02 03:04:05 CET
	const pm = utc('2026-12-11T22:35:07Z'); // Friday 2026-12-11 23:35:07 CET

	test('unpadded month, day, hour, minute, second', () => {
		expect(formatTimestamp(t, 'D.M.YYYY H:m:s')).toBe('2.1.2026 3:4:5');
	});

	test('12-hour clock with AM/PM', () => {
		expect(formatTimestamp(t, 'h:mm A')).toBe('3:04 AM');
		expect(formatTimestamp(pm, 'hh:mm a')).toBe('11:35 pm');
		expect(formatTimestamp(utc('2026-06-14T22:00:00Z'), 'h A')).toBe('12 AM'); // midnight
		expect(formatTimestamp(utc('2026-06-14T10:00:00Z'), 'h A')).toBe('12 PM'); // noon
	});

	test('month and weekday names follow the locale', () => {
		expect(formatTimestamp(pm, 'dddd, D. MMMM YYYY', 'de')).toBe('Freitag, 11. Dezember 2026');
		expect(formatTimestamp(pm, 'dddd, MMMM D, YYYY', 'en')).toBe('Friday, December 11, 2026');
		expect(formatTimestamp(pm, 'ddd MMM', 'en')).toBe('Fri Dec');
	});

	test('ISO week number (week 1 contains the first Thursday)', () => {
		expect(formatTimestamp(t, 'W WW')).toBe('1 01'); // Fri 2026-01-02
		expect(formatTimestamp(utc('2027-01-01T11:00:00Z'), 'WW')).toBe('53'); // Fri 2027-01-01 belongs to 2026-W53
		expect(formatTimestamp(utc('2026-12-28T11:00:00Z'), 'WW')).toBe('53');
		expect(formatTimestamp(utc('2025-12-29T11:00:00Z'), 'WW')).toBe('01'); // Mon 2025-12-29 is 2026-W01
	});

	test('quarter', () => {
		expect(formatTimestamp(t, '[Q]Q')).toBe('Q1');
		expect(formatTimestamp(pm, '[Q]Q')).toBe('Q4');
	});

	test('UTC offset of the local time zone, winter and summer', () => {
		expect(formatTimestamp(t, 'Z')).toBe('+01:00');
		expect(formatTimestamp(utc('2026-07-01T10:00:00Z'), 'ZZ')).toBe('+0200');
	});
});
