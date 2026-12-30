// Tessera · tests for the task sorter: which category a title goes to, what it learns, and the times it reads.
import { describe, expect, it } from 'vitest';
import { emptyState } from '../store/data';
import { sortTask, sortTeach, sortTime } from './sort';
import type { CalId } from './types';

const cal = (title: string, d = emptyState()) => sortTask(d, title).cal;

describe('sorting by the words it knows', () => {
  it.each<[string, CalId]>([
    ['4 DSA problems', 'code'], ['Apply to 3 internships', 'code'], ['Send the report', 'code'],
    ['Leg day', 'fit'], ['Morning drink', 'fit'], ['Walk the dog', 'fit'],
    ['Painting', 'cre'], ['Edit video', 'cre'],
    ['Call mom', 'life'], ['Pay rent', 'life'], ['Read aloud', 'life'],
  ])('%s → %s', (title, want) => { expect(sortTask(emptyState(), title)).toMatchObject({ cal: want, sure: true }); });

  it('ignores capitals, punctuation and extra spaces', () => {
    expect(cal('  LEG   day ')).toBe('fit');
    expect(cal('Internship: apply!')).toBe('code');
  });
  // Known bug: a phrase is only found with a space after it. Once that's fixed this starts passing, and Vitest asks for `.fails` to be taken off.
  it.fails('finds a phrase with punctuation right after it', () => { expect(cal('Leg day!')).toBe('fit'); });
  it('counts a phrase over its words: watering plants is not a Health drink', () => {
    expect(sortTask(emptyState(), 'Water plants')).toMatchObject({ cal: 'life', why: '“water plants”' });
  });
  it('is not sure of a loose verb, or of nothing at all', () => {
    expect(sortTask(emptyState(), 'Buy')).toMatchObject({ cal: 'life', sure: false });
    expect(sortTask(emptyState(), 'xyzzy')).toMatchObject({ cal: 'life', sure: false, why: 'nothing it knows yet' });
    expect(sortTask(emptyState(), '')).toMatchObject({ cal: 'life', sure: false });
  });
});

describe('sorting by your own tasks', () => {
  it('uses the calendar as examples', () => {
    const d = emptyState();
    expect(cal('Zumba class', d)).toBe('life');
    d.routines.push({ id: 'r1', cal: 'fit', title: 'Zumba evening', months: {} });
    expect(sortTask(d, 'Zumba class')).toMatchObject({ cal: 'fit', why: 'like “Zumba evening”' });
  });
  it('lets what you taught it win over the words it knows', () => {
    const d = emptyState();
    expect(cal('Guitar', d)).toBe('cre');
    sortTeach(d.sort, 'Guitar', 'life');
    expect(sortTask(d, 'guitar')).toMatchObject({ cal: 'life', sure: true, why: 'you filed “guitar” as Life' });
  });
  it('keeps one answer per title, the newest', () => {
    const learned: [string, CalId][] = [];
    sortTeach(learned, 'Guitar', 'life'); sortTeach(learned, 'Chess', 'life'); sortTeach(learned, ' GUITAR ', 'cre');
    expect(learned).toEqual([['chess', 'life'], ['guitar', 'cre']]);
  });
  it('skips an empty title, and forgets the oldest past 300', () => {
    const learned: [string, CalId][] = [];
    sortTeach(learned, '   ', 'life');
    expect(learned).toEqual([]);
    for (let i = 0; i < 305; i++) sortTeach(learned, 'task ' + i, 'code');
    expect(learned).toHaveLength(300);
    expect(learned[0][0]).toBe('task 5');
  });
});

describe('reading a time out of a title', () => {
  it.each<[string, number, string]>([
    ['Gym at 7am', 7, 'Gym'], ['call mom 6:30 pm', 18.5, 'call mom'], ['standup 18:30', 18.5, 'standup'],
    ['Lunch at 12pm', 12, 'Lunch'], ['Sleep at 12am', 0, 'Sleep'], ['Call at 7am about rent', 7, 'Call about rent'],
  ])('%s → %d', (text, s, title) => { expect(sortTime(text)).toEqual({ s, title }); });
  it('takes a bare 1 to 7 as the afternoon or evening', () => {
    expect(sortTime('Run at 6')?.s).toBe(18);
    expect(sortTime('Tea @ 5')?.s).toBe(17);
    expect(sortTime('Standup at 8')?.s).toBe(8);
  });
  it('keeps a title that is only a time', () => { expect(sortTime('at 7pm')).toEqual({ s: 19, title: 'at 7pm' }); });
  it.each(['Gym', 'Run at 5 km', 'Read for 20 min', 'Finish 3 pages', 'Lunch 13pm', 'Ratio 3:75', 'Plan 24:00', 'Meet at 25'])('finds none in “%s”', text => { expect(sortTime(text)).toBeNull(); });
});
