// Tessera · Ask: answers a typed question from the saved data. It works by rules, on this device: it finds what the
// question is about (tasks, hours, the calendar, a workout, a book) and which days, then counts. Nothing is sent
// anywhere, and it only reads (lib/change.ts reads what to change). When it can't tell, it says so; it never guesses a number.
import { CALS, calColor, catHours, doneOn, eventsOn, hoursOn, pageOf, routineDaysForKey, statusOf, streak, tasksForDay } from './data';
import { DAY_LONG, DAY_NAMES, MON3, MONTHS, dateOf, dayIdx, daySummary, fmtHour, fmtTime, fromKey, inHM, monthKey, plural, shortDate, weekStart } from './dates';
import { isHeading, logOf, minutes, nameOf, planOf, planOn, weekdayOf } from './plan';
import type { Change } from './change';
import type { CalId, Cat, Folder, Project, Saved } from './types';

/** sub is a muted line under the row */
export interface Row { sub?: string; t: string; v?: string; c?: string; st?: 'todo' | 'prog' | 'done'; w?: number }
/** b is the answer, s the muted line after it; go opens the page it came from; next are questions to ask from here;
 *  miss: it didn't understand, or doesn't have it; changes: it's a card of changes, waiting for Apply (lib/change.ts) */
export interface Answer { b: string; s?: string; rows?: Row[]; go?: [string, string]; next?: string[]; ctx?: Ctx; miss?: boolean; changes?: Change[] }
export interface Now { T: number; nowH: number }
/** what isn't in the saved state: the notes on the Ideas board, and each wall with how much hangs on it */
export interface Extra { ideas: string[]; walls: [string, number][] }
interface Range { from: number; to: number; say: string; night?: boolean }
type Kind = 'help' | 'write' | 'thanks' | 'next' | 'contests' | 'streak' | 'recap' | 'best' | 'books' | 'projects' | 'ideas' | 'walls' | 'last' | 'plan' | 'steps' | 'at' | 'times' | 'hours' | 'calendar' | 'tasks' | 'find';
/** what the last answer was about, so "and yesterday?" works */
export interface Ctx { kind: Kind; about: string; range?: Range }

// ---------- words ----------
const list = (s: string) => s.split(' ');
// words that ask, rather than say what about
const STOP = new Set(list('a an the i im ive my me mine we you your it its this that these those there here is are was were am be been being do does did done doing have has had having of to in on at for from by with and or but so if as into than then what whats when whens which who where wheres why how hows much many often long most more less least first last next past previous today tonight tomorrow yesterday night morning afternoon evening now day days daily week weeks weekly weekend month months monthly year time times hour hours minute minutes task tasks todo todos left pending remaining remain unfinished finish finished complete completed tick ticked get got go going went gone show tell give list see find search look about any all every each per average total so far ever yet still already just only up can could will would should shall need want please spend spent take took start started happen happened please ok not no yes many calendar event events productive busiest best plan planned schedule scheduled due since until ago also too back out over between recap summary summarise summarize overview streak streaks row far exercise exercises workout workouts set sets rep reps meeting meetings appointment appointments class free busy waste wasted log logged paint painted productive compare compared versus vs same really'));
const KEYS = list('contest contests meeting meetings workout workouts exercise exercises project projects book books reading ideas walls memory memories january february march april june july august september october november december monday tuesday wednesday thursday friday saturday sunday');
const SAME = ['sleep slept sleeping nap', 'gym workout workouts trained training exercise exercised', 'coding coded code programming', 'study studied studying', 'meals eating ate chores', 'social instagram scrolling scrolled', 'office work worked working', 'sport sports football cricket'].map(list);
const words = (s: string): string[] => s.toLowerCase().replace(/['’]/g, '').match(/[a-z0-9]+/g) || [];
/** a word's stem, close enough to match "applied" with "apply" and "messages" with "message" */
export function stem(w: string) {
  if (w.length < 5 || w === 'ready') return w.replace(/(?<=..)s$/, '');
  const s = w.replace(/(?:ying|ied|ies|y)$/, '').replace(/(?:ing|ed|es|s|e)$/, '');
  return (s.length < 3 ? w : s).replace(/([bdgmnprt])\1$/, '$1');
}
/** the words that say what it's about: no asking words, no small numbers */
export const stems = (s: string) => [...new Set(words(s).filter(w => !STOP.has(w) && !/^\d{1,3}$/.test(w)).map(stem))];

// one letter wrong, missing, extra or swapped counts as 1
export function apart(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2: number[] = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const r = [i];
    for (let j = 1; j <= b.length; j++) {
      r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p2[j - 2] + 1);
    }
    p2 = p; p = r;
  }
  return p[b.length];
}
/** the question in small letters with its typos put right, using the words Tessera and your data know */
function tidy(d: Saved, raw: string, extra: Extra) {
  const known = new Set([...STOP, ...KEYS, ...SAME.flat(), ...[...titles(d).map(t => t.title), ...d.cats.map(c => c.name), ...Object.values(d.archive.projects).map(p => p.name), ...stepsIn(d).map(s => s.t), ...extra.ideas, ...extra.walls.map(w => w[0])].flatMap(words).flatMap(w => [w, w.replace(/ies$/, 'y').replace(/s$/, '')])]);
  const roots = new Set([...known].map(stem));
  return raw.toLowerCase().replace(/['’]/g, '').replace(/[a-z]{5,}/g, w => {
    if (known.has(w) || roots.has(stem(w))) return w;
    const max = w.length >= 8 ? 2 : 1;
    let best = w, low = max + 1;
    known.forEach(k => { if (k.length < 4 || k[0] !== w[0]) return; const n = apart(w, k, max); if (n < low) { low = n; best = k; } });
    return best;
  }).replace(/\s+/g, ' ').trim();
}

// ---------- which days ----------
const dayWord = (D: number, T: number) => (D === T ? 'today' : D === T - 1 ? 'yesterday' : D === T + 1 ? 'tomorrow' : shortDate(D));
const oneDay = (D: number, T: number): Range => ({ from: D, to: D, say: Math.abs(D - T) < 2 ? dayWord(D, T) : 'on ' + shortDate(D) });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const thisWeek = (T: number): Range => ({ from: weekStart(T), to: weekStart(T) + 6, say: 'this week' });
function monthOf(y: number, m: number, T: number): Range {
  const a = new Date(y, m, 1), now = dateOf(T), off = (a.getFullYear() - now.getFullYear()) * 12 + a.getMonth() - now.getMonth();
  return { from: dayIdx(a), to: dayIdx(new Date(y, m + 1, 0)), say: off === 0 ? 'this month' : `in ${MONTHS[a.getMonth()]}${a.getFullYear() === now.getFullYear() ? '' : ' ' + a.getFullYear()}` };
}
/** the first day with anything in it, for "so far" */
const firstDay = (d: Saved, T: number) => Math.min(T, ...Object.keys(d.status).map(k => parseInt(k, 10)).filter(Number.isFinite), ...Object.keys(d.hours).filter(k => d.hours[k].some(Boolean)).map(k => dayIdx(fromKey(k))));

const MON = `(${MONTHS.map(m => `${m.slice(0, 3)}(?:${m.slice(3)})?`).join('|')}|sept)`.toLowerCase();
/** the days a question names, and the question without them */
function daysIn(d: Saved, q: string, T: number): [Range | undefined, string] {
  const past = /\b(did|was|were|have i|had|done|slept|spent|went|ago|hours?|how much)\b/.test(q), now = dateOf(T), y = now.getFullYear(), m = now.getMonth(), W = weekStart(T);
  const near = (mm: number, day = 1) => [y - 1, y, y + 1].sort((a, b) => Math.abs(+new Date(a, mm, day) - +now) - Math.abs(+new Date(b, mm, day) - +now))[0];
  const mi = (s: string) => MON3.findIndex(x => x.toLowerCase() === s.slice(0, 3));
  const rules: [RegExp, (x: RegExpExecArray) => Range | undefined][] = [
    [/\bday before yesterday\b/, () => oneDay(T - 2, T)], [/\bday after tomorrow\b/, () => oneDay(T + 2, T)],
    [/\blast night\b/, () => ({ from: T - 1, to: T, say: 'last night', night: true })],
    [/\byesterday\b/, () => oneDay(T - 1, T)], [/\btomorrow\b/, () => oneDay(T + 1, T)], [/\b(today|tonight|right now|my day)\b/, () => oneDay(T, T)],
    [/\b(?:in )?(?:the )?(?:last|past|previous) (\d{1,3}) (day|week|month)s?\b/, x => { const n = Math.max(1, +x[1]) * (x[2] === 'day' ? 1 : x[2] === 'week' ? 7 : 30); return { from: T - n + 1, to: T, say: `in the last ${n} days` }; }],
    [/\b(?:in )?(?:the )?next (\d{1,3}) (day|week)s?\b/, x => { const n = Math.max(1, +x[1]) * (x[2] === 'day' ? 1 : 7); return { from: T, to: T + n - 1, say: `in the next ${n} days` }; }],
    [/\b(\d{1,3}) days? ago\b/, x => oneDay(T - +x[1], T)],
    [/\b(this |last |next )?weekend\b/, x => { const s = W + 5 + (x[1] === 'last ' ? -7 : x[1] === 'next ' ? 7 : 0); return { from: s, to: s + 1, say: (x[1] || 'this ') + 'weekend' }; }],
    [/\b(last|previous) week\b/, () => ({ from: W - 7, to: W - 1, say: 'last week' })], [/\bnext week\b/, () => ({ from: W + 7, to: W + 13, say: 'next week' })],
    [/\b(this|my|the) week\b/, () => thisWeek(T)],
    [/\b(last|previous) month\b/, () => monthOf(y, m - 1, T)], [/\bnext month\b/, () => monthOf(y, m + 1, T)], [/\b(this|my|the) month\b/, () => monthOf(y, m, T)],
    [/\bthis year\b/, () => ({ from: dayIdx(new Date(y, 0, 1)), to: dayIdx(new Date(y, 11, 31)), say: 'this year' })],
    [new RegExp(`\\b(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MON}\\b(?: (\\d{4}))?`), x => { const D = +x[1], mm = mi(x[2]); return D > 31 ? undefined : oneDay(dayIdx(new Date(x[3] ? +x[3] : near(mm, D), mm, D)), T); }],
    [new RegExp(`\\b(?:on )?${MON} (\\d{1,2})(?:st|nd|rd|th)?\\b(?: (\\d{4}))?`), x => { const D = +x[2], mm = mi(x[1]); return D > 31 ? undefined : oneDay(dayIdx(new Date(x[3] ? +x[3] : near(mm, D), mm, D)), T); }],
    [/\bon the (\d{1,2})(?:st|nd|rd|th)\b/, x => oneDay(dayIdx(new Date(y, m, +x[1])), T)],
    // "may" and "march" are words too, so a month alone needs "in" before it, or a year, unless it's another month
    [new RegExp(`\\b(?:in|for|during|of) ${MON}\\b(?: (\\d{4}))?`), x => monthOf(x[2] ? +x[2] : near(mi(x[1])), mi(x[1]), T)],
    [new RegExp(`\\b${MON.replace('mar(?:ch)?|', '').replace('may(?:)?|', '')}\\b(?: (\\d{4}))?`), x => monthOf(x[2] ? +x[2] : near(mi(x[1])), mi(x[1]), T)],
    [/\b(?:on )?(last |next |this )?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|sday|rsday|urday)?s?\b/, x => {
      const wd = DAY_NAMES.findIndex(n => n.toLowerCase() === x[2].slice(0, 3)), here = weekdayOf(T);
      const back = x[1] === 'last ' || (past && x[1] !== 'next ');
      const off = back ? -((here - wd + 7) % 7 || (x[1] === 'last ' ? 7 : 0)) : (wd - here + 7) % 7 || (x[1] === 'next ' ? 7 : 0);
      return oneDay(T + off, T);
    }],
    [/\b(so far|in total|all time|overall|ever|altogether)\b/, () => ({ from: firstDay(d, T), to: T, say: 'so far' })],
  ];
  for (const [re, make] of rules) {
    const x = re.exec(q), r = x && make(x);
    if (r) return [r, (q.slice(0, x.index) + ' ' + q.slice(x.index + x[0].length)).replace(/\b(so far)\b/, '').replace(/\s+/g, ' ').trim()];
  }
  return [undefined, q];
}
const span = (r: Range, to = r.to) => (to < r.from ? [] : Array.from({ length: to - r.from + 1 }, (_, i) => r.from + i));

// ---------- what it's about ----------
interface Title { title: string; ids: string[]; cal: CalId; kind: 'routine' | 'oneoff' | 'event' }
/** every task and event you have, by name */
function titles(d: Saved): Title[] {
  const by = new Map<string, Title>();
  const add = (title: string, id: string, cal: CalId, kind: Title['kind']) => { const k = title.trim().toLowerCase(), t = by.get(k); if (t) t.ids.push(id); else by.set(k, { title: title.trim(), ids: [id], cal, kind }); };
  d.routines.forEach(r => add(r.title, r.id, r.cal, 'routine'));
  d.oneoffs.forEach(o => add(o.title, o.id, o.cal, 'oneoff'));
  d.events.forEach(e => add(e.title, e.id, e.cal, 'event'));
  return [...by.values()];
}
interface Step { t: string; v: string; part: string; days?: number[] }
const stepsIn = (d: Saved): Step[] => d.archive.folders.flatMap(f => planOf(d, f.id).flatMap(p => p.steps.filter(s => !isHeading(s)).map(s => ({ t: s[0], v: s[1], part: p.name, days: p.days }))));
/** the items that share the most words with the question; none if they share none */
export function closest<T>(items: T[], name: (x: T) => string, about: string[]): T[] {
  let top = 0;
  const hits = items.map(x => { const has = stems(name(x)), n = about.filter(w => has.includes(w)).length; top = Math.max(top, n); return n; });
  return top ? items.filter((_, i) => hits[i] === top) : [];
}
function catIn(d: Saved, q: string): Cat | undefined {
  const ws = words(q), st = ws.map(stem);
  const score = (c: Cat) => { const own = words(c.name); return own.some(w => w.length > 2 && st.includes(stem(w))) ? 2 : SAME.some(g => g.some(w => own.includes(w)) && g.some(w => ws.includes(w))) ? 1 : 0; };
  return [...d.cats].map(c => [c, score(c)] as const).filter(x => x[1]).sort((a, b) => b[1] - a[1])[0]?.[0];
}

function kindOf(d: Saved, q: string, rest: string): Kind | undefined {
  const has = (re: RegExp) => re.test(q), about = stems(rest), cat = catIn(d, rest), n = q.split(' ').length;
  const mine = closest(titles(d), t => t.title, about).length > 0;
  const steps = closest(stepsIn(d), s => s.t, about).length > 0;
  if ((n <= 3 && has(/^(hi+|hey|hello|yo|namaste|good (morning|afternoon|evening))\b/)) || has(/\bwhat can (you|i)\b|^help\b|\bwho are you\b|\bwhat are you\b|\bhow do(es)? (you|this|it) work\b/)) return 'help';
  if (n <= 4 && has(/^(thanks?|thank you|thx|ok|okay|great|cool|nice)\b/)) return 'thanks';
  if (has(/^(please |pls |can you |could you )*(add|make|stop|cancel|put|schedule|create|delete|remove|mark|tick|untick|rename|move|remind|set|change|edit)\b/)) return 'write';
  if (has(/\bat \d{1,2}(:\d\d)? ?(am|pm)\b/)) return 'at';
  if (has(/\blast time\b|\bwhen did i last\b|\bhow long since\b|\bwhen (was|did) .*\blast\b/)) return 'last';
  if (has(/\bstreaks?\b|\bin a row\b/)) return 'streak';
  if (has(/\b(most productive|best|busiest|top) days?\b/)) return 'best';
  if (has(/\bwhats? (is )?next\b|\bnext (up|event|thing|meeting|class|one|contest)\b|\bup next\b|\bwhat now\b/)) return has(/contest/) ? 'contests' : about.length ? 'find' : 'next';
  if (has(/\bcontests?\b/)) return 'contests';
  if (has(/\bhow (many times|often|many days)\b/)) return 'times';
  if (steps && (has(/\b(sets?|reps?)\b/) || (!mine && !cat))) return 'steps';
  if (has(/\b(work ?outs?|exercises?|rest day|sets?|reps?|muscles?|warm ?up)\b|\b(gym|training) (plan|today|tomorrow)\b|\bwhats? .*\bgym\b/) && !has(/\bhours?\b|\bhow (long|much|many) (did|have)\b|\bdid i\b/)) return 'plan';
  if (has(/\bbooks?\b|\b(what am i|currently) reading\b/)) return 'books';
  if (has(/\bideas?\b|\bwhiteboard\b|\bsticky\b/)) return 'ideas';
  if (has(/\bmemor(y|ies)\b|\bwalls?\b/)) return 'walls';
  if (has(/\bhours?\b|\bhow long\b|\bspen[dt]\b|\btime (go|goes|went)\b|\bwhere did\b/) && !(mine && !cat)) return 'hours';
  if (mine && has(/\bhow (many|much)\b|\bdid i\b|\bhave i\b|\bdone\b|\bfinish|\bcomplet|\btick/)) return 'times';
  if (has(/\btasks?\b|\bto ?dos?\b/)) return about.every(w => Object.values(CALS).some(c => stem(c.name.toLowerCase()) === w)) ? 'tasks' : 'find';
  if (cat) return 'hours';
  if (!about.length && has(/\brecap\b|\bsummar|\boverview\b|\bhow (was|is|has|were|did|am) (my|the|this|i|it|today|yesterday|last)\b|\bhows (my|this|it)\b|\bhow productive\b|\bshow\b.*\bmy (day|week|month)\b/)) return 'recap';
  if (has(/\bprojects?\b/) || closest(Object.values(d.archive.projects), p => p.name, about).length) return mine && !has(/\bprojects?\b/) ? 'find' : 'projects';
  if (mine) return 'find';
  if (about.length) return 'find';
  if (has(/\bcalendar\b|\bevents?\b|\bmeetings?\b|\bappointments?\b|\bbusy\b|\bfree\b|\bschedule/)) return 'calendar';
  if (has(/\bleft\b|\bpending\b|\bremain|\bdue\b|\bplan(s|ned)?\b|\bagenda\b|\bdo i have\b|\bto do\b|\b(did|should|do|can|must) i do\b|\bdone\b|\bfinish|\bcomplet|\bunfinished\b|\bget done\b/)) return 'tasks';
  return undefined;
}

// ---------- the answers ----------
const GO = { today: ['Open Today', '#/today'], hours: ['Open Hours', '#/hours'], cal: ['Open Calendar', '#/calendar'], ideas: ['Open Ideas', '#/ideas'], wall: ['Open Wall', '#/wall'], review: ['Open Review', '#/review'] } satisfies Record<string, [string, string]>;
const hrs = (n: number) => plural(Math.round(n * 10) / 10, 'hour');
/** a day's hours of a category as "12–7 AM, 11 PM–12 AM" */
function when(d: Saved, cat: string, D: number) {
  const cells = hoursOn(d, D), out: string[] = [];
  for (let h = 0; h < 24; h++) if (cells[h] === cat) { let e = h; while (e < 24 && cells[e] === cat) e++; out.push(`${fmtHour(h)}–${fmtHour(e)}`); h = e; }
  return out.join(', ');
}
/** the number a task's name carries, and what it counts: "Read 8 pages" → 8 pages */
function amount(title: string): [number, string] | null {
  const m = /(?:^|\s)(\d+)\s+(.+)$/.exec(title);
  return m && +m[1] < 1000 ? [+m[1], m[2]] : null;
}
const many = (n: number, unit: string) => `${n} ${n === 1 || /s\b/.test(unit) ? unit : unit + 's'}`;
const tickDays = (d: Saved, ids: string[], r: Range) => [...new Set(ids.flatMap(id => Object.keys(d.status).filter(k => k.endsWith('|' + id) && d.status[k] === 'done').map(k => parseInt(k, 10))))].filter(D => D >= r.from && D <= r.to).sort((a, b) => a - b);

function hoursFor(d: Saved, q: string, r: Range, T: number, cat?: Cat): Answer {
  if (r.from > T) return { b: `${cap(r.say.replace(/^(on|in) /, ''))} hasn’t happened yet.`, s: 'Hours are painted after the fact.', go: GO.hours };
  const D = span(r, Math.min(r.to, T)), logged = D.filter(x => hoursOn(d, x).some(Boolean)), one = D.length === 1;
  if (r.night) {
    const c = cat || catIn(d, 'sleep'), n = c ? hoursOn(d, T - 1).slice(18).filter(x => x === c.id).length + hoursOn(d, T).slice(0, 12).filter(x => x === c.id).length : 0;
    return c && n ? { b: `${hrs(n)} of ${c.name} last night.`, s: 'Counted from 6 PM yesterday to noon today.', go: GO.hours } : { b: `No ${c?.name || 'Sleep'} hours painted for last night.`, go: GO.hours };
  }
  if (!logged.length) return { b: `No hours painted ${r.say}${r.to >= T ? ' yet' : ''}.`, s: 'Paint them in Hours and I can count them.', go: GO.hours };
  if (cat) {
    const by = D.map(x => catHours(d, cat.id, x)), sum = by.reduce((a, b) => a + b, 0), days = by.filter(Boolean).length;
    if (!sum) return { b: `No ${cat.name} ${r.say}.`, s: one ? `${logged.length ? hoursOn(d, D[0]).filter(Boolean).length : 0} of 24 hours are painted.` : `${plural(logged.length, 'day')} had hours painted.`, go: GO.hours };
    if (one) return { b: `${hrs(sum)} of ${cat.name} ${r.say}.`, s: when(d, cat.id, D[0]) + '.', go: GO.hours };
    const avg = /\baverage\b|\bper day\b|\ba day\b|\beach day\b/.test(q), max = Math.max(...by), each = `${hrs(sum / logged.length)} a day`;
    return { b: avg ? `${cat.name}: ${each} ${r.say}.` : `${hrs(sum)} of ${cat.name} ${r.say}.`, s: avg ? `${hrs(sum)} over the ${plural(logged.length, 'day')} with hours painted.` : `On ${plural(days, 'day')}. That’s ${each} over the ${plural(logged.length, 'day')} with hours painted.`,
      rows: D.length <= 7 ? D.map((x, i) => ({ t: shortDate(x), v: by[i] ? `${by[i]} h` : '–', c: cat.solid, w: by[i] / max })) : undefined, go: GO.hours };
  }
  const other = stems(q); // a category it doesn't know: say so, rather than answer for the whole day
  if (other.length) return { miss: true, b: 'No category for that in Hours.', s: `Yours are ${d.cats.map(c => c.name).join(', ')}.`, go: GO.hours };
  const by = d.cats.map(c => ({ c, n: D.reduce((a, x) => a + catHours(d, c.id, x), 0) })).filter(x => x.n).sort((a, b) => b.n - a.n), sum = by.reduce((a, x) => a + x.n, 0);
  if (!by.length) return { b: `No hours painted ${r.say}.`, go: GO.hours };
  return { b: `Mostly ${by[0].c.name} ${r.say}: ${hrs(by[0].n)}.`, s: one ? `${sum} of 24 hours painted.` : `${hrs(sum)} painted on ${plural(logged.length, 'day')}.`, rows: by.map(x => ({ t: x.c.name, v: `${x.n} h`, c: x.c.solid, w: x.n / by[0].n })), go: GO.hours };
}

function tasksFor(d: Saved, q: string, r: Range, T: number): Answer {
  const cal = (Object.keys(CALS) as CalId[]).find(c => new RegExp(`\\b${CALS[c].name}\\b`, 'i').test(q)), kind = cal ? CALS[cal].name + ' ' : '';
  if (r.from === r.to) {
    const D = r.from, all = tasksForDay(d, D).filter(t => !cal || t.cal === cal), st = (id: string) => statusOf(d, D, id), done = all.filter(t => st(t.id) === 'done'), left = all.filter(t => st(t.id) !== 'done');
    if (!all.length) return { b: `No ${kind}tasks ${r.say}.`, go: GO.today };
    const wantDone = /\b(did|done|finish|finished|complete|completed)\b/.test(q) && !/\b(not|left|pending|to be)\b/.test(q), wantLeft = /\b(left|pending|remaining|remain|unfinished|not done|still)\b/.test(q);
    const show = wantDone ? done : wantLeft ? left : [...left, ...done];
    const b = D > T ? `${plural(all.length, kind + 'task')} ${r.say}.` : wantDone || D < T ? `${done.length} of ${all.length} ${kind}tasks done ${r.say}.` : left.length ? `${plural(left.length, kind + 'task')} left ${r.say}.` : `Everything’s done ${r.say}.`;
    return { b, s: D > T || wantDone || D < T ? undefined : `${done.length} of ${all.length} done.`, rows: show.map(t => ({ t: t.title, v: t.time, c: calColor(t.cal), st: st(t.id) })), go: GO.today };
  }
  if (r.from > T || (r.to > T && !/\b(did|done|finish|finished|complete|completed|many)\b/.test(q))) return calendarFor(d, r, T, true);
  const D = span(r, Math.min(r.to, T)), by = D.map(x => doneOn(d, x)), sum = by.reduce((a, b) => a + b, 0), max = Math.max(...by, 1);
  if (!sum) return { b: `No tasks ticked ${r.say}${r.to >= T ? ' yet' : ''}.`, go: GO.today };
  const top = D[by.indexOf(max)];
  return { b: `${plural(sum, 'task')} done ${r.say}.`, s: `On ${plural(by.filter(Boolean).length, 'day')}. The most was ${max}, ${dayWord(top, T)}.`, rows: D.length <= 7 ? D.map((x, i) => ({ t: shortDate(x), v: String(by[i]), c: '#3E8A66', w: by[i] / max })) : undefined, go: GO.today };
}

/** what the calendar has on those days; withTasks adds the one-off tasks */
function calendarFor(d: Saved, r: Range, T: number, withTasks = false): Answer {
  const D = span(r).slice(0, 62), one = r.from === r.to;
  const all = D.flatMap(x => [...eventsOn(d, x).map(e => ({ D: x, t: e.short || e.title, s: e.s as number | undefined, c: calColor(e.cal) })), ...(withTasks ? d.oneoffs.filter(o => o.day === x).map(o => ({ D: x, t: o.title, s: o.s, c: calColor(o.cal) })) : [])]);
  const what = withTasks ? 'thing' : 'event';
  if (!all.length) return { b: `Nothing in the calendar ${r.say}.`, s: withTasks && !one ? 'Your repeating tasks still come up each day.' : undefined, go: GO.cal };
  return { b: `${plural(all.length, what)} ${r.say}.`, rows: all.slice(0, 14).map(x => ({ t: x.t, v: [one ? '' : dayWord(x.D, T), x.s == null ? '' : fmtTime(x.s)].filter(Boolean).join(', '), c: x.c })), s: all.length > 14 ? 'Here are the first 14.' : withTasks && !one ? 'Your repeating tasks come on top.' : undefined, go: GO.cal };
}

const planFolder = (d: Saved, q: string): Folder | undefined => { const f = d.archive.folders.filter(x => x.kind === 'month' && planOf(d, x.id).length); return f.find(x => words(q).includes(x.name.toLowerCase())) || f[0]; };
function planFor(d: Saved, q: string, r: Range, T: number): Answer {
  const f = planFolder(d, q);
  if (!f) return { b: 'There’s no workout plan yet.', s: 'A monthly folder in Review can have one.', go: GO.review };
  const go: [string, string] = [`Open the ${f.name} plan`, `#/review/${f.id}@plan`];
  if (r.from !== r.to) {
    return { b: `Your ${f.name} week.`, rows: [1, 2, 3, 4, 5, 6, 0].map(wd => ({ t: DAY_LONG[wd], v: f.rest?.includes(wd) ? 'Rest' : nameOf(planOn(d, f, wd)) || 'Shared parts only' })), go };
  }
  const D = r.from, parts = (D <= T && logOf(d, f.id, D)?.parts) || planOn(d, f, weekdayOf(D));
  if (!parts.length) return { b: f.rest?.includes(weekdayOf(D)) ? `${cap(dayWord(D, T))} is a rest day.` : `Nothing planned ${r.say}.`, go };
  const own = parts.filter(p => p.days && !p.extra), name = nameOf(parts) || f.name, time = `${inHM(minutes(parts) / 60)} in all.`;
  if (/\bexercises?\b|\bsets?\b|\breps?\b/.test(q) && own.some(p => p.steps.length)) return { b: `${name} ${r.say}.`, s: time, rows: own.flatMap(p => p.steps.filter(s => !isHeading(s)).map(s => ({ t: s[0], v: s[1] }))), go };
  return { b: `${/\brest day\b/.test(q) ? 'No, ' : ''}${name} ${r.say}.`, s: time, rows: parts.map(p => ({ t: p.name, v: p.min ? `${p.min} min` : 'through the day' })), go, next: [`What are the exercises ${r.say}?`] };
}

function timesFor(d: Saved, q: string, rest: string, r: Range, T: number): Answer | null {
  const about = stems(rest), cat = catIn(d, rest), found = closest(titles(d), t => t.title, about), daily = found.filter(t => t.kind !== 'event'), hits = daily.length ? daily : found;
  if (!hits.length) {
    if (!cat) return null;
    const D = span(r, Math.min(r.to, T)).filter(x => catHours(d, cat.id, x) > 0);
    return { b: D.length ? `${cat.name} on ${plural(D.length, 'day')} ${r.say}.` : `No ${cat.name} ${r.say}.`, s: D.length ? `Last ${dayWord(D[D.length - 1], T)}. Counted from Hours.` : 'Counted from Hours.', rows: D.length > 1 && D.length <= 12 ? D.map(x => ({ t: shortDate(x), v: `${catHours(d, cat.id, x)} h`, c: cat.solid })) : undefined, go: GO.hours };
  }
  if (r.from === r.to && !/\bhow (many|much)\b/.test(q)) {
    const on = tasksForDay(d, r.from).filter(t => hits.some(h => h.ids.includes(t.id))), done = on.filter(t => statusOf(d, r.from, t.id) === 'done');
    if (!on.length) return { b: `${hits[0].title} ${r.from < T ? 'wasn’t' : 'isn’t'} on the list ${r.say}.`, go: GO.today };
    return { b: done.length === on.length ? `Yes, done ${r.say}.` : done.length ? `${done.length} of ${on.length} done ${r.say}.` : r.from >= T ? `Not yet.` : `No, not ticked ${r.say}.`, rows: on.map(t => ({ t: t.title, v: t.time, c: calColor(t.cal), st: statusOf(d, r.from, t.id) })), go: GO.today };
  }
  const by = hits.map(h => ({ h, n: tickDays(d, h.ids, r).length, a: amount(h.title) })), n = by.reduce((a, x) => a + x.n, 0), name = hits.length === 1 ? hits[0].title : `these ${hits.length} tasks`;
  const rows = hits.length > 1 ? by.map(x => ({ t: x.h.title, v: `${x.n} ×`, c: calColor(x.h.cal) })) : undefined;
  if (!n) return { b: `No ticks for ${name} ${r.say}${r.to >= T ? ' yet' : ''}.`, rows, go: GO.today };
  if (by.every(x => x.a) && !/\bhow (many times|often|many days)\b/.test(q)) {
    const unit = by.map(x => x.a![1]).sort((a, b) => a.length - b.length)[0], total = by.reduce((a, x) => a + x.a![0] * x.n, 0);
    return { b: `${many(total, unit)} ${r.say}.`, s: `Going by ${plural(n, 'tick')} in Today.`, rows, go: GO.today };
  }
  return { b: `${plural(n, 'time')} ${r.say}.`, s: hits.length === 1 ? `Counting ticks on ${name}.` : undefined, rows, go: GO.today };
}

function lastFor(d: Saved, rest: string, T: number): Answer | null {
  const ago = (D: number) => (D === T ? 'Today' : D === T - 1 ? 'Yesterday' : `${shortDate(D)}, ${T - D} days ago`), hits = closest(titles(d), t => t.title, stems(rest)), cat = catIn(d, rest);
  if (cat && !hits.length) {
    for (let D = T; D >= firstDay(d, T); D--) if (catHours(d, cat.id, D)) return { b: `${ago(D)}.`, s: `${hrs(catHours(d, cat.id, D))} of ${cat.name}, ${when(d, cat.id, D)}.`, go: GO.hours };
    return { b: `No ${cat.name} in Hours yet.`, go: GO.hours };
  }
  if (!hits.length) return null;
  const D = tickDays(d, hits.flatMap(h => h.ids), { from: -1e6, to: T, say: '' }).pop();
  return D == null ? { b: `${hits[0].title} hasn’t been ticked yet.`, go: GO.today } : { b: `${ago(D)}.`, s: `That’s the last tick on ${hits.length === 1 ? hits[0].title : 'any of these: ' + hits.map(h => h.title).join(', ')}.`, go: GO.today };
}

const started = (p: Project) => `started ${shortDate(dayIdx(fromKey(p.created)))}`;
function filesFor(d: Saved, rest: string, books: boolean): Answer {
  const all = Object.values(d.archive.projects).filter(p => (d.archive.folders.find(f => f.id === p.folder)?.of === 'books') === books), one = closest(Object.values(d.archive.projects), p => p.name, stems(rest).filter(w => !['book', 'project', 'read'].includes(w)));
  if (one.length === 1) {
    const p = one[0], last = p.entries[p.entries.length - 1];
    return { b: `${p.name}.`, s: `${cap(started(p))}${p.status === 'DONE' && p.ended ? `, finished ${shortDate(dayIdx(fromKey(p.ended)))}` : ''}. ${last ? `Last update, ${shortDate(dayIdx(fromKey(last[0])))}: ${last[1]}` : 'No updates written yet.'}`, go: ['Open it', '#/review/' + p.id] };
  }
  if (!all.length) return { b: books ? 'No books yet.' : 'No projects yet.', go: GO.review };
  const open = all.filter(p => p.status !== 'DONE'), fin = all.length - open.length;
  return { b: books ? (open.length === 1 ? `You’re reading ${open[0].name}.` : `${plural(open.length, 'book')} on the go.`) : `${plural(open.length, 'project')} on the go.`, s: fin ? `${fin} finished.` : 'None finished yet.', rows: all.map(p => ({ t: p.name, v: p.status === 'DONE' ? 'finished' : started(p) })), go: GO.review };
}

function findFor(d: Saved, rest: string, T: number, extra: Extra): Answer | null {
  const about = stems(rest); if (!about.length) return null;
  const say = (t: Title) => {
    if (t.kind === 'routine') return daySummary(routineDaysForKey(d.routines.find(r => t.ids.includes(r.id))!, monthKey(dateOf(T))));
    if (t.kind === 'oneoff') { const o = d.oneoffs.filter(x => t.ids.includes(x.id)).sort((a, b) => b.day - a.day)[0]; return [cap(dayWord(o.day, T)), o.time].filter(Boolean).join(', '); }
    const evs = d.events.filter(x => t.ids.includes(x.id)), nx = span({ from: T, to: T + 60, say: '' }).flatMap(D => eventsOn(d, D).filter(e => evs.includes(e)).map(e => [D, e] as const))[0], [D, e] = nx || [Math.max(...evs.map(x => x.day)), evs[0]];
    return `${cap(dayWord(D, T))}, ${fmtTime(e.s)}`;
  };
  type Hit = { name: string; row: Row; go: [string, string] };
  const all: Hit[] = [
    ...titles(d).map(t => ({ name: t.title, row: { t: t.title, c: calColor(t.cal) }, go: (t.kind === 'event' ? GO.cal : GO.today) as [string, string], t })),
    ...Object.values(d.archive.projects).flatMap(p => [{ name: p.name, row: { t: p.name, v: started(p) }, go: ['Open it', '#/review/' + p.id] as [string, string] }, ...p.entries.map(e => ({ name: e[1], row: { t: e[1], v: `${p.name}, ${shortDate(dayIdx(fromKey(e[0])))}` }, go: ['Open it', '#/review/' + p.id] as [string, string] }))]),
    ...d.archive.folders.filter(f => f.of === 'notes').flatMap(f => { const p = pageOf(f), go = ['Open it', '#/review/' + f.id] as [string, string]; return [
      ...p.now.map(w => ({ name: `${w.name} ${w.note}`, row: { t: w.name, v: `${w.done ? 'done' : 'working on it'}, ${f.name}` }, go })),
      ...p.links.map(l => ({ name: l.name, row: { t: l.name, v: `a link in ${f.name}` }, go }))]; }),
    ...Object.entries(d.notes).filter(x => x[1]).map(([k, note]) => ({ name: note, row: { t: note, v: `a note, ${dayWord(parseInt(k, 10), T)}` }, go: GO.today as [string, string] })),
    ...extra.walls.map(([t, n]) => ({ name: t, row: { t, v: `a wall with ${plural(n, 'memory', 'memories')}` }, go: GO.wall as [string, string] })),
    ...extra.ideas.filter(Boolean).map(t => ({ name: t, row: { t, v: 'on the Ideas board' }, go: GO.ideas as [string, string] })),
  ];
  const hits = closest(all, x => x.name, about) as (Hit & { t?: Title })[];
  if (!hits.length) return null;
  const rows = hits.slice(0, 10).map(h => (h.t ? { ...h.row, v: say(h.t) } : h.row));
  return hits.length === 1 ? { b: `${rows[0].t}.`, s: rows[0].v && cap(rows[0].v) + '.', go: hits[0].go } : { b: `${plural(hits.length, 'thing')} with that in it.`, s: hits.length > 10 ? 'Here are the first 10.' : undefined, rows, go: hits[0].go };
}

/** questions worth asking, for what you have */
export function starters(d: Saved, { T }: Now): string[] {
  const f = planFolder(d, ''), sleep = catIn(d, 'sleep'), job = titles(d).find(t => t.kind === 'routine' && (amount(t.title)?.[0] || 0) > 1 && !planOf(d, f?.id || '').some(p => p.name === t.title));
  return ['What’s left today?', f && 'What’s my workout today?', 'Where did my time go yesterday?', job && `How many ${amount(job.title)![1]} this month?`, sleep && `How much ${sleep.name.toLowerCase()} this week?`, d.events.some(e => e.day >= T || e.rep) && 'What’s next?'].filter((x): x is string => !!x).slice(0, 5);
}

/** "did I sleep more this week than last week": the two stretches of days, each with its number */
function compare(d: Saved, q: string, T: number): Answer | null {
  const [one, two] = q.split(/\b(?:than|vs|versus|compared (?:to|with))\b/), [a, ra] = daysIn(d, one, T), [b] = daysIn(d, two || '', T), cat = catIn(d, ra);
  if (!two || !b || (stems(ra).length && !cat)) return null;
  const r = a || thisWeek(T), sum = (x: Range) => span(x, Math.min(x.to, T)).reduce((n, D) => n + (cat ? catHours(d, cat.id, D) : doneOn(d, D)), 0), x = sum(r), y = sum(b), unit = (n: number) => (n === 1 ? '' : 's');
  const top = Math.max(x, y, 1), c = cat?.solid || '#3E8A66', diff = x === y ? 'The same' : `${Math.abs(x - y)} ${x > y ? 'more' : 'fewer'} ${cat ? 'hour' : 'task'}${unit(Math.abs(x - y))}`;
  return { b: `${diff} ${r.say} ${x === y ? 'as' : 'than'} ${b.say}.`, s: `${cat ? cat.name : 'Tasks done'}${r.to > T ? `, and ${r.say.replace(/^this /, 'the ')} isn’t over` : ''}.`, rows: [[r, x], [b, y]].map(([k, n]) => ({ t: cap((k as Range).say), v: String(n) + (cat ? ' h' : ''), c, w: (n as number) / top })), go: cat ? GO.hours : GO.today };
}

export function ask(d: Saved, now: Now, raw: string, extra: Extra = { ideas: [], walls: [] }, prev?: Ctx): Answer {
  const { T, nowH } = now, q = tidy(d, raw, extra).replace(/[?!.,]+(?=\s|$)/g, '').replace(/^(hi|hey|hello|ok|okay|so|please|pls) (?=\S+ \S+ )/, ''), [named, rest0] = daysIn(d, q, T);
  // "and yesterday?", "what about sleep?": what's missing comes from the last question
  const lead = /^(and|what about|how about|or|then)\b/, follow = prev && (lead.test(q) || !stems(rest0).length);
  let rest = rest0.replace(lead, '').trim(), kind = kindOf(d, q.replace(lead, '').trim(), rest), range = named;
  if (follow && prev && !(kind && kind !== 'find' && !lead.test(q) && !/^(on |in )?$/.test(rest))) {
    if (!stems(rest).length) { kind = prev.kind; rest = prev.about; } // only the days changed
    else if (['hours', 'times', 'last', 'streak'].includes(prev.kind) && (catIn(d, rest) || closest(titles(d), t => t.title, stems(rest)).length)) kind = prev.kind;
    range ||= prev.range;
  }
  if (/\bback ?ups?\b|\bwhere('s| is| are|s)? (my|the) data\b|\brestore\b/.test(q)) return { b: 'Your data is saved on this computer, with a backup for each day.', s: 'Review’s Backups button makes a copy or puts one back.', go: GO.review };
  const side = compare(d, q, T); if (side) return { ...side, ctx: prev };
  const cat = catIn(d, rest), about = q === rest ? q : q + ' ' + rest;
  const make = (): Answer | null => {
    switch (kind) {
      case 'help': return { b: 'Ask me about your tasks, hours, calendar, workouts, books or projects, or tell me what to change.', s: '“Add stretching every day”, “dentist tomorrow 4 to 5 pm”, or paste a whole gym week. You see each change before it’s saved.', next: starters(d, now) };
      case 'thanks': return { b: 'Any time.' };
      case 'write': return { miss: true, b: 'I couldn’t tell what to change.', s: 'Say it like “add stretching every Monday”, “remove stretching” or “move dentist to Friday 5 pm”.' };
      case 'at': {
        const m = /\bat (\d{1,2})(?::(\d\d))? ?(am|pm)\b/.exec(q)!, h = (+m[1] % 12) + (m[3] === 'pm' ? 12 : 0), D = (range || oneDay(T, T)).from, c = d.cats.find(x => x.id === hoursOn(d, D)[h]), ev = eventsOn(d, D).find(e => e.s < h + 1 && e.e > h);
        const at = `at ${fmtHour(h)} ${oneDay(D, T).say}`;
        return ev ? { b: `${ev.short || ev.title} ${at}.`, s: c && `Painted as ${c.name}.`, go: GO.cal } : c ? { b: `${c.name} ${at}.`, go: GO.hours } : { b: `Nothing ${at}.`, s: 'No event, and that hour isn’t painted.', go: GO.hours };
      }
      case 'next': {
        const e = span({ from: T, to: T + 30, say: '' }).flatMap(D => eventsOn(d, D).filter(x => D > T || x.s > nowH).map(x => ({ D, e: x }))).slice(0, 4);
        if (!e.length) return { b: 'Nothing coming up in the calendar.', go: GO.cal };
        return { b: `${e[0].e.short || e[0].e.title}, ${dayWord(e[0].D, T)} at ${fmtTime(e[0].e.s)}.`, s: e[0].D === T ? `That’s in ${inHM(e[0].e.s - nowH)}.` : undefined, rows: e.slice(1).map(x => ({ t: x.e.short || x.e.title, v: `${dayWord(x.D, T)}, ${fmtTime(x.e.s)}`, c: calColor(x.e.cal) })), go: GO.cal };
      }
      case 'contests': {
        if (/\b(did i|have i)\b/.test(q)) {
          const r2 = range || monthOf(dateOf(T).getFullYear(), dateOf(T).getMonth(), T), done = d.events.filter(x => x.ct && x.day >= r2.from && x.day <= Math.min(r2.to, T) && statusOf(d, x.day, x.id) === 'done');
          return { b: done.length ? `${plural(done.length, 'contest')} ticked ${r2.say}.` : `No contests ticked ${r2.say}.`, rows: done.length ? done.map(x => ({ t: x.title, v: shortDate(x.day), c: calColor(x.cal), st: 'done' as const })) : undefined, go: GO.cal };
        }
        const r = range || { from: T, to: T + 30, say: 'coming up' }, e = d.events.filter(x => x.ct && x.day >= r.from && x.day <= r.to && (range || x.day > T || x.e > nowH)).sort((a, b) => a.day - b.day || a.s - b.s);
        return e.length ? { b: `${plural(e.length, 'contest')} ${r.say}.`, rows: e.slice(0, 10).map(x => ({ t: x.title, v: `${dayWord(x.day, T)}, ${fmtTime(x.s)}`, c: calColor(x.cal) })), go: GO.cal } : { b: `No contests ${r.say}.`, go: GO.cal };
      }
      case 'streak': {
        const w = stems(rest), hits = closest(titles(d), t => t.title, w), one = !cat && hits[0]; if (w.length && !cat && !one) return null;
        const n = streak(cat ? D => catHours(d, cat.id, D) > 0 : one ? D => one.ids.some(id => statusOf(d, D, id) === 'done') : D => doneOn(d, D) > 0, T), what = cat ? `with ${cat.name}` : one ? `with ${one.title} ticked` : 'with something finished';
        return { b: n ? `${plural(n, 'day')} in a row ${what}.` : `No streak ${what} right now.`, s: n ? undefined : 'Today can start one.', go: cat ? GO.hours : GO.today };
      }
      case 'recap': {
        const r = range || thisWeek(T); if (r.from > T) return calendarFor(d, r, T, true);
        const D = span(r, Math.min(r.to, T)), done = D.reduce((a, x) => a + doneOn(d, x), 0), h = hoursFor(d, '', r, T), painted = D.reduce((a, x) => a + hoursOn(d, x).filter(Boolean).length, 0);
        return { b: `${plural(done, 'task')} done and ${hrs(painted)} painted ${r.say}.`, s: painted ? h.b : undefined, rows: painted ? h.rows?.slice(0, 5) : undefined, go: GO.hours };
      }
      case 'best': {
        const r = range || { from: firstDay(d, T), to: T, say: 'so far' }, by = span(r, Math.min(r.to, T)).map(D => ({ D, n: cat ? catHours(d, cat.id, D) : doneOn(d, D) })).filter(x => x.n).sort((a, b) => b.n - a.n || b.D - a.D);
        return by.length ? { b: `${cap(dayWord(by[0].D, T))}, with ${cat ? `${hrs(by[0].n)} of ${cat.name}` : `${plural(by[0].n, 'task')} done`}.`, s: `The most ${r.say}.`, rows: by.slice(1, 4).map(x => ({ t: shortDate(x.D), v: String(x.n), c: cat?.solid || '#3E8A66', w: x.n / by[0].n })), go: cat ? GO.hours : GO.today } : { b: `${cat ? `No ${cat.name}` : 'No tasks ticked'} ${r.say}.`, go: GO.today };
      }
      case 'books': return filesFor(d, rest, true);
      case 'projects': return filesFor(d, rest, false);
      case 'ideas': { const t = extra.ideas.filter(Boolean); return extra.ideas.length ? { b: `${plural(extra.ideas.length, 'note')} on the Ideas board.`, rows: t.slice(0, 8).map(x => ({ t: x, c: '#FFD966' })), go: GO.ideas } : { b: 'The Ideas board is empty.', go: GO.ideas }; }
      case 'walls': { const n = extra.walls.reduce((a, w) => a + w[1], 0); return { b: n ? `${plural(n, 'memory', 'memories')} on ${plural(extra.walls.length, 'wall')}.` : 'Nothing on your walls yet.', rows: n ? extra.walls.map(w => ({ t: w[0], v: String(w[1]) })) : undefined, go: GO.wall }; }
      case 'last': return lastFor(d, rest, T);
      case 'plan': return planFor(d, about, range || (/\bweek\b|\bschedule\b|\bsplit\b/.test(q) ? thisWeek(T) : oneDay(T, T)), T);
      case 'steps': { const s = closest(stepsIn(d), x => x.t, stems(rest)).filter((x, i, a) => a.findIndex(y => y.t === x.t && y.part === x.part) === i), f = planFolder(d, '')!, where = (x: Step) => `${x.part}${x.days ? `, ${daySummary(x.days)}` : ''}`;
        return s.length === 1 ? { b: `${s[0].t}: ${s[0].v || 'no amount written'}.`, s: `In ${where(s[0])}.`, go: ['Open the plan', `#/review/${f.id}@plan`] } : { b: `${plural(s.length, 'exercise')} with that in it.`, rows: s.slice(0, 10).map(x => ({ t: x.t, v: [x.v, x.part].filter(Boolean).join(' · ') })), go: ['Open the plan', `#/review/${f.id}@plan`] }; }
      case 'times': return timesFor(d, about, rest, range || (/\bhow (many|much|often)\b/.test(q) || prev?.kind === 'times' && follow ? monthOf(dateOf(T).getFullYear(), dateOf(T).getMonth(), T) : oneDay(T, T)), T);
      case 'hours': return hoursFor(d, cat ? about : rest, range || (cat ? thisWeek(T) : oneDay(T, T)), T, cat);
      case 'calendar': return calendarFor(d, range || oneDay(T, T), T);
      case 'tasks': return tasksFor(d, about, range || oneDay(T, T), T);
      case 'find': return findFor(d, rest, T, extra);
      default: return null;
    }
  };
  const a = make();
  if (!a) return { miss: true, b: 'I couldn’t find that in your data.', s: 'Try the name of a task, a category, a day or a book.', next: starters(d, now).slice(0, 3) };
  const keep = kind && !['help', 'thanks', 'write'].includes(kind);
  return { ...a, ctx: keep ? { kind: kind!, about: rest, range } : prev };
}
