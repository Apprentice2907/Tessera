// Tessera · tests for plans: reading what you type, which parts a weekday has, and what a filed day keeps.
import { beforeEach, describe, expect, it } from 'vitest';
import { useClock } from '../store/clock';
import { body, emptyState, merge } from '../store/data';
import { fileDay, paintHour, setPlan, syncHours, toggleCatDay } from '../store/rules';
import { change, columns, guessed, logOf, minutes, nameOf, partsFor, readSteps, whenOn, writeSteps } from './plan';
import type { PlanPart, Saved } from './types';

const MON = 0, TUE = 1; // 16 and 17 Nov 2026
const part = (id: string, name: string, min: number, days?: number[]): PlanPart => ({ id, name, min, steps: [['Step', '3 × 10']], ...(days ? { days } : {}) });
const PLAN = [part('a', 'Warm-up', 5), part('b', 'Push', 60, [1]), part('c', 'Pull', 50, [2]), part('d', 'Stretch', 15)];
let d: Saved;
beforeEach(() => {
  useClock.setState({ T: TUE });
  d = emptyState();
  d.archive.folders.push({ id: 'f', name: 'Gym', ground: 'green', kind: 'month', cat: 'gym', created: '2026-11-16' });
  d.archive.plans.f = PLAN;
  d.events.push({ id: 'e', cal: 'fit', day: MON, s: 7.5, e: 9.5, title: 'Push', rep: 'Weekly · Mon' });
});
const names = (D: number) => logOf(d, 'f', D)?.parts.map(p => p.name);
const tick = (D: number, on = true) => { d.status[D + '|e'] = on ? 'done' : 'todo'; syncHours(d, D); };

describe('steps', () => {
  it('reads pasted lines, with or without numbers', () => {
    expect(readSteps('Chest:\n1. Bench Press – 3 sets × 15 reps\n* Pullover –3 sets\n\n 2) Hip Circles - 30 seconds each leg\nDistance: 5 km\n90/90 Hip Switches\nHead-to-Knee Pose'))
      .toEqual([['Chest:', ''], ['Bench Press', '3 sets × 15 reps'], ['Pullover', '3 sets'], ['Hip Circles', '30 seconds each leg'], ['Distance', '5 km'], ['90/90 Hip Switches', ''], ['Head-to-Knee Pose', '']]);
  });
  it('writes them back the same', () => { const s: [string, string][] = [['Chest:', ''], ['Bench', '3 × 15'], ['Cobra', '']]; expect(readSteps(writeSteps(s))).toEqual(s); });
});

describe('a weekday', () => {
  it('has the shared parts and its own, in order', () => {
    expect(partsFor(PLAN, 1).map(p => p.name)).toEqual(['Warm-up', 'Push', 'Stretch']);
    expect(partsFor(PLAN, 3).map(p => p.name)).toEqual(['Warm-up', 'Stretch']);
    expect([minutes(partsFor(PLAN, 1)), nameOf(partsFor(PLAN, 1)), nameOf(partsFor(PLAN, 3))]).toEqual([80, 'Push', '']);
  });
  it('gets a new part of its own beside the other weekdays’', () => { expect(change(PLAN, part('n', 'Legs', 60, [3]), 'n').map(p => p.name)).toEqual(['Warm-up', 'Push', 'Pull', 'Legs', 'Stretch']); });
  it('moves a part past the one shown before it', () => { expect(change(PLAN, PLAN[3], 'd', true, 1).map(p => p.id)).toEqual(['a', 'd', 'b', 'c']); });
  it('takes a part out, and leaves the list it was given alone', () => { expect(change(PLAN, null, 'b').map(p => p.id)).toEqual(['a', 'c', 'd']); expect(PLAN).toHaveLength(4); });
});

describe('filing a day', () => {
  it('copies that weekday’s plan when the task is ticked, and drops it when the tick comes off', () => {
    tick(MON); expect(names(MON)).toEqual(['Warm-up', 'Push', 'Stretch']);
    tick(MON, false); expect(names(MON)).toBeUndefined();
  });
  it('does it for hours painted by hand or added in Review too', () => {
    paintHour(d, TUE, 6, 'gym'); expect(names(TUE)).toEqual(['Warm-up', 'Pull', 'Stretch']);
    toggleCatDay(d, 'gym', 2); expect(names(2)).toEqual(['Warm-up', 'Stretch']);
    toggleCatDay(d, 'gym', 2); expect(names(2)).toBeUndefined();
  });
  it('leaves old days as they were when the plan changes, and brings today along', () => {
    tick(MON); paintHour(d, TUE, 6, 'gym');
    setPlan(d, 'f', change(PLAN, { ...PLAN[0], name: 'Jog' }, 'a'));
    expect(names(MON)![0]).toBe('Warm-up'); expect(names(TUE)![0]).toBe('Jog');
  });
  it('keeps a day you changed yourself', () => {
    tick(MON); const l = logOf(d, 'f', MON)!; l.parts = [part('x', 'Swim', 40)]; l.mine = true;
    tick(MON, false); tick(MON); expect(names(MON)).toEqual(['Swim']);
  });
  it('does nothing without a plan, or for another category', () => {
    paintHour(d, MON, 9, 'code'); expect(names(MON)).toBeUndefined();
    d.archive.plans = {}; tick(MON); fileDay(d, MON); expect(d.archive.logs).toEqual({});
  });
  it('knows the time to the minute from the task, by the hour if painted, and not at all if stamped', () => {
    tick(MON); expect(whenOn(d, 'gym', MON)).toEqual({ s: 7.5, e: 9.5 });
    paintHour(d, TUE, 6, 'gym'); paintHour(d, TUE, 7, 'gym'); expect(whenOn(d, 'gym', TUE)).toEqual({ s: 6, e: 8 });
    toggleCatDay(d, 'gym', 2); expect(whenOn(d, 'gym', 2)).toBeNull();
  });
});

describe('the usual time', () => {
  beforeEach(() => {
    d.events = []; d.archive.folders[0].usual = [18, 20];
    d.routines.push({ id: 'r', cal: 'fit', title: 'push', months: { '2026-11': [1] } }, { id: 'oil', cal: 'fit', title: 'Hair oil', months: { '2026-11': [1] } });
  });
  const gym = () => (d.hours['2026-11-16'] || []).flatMap((c, h) => (c === 'gym' ? [h] : []));
  const set = (id: string, on = true) => { d.status['0|' + id] = on ? 'done' : 'todo'; return syncHours(d, MON); };
  it('is used when the workout is ticked and Hours is empty', () => {
    expect(set('r')).toEqual(['6 PM–8 PM, your usual time, as Gym']);
    expect([gym(), guessed(d, 'gym', MON), names(MON)]).toEqual([[18, 19], true, ['Warm-up', 'Push', 'Stretch']]);
    set('r', false); expect([gym(), names(MON), d.auto]).toEqual([[], undefined, {}]);
  });
  it('gives way to hours you fill in, before or after the tick', () => {
    paintHour(d, MON, 6, 'gym'); paintHour(d, MON, 7, 'gym'); expect(set('r')).toEqual([]); expect(gym()).toEqual([6, 7]);
    d.hours = {}; d.auto = {}; set('r'); paintHour(d, MON, 6, 'gym'); paintHour(d, MON, 7, 'gym'); syncHours(d, MON);
    expect([gym(), guessed(d, 'gym', MON), whenOn(d, 'gym', MON)]).toEqual([[6, 7], false, { s: 6, e: 8 }]);
  });
  it('leaves an hour you gave to something else', () => { paintHour(d, MON, 18, 'code'); set('r'); expect([gym(), d.hours['2026-11-16'][18]]).toEqual([[19], 'code']); });
  it('is only for the plan’s own tasks, and only when it’s set', () => {
    expect(set('oil')).toEqual([]); expect(gym()).toEqual([]);
    delete d.archive.folders[0].usual; expect(set('r')).toEqual([]); expect(gym()).toEqual([]);
  });
});

describe('rest days and extras', () => {
  const EXTRA: PlanPart = { id: 'x', name: '50 star jumps', min: 0, steps: [], days: [1], extra: true };
  beforeEach(() => {
    d.archive.plans.f = [...PLAN, EXTRA]; d.archive.folders[0].usual = [18, 20]; d.events = [];
    d.routines.push({ id: 'r', cal: 'fit', title: 'Push', months: { '2026-11': [1] } }, { id: 'p', cal: 'fit', title: '50 Star jumps', months: { '2026-11': [1] } });
  });
  const set = (id: string, on = true) => { d.status['0|' + id] = on ? 'done' : 'todo'; syncHours(d, MON); };
  it('files an extra on its tick alone, with no hours', () => {
    set('p'); expect([names(MON), d.hours, nameOf(logOf(d, 'f', MON)!.parts)]).toEqual([['50 star jumps'], {}, '50 star jumps']);
    set('p', false); expect(names(MON)).toBeUndefined();
  });
  it('keeps the session and the extra apart, whichever comes first', () => {
    set('p'); set('r'); expect(names(MON)).toEqual(['Warm-up', 'Push', 'Stretch', '50 star jumps']);
    expect(nameOf(logOf(d, 'f', MON)!.parts)).toBe('Push');
    set('r', false); expect(names(MON)).toEqual(['50 star jumps']);
    set('r'); set('p', false); expect(names(MON)).toEqual(['Warm-up', 'Push', 'Stretch']);
  });
  it('adds an extra to a day you changed, and leaves the rest of it', () => {
    set('r'); const l = logOf(d, 'f', MON)!; l.parts = [part('own', 'Swim', 40)]; l.mine = true;
    set('p'); expect(names(MON)).toEqual(['Swim', '50 star jumps']); set('p', false); expect(names(MON)).toEqual(['Swim']);
  });
  it('files nothing from the plan on a rest day', () => {
    d.archive.folders[0].rest = [2]; paintHour(d, TUE, 6, 'gym'); expect(names(TUE)).toBeUndefined();
  });
});

describe('saving', () => {
  it('keeps plans and days through a save, and opens a copy made before they existed', () => {
    tick(MON); const back = merge(emptyState(), JSON.parse(body(d)));
    expect(back.archive).toEqual(d.archive);
    expect(merge(emptyState(), { archive: { folders: [], projects: {}, months: {} } }).archive).toMatchObject({ plans: {}, logs: {} });
  });
});

it('columns stay in order and even out', () => {
  expect(columns([10, 6, 10, 10, 6, 16], x => x)).toEqual([[10, 6], [10, 10], [6, 16]]);
  expect(columns([1, 2], x => x)).toEqual([[1], [2]]);
});
