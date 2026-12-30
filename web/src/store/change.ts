// Tessera · carrying out what lib/change.ts read, once you've pressed Apply, and taking it back with Undo. Each change does
// what its page would do by hand, through the same rules.
import type { Draft } from 'immer';
import { freePalette, routineDaysForKey, routineOn } from '../lib/data';
import { dateOf, fmtTime, keyOf, monthKey, daySummary } from '../lib/dates';
import { gymFolder, heavy, type Change } from '../lib/change';
import { planOf, weekdayOf } from '../lib/plan';
import type { Folder, PlanPart, Routine, Saved } from '../lib/types';
import { clock } from './clock';
import { data, PART_NAMES, update, useData } from './data';
import { backupBefore } from './persist';
import { fileDay, newProject, setCompleted, setPlan } from './rules';

type D = Draft<Saved>;
let seq = 0;
const id = (k: string) => k + Date.now() + (seq++ % 1000);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** the days of T's month before T, so a routine added today doesn't look missed on them */
const before = (T: number) => Array.from({ length: dateOf(T).getDate() - 1 }, (_, i) => T - 1 - i);
function addRoutine(d: D, title: string, cal: Routine['cal'], days: number[], T: number, url?: string) {
  d.routines.push({ id: id('r'), cal, title, months: { [monthKey(dateOf(T))]: days }, skip: before(T).filter(x => days.includes(weekdayOf(x))), ...(url ? { url } : {}) });
}
/** a routine on other days from today on; the days that have been stay as they were. No days at all ends it */
function setDays(r: Draft<Routine>, days: number[], T: number) {
  const mk = monthKey(dateOf(T)), was = before(T).filter(x => routineOn(r as Routine, dateOf(x))), old = routineDaysForKey(r as Routine, mk);
  Object.keys(r.months).forEach(m => { if (m > mk) delete r.months[m]; });
  // a month holds one set of weekdays, so this month keeps the old ones too and skips what doesn't count
  const all = [...new Set([...days, ...was.map(weekdayOf)])], next = new Date(dateOf(T).getFullYear(), dateOf(T).getMonth() + 1, 1), last = T + Math.round((+next - +dateOf(T)) / 864e5) - 1;
  const skip = new Set(r.skip || []);
  before(T).forEach(x => { if (was.includes(x)) skip.delete(x); else if (all.includes(weekdayOf(x))) skip.add(x); });
  for (let x = T; x <= last; x++) { if (days.includes(weekdayOf(x))) { if (!old.includes(weekdayOf(x))) skip.delete(x); } else if (all.includes(weekdayOf(x))) skip.add(x); }
  r.months[mk] = all; if (all.length !== days.length) r.months[monthKey(next)] = days;
  if (skip.size) r.skip = [...skip].sort((a, b) => a - b); else delete r.skip;
}
function endRoutine(d: D, rid: string, T: number) {
  const r = d.routines.find(x => x.id === rid); if (!r) return;
  setDays(r, [], T);
  if (!Object.values(r.months).some(m => m.length)) d.routines = d.routines.filter(x => x.id !== rid);
}

/** the folder the gym plan is in; made, with its Hours category, if there isn't one */
function gym(d: D, T: number): Draft<Folder> {
  const f = gymFolder(d as Saved); if (f) return d.archive.folders.find(x => x.id === f.id)!;
  let cat = d.cats.find(c => c.id === 'gym' || /gym|fitness|workout|exercise/i.test(c.name));
  if (!cat) { const p = freePalette(d.cats)[0]; cat = { id: 'gym', name: 'Gym', solid: p?.solid || '#34C759', fg: p?.fg || '#fff' }; d.cats.push(cat); }
  const made: Folder = { id: id('f'), name: 'Gym', ground: 'green', kind: 'month', cat: cat.id, created: keyOf(T) };
  d.archive.folders.push(made); return d.archive.folders[d.archive.folders.length - 1];
}
/** workouts go into the plan on their weekdays, taking the place of what was there, and each has a task of the same name */
function workouts(d: D, list: Extract<Change, { do: 'workout' }>[], T: number) {
  const f = gym(d, T); let plan: PlanPart[] = planOf(d as Saved, f.id).map(p => ({ ...p, steps: p.steps.map(s => [s[0], s[1]] as [string, string]), ...(p.days ? { days: [...p.days] } : {}) }));
  const taken = new Set(list.filter(c => !c.extra && c.days.length < 7).flatMap(c => c.days)), named = (p: PlanPart) => list.find(c => same(c.name, p.name) && !!c.extra === !!p.extra), touched = new Set<string>();
  plan.forEach(p => { if (p.days && !p.extra && p.days.some(x => taken.has(x))) { p.days = p.days.filter(x => !taken.has(x)); touched.add(p.name); } });
  plan = plan.filter(p => !p.days || p.days.length || named(p));
  list.forEach(c => {
    const every = c.days.length === 7 && !c.extra, was = plan.find(p => same(p.name, c.name) && !!p.extra === !!c.extra);
    if (was) { if (every) delete was.days; else was.days = c.only ? c.days : [...new Set([...(was.days || []), ...c.days])]; if (c.steps) was.steps = c.steps; if (c.min) was.min = c.min; }
    else {
      const p: PlanPart = { id: id('n'), name: c.name, min: c.min || 0, steps: c.steps || [], ...(every ? {} : { days: c.days }), ...(c.extra ? { extra: true } : {}) };
      let at = plan.length; if (p.days && !p.extra) plan.forEach((x, k) => { if (x.days && !x.extra) at = k + 1; });
      plan.splice(at, 0, p);
    }
    if (!every) touched.add(c.name);
  });
  const rest = (f.rest || []).filter(x => !taken.has(x)); if (rest.length) f.rest = rest; else delete f.rest;
  setPlan(d, f.id, plan);
  touched.forEach(name => {
    const days = plan.find(p => same(p.name, name))?.days || [], r = d.routines.find(x => same(x.title, name));
    if (r) { if (days.length) setDays(r, days, T); else endRoutine(d, r.id, T); } else if (days.length) addRoutine(d, name, 'fit', days, T);
  });
}

function carryOut(d: D, list: Change[]) {
  const T = clock().T, gymDays = list.filter((c): c is Extract<Change, { do: 'workout' }> => c.do === 'workout');
  if (gymDays.length) workouts(d, gymDays, T);
  list.forEach(c => {
    switch (c.do) {
      case 'task': return addRoutine(d, c.title, c.cal, c.days, T, c.url);
      case 'once': d.oneoffs.push({ id: id('o'), day: c.day, cal: c.cal, title: c.title, ...(c.s != null ? { s: c.s, time: fmtTime(c.s) } : {}), ...(c.url ? { url: c.url } : {}) }); return;
      case 'event': (c.days || [weekdayOf(c.day)]).forEach(wd => { const day = c.days ? T + ((wd - weekdayOf(T) + 7) % 7) : c.day; d.events.push({ id: id('e'), cal: c.cal, day, s: c.s, e: c.e, title: c.title, rep: c.days ? 'Weekly · ' + daySummary(c.days) : '', ...(c.url ? { url: c.url } : {}) }); }); return;
      case 'stop': {
        if (c.only != null) { [...d.routines, ...d.events].forEach(x => { if (c.ids.includes(x.id)) (x.skip = x.skip || []).push(c.only!); }); return; }
        if (c.kind === 'event') d.events = d.events.filter(x => !c.ids.includes(x.id)); else if (c.kind === 'oneoff') d.oneoffs = d.oneoffs.filter(x => !c.ids.includes(x.id));
        else {
          c.ids.forEach(x => endRoutine(d, x, T));
          const f = gymFolder(d as Saved), plan = f && planOf(d as Saved, f.id); if (f && plan?.some(p => p.days && same(p.name, c.title))) setPlan(d, f.id, plan.filter(p => !(p.days && same(p.name, c.title))));
        }
        return;
      }
      case 'tick': if (c.on) d.status[c.day + '|' + c.id] = 'done'; else delete d.status[c.day + '|' + c.id]; return;
      case 'name': {
        [...d.routines, ...d.events, ...d.oneoffs].forEach(x => { if (c.ids.includes(x.id)) { x.title = c.to; if ('short' in x) delete x.short; } });
        const f = gymFolder(d as Saved), plan = f && planOf(d as Saved, f.id); if (f && plan?.some(p => p.days && same(p.name, c.title))) setPlan(d, f.id, plan.map(p => (p.days && same(p.name, c.title) ? { ...p, name: c.to } : p)));
        return;
      }
      case 'days': { const r = d.routines.find(x => x.id === c.id); if (r) setDays(r, c.days, T);
        const f = gymFolder(d as Saved), plan = f && planOf(d as Saved, f.id); if (r && f && plan?.some(p => p.days && same(p.name, r.title))) setPlan(d, f.id, plan.map(p => (p.days && same(p.name, r.title) ? { ...p, days: c.days } : p))); return; }
      case 'move': { const e = c.kind === 'event' ? d.events.find(x => x.id === c.id) : undefined, o = c.kind === 'oneoff' ? d.oneoffs.find(x => x.id === c.id) : undefined;
        if (e) { if (c.day != null) e.day = c.day; if (c.s != null) { e.s = c.s; e.e = c.e ?? Math.min(24, c.s + 1); } }
        if (o) { if (c.day != null) o.day = c.day; if (c.s != null) { o.s = c.s; o.time = fmtTime(c.s); } } return; }
      case 'step': { const f = gymFolder(d as Saved); if (!f) return; setPlan(d, f.id, planOf(d as Saved, f.id).map(p => (p.id !== c.part ? p : { ...p, steps: c.on ? [...p.steps, c.step] : p.steps.filter(s => !(s[0] === c.step[0] && s[1] === c.step[1])) }))); return; }
      case 'rest': { const f = gym(d, T); f.rest = [...new Set([...(f.rest || []), ...c.days])]; setPlan(d, f.id, planOf(d as Saved, f.id)); return; }
      case 'usual': gym(d, T).usual = [c.s, c.e]; return;
      case 'file': {
        let f = c.book ? d.archive.folders.find(x => x.of === 'books') : undefined;
        if (c.book && !f) { f = { id: id('f'), name: 'Books', ground: 'kraft', kind: 'projects', of: 'books', created: keyOf(T) }; d.archive.folders.push(f); }
        newProject(d, c.name, f as Folder | undefined); return;
      }
      case 'close': return setCompleted(d, c.id, true);
      case 'log': d.archive.projects[c.id]?.entries.push([keyOf(T), c.text]); return;
      case 'hours': c.spans.forEach(([D, a, b]) => { const k = keyOf(D), cells = d.hours[k] || (d.hours[k] = Array(24).fill(null)); for (let h = a; h < b; h++) { cells[h] = c.cat; delete d.auto[k + '|' + h]; } fileDay(d, D); }); return;
      case 'cat': { const p = freePalette(d.cats)[0]; if (p) d.cats.push({ id: id('c'), name: c.name, solid: p.solid, fg: p.fg, custom: true }); return; }
    }
  });
}

/** what Undo needs: how each part stood before and after */
export interface Undo { was: Saved; now: Saved }
let backed = -1;
/** makes the changes. A backup comes first: for the first ones of the day, and for any that take something away */
export async function apply(list: Change[]): Promise<Undo> {
  const T = clock().T;
  if (backed !== T || list.length > 4 || list.some(heavy)) { await backupBefore('before-ask'); backed = T; }
  const was = data();
  update(d => { carryOut(d, list); });
  await new Promise(r => setTimeout(r)); // the hours follow the tasks a moment later (keepHoursInStep)
  return { was, now: data() };
}
/** puts back what the changes touched, if nothing else has changed those parts since */
export function undo(u: Undo): boolean {
  const cur = data(), touched = PART_NAMES.filter(k => u.was[k] !== u.now[k]);
  if (touched.some(k => cur[k] !== u.now[k])) return false;
  useData.setState({ d: { ...cur, ...Object.fromEntries(touched.map(k => [k, u.was[k]])) } as Saved });
  return true;
}
