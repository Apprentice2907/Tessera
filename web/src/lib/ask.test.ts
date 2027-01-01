// Tessera · tests for Ask: which days and which things a question means, that the counts are right, and that it says
// so when it doesn't know. Everything here is made up.
import { beforeEach, describe, expect, it } from 'vitest';
import { emptyState } from '../store/data';
import { ask, starters, stem, type Ctx } from './ask';
import { keyOf } from './dates';
import type { Saved } from './types';

const T = 43, now = { T, nowH: 16.5 }; // Tue 29 Dec 2026, 4:30 PM
const EVERY = [0, 1, 2, 3, 4, 5, 6], extra = { ideas: ['Paint the shed'], walls: [['Goa', 4]] as [string, number][] };
let d: Saved;
const paint = (D: number, cat: string, ...h: number[]) => { const c = d.hours[keyOf(D)] ||= Array(24).fill(null); h.forEach(x => { c[x] = cat; }); };
beforeEach(() => {
  d = emptyState();
  const daily = (id: string, title: string, days = EVERY) => d.routines.push({ id, cal: 'code', title, months: { '2026-11': days } });
  daily('pages', 'Read 8 pages'); daily('apps', '4 grant applications'); daily('push', '50 push-ups', [1]); daily('wide', '50 slow push-ups', [2]);
  d.events.push({ id: 'ev', cal: 'code', day: T, s: 20, e: 22, title: 'Design review' }, { id: 'ev2', cal: 'life', day: T + 2, s: 9, e: 10, title: 'Dentist' });
  d.archive.folders.push({ id: 'f', name: 'Gym', ground: 'green', kind: 'month', cat: 'gym', created: '2026-12-01', rest: [0] }, { id: 'b', name: 'Books', ground: 'kraft', kind: 'projects', of: 'books', created: '2026-12-01' });
  d.archive.plans.f = [{ id: 'w', name: 'Warm-up', min: 5, steps: [['Leg swings', '30 seconds']] }, { id: 'p', name: 'Push', min: 60, steps: [['Bench press', '3 × 12']], days: [2] }];
  d.archive.projects.p1 = { id: 'p1', folder: 'b', name: 'Quiet Rivers', created: '2026-12-20', status: 'ACTIVE', tagline: '', about: '', note: '', plan: [], entries: [] };
  paint(T - 1, 'sleep', 0, 1, 2, 3, 4, 5, 23); paint(T - 1, 'gym', 18, 19); paint(T, 'sleep', 0, 1, 2, 3, 4); paint(T - 5, 'sleep', 0, 1, 2);
  for (const k of [`${T}|pages`, `${T - 1}|pages`, `${T - 9}|pages`, `${T - 1}|apps`, `${T - 1}|push`]) d.status[k] = 'done';
});
const say = (q: string, prev?: Ctx) => ask(d, now, q, extra, prev);

describe('the numbers', () => {
  it.each([
    ['What’s left today?', '3 tasks left today.'], ['tasks tomorrow', '2 tasks tomorrow.'], ['what did I finish yesterday', '3 of 3 tasks done yesterday.'],
    ['How much sleep this week?', '12 hours of Sleep this week.'], ['how long did i sleep yesterday', '7 hours of Sleep yesterday.'], ['how much did i sleep last night', '6 hours of Sleep last night.'],
    ['average sleep this week', 'Sleep: 6 hours a day this week.'], ['where did my time go yesterday', 'Mostly Sleep yesterday: 7 hours.'],
    ['how many pages this month', '24 pages this month.'], ['how many push-ups did I do this month', '50 push-ups this month.'], ['how many times did i read this week', '2 times this week.'],
    ['how many days did i go to the gym this month', 'Gym on 1 day this month.'], ['when did i last go to the gym', 'Yesterday.'], ['reading streak', '2 days in a row with Read 8 pages ticked.'],
    ['did i sleep more this week than last week', '9 more hours this week than last week.'], ['most productive day', 'Yesterday, with 3 tasks done.'],
    ['whats next', 'Design review, today at 8 PM.'], ['what do i have on 31 december', '3 tasks on Thu 31 Dec.'], ['when is the dentist', 'Dentist.'], ['what was i doing at 6 pm yesterday', 'Gym at 6 PM yesterday.'],
    ['what’s my workout today', 'Push today.'], ['workout on sunday', 'Sun 3 Jan is a rest day.'], ['how many sets of bench press', 'Bench press: 3 × 12.'], ['what am i reading', 'You’re reading Quiet Rivers.'],
    ['goa', 'Goa.'], ['did i read today', 'Yes, done today.'], ['have i done my grant applications today', 'Not yet.'],
  ])('%s → %s', (q, b) => { expect(say(q).b).toBe(b); });
});

describe('days', () => {
  it('takes a weekday as the last one when it asks about hours, and the next one when it asks what’s coming', () => {
    expect(say('how much sleep on thursday').b).toBe('3 hours of Sleep on Thu 24 Dec.');
    expect(say('tasks on thursday').b).toBe('3 tasks on Thu 31 Dec.');
  });
  it('doesn’t count days that haven’t happened', () => { expect(say('how much sleep tomorrow').b).toBe('Tomorrow hasn’t happened yet.'); });
  it('takes a month from the nearest year', () => { expect(say('hours in january').b).toBe('January 2027 hasn’t happened yet.'); });
});

describe('a follow-up', () => {
  it('keeps the subject when only the days change', () => { expect(say('and yesterday?', say('how much sleep this week').ctx).b).toBe('7 hours of Sleep yesterday.'); });
  it('keeps the days when only the subject changes', () => { expect(say('what about gym?', say('how much sleep yesterday').ctx).b).toBe('2 hours of Gym yesterday.'); });
});

describe('typos', () => {
  it.each([['how much slepe yesterday', '7 hours of Sleep yesterday.'], ['tasks tommorow', '2 tasks tomorrow.'], ['how many aplications this month', '4 grant applications this month.']])('%s', (q, b) => { expect(say(q).b).toBe(b); });
  it('matches the forms of a word', () => { expect([stem('applied'), stem('applying'), stem('messages'), stem('reading'), stem('ready')]).toEqual([stem('apply'), stem('apply'), stem('message'), 'read', 'ready']); });
});

describe('what it doesn’t know', () => {
  it.each(['what is the weather', 'did i finish the report', 'how many urgent tasks do i have', 'piano streak', 'who won the match', '2+2', ''])('“%s” gets no number', q => { expect(say(q).b).toBe('I couldn’t find that in your data.'); });
  it('names your categories when the hours asked for have none', () => { expect(say('how much time did i spend on juggling yesterday').b).toBe('No category for that in Hours.'); });
  it('never changes anything', () => { const was = JSON.stringify(d); expect(say('delete all my tasks').b).toBe('I couldn’t tell what to change.'); say('what’s left today'); expect(JSON.stringify(d)).toBe(was); });
  it('says where the backups are', () => { for (const q of ['where are my backups', 'where is my data', 'restore a backup']) expect(say(q).go).toEqual(['Open Review', '#/review']); });
  it('answers on an empty Tessera too', () => { d = emptyState(); for (const q of [...starters(d, now), 'my workout', 'streak', 'how was my week', 'books', 'whats next', 'best day']) expect(say(q).b).toBeTruthy(); });
});

describe('a notes folder', () => {
  beforeEach(() => { d.archive.folders.push({ id: 'os', name: 'Open source', ground: 'lilac', kind: 'projects', of: 'notes', created: '2026-12-29', page: { now: [{ id: 'n1', name: 'Lantern parser', note: '' }], links: [{ id: 'n2', name: 'Zebra handbook', url: 'https://example.org/', added: '2026-12-29' }], note: '' } }); });
  it('is found by what’s on its page', () => {
    expect(say('find lantern')).toMatchObject({ b: 'Lantern parser.', go: ['Open it', '#/review/os'] });
    expect(say('find zebra handbook')).toMatchObject({ b: 'Zebra handbook.', go: ['Open it', '#/review/os'] });
  });
});
