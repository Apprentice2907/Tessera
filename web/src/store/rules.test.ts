// Tessera · tests for the hours rules: finishing a timed task fills its hours in, taking the tick off gives them back,
// and hours you painted yourself are never touched.
import { beforeEach, describe, expect, it } from 'vitest';
import { catHours, hoursOn } from '../lib/data';
import { keyOf } from '../lib/dates';
import type { CalEvent, CalId, Saved } from '../lib/types';
import { useClock } from './clock';
import { data, emptyState, update, useData } from './data';
import { hoursCat, keepHoursInStep, logUpdate, newProject, paintHour, recentProjects, setCompleted, syncHours, toggleCatDay, turnFolder } from './rules';

const DAY = 0; // Mon 16 Nov 2026
const event = (id: string, cal: CalId, s: number, e: number, title: string, more: Partial<CalEvent> = {}): CalEvent => ({ id, cal, day: DAY, s, e, title, rep: '', ...more });
/** the hours that are filled in, as { hour: category } */
const filled = (d: Saved, D = DAY) => Object.fromEntries(hoursOn(d, D).flatMap((c, h) => (c ? [[h, c]] : [])));
const tick = (d: Saved, id: string, D = DAY) => { d.status[`${D}|${id}`] = 'done'; return syncHours(d, D); };
const untick = (d: Saved, id: string, D = DAY) => { d.status[`${D}|${id}`] = 'todo'; return syncHours(d, D); };

let d: Saved;
beforeEach(() => { d = emptyState(); });

describe('which hours a task counts as', () => {
  it.each<[string, CalId, string]>([
    ['Gym — Legs', 'fit', 'gym'], ['Football', 'fit', 'sport'], ['Standup', 'code', 'code'], ['Japanese', 'life', 'study'],
    ['Read a book', 'life', 'study'], ['Painting', 'cre', 'create'], ['Groceries', 'life', 'life'],
  ])('%s → %s', (title, cal, want) => { expect(hoursCat(d, { title, cal })).toBe(want); });
  it('is none when that category was deleted', () => {
    d.cats = d.cats.filter(c => c.id !== 'gym');
    expect(hoursCat(d, { title: 'Gym', cal: 'fit' })).toBeNull();
  });
  // Known bug: the rule looks for "read" anywhere in the title, so these count as Study.
  // Once hoursCat matches whole words these start passing, and Vitest asks for `.fails` to be taken off.
  it.fails.each<[string, CalId, string]>([['Get ready', 'life', 'life'], ['Buy bread', 'life', 'life'], ['Spreadsheet', 'code', 'code']])('%s → %s', (title, cal, want) => {
    expect(hoursCat(d, { title, cal })).toBe(want);
  });
});

describe('finishing a task', () => {
  it('fills its hours in and says so', () => {
    d.events.push(event('e1', 'code', 9, 12, 'Deep work'));
    expect(tick(d, 'e1')).toEqual(['9 AM–12 PM as Coding']);
    expect(filled(d)).toEqual({ 9: 'code', 10: 'code', 11: 'code' });
  });
  it('fills whole hours for one that starts or ends part way, and stops at midnight', () => {
    d.events.push(event('e1', 'code', 20.5, 22.25, 'Contest'), event('e2', 'life', 23.5, 24, 'Late call'));
    tick(d, 'e1'); tick(d, 'e2');
    expect(filled(d)).toEqual({ 20: 'code', 21: 'code', 22: 'code', 23: 'life' });
    expect(hoursOn(d, DAY)).toHaveLength(24);
  });
  it('gives a one-off with a time an hour, and one without a time none', () => {
    d.oneoffs.push({ id: 'o1', day: DAY, cal: 'life', title: 'Call mom', s: 18 }, { id: 'o2', day: DAY, cal: 'code', title: 'Apply' });
    tick(d, 'o1'); expect(tick(d, 'o2')).toEqual([]);
    expect(filled(d)).toEqual({ 18: 'life' });
  });
  it('counts both hours of a one-off that starts at half past', () => {
    d.oneoffs.push({ id: 'o1', day: DAY, cal: 'life', title: 'Call mom', s: 18.5 });
    tick(d, 'o1');
    expect(filled(d)).toEqual({ 18: 'life', 19: 'life' });
  });
  it('does nothing while it is only started', () => {
    d.events.push(event('e1', 'fit', 7, 8, 'Gym'));
    d.status['0|e1'] = 'prog';
    expect(syncHours(d, DAY)).toEqual([]);
    expect(filled(d)).toEqual({});
  });
  it('fills only the day it was ticked on when it repeats every week', () => {
    d.events.push(event('e1', 'fit', 7, 8, 'Gym', { rep: 'Weekly · Mon' }));
    tick(d, 'e1', 7);
    expect(filled(d, 7)).toEqual({ 7: 'gym' });
    expect(filled(d, 0)).toEqual({});
  });
  it('changes nothing the second time', () => {
    d.events.push(event('e1', 'fit', 7, 8, 'Gym'));
    tick(d, 'e1');
    const before = structuredClone(d);
    expect(syncHours(d, DAY)).toEqual([]);
    expect(d).toEqual(before);
  });
});

describe('taking it back', () => {
  beforeEach(() => { d.events.push(event('e1', 'code', 9, 11, 'Deep work')); });
  it('clears the hours it filled', () => {
    tick(d, 'e1'); untick(d, 'e1');
    expect(filled(d)).toEqual({});
    expect(d.auto).toEqual({});
  });
  it('clears them when the task is deleted too', () => {
    tick(d, 'e1'); d.events = []; syncHours(d, DAY);
    expect(filled(d)).toEqual({});
  });
  it('leaves the hours of another day alone', () => {
    d.events[0].rep = 'Weekly · Mon';
    tick(d, 'e1', 0); tick(d, 'e1', 7); untick(d, 'e1', 7);
    expect(filled(d, 0)).toEqual({ 9: 'code', 10: 'code' });
    expect(filled(d, 7)).toEqual({});
  });
});

describe('hours you painted', () => {
  beforeEach(() => { d.events.push(event('e1', 'code', 9, 11, 'Deep work')); });
  it('are not covered by a finished task', () => {
    paintHour(d, DAY, 9, 'study');
    expect(tick(d, 'e1')).toEqual(['10 AM as Coding']);
    expect(filled(d)).toEqual({ 9: 'study', 10: 'code' });
  });
  it('stay when the tick comes off', () => {
    tick(d, 'e1'); paintHour(d, DAY, 9, 'study'); untick(d, 'e1');
    expect(filled(d)).toEqual({ 9: 'study' });
  });
  it('clear when painted the same again', () => {
    paintHour(d, DAY, 5, 'sleep'); paintHour(d, DAY, 5, 'sleep');
    expect(filled(d)).toEqual({});
  });
});

describe('stamping a day in Review', () => {
  it('adds an hour at 7 AM, and takes it off again', () => {
    expect(toggleCatDay(d, 'gym', DAY)).toBe(true);
    expect(filled(d)).toEqual({ 7: 'gym' });
    expect(catHours(d, 'gym', DAY)).toBe(1);
    expect(toggleCatDay(d, 'gym', DAY)).toBe(false);
    expect(filled(d)).toEqual({});
    expect(d.auto).toEqual({});
  });
  it('takes the next free hour when 7 AM is used', () => {
    paintHour(d, DAY, 7, 'life'); toggleCatDay(d, 'gym', DAY);
    expect(filled(d)).toEqual({ 7: 'life', 8: 'gym' });
  });
  it('borrows 7 AM on a full day and gives it back', () => {
    d.hours[keyOf(DAY)] = Array(24).fill('sleep');
    toggleCatDay(d, 'gym', DAY);
    expect(hoursOn(d, DAY)[7]).toBe('gym');
    toggleCatDay(d, 'gym', DAY);
    expect(hoursOn(d, DAY)).toEqual(Array(24).fill('sleep'));
  });
  it('is not undone by the task rules', () => {
    toggleCatDay(d, 'gym', DAY); syncHours(d, DAY);
    expect(filled(d)).toEqual({ 7: 'gym' });
  });
});

describe('completing a book or a project', () => {
  beforeEach(() => {
    useClock.setState({ T: DAY });
    d.archive.folders.push({ id: 'fb', name: 'Books', ground: 'kraft', kind: 'projects', of: 'books', created: keyOf(DAY) });
  });
  const book = () => newProject(d, 'A book', d.archive.folders[0]).id;
  it('keeps the day it was completed, and forgets it when opened again', () => {
    const id = book();
    setCompleted(d, id, true);
    expect(d.archive.projects[id]).toMatchObject({ status: 'DONE', ended: keyOf(DAY) });
    setCompleted(d, id, false);
    expect(d.archive.projects[id].status).toBe('ACTIVE');
    expect(d.archive.projects[id]).not.toHaveProperty('ended');
  });
  it('takes it off the projects Today offers', () => {
    const id = book();
    expect(recentProjects(d).map(p => p.id)).toEqual([id]);
    setCompleted(d, id, true);
    expect(recentProjects(d)).toEqual([]);
  });
  it('a new project logged from Today never lands among the books', () => {
    expect(logUpdate(d, 'Website: new header')).toMatchObject({ ok: true, made: true, folder: 'Projects' });
  });
});

describe('a notes folder', () => {
  const f = () => d.archive.folders[0];
  beforeEach(() => {
    useClock.setState({ T: DAY });
    d.archive.folders.push({ id: 'os', name: 'Open source', ground: 'lilac', kind: 'month', cat: 'study', created: keyOf(DAY) });
    d.archive.months['os|2026-11'] = { note: 'kept', also: [] };
  });
  it('comes from a monthly one and goes back, with nothing lost either way', () => {
    turnFolder(d, 'os', 'notes');
    expect(f()).toMatchObject({ of: 'notes', cat: 'study', page: { now: [], links: [], note: '' } });
    f().page!.note = 'mine';
    turnFolder(d, 'os', 'month', 'study');
    expect(f()).toMatchObject({ kind: 'month', cat: 'study' });
    expect(f()).not.toHaveProperty('of');
    expect(d.archive.months['os|2026-11'].note).toBe('kept');
    turnFolder(d, 'os', 'notes');
    expect(f().page!.note).toBe('mine');
  });
  it('leaves the hours as they are, and files no days from them', () => {
    turnFolder(d, 'os', 'notes');
    d.archive.plans.os = [{ id: 'p', name: 'Read issues', min: 30, steps: [] }];
    toggleCatDay(d, 'study', DAY);
    expect(catHours(d, 'study', DAY)).toBe(1);
    expect(d.archive.logs).toEqual({});
  });
  it('is never turned from a folder that holds files', () => {
    d.archive.folders[0] = { id: 'os', name: 'Books', ground: 'kraft', kind: 'projects', of: 'books', created: keyOf(DAY) };
    turnFolder(d, 'os', 'notes');
    expect(f().of).toBe('books');
  });
  it('takes no project files, even when one is logged to it by name', () => {
    turnFolder(d, 'os', 'notes');
    expect(logUpdate(d, 'Open source · Parser: first fix')).toMatchObject({ ok: true, folder: 'Projects' });
    expect(newProject(d, 'Another').folder).not.toBe('os');
  });
});

it('the open app fills hours by itself when a task is ticked, on the saved state', async () => {
  useClock.setState({ T: DAY });
  useData.setState({ d: emptyState() });
  keepHoursInStep();
  update(s => { s.events.push(event('e1', 'fit', 7, 8, 'Gym')); });
  update(s => { s.status['0|e1'] = 'done'; });
  await Promise.resolve();
  expect(filled(data())).toEqual({ 7: 'gym' });
  update(s => { s.status['0|e1'] = 'todo'; });
  await Promise.resolve();
  expect(filled(data())).toEqual({});
});
