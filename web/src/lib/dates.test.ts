// Tessera · tests for the day numbers. Saved ticks, notes and hours hang on these, so a number must always mean the same date.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addDays, dateOf, dayIdx, daySummary, dkey, fmtHour, fmtTime, fromHHMM, fromKey, inHM, keyOf, monthKey, monthLabel, plural, shortDate, toHHMM, weekStart,
} from './dates';

describe('day numbers', () => {
  it('count from Monday 16 November 2026', () => {
    expect(keyOf(0)).toBe('2026-11-16');
    expect(dateOf(0).getDay()).toBe(1);
    expect(keyOf(11)).toBe('2026-11-27');
    expect(keyOf(-1)).toBe('2026-11-15');
  });
  it('cross months, years and a leap day', () => {
    expect(keyOf(45)).toBe('2026-12-31');
    expect(keyOf(46)).toBe('2027-01-01');
    expect(keyOf(dayIdx(new Date(2028, 1, 28)) + 1)).toBe('2028-02-29');
  });
  it('ignore the time of day', () => {
    expect(dayIdx(new Date(2026, 10, 16, 0, 0))).toBe(0);
    expect(dayIdx(new Date(2026, 10, 16, 23, 59, 59))).toBe(0);
  });
  it('go to a date and back', () => {
    for (let D = -800; D <= 800; D++) expect(dayIdx(fromKey(keyOf(D)))).toBe(D);
  });
  it('start every week on a Monday, before day 0 too', () => {
    expect([0, 6, 7, 40].map(weekStart)).toEqual([0, 0, 7, 35]);
    expect([-1, -7, -8].map(weekStart)).toEqual([-7, -7, -14]);
    for (let D = -30; D <= 30; D++) expect(dateOf(weekStart(D)).getDay()).toBe(1);
  });
  it('addDays leaves the date it was given alone', () => {
    const d = new Date(2026, 11, 31);
    expect(dkey(addDays(d, 1))).toBe('2027-01-01');
    expect(dkey(d)).toBe('2026-12-31');
  });
});

describe('day numbers where the clocks change', () => {
  const was = process.env.TZ;
  afterEach(() => { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; vi.resetModules(); });
  it.each(['America/New_York', 'Europe/London', 'Asia/Kolkata', 'Pacific/Auckland'])('hold in %s', async tz => {
    process.env.TZ = tz; vi.resetModules();
    // the zone really is on: only Kolkata keeps the same offset all year
    const [jan, jul] = [new Date(2027, 0, 1), new Date(2027, 6, 1)].map(d => d.getTimezoneOffset());
    expect(jan === jul).toBe(tz === 'Asia/Kolkata');
    const m = await import('./dates');
    for (let D = -400; D <= 400; D++) expect(m.dayIdx(m.fromKey(m.keyOf(D)))).toBe(D);
  });
});

describe('times', () => {
  it('reads out hours', () => {
    expect([0, 7, 12, 13, 23, 24].map(fmtHour)).toEqual(['12 AM', '7 AM', '12 PM', '1 PM', '11 PM', '12 AM']);
    expect([0, 7, 12, 18.5, 20 + 5 / 60].map(fmtTime)).toEqual(['12 AM', '7 AM', '12 PM', '6:30 PM', '8:05 PM']);
  });
  it('keeps every minute of the day through the time field', () => {
    for (let m = 0; m < 1440; m++) {
      const text = toHHMM(m / 60);
      expect(text).toBe(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
      expect(toHHMM(fromHHMM(text))).toBe(text);
      expect(fmtTime(m / 60)).not.toContain(':60');
    }
  });
  it('says how long', () => {
    expect([0.75, 1, 4 / 3, 0, -1].map(inHM)).toEqual(['45 min', '1 h', '1 h 20 min', '0 min', '0 min']);
  });
});

describe('labels', () => {
  it('names days and months', () => {
    expect(shortDate(40)).toBe('Sat 26 Dec');
    expect(monthKey(new Date(2026, 0, 5))).toBe('2026-01');
    expect(monthLabel('2026-12')).toBe('December 2026');
  });
  it('sums up the days a routine runs, Monday first', () => {
    expect(daySummary([0, 1, 2, 3, 4, 5, 6])).toBe('Every day');
    expect(daySummary([])).toBe('Off');
    expect(daySummary([0, 5, 2])).toBe('Tue, Fri, Sun');
  });
  it('counts one and many', () => {
    expect([plural(1, 'day'), plural(0, 'day'), plural(2, 'copy', 'copies')]).toEqual(['1 day', '0 days', '2 copies']);
  });
});
