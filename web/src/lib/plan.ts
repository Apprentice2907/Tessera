// Tessera · plans: what a day of a monthly folder is made of (a warm-up, a run, the day's exercises), and the pure
// helpers over it. The plan is one list of parts; a part with `days` is only for those weekdays, the rest are for every day.
import { keyOf, dateOf } from './dates';
import { hoursOn } from './data';
import type { DayLog, Folder, PlanPart, Saved } from './types';

export const planOf = (d: Saved, fid: string): PlanPart[] => d.archive.plans[fid] || [];
export const logKey = (fid: string, D: number) => fid + '|' + keyOf(D);
export const logOf = (d: Saved, fid: string, D: number): DayLog | undefined => d.archive.logs[logKey(fid, D)];

/** a plan's parts for a weekday (getDay), in order */
export const partsFor = (plan: PlanPart[], wd: number) => plan.filter(p => !p.days || p.days.includes(wd));
/** a folder's plan for a weekday; nothing on its rest days */
export const planOn = (d: Saved, f: Folder, wd: number) => (f.rest?.includes(wd) ? [] : partsFor(planOf(d, f.id), wd));
export const copyPart = (p: PlanPart): PlanPart => ({ ...p, steps: p.steps.map(s => [s[0], s[1]]), ...(p.days ? { days: [...p.days] } : {}) });
export const minutes = (parts: PlanPart[]) => parts.reduce((n, p) => n + p.min, 0);
/** what the day is called: the parts that are its own ("Legs + Core"), or its extras if that's all there was */
export const nameOf = (parts: PlanPart[]) => { const own = parts.filter(p => p.days), main = own.filter(p => !p.extra); return (main.length ? main : own).map(p => p.name).join(', '); };

/** the folder a task with no time belongs to: its plan has a part of that name for the weekday, or it's called what the folder is */
export function folderFor(d: Saved, title: string, D: number): Folder | undefined {
  const t = title.trim().toLowerCase();
  return d.archive.folders.find(f => f.kind === 'month' && planOf(d, f.id).length > 0
    && (f.name.toLowerCase() === t || planOn(d, f, weekdayOf(D)).some(p => p.days && !p.extra && p.name.toLowerCase() === t)));
}
/** true when the day's hours are only the folder's usual time, not hours you filled in */
export const guessed = (d: Saved, cat: string | undefined, D: number) => Object.entries(d.auto).some(([k, a]) => k.startsWith(keyOf(D) + '|') && a.guess && a.cat === cat);

// ---------- steps as text: a line each, "Bench press – 3 × 12"; a line that ends in a colon is a heading ----------
export const isHeading = (s: [string, string]) => !s[1] && s[0].endsWith(':');
export function readSteps(text: string): [string, string][] {
  return text.split('\n').map(l => l.trim().replace(/^(?:\d+[.)]|[*•-])\s+/, '').trim()).filter(Boolean).map(l => {
    const m = /^(.+?)(?:\s*[–—]\s*|\s+-\s+|:\s+)(.+)$/.exec(l);
    return m ? [m[1].trim(), m[2].trim()] : [l, ''];
  });
}
export const writeSteps = (steps: [string, string][]) => steps.map(([a, b]) => (b ? `${a} – ${b}` : a)).join('\n');

/** when a category's first stretch of hours ran that day, to the minute if a task filled it in; null for an hour stamped in Review */
export function whenOn(d: Saved, cat: string | undefined, D: number): { s: number; e: number } | null {
  const cells = hoursOn(d, D), a = cat ? cells.indexOf(cat) : -1;
  if (a < 0) return null;
  const by = d.auto[keyOf(D) + '|' + a];
  if (by?.id === 'stamp') return null;
  const ev = by && d.events.find(x => x.id === by.id);
  if (ev && Math.floor(ev.s) === a) return { s: ev.s, e: ev.e };
  let b = a; while (b < 24 && cells[b] === cat) b++;
  return { s: a, e: b };
}

/** the parts in up to three columns, still in order, with the columns as even as they go */
export function columns<T>(list: T[], size: (x: T) => number, n = 3): T[][] {
  if (list.length <= n) return list.map(x => [x]);
  let best: T[][] = [], low = Infinity;
  const go = (from: number, left: number, cols: T[][], tall: number) => {
    if (tall >= low) return;
    if (left === 1) { const rest = list.slice(from), t = Math.max(tall, rest.reduce((s, x) => s + size(x), 0)); if (t < low) { low = t; best = [...cols, rest]; } return; }
    let sum = 0;
    for (let i = from; i <= list.length - left; i++) { sum += size(list[i]); go(i + 1, left - 1, [...cols, list.slice(from, i + 1)], Math.max(tall, sum)); }
  };
  go(0, n, [], 0);
  return best;
}
export const weekdayOf = (D: number) => dateOf(D).getDay();

/** a list of parts with one saved, added, taken out (null) or moved up past the one shown before it */
export function change(list: PlanPart[], q: PlanPart | null, id: string, up?: boolean, wd?: number): PlanPart[] {
  const out = list.map(copyPart), i = out.findIndex(p => p.id === id);
  if (up) { let j = i - 1; while (j > 0 && wd != null && out[j].days && !out[j].days!.includes(wd)) j--; if (j >= 0) out.splice(j, 0, ...out.splice(i, 1)); return out; }
  if (!q) { if (i >= 0) out.splice(i, 1); return out; }
  if (i >= 0) { out[i] = copyPart(q); return out; }
  // a new weekday part goes where the other weekdays have theirs, so it falls in the same place in the day
  let at = out.length; if (q.days) out.forEach((p, k) => { if (p.days) at = k + 1; });
  out.splice(at, 0, copyPart(q)); return out;
}
