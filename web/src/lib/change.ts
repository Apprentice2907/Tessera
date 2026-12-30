// Tessera · changes: reads a typed sentence as things to change ("add stretch every day", "dentist tomorrow 4 to 5 pm", a
// pasted gym week). It works by rules, on this device, and changes nothing itself: it returns a list, which the chat shows
// first (ui/Ask.tsx) and store/change.ts carries out once you press Apply. A question comes back as null, for lib/ask.ts.
import { apart, stems, stem, type Answer, type Now, type Row } from './ask';
import { CALS, calColor, eventsOn, hoursOn, routineDaysForKey, statusOf, tasksForDay } from './data';
import { DAY_LONG, MON3, MONTHS, dateOf, dayIdx, daySummary, fmtHour, fmtTime, monthKey, plural, shortDate } from './dates';
import { splitLink } from './links';
import { planOf, readSteps, weekdayOf } from './plan';
import { sortTask } from './sort';
import type { CalId, Cat, Folder, Saved } from './types';

export type Kind = 'routine' | 'event' | 'oneoff';
export type Change =
  | { do: 'task'; title: string; cal: CalId; days: number[]; url?: string }                          // repeats, with no time
  | { do: 'once'; title: string; cal: CalId; day: number; s?: number; url?: string }
  | { do: 'event'; title: string; cal: CalId; day: number; s: number; e: number; days?: number[]; url?: string } // days: every week
  | { do: 'stop'; kind: Kind; ids: string[]; title: string; only?: number }                          // only: just that day
  | { do: 'tick'; id: string; title: string; cal: CalId; day: number; on: boolean }
  | { do: 'name'; ids: string[]; title: string; to: string }
  | { do: 'days'; id: string; title: string; days: number[] }
  | { do: 'move'; kind: 'event' | 'oneoff'; id: string; title: string; day?: number; s?: number; e?: number }
  | { do: 'workout'; name: string; days: number[]; min?: number; steps?: [string, string][]; extra?: boolean; only?: boolean } // only: on these days and no others
  | { do: 'step'; part: string; name: string; step: [string, string]; on: boolean }
  | { do: 'rest'; days: number[] }
  | { do: 'usual'; s: number; e: number }
  | { do: 'file'; name: string; book: boolean }
  | { do: 'close'; id: string; name: string }
  | { do: 'log'; id: string; name: string; text: string }
  | { do: 'hours'; cat: string; spans: [number, number, number][] }                                  // [day, from, to]
  | { do: 'cat'; name: string };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ALL = [0, 1, 2, 3, 4, 5, 6], byWeek = (days: number[]) => [1, 2, 3, 4, 5, 6, 0].filter(x => days.includes(x));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// ---------- typing mistakes in the words that say when ----------
const WHEN_WORDS = ['tomorrow', 'yesterday', 'everyday', 'daily', 'every', 'weekdays', 'weekend', 'morning', 'evening'];
const NOT_DAYS = new Set(['midday', 'mayday', 'someday', 'today', 'everyday', 'daily', 'dairy', 'daisy']);
const fixWhen = (text: string) => text.replace(/[A-Za-z]{4,}/g, w => {
  const l = w.toLowerCase(), plain = l.replace(/s$/, '');
  if (l === 'evry' || l === 'evey') return 'every'; if (l === 'daly' || l === 'dily') return 'daily'; if (/^tom+or+ow?$|^tomm?arr?ow$|^tmrw$/.test(l)) return 'tomorrow'; if (l.length < 5) return w;
  if (NOT_DAYS.has(l) || WHEN_WORDS.includes(l) || DAY_LONG.some(d => d.toLowerCase() === plain)) return w;
  if (/ay/.test(l.slice(-4))) { const d = DAY_LONG.map(x => x.toLowerCase()).find(x => x[0] === l[0] && apart(plain, x, 2) <= (x.length > 6 ? 2 : 1)); if (d) return d; }
  // a swapped, missing or extra letter only: "dialy" is daily, but "dairy" is dairy
  return WHEN_WORDS.find(k => k[0] === l[0] && (k.length !== l.length || [...k].sort().join('') === [...l].sort().join('')) && apart(l, k, 1) <= (k.length > 7 && Math.abs(k.length - l.length) < 2 ? 1 : k.length === l.length || k.length > 6 ? 1 : 0)) || w;
});

// ---------- when: days, a date, a time ----------
const LONG = '(?:sun|mon|tues|wednes|thurs|fri|satur)days?', SHORT = 'mon|tues?|thur?s?|fri|(?<=(?:every|each|on|next|this|to|and|&|,|/|-|–|mon|tues?|thur?s?|fri)\\s*)(?:wed|sat|sun)|(?:wed|sat|sun)(?=\\s+(?:at\\s+)?\\d{1,2}(?::\\d\\d)?\\s*(?:am|pm|-|to))';
const DAY = `(?:${LONG}|${SHORT})`, SEP = '(?:\\s*(?:,|and|&|/|\\+)\\s*(?:and\\s+)?|\\s+)';
const TO = '\\s*(?:-|–|to|till|until|through|thru)\\s*';
const DAYS = `${DAY}(?:${TO}${DAY}(?!\\w)|(?:${SEP}${DAY}(?!\\w))*)`;
const wdOf = (w: string) => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(w.toLowerCase().slice(0, 3));
/** "Monday to Friday", "mon, wed and fri" → weekday numbers */
function weekdays(text: string): number[] {
  const ONE = '(?:mon|tues?|wed(?:nes)?|thur?s?|fri|sat(?:ur)?|sun)(?:days?)?', all = [...text.matchAll(new RegExp(`\\b${ONE}\\b`, 'gi'))].map(m => wdOf(m[0]));
  if (all.length === 2 && new RegExp(`^\\s*${ONE}${TO}${ONE}\\s*$`, 'i').test(text)) { const out = [all[0]]; while (out[out.length - 1] !== all[1]) out.push((out[out.length - 1] + 1) % 7); return out; }
  return [...new Set(all)];
}
/** text without its when; days: it repeats on those; day: one date; past: it said yesterday, or the like */
interface When { text: string; days?: number[]; day?: number; s?: number; e?: number; odd?: boolean }
const MON = `(?:${MONTHS.map(m => (m.length > 3 ? `${m.slice(0, 3)}(?:${m.slice(3)})?` : m)).join('|')}|sept)`;
function readWhen(raw: string, T: number): When {
  const out: When = { text: ' ' + raw.replace(/\b([ap])\.m\.?/gi, '$1m').replace(new RegExp(`\\b(${LONG}|tomorrow|yesterday|today) (morning|evening|afternoon|night)\\b`, 'gi'), (_, a, b) => `${a} ${/night/i.test(b) ? 'at' : 'in the'} ${b}`) + ' ' };
  const take = (re: RegExp, fn: (m: RegExpExecArray) => boolean | void) => { const m = re.exec(out.text); if (m && fn(m) !== false) { out.text = out.text.slice(0, m.index) + ' ' + out.text.slice(m.index + m[0].length); return true; } return false; };
  const y = dateOf(T).getFullYear(), mo = dateOf(T).getMonth(), date = (D: number, m: number, yy?: string) => { let x = new Date(yy ? +yy : y, m, D); if (!yy && dayIdx(x) < T - 45) x = new Date(y + 1, m, D); return D >= 1 && D <= 31 ? dayIdx(x) : undefined; };
  if (/\b(every other \w+|alternate days?|every \d+ days|every (month|year)|monthly|yearly|fortnightly|(?:once|twice|two|three|four|five|\d+) times? (?:a|per) (?:week|month|year)|(?:once|twice) a (?:week|month|year))\b/i.test(out.text)) out.odd = true;
  // which days it repeats on
  take(new RegExp(`\\b(?:every ?day|daily|each day|all (?:the )?days|all week|(?:a|per) day|7 days a week)\\b(?:,?\\s*(?:except|but not|not on|excluding)(?: on)?\\s+(${DAYS})(?!\\w))?`, 'i'), m => { out.days = m[1] ? ALL.filter(x => !weekdays(m[1]).includes(x)) : ALL; });
  if (out.days) take(/\b(?:every ?day|daily|each day|(?:a|per) day)\b/i, () => {}); // "5 pages a day daily"
  if (!out.days) take(/\b(?:every|each) (morning|evening|night|afternoon)\b/i, m => { out.days = ALL; out.text += m[1].toLowerCase() === 'night' ? '\u0003at night' : `\u0003in the ${m[1].toLowerCase()}`; });
  if (!out.days) take(/\b(?:on |every )?(week ?days?|weekends?)\b/i, m => { out.days = /end/i.test(m[1]) ? [6, 0] : [1, 2, 3, 4, 5]; });
  if (!out.days) take(new RegExp(`(?<![\\w-])(only )?(every |each |on |next |this |last |coming )*(?:the )?(${DAYS})(?![\\w-])(?: (?:only|every week|weekly))?`, 'i'), m => {
    const list = weekdays(m[3]), lead = (m[0].toLowerCase().match(/\b(every|each|next|last)\b/) || [])[1], again = lead === 'every' || lead === 'each' || list.length > 1 || /days\b/i.test(m[3]) || /weekly|every week/i.test(m[0]);
    if (again) { out.days = list; return; }
    const here = weekdayOf(T), off = (list[0] - here + 7) % 7;
    out.day = T + (lead === 'last' ? off - 7 : off === 0 && lead === 'next' ? 7 : off);
  });
  if (!out.days) take(/\b(?:every week|weekly)\b/i, () => { if (out.day == null) return false; out.days = [weekdayOf(out.day)]; });
  // one date
  if (out.day == null && !out.days) {
    take(/\bday after tomorrow\b/i, () => { out.day = T + 2; }) || take(/\b(?:for |by )?tomorrow\b/i, () => { out.day = T + 1; }) || take(/\b(?:for )?(?:today|tonight)\b/i, () => { out.day = T; }) || take(/\b(?:last night|yesterday)\b/i, m => { out.day = T - 1; if (/night/i.test(m[0])) out.text += ' '; })
      || take(/\bin (\d{1,2}) days?\b/i, m => { out.day = T + +m[1]; }) || take(/\b(?:in a|next) week\b/i, () => { out.day = T + 7; })
      || take(new RegExp(`\\b(?:on |by )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MON})\\b,?(?: (\\d{4}))?`, 'i'), m => { out.day = date(+m[1], MON3.findIndex(x => same(x, m[2].slice(0, 3))), m[3]); return out.day != null; })
      || take(new RegExp(`\\b(?:on |by )?(${MON}) (\\d{1,2})(?:st|nd|rd|th)?\\b,?(?: (\\d{4}))?`, 'i'), m => { out.day = date(+m[2], MON3.findIndex(x => same(x, m[1].slice(0, 3))), m[3]); return out.day != null; })
      || take(/\b(?:on|by) the (\d{1,2})(?:st|nd|rd|th)\b/i, m => { let x = new Date(y, mo, +m[1]); if (dayIdx(x) < T) x = new Date(y, mo + 1, +m[1]); out.day = dayIdx(x); });
  }
  // the time
  const half = (h: string, m?: string, ap?: string) => { const n = +h; if (n > 24 || (ap && (n > 12 || n < 1))) return NaN; return (ap ? (n % 12) + (/p/i.test(ap) ? 12 : 0) : n) + +(m || 0) / 60; };
  const UNIT = '(?!\\s*(?:min|mins|minutes?|hrs?|hours?|km|k|x|reps?|sets?|pages?|questions?|times|kg|days?|weeks?|st|nd|rd|th)\\b)(?![\\d:])';
  const part = /\bin the (morning|afternoon|evening)\b|\bat (night)\b/i.exec(out.text)?.slice(1).find(Boolean)?.toLowerCase();
  out.text = out.text.replace(/\b(?:at )?noon\b/i, 'at 12 pm').replace(/\b(?:at |till |to )?midnight\b/i, m => (/till|to/i.test(m) ? 'to 12 am' : 'at 12 am'));
  // "slept 11 to 7" is a night
  if (/\b(?:slept|asleep|sleep)\b/i.test(out.text)) out.text = out.text.replace(/\b(8|9|1[0-2]) ?(?:to|till|-|–) ?(\d|1[01])\b(?!\s*(?:am|pm|:))/i, (_, a, b) => `${a} ${a === '12' ? 'am' : 'pm'} to ${b} am`);
  const early = /\b(?:wake|breakfast|sunrise|alarm)\b/i.test(out.text);
  const got = take(new RegExp(`(\\b(?:from|between|at)\\s+|@\\s*)?\\b(\\d{1,2})(?::([0-5]\\d))?\\s*(am|pm)?\\s*(?:-|–|to|till|until|and)\\s*(\\d{1,2})(?::([0-5]\\d))?\\s*(am|pm)?\\b${UNIT}`, 'i'), m => {
    if (!m[4] && !m[7] && !m[3] && !m[6] && !m[1] && !((out.day != null || out.days) && /-|–/.test(m[0]) && !/(?:chapters?|parts?|levels?|units?|lessons?)\s*$/i.test(out.text.slice(0, m.index)))) return false;
    if (/\band\b/i.test(m[0]) && !/between/i.test(m[1] || '')) return false;
    let s = half(m[2], m[3], m[4]), e = half(m[5], m[6], m[7]); if (Number.isNaN(s) || Number.isNaN(e)) return false;
    if (m[7] && !m[4]) { const twin = half(m[2], m[3], m[7]); if (+m[2] <= 12) s = twin < e || e === 0 ? twin : (twin + 12) % 24; } // "4 to 5 pm", "11 to 1 pm"
    else if (m[4] && !m[7] && +m[5] <= 12) { e = half(m[5], m[6], m[4]); if (e <= s) e = (e + 12) % 24; }
    else if (!m[4] && !m[7] && +m[2] <= 12 && +m[5] <= 12) { // "from 6 to 8", "from 9 to 5"
      if (part === 'morning') { if (e <= s) e += 12; } else { if (+m[2] <= 7 || part) s = (s % 12) + 12; e %= 12; if (e <= s) e += 12; }
    }
    out.s = s; out.e = e === 0 ? 24 : e;
  }) || take(/(?:\b(?:at|by|from)\s+|@\s*)?\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b/i, m => { const s = half(m[1], m[2], m[3]); if (Number.isNaN(s)) return false; out.s = s; })
    || take(/(?:\b(?:at|by|from)\s+|@\s*)?\b([01]?\d|2[0-3]):([0-5]\d)\b/, m => { out.s = half(m[1], m[2]); })
    || take(new RegExp(`(?:\\b(?:at|by|from)\\s+|@\\s*)(\\d{1,2})\\b${UNIT}`, 'i'), m => { const h = +m[1]; if (h > 23) return false; out.s = part === 'morning' || h > 12 || (early && !part) ? h : part ? (h % 12) + 12 : h >= 1 && h <= 7 ? h + 12 : h; });
  if (got && out.s != null && part) take(/\bin the (?:morning|afternoon|evening)\b|\bat night\b/i, () => {});
  if (out.s != null && out.e == null) take(/\bfor (?:(\d{1,2}(?:\.5)?|an|a|half an|one|two|three)\s*(?:h|hrs?|hours?)|(\d{1,3})\s*(?:m|mins?|minutes?))\b/i, m => { const n = m[2] ? +m[2] / 60 : ({ an: 1, a: 1, one: 1, two: 2, three: 3, 'half an': 0.5 } as Record<string, number>)[m[1].toLowerCase()] ?? +m[1]; out.e = Math.min(24, out.s! + n); });
  out.text = out.text.replace(/\u0003/g, ' ').replace(/\s+/g, ' ').trim();
  return out;
}

// ---------- what: a clean title ----------
const NOUN = '(?:tasks?|to-?dos?|events?|reminders?|habits?|routines?|appointments?|entry)';
function titleOf(text: string): string {
  let t = text.trim(), was = '';
  while (t !== was) {
    was = t;
    t = t.replace(/^["“”'‘’]+(.*?)["“”'‘’]+$/, '$1')
      .replace(new RegExp(`^(?:a |an |the |my |one |some )?(?:new |daily |weekly )?(?:extra )?${NOUN}\\b\\s*(?:to |for |of |called |named |as |:|-|–)?\\s*`, 'i'), '')
      .replace(/^(?:called|named|to|that|for me|me|also|and|then|just|i|:|-|–|,|\.)\s+/i, '').replace(/^[\s,;:.–-]+/, '')
      .replace(new RegExp(`\\s+(?:to|in|into|on|as) (?:a |an |my |the )?(?:daily )?(?:${NOUN}(?: list)?|list|calendar|planner|day|tessera|app)$`, 'i'), '').replace(new RegExp(`\\s+${NOUN}$`, 'i'), '')
      .replace(/\s+in for$/i, '').replace(/\s+(?:around|about|on|at|for|from|in|by|and|to|of|before|is|are|please|pls|plz|too|also|as well|only|from now on|starting|later)$/i, '').replace(/[\s,;:.!–-]+$/, '').trim();
  }
  t = t.replace(/^an? (?=\S)/i, '').replace(/^(\d+ (?:pages?|chapters?)(?:\s+of\s.+)?)$/i, 'Read $1');
  return cap(t.replace(/\s+/g, ' ')).slice(0, 120);
}

// ---------- the thing it's about, among what's there ----------
export interface Found { title: string; kind: Kind; ids: string[]; cal: CalId }
function current(d: Saved, T: number, past = false): Found[] {
  const by = new Map<string, Found>(), mk = monthKey(dateOf(T));
  const add = (title: string, kind: Kind, id: string, cal: CalId) => { const k = kind + title.trim().toLowerCase(), f = by.get(k); if (f) f.ids.push(id); else by.set(k, { title: title.trim(), kind, ids: [id], cal }); };
  d.routines.forEach(r => { if (routineDaysForKey(r, mk).length || Object.keys(r.months).some(m => m > mk && r.months[m].length)) add(r.title, 'routine', r.id, r.cal); });
  d.events.forEach(e => { if (e.rep || e.day >= T || past) add(e.title, 'event', e.id, e.cal); });
  d.oneoffs.forEach(o => { if (o.day >= T || past) add(o.title, 'oneoff', o.id, o.cal); });
  return [...by.values()];
}
const bare = (s: string) => { const st = stems(s).filter(w => w !== 'extra'); return st.length ? st : s.toLowerCase().match(/[a-z0-9]+/g) || []; };
/** the items a name means: the one called exactly that, else those with every word of it, else those that share most */
function pick<X>(items: X[], name: (x: X) => string, text: string): X[] {
  const t = titleOf(text), exact = items.filter(x => same(name(x), t)); if (exact.length || !t) return exact;
  const want = bare(t), has = items.map(x => { const own = bare(name(x)); return want.filter(w => own.some(o => o === w || (w.length > 3 && o[0] === w[0] && apart(o, w, 1) <= 1))).length / want.length; });
  const full = items.filter((_, i) => has[i] === 1); if (full.length) return full;
  const top = Math.max(0, ...has); return top > 0.5 ? items.filter((_, i) => has[i] === top) : [];
}
const which = (names: string[], say: (n: string) => string): Answer => ({ b: 'Which one?', s: 'More than one fits.', next: [...new Set(names)].slice(0, 6).map(say) });
const noneFor = (t: string): Answer => (/^(?:it|that|this|them|those)$/i.test(titleOf(t)) ? { miss: true, b: 'Which one?', s: 'Say its name.' } : { miss: true, b: `I couldn’t find “${titleOf(t)}”.`, s: 'Use the name it has in Tessera.' });

// ---------- the gym ----------
export const gymFolder = (d: Saved): Folder | undefined => { const m = d.archive.folders.filter(f => f.kind === 'month'); return m.find(f => planOf(d, f.id).length) || m.find(f => f.cat === 'gym' || /gym|fitness|workout/i.test(f.name)); };
const GYM = /\b(?:gym|work ?outs?|exercises?|sets?|reps?|training|muscles?|calisthenics)\b/i;
const BODY = /\b(?:chest|triceps?|biceps?|back|legs?|shoulders?|arms?|abs|core|glutes?|push|pull|upper(?: body)?|lower(?: body)?|full body|cardio|squats?|deadlifts?|bench)\b/i;
const AMOUNT = /\b\d+\s*(?:sets?|x|×|\*)\s*(?:(?:x|×|\*|of)\s*)?\d*\s*(?:reps?|repetitions?|secs?|seconds?|mins?|minutes?)?(?:\s+each(?:\s+(?:side|leg|arm))?)?|\b\d+\s*(?:reps?|repetitions?|secs?|seconds?|laps?|km|rounds?)\b/i;
const MINS = /[\s,(–-]*\b(\d{1,3})\s*(?:min|mins|minutes?)\b\)?/i;
/** one exercise as typed: "squats 3 sets x 12 reps" → ["Squats", "3 sets × 12 reps"] */
function step(raw: string): [string, string] {
  const [a, b] = readSteps(raw)[0] || ['', '']; if (b) return [cap(a), b];
  const m = AMOUNT.exec(a); return m && m.index > 0 ? [cap(a.slice(0, m.index).replace(/[\s:,–-]+$/, '')), a.slice(m.index).replace(/\s*[*x×]\s*(?=\d)/gi, ' × ').trim()] : [cap(a), ''];
}
/** a sentence to someone, rather than the name of something */
const chatty = (s: string) => !AMOUNT.test(s) && (s.match(/[a-z']+/gi) || []).length > 9;
/** a pasted plan with no days in it: headings with their minutes ("Warm-up – 5 minutes"), and the exercises under them */
function readPlan(lines: string[]): { list: Change[]; left: string[] } | null {
  const list: Extract<Change, { do: 'workout' }>[] = [], left: string[] = [];
  lines.forEach((l, i) => {
    const m = /^(?:\d+[.)]\s*|[*•-]\s*)?(.+?)\s*(?:[–:-]\s*|\()(\d{1,3})\s*(?:min|mins|minutes?)\)?\s*$/i.exec(l), next = lines[i + 1] || '';
    // "High knees – 1 minute" between other steps is a step; a heading is longer, or starts the numbers again
    if (m && (+m[2] >= 5 || /^(?:1[.)]|[*•-])\s/.test(next)) && !/^[^:]*:\s*\d+\s*min/i.test(l)) { list.push({ do: 'workout', name: titleOf(m[1]), days: ALL, min: +m[2], steps: [] }); return; }
    if (!list.length || chatty(l) || /^[^–-]{12,}\.$/.test(l)) { left.push(l); return; }
    const [name, much] = readSteps(l)[0] || ['', '']; if (name) list[list.length - 1].steps!.push([cap(name), much]);
  });
  const real = list.filter(x => x.steps?.length || list.length > 1); return real.some(x => x.steps!.length) ? { list: real.map(x => (x.steps!.length ? x : { ...x, steps: undefined })), left } : null;
}
interface Block { days: number[]; name: string; min?: number; steps: [string, string][]; rest?: boolean; again?: boolean; extra?: boolean }
/** a pasted week: a line that starts with a day opens it, and the lines under it are its exercises */
function readWeek(text: string, left: string[] = []): Change[] | null {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean), head = new RegExp(`^(?:\\d+[.)]\\s*|[*•-]\\s*)?(?:on |every )?(${DAYS}|every ?day)(?!\\w)\\s*(?:only\\b)?[\\s:–=-]*(?:is |are )?(.*)$`, 'i');
  const blocks: Block[] = []; let each = '', on: Block | null = null;
  for (const l of lines.flatMap(x => (new RegExp(`^${DAY}${TO}${DAY} only,`, 'i').test(x) ? [x.slice(x.indexOf(',') + 1).trim()] : [x]))) {
    const all = /^(?:do )?(?:each|every|all) (?:exercises?|one|of them|sets?)\b\s*(?:is|are|for|:|-|–|=)?\s*(.+)$/i.exec(l); if (all && !blocks.some(b => b.days.length === 7 && b === on)) { each = all[1].replace(/\s*[*x×]\s*(?=\d)/gi, ' × ').replace(/\band each thing\b/i, '').replace(/(\S)\(/, '$1 (').trim(); continue; }
    const m = head.exec(l);
    if (m) {
      const days = /^every/i.test(m[1]) ? ALL : weekdays(m[1]); let rest = m[2].trim();
      if (/\b(?:rest|off)\b(?: day)?/i.test(rest) || (!rest && /\bonly\b/i.test(l))) { if (rest) blocks.push({ days, name: '', steps: [], rest: true }); on = null; continue; }
      const again = /\bsame as (.+)$/i.exec(rest), like = again && weekdays(again[1]);
      if (like?.length) { const b = blocks.find(x => !x.extra && x.days.includes(like[0])); if (b) { b.days.push(...days); on = null; continue; } }
      if (/^\d+\s+[a-z]/i.test(rest) && !AMOUNT.test(rest) && !/,/.test(rest) && !MINS.test(rest)) { blocks.push({ days, name: cap(rest), steps: [], extra: true }); continue; }
      const time = MINS.exec(rest), min = time ? +time[1] : undefined; if (time) rest = rest.replace(MINS, ' ');
      const cut = /^(.+?)(?:\s*[:–]\s*|\s+-\s*|-\s+)(.+)$/.exec(rest), name = titleOf((cut ? cut[1] : rest).replace(/\b(?:same|(?:as |that )?i (?:gave|told|sent) you)\b.*$/i, '').replace(/\s*\+\s*/g, ' + '));
      on = { days, name, min, steps: cut ? cut[2].split(',').map(x => x.trim()).filter(Boolean).map(step) : [], again: /\bsame\b/i.test(rest) };
      blocks.push(on); continue;
    }
    if (!on || chatty(l)) { if (l.length > 3 && !/:$/.test(l)) left.push(l); continue; }
    const time = !on.steps.length && on.min == null && /^\(?\d{1,3}\s*(?:min|mins|minutes?)\)?$/i.exec(l); if (time) { on.min = parseInt(l.replace('(', ''), 10); continue; }
    if (!on.name) { on.name = titleOf(l); continue; }
    (l.includes(',') && !AMOUNT.test(l) ? l.split(',') : [l]).map(x => x.trim()).filter(Boolean).forEach(x => on!.steps.push(step(x)));
  }
  if (!blocks.length) return null;
  const main: Block[] = [];
  for (const b of blocks.filter(x => !x.rest)) {
    // "same", or the same name again with nothing under it, is the day before's
    const w = bare(b.name), twin = main.find(x => !!x.extra === !!b.extra && (same(x.name, b.name) || (b.again && !b.steps.length && w.every(k => bare(x.name).includes(k))))) || (b.again && !w.length ? main[main.length - 1] : undefined);
    if (twin && (!b.steps.length || JSON.stringify(b.steps) === JSON.stringify(twin.steps))) twin.days.push(...b.days); else if (b.name) main.push({ ...b, days: [...b.days] });
  }
  const off = [...new Set(blocks.filter(x => x.rest).flatMap(x => x.days))];
  return [...main.map((b): Change => ({ do: 'workout', name: b.name, days: byWeek(b.days), ...(b.min ? { min: b.min } : {}), ...(b.steps.length ? { steps: b.steps.map(s => [s[0], s[1] || (s[0].endsWith(':') ? '' : each)] as [string, string]) } : {}), ...(b.extra ? { extra: true } : {}) })),
    ...(off.length ? [{ do: 'rest', days: byWeek(off) } as Change] : [])];
}

// ---------- hours ----------
const HOUR_WORDS: [RegExp, string][] = [[/\bslept?\b|\basleep\b|\bsleep(?:ing)?\b|\bnap(?:ped)?\b/i, 'sleep'], [/\bgym\b|\bwork(?:ed)? ?out\b|\btrain(?:ed|ing)\b|\bexercis/i, 'gym'], [/\bcod(?:ed|ing)\b|\bprogramm/i, 'code'], [/\bstud(?:ied|y|ying)\b/i, 'study'], [/\bwork(?:ed|ing)?\b|\boffice\b/i, 'office']];
function catFor(d: Saved, text: string): Cat | undefined {
  const own = pick(d.cats, c => c.name, text.replace(/\b(?:i|was|were|had|did|did some|at|the|for|in|hours?|as|a)\b/gi, ' '))[0]; if (own) return own;
  const id = HOUR_WORDS.find(([re]) => re.test(text))?.[1];
  return id ? d.cats.find(c => c.id === id) || d.cats.find(c => bare(c.name).includes(stem(id))) : undefined;
}

// ---------- one clause ----------
const VERB = 'add|create|insert|schedule|remind me|set up|stop|remove|delete|drop|cancel|get rid of|take out|tick|untick|uncheck|check off|mark|unmark|rename|move|shift|reschedule|postpone|change|log|paint|new|finish|complete|start reading|put|make|set|update';
const POLITE = /^(?:(?:hey|hi|hello|ok|okay|please|pls|plz|so|now|also|and|then|tessera|kindly)\b[\s,]*|(?:can|could|will|would) (?:you|we) (?:please )?|help me (?:to )?|let me |let'?s |lets |already |(?:from (?:now on|today|tomorrow)|starting (?:now|today|tomorrow)),? )+/i;
const WANT = /^(?:today |from today |from now on )?,?\s*(?:(?:want|need|have|got|going) to\b|wanna\b|gonna\b(?: start\b)?|got (?=an? )|i(?:'m| am)? (?:want|need|have|would like|would love|'d love|plan|going|wanna|must|should|gonna)\b(?: to\b)?(?: start\b(?= \w+ing))?|i(?:'d| would) (?:like|love) to\b(?: start\b(?= \w+ing))?|i(?:'ll| will)|i have (?=an? ))\s*/i;
const ASKS = /^(?:what|whats|what's|when|which|who|where|wheres|why|how|hows|is|are|am|was|were|does|(?:do|did)(?= (?:i|we|you|they|my|the)\b)|have i|has|show|list|tell|find|search|count|compare|give me)\b/i;

interface Got { changes: Change[]; answer?: Answer }
const got = (...changes: Change[]): Got => ({ changes });
const say = (answer: Answer): Got => ({ changes: [], answer });

function add(d: Saved, w: When, T: number, title = titleOf(w.text)): Change | null {
  const link = splitLink(title), name = titleOf(link.text) || title, cal = sortTask(d, name).cal, url = link.url ? { url: link.url } : {}; if (!name) return null;
  if (w.days) {
    if (w.s != null) return { do: 'event', title: name, cal, day: T, s: w.s, e: ends(w), days: byWeek(w.days), ...url };
    const has = d.routines.find(r => same(r.title, name)), was = has && routineDaysForKey(has, monthKey(dateOf(T)));
    return has && was?.length ? { do: 'days', id: has.id, title: has.title, days: byWeek([...new Set([...was, ...w.days])]) } : { do: 'task', title: name, cal, days: byWeek(w.days), ...url };
  }
  const day = w.day ?? T;
  return w.s != null && (w.e != null || day !== T || /\b(?:meeting|call|appointment|class|dentist|doctor|interview|party|dinner|lunch|flight|train|exam)\b/i.test(name)) ? { do: 'event', title: name, cal, day, s: w.s, e: ends(w), ...url } : { do: 'once', title: name, cal, day, ...(w.s != null ? { s: w.s } : {}), ...url };
}
const ends = (w: When) => (w.e != null && w.e > w.s! ? w.e : w.e != null ? 24 : Math.min(24, w.s! + 1));

// "call the bank and buy eggs" is two things; "milk and eggs" is one
const DOING = /(?<=\S\s+\S+)\s+and\s+(?=(?:buy|call|pay|send|write|read|clean|do|go|post|finish|study|run|walk|cook|email|text|message|book|visit|meet|get|take|pick|wash|water|practi[sc]e|learn|watch|apply|submit|review|check|fix|stretch|meditate|drink|journal)\s+\S)/i;
/** the things in "add a, b and 3 c daily": each with its own when, or its neighbour's */
function addAll(d: Saved, text: string, T: number): Got {
  const HOLD = ['\u0001', '\u0002'], keep = (m: string) => m.replace(/,/g, HOLD[0]).replace(/\band\b/gi, HOLD[1]), back = (s: string) => s.replace(/\u0001/g, ',').replace(/\u0002/g, 'and');
  const safe = text.replace(/["“][^"”]*["”]/g, keep).replace(new RegExp(`\\b${DAYS}(?!\\w)`, 'gi'), keep).replace(/\bbetween \d[^a-z]*(?:am|pm)? and /gi, keep);
  let bits = safe.split(/\s*(?:,|;|\n)\s*(?:and\s+)?/i).flatMap(x => x.split(/\s+and\s+(?=\d+\s+[a-z])/i)).flatMap(x => x.split(DOING)).flatMap(x => {
    const two = x.split(/\s+and\s+/i); if (two.length !== 2) return [x];
    const w = two.map(b => readWhen(back(b), T)), timed = (y: When) => !!(y.days || y.day != null || y.s != null);
    return w.every(timed) && w.every(y => titleOf(y.text)) ? two : [x];
  }).map(back).map(s => s.replace(/^\s*(?:\d+[.)]|[*•-])\s+/, '').trim()).filter(Boolean);
  const read = bits.map(b => readWhen(b, T));
  if (read.some(w => w.odd)) return say({ miss: true, b: 'I can repeat things on weekdays only.', s: 'Say which: every day, or every Monday and Thursday.' });
  // a bit that only says when belongs to the one before it, or to all of them if it comes first
  const out: When[] = [];
  read.forEach((w, i) => { const only = !titleOf(w.text), prev = out[out.length - 1]; if (only && prev) Object.assign(prev, Object.fromEntries(Object.entries(w).filter(([k, v]) => k !== 'text' && v != null))); else if (only && read[i + 1]) read[i + 1] = { ...w, ...read[i + 1] }; else out.push(w); });
  const set = (w?: When) => !!w && (!!w.days || w.day != null);
  out.forEach((w, i) => { if (set(w)) return; const near = out.slice(0, i).reverse().find(set) || out.slice(i + 1).find(set); if (near) { w.days = near.days; w.day = near.day; } });
  const all = out.map(w => add(d, w, T)).filter((x): x is Change => !!x), there = all.filter(c => c.do === 'days' && c.days.length === routineDaysForKey(d.routines.find(r => r.id === c.id)!, monthKey(dateOf(T))).length), list = all.filter(c => !there.includes(c));
  if (there.length) { const c = there[0] as Extract<Change, { do: 'days' }>, a = { b: `${c.title} is there already, ${daySummary(c.days).replace('Every', 'every')}.` }; return { changes: list, answer: a }; }
  return list.length ? got(...list) : say({ miss: true, b: 'Add what?', s: 'Say its name, and when if it has a day or a time.' });
}

function clause(d: Saved, now: Now, raw: string, many: boolean, loose = false): Got | null {
  const { T, nowH } = now; let t = raw.trim().replace(POLITE, '').replace(/^don'?t (?:let me )?forget (?:to |about )?/i, 'remind me to '); const want = WANT.test(t); t = t.replace(WANT, '').trim(); if (!t) return null;
  if (!want && ASKS.test(t)) return null;
  const has = (re: RegExp) => re.test(t); let m: RegExpExecArray | null;
  const gym = gymFolder(d), parts = gym ? planOf(d, gym.id) : [];

  // rest days, workouts, the usual gym time
  if (has(/\brest(?:ing)?\b(?: ?days?)?|\bday off\b/i) && (m = new RegExp(`\\b${DAYS}(?!\\w)`, 'i').exec(t)) && (has(/\brest day|\bday off|\brest on\b|\bis rest\b|\bso rest\b/i) || GYM.test(t) || t.split(/\s+/).length <= 5)) return got({ do: 'rest', days: weekdays(m[0]) });
  if (has(/\bgym\b.*\b(?:shut|closed)\b/i) && (m = new RegExp(`\\b${DAYS}(?!\\w)`, 'i').exec(t))) return got({ do: 'rest', days: weekdays(m[0]) });
  if (has(/\busual\b.*\btime\b|\btime\b.*\busual/i) || has(/^(?:set|change|make) (?:my |the )?(?:gym|work ?out) time\b/i)) { const w = readWhen(t.replace(/\bto (?=\d)/i, m2 => (/(\d\s*(?:am|pm)?\s*)to \d/i.test(t.slice(t.search(/\bto \d/i) - 5)) ? m2 : 'from ')), T); if (w.s != null && w.e != null) return got({ do: 'usual', s: Math.floor(w.s), e: Math.min(24, Math.ceil(w.e)) }); }
  if ((m = /^(?:add|put|include) (.+?) (?:to|in|into|on) (?:the |my )?(.+?)(?: (?:work ?out|plan|exercises?|day))*$/i.exec(t)) && parts.length) {
    const wd = weekdays(m[2]), hit = wd.length && (GYM.test(t) || AMOUNT.test(m[1])) ? parts.filter(p => p.days?.includes(wd[0]) && !p.extra) : pick(parts.filter(p => !p.extra), p => p.name, m[2]);
    if (hit.length === 1 && (AMOUNT.test(m[1]) || GYM.test(t) || BODY.test(m[2]))) return got(...m[1].split(/\s*,\s*|\s+and\s+/).map((x): Change => ({ do: 'step', part: hit[0].id, name: hit[0].name, step: step(x), on: true })));
  }
  if ((m = /^(?:remove|delete|drop|take out) (.+?) from (?:the |my )?(.+?)(?: (?:work ?out|plan|exercises?|day))*$/i.exec(t)) && parts.length) {
    const part = pick(parts, p => p.name, m[2]), wd = weekdays(m[2]), where = part.length ? part : wd.length ? parts.filter(p => p.days?.includes(wd[0])) : /gym|work ?out|plan/i.test(m[2]) ? parts : [], hits = where.flatMap(p => pick(p.steps, s => s[0], m![1]).map(s => [p, s] as const));
    if (hits.length) return got(...hits.slice(0, 1).map(([p, s]): Change => ({ do: 'step', part: p.id, name: p.name, step: [s[0], s[1]], on: false })));
  }
  if ((m = new RegExp(`^(?:make |set |change |put )?(?:my |the )?(${DAYS})(?!\\w)(?:'s| s)?(?: work ?out)?\\s*(?:is|are|to|=|:|–|-|as)?\\s+(?:for )?(.+)$`, 'i').exec(t)) && (BODY.test(m[2]) || GYM.test(t) || pick(parts, p => p.name, m[2]).length) && !has(/\b\d\s*(?:am|pm)\b/i)) {
    const week = readWeek(`${m[1]}: ${m[2].replace(/\b(?:gym|work ?out)\b/gi, '').replace(/\s+and\s+/gi, ' + ')}`); if (week) return got(...week);
  }
  if ((m = new RegExp(`^(?!(?:add |do |put )?(?:the |my )?(?:gym|work ?out|training)s? (?:is |was )?(?:\\w+ )?on)(?:add |do |put )?(.+?)(?: day| work ?out)? on (${DAYS})(?!\\w)(?: (?:in|at|to|for) (?:the |my )?gym(?: plan)?)?$`, 'i').exec(t)) && (/\bwork ?out\b|\bgym\b/i.test(t) || (BODY.test(m[1]) && !/\d/.test(m[1]) && m[1].split(/\s+/).every(x => BODY.test(x) || /^(?:and|\+|&|,|day)$/i.test(x))))) return got({ do: 'workout', name: titleOf(m[1].replace(/\s+and\s+/gi, ' + ').replace(/\b(?:gym|work ?out)\b/gi, '')) || 'Workout', days: byWeek(weekdays(m[2])) });

  // books and projects
  const files = Object.values(d.archive.projects);
  if ((m = /^(?:today |just )?(?:i(?:'m| am|'ve| have)? )?(?:just |also )?(?:start(?:ed|ing)?|began|beginning|(?<=\b(?:i'm|am) )reading)\b(?: with)?(?: (?:to read|reading))?\s+(.+)$/i.exec(t)) && (/\bread(?:ing)?\b/i.test(t.slice(0, t.length - m[1].length)) || /\bbook\b/i.test(m[1]) && /["“]|\bbook$|^(?:a |the |my )?(?:new )?book\b/i.test(m[1])) && !readWhen(m[1], T).days) return file(m[1], true);
  if ((m = /^(?:add|new|create|open|start)\s+(?:a |an |the |my )?(?:new )?(book|project)\b\s*(.+)$/i.exec(t))) return file(m[2], /book/i.test(m[1]));
  if ((m = /^(?:add|put)\s+(.+?)\s+(?:to|in|into) (?:my |the )?(books?|projects?)(?: folder| list)?$/i.exec(t))) return file(m[1], /book/i.test(m[2]));
  function file(name: string, book: boolean): Got { const n = titleOf(name.replace(/^(?:a |the |my )?(?:new )?book\b\s*(?=\S)/i, '').replace(/["”]?\s+book$/i, s => s.replace(/\s+book$/i, '')).replace(/^today\s+/i, '').replace(/^(?:for|about|on) (?:the |my )?/i, '')); const old = files.find(p => same(p.name, n)); return !n ? say({ miss: true, b: `What’s the ${book ? 'book' : 'project'} called?` }) : old ? say({ b: `${old.name} is already there.`, go: ['Open it', '#/review/' + old.id] }) : got({ do: 'file', name: n, book }); }
  if ((m = /^(?:log |update |project )*([^:]{2,60}?)\s*(?::|->|→|—)\s*(.+)$/i.exec(t)) && !weekdays(m[1]).length) { const p = files.find(x => same(x.name, titleOf(m![1]))); if (p) return got({ do: 'log', id: p.id, name: p.name, text: m[2] }); }

  // ticks
  const untick = /^(?:untick|uncheck|unmark)\s+(.+)$|^mark\s+(.+?)\s+(?:as )?(?:not done|undone|unfinished|to ?do)$/i.exec(t);
  const tick = untick || /^(?:tick(?: off)?|check off|mark)\s+(.+?)(?:\s+(?:as )?(?:done|complete[d]?|finished))?$|^(?:i(?:'ve| have)? )?(?:just )?(?:done with|done|finished|completed|did|finish|complete)(?: with| reading)?\s+(.+)$|^(.+?)\s+(?:is |are )?(?:done|finished|completed)$/i.exec(t);
  if (tick) {
    const what = tick.slice(1).find(Boolean)!, w = readWhen(what, T), D = w.day != null && !w.days && w.day <= T ? w.day : T, on = !untick;
    if (/^(?:all|everything)(?: tasks?)?$/i.test(titleOf(w.text) || 'everything')) { const left = tasksForDay(d, D).filter(x => (statusOf(d, D, x.id) === 'done') !== on); return left.length ? got(...left.map((x): Change => ({ do: 'tick', id: x.id, title: x.title, cal: x.cal, day: D, on }))) : say({ b: on ? 'Everything’s ticked already.' : 'Nothing’s ticked.' }); }
    const hits = pick(tasksForDay(d, D), x => x.title, w.text);
    if (hits.length === 1) return (statusOf(d, D, hits[0].id) === 'done') === on ? say({ b: `${hits[0].title} is ${on ? 'already ticked' : 'not ticked'}.` }) : got({ do: 'tick', id: hits[0].id, title: hits[0].title, cal: hits[0].cal, day: D, on });
    if (hits.length > 1) return say(which(hits.map(h => h.title), n => `${on ? 'tick' : 'untick'} ${n}`));
    const p = pick(files.filter(x => x.status !== 'DONE'), x => x.name, w.text.replace(/\b(?:book|project|reading)\b/gi, '')); if (on && p.length === 1) return got({ do: 'close', id: p[0].id, name: p[0].name });
    if (/^(?:tick|untick|mark|unmark|check|uncheck)/i.test(t)) return say(noneFor(w.text));
  }

  // "I bought milk", "watered the plants yesterday": something on that day's list, said as done
  if (/^(?:i(?:'ve| have)? )?(?:just |already )?(?:[a-z]+ed|bought|read|wrote|ran|went|made|paid|sent|took|swam|drank|ate|sang|practi[sc]ed)\b/i.test(t) && !readWhen(t, T).days) {
    const w = readWhen(t.replace(/^(?:i(?:'ve| have)? )?(?:just |already )?/i, '').replace(/^\w+/, x => ({ bought: 'buy', wrote: 'write', ran: 'run', went: 'go', made: 'make', paid: 'pay', sent: 'send', took: 'take', swam: 'swim', drank: 'drink', ate: 'eat', sang: 'sing' } as Record<string, string>)[x.toLowerCase()] || x), T), D = w.day ?? T;
    const want = bare(titleOf(w.text)), hits = w.s != null || D > T ? [] : tasksForDay(d, D).filter(x => { const own = bare(x.title); return want.length > 1 && want.every(k => own.some(o => o === k || stem(o) === stem(k) || (k.length > 3 && apart(o, k, 2) <= 1))); });
    if (hits.length === 1 && statusOf(d, D, hits[0].id) !== 'done') return got({ do: 'tick', id: hits[0].id, title: hits[0].title, cal: hits[0].cal, day: D, on: true });
  }

  // stop, remove
  t = t.replace(/^i (?:no longer|don'?t|do not) (?:want|need|have|do) (?:to (?:do )?)?(.+?)(?: any ?more| now)?$/i, 'stop $1').replace(/^(?:don'?t|do not) (?:show|give|remind) me (?:of |about )?(.+?)(?: any ?more| again)?$/i, 'stop $1');
  if ((m = /^(?:stop|remove|delete|drop|cancel|get rid of|take out|take off|no more|quit)\s+(?:doing |the |my )*(.+)$/i.exec(t))) {
    if (/^(?:all|every ?thing)\b/i.test(m[1])) return say({ miss: true, b: 'I take things out one at a time.', s: 'Say the name, like “remove stretching”.' });
    const w = readWhen(m[1], T), items = current(d, T), hits = pick(items, x => x.title, w.text), names = [...new Set(hits.map(h => h.title.toLowerCase()))];
    if (names.length > 1) return say(which(hits.map(h => h.title), n => `remove ${n}`));
    if (hits.length) {
      const f = hits[0], only = w.day != null && !w.days && f.kind !== 'oneoff' ? w.day : undefined;
      if (w.days && w.days.length < 7 && f.kind === 'routine') { const r = d.routines.find(x => x.id === f.ids[0])!, left = routineDaysForKey(r, monthKey(dateOf(T))).filter(x => !w.days!.includes(x)); if (left.length) return got({ do: 'days', id: r.id, title: r.title, days: byWeek(left) }); }
      if (only != null) { const ids = f.kind === 'routine' ? f.ids : eventsOn(d, only).filter(e => f.ids.includes(e.id)).map(e => e.id); return ids.length ? got({ do: 'stop', kind: f.kind, ids, title: f.title, only }) : say({ miss: true, b: `${f.title} isn’t on ${shortDate(only)}.` }); }
      return got(...hits.map((h): Change => ({ do: 'stop', kind: h.kind, ids: h.ids, title: h.title })));
    }
    if (!/^(?:drop|cancel|quit|take)/i.test(t) || !(w.days || w.day != null || w.s != null)) return say(noneFor(w.text));
  }

  // "skip choir this week", "take guitar off Sunday", "the design review is cancelled": just that once
  if ((m = /^(?:skip|miss) (?:the |my )*(.+)$|^take (?:the |my )*(.+? off .+)$|^(?:the |my )*(.+?) (?:is|was|got|has been) (?:cancell?ed|called off)$/i.exec(t))) {
    const off = !!m[3], w = readWhen((m[1] || m[2] || m[3]).replace(/ off (?=\S)/i, ' ').replace(/ this week$/i, ''), T), hits = pick(current(d, T), x => x.title, w.text);
    if (new Set(hits.map(h => h.title.toLowerCase())).size > 1) return say(which(hits.map(h => h.title), n => `skip ${n}`));
    if (hits.length) {
      const f = hits[0], next = (from: number) => { for (let D = from; D < from + 60; D++) { const e = eventsOn(d, D).filter(x => f.ids.includes(x.id)); if (e.length) return D; } return undefined; };
      if (f.kind === 'oneoff' || (f.kind === 'event' && !d.events.some(x => f.ids.includes(x.id) && x.rep))) return got({ do: 'stop', kind: f.kind, ids: f.ids, title: f.title });
      if (w.days && f.kind === 'routine') { const left = routineDaysForKey(d.routines.find(x => x.id === f.ids[0])!, monthKey(dateOf(T))).filter(x => !w.days!.includes(x)); if (left.length) return got({ do: 'days', id: f.ids[0], title: f.title, days: byWeek(left) }); }
      const D = w.day ?? (f.kind === 'event' ? next(T) : T);
      if (D != null) return got({ do: 'stop', kind: f.kind, ids: f.kind === 'event' ? eventsOn(d, D).filter(x => f.ids.includes(x.id)).map(x => x.id) : f.ids, title: f.title, only: D });
    } else if (!off && /^skip/i.test(t)) return say(noneFor(w.text));
  }

  // rename, move, other days
  t = t.replace(/^(.+?) (?:(?:got|was|has been|is) moved|moved|(?:should|needs to|has to|must) (?:now |only )?be(?: only)?|is now) (?:to |on )?(?=\S)/i, 'move $1 to ').replace(/^(.+?) is (at \d.*?) now$/i, 'move $1 to $2').replace(/^(?:call|name) (?:it )?(.+?) instead of (.+)$/i, 'rename $2 to $1').replace(/^(?:turn|make) (.+?) (?:in)?to an? (.+?) (?:thing|job|task)$/i, 'move $1 to every $2').replace(/ every (?=weekends?$|weekdays?$)/i, ' ').replace(/ instead$/i, '').replace(/^((?:move|shift|push|postpone) .+?) by (?:(\d+)|a|one|two|three) (day|week)s?$/i, (x, a, n, u) => { const k = (n ? +n : / two /i.test(x) ? 2 : / three /i.test(x) ? 3 : 1) * (u === 'week' ? 7 : 1), h = pick(current(d, T), y => y.title, String(a).replace(/^\w+ /, '')); const day = h.length === 1 ? h[0].kind === 'event' ? Math.min(...d.events.filter(e => h[0].ids.includes(e.id) && !e.rep && e.day >= T).map(e => e.day)) : h[0].kind === 'oneoff' ? d.oneoffs.find(o => o.id === h[0].ids[0])!.day : Infinity : Infinity; return Number.isFinite(day) ? `${a} to in ${day + k - T} days` : x; });
  if ((m = /^(?:make|move|start|push|shift|bring|have) (?:the |my )*(.+?) (?:(\d+|an?|one|two|half an|by an) (hour|minute|min)s?) (earlier|later|back|forward)$/i.exec(t))) {
    const hits = pick(current(d, T), x => x.title, m[1]).filter(h => h.kind === 'event'), e = hits.length === 1 ? d.events.filter(x => hits[0].ids.includes(x.id)).sort((a, b) => a.day - b.day)[0] : undefined;
    if (e) { const by = (+m[2] || (/half/i.test(m[2]) ? .5 : /two/i.test(m[2]) ? 2 : 1)) / (/^h/i.test(m[3]) ? 1 : 60) * (/earlier|forward/i.test(m[4]) ? -1 : 1), s = e.s + by; if (s >= 0 && s < 24) return got({ do: 'move', kind: 'event', id: e.id, title: e.title, s, e: Math.min(24, e.e + by) }); }
  }
  // a workout goes to other days, with its place in the plan
  if ((m = /^(?:move|change|shift|switch|put|do|set) (?:the |my )*(.+?)(?: day| work ?out)? (?:to|on|for) (.+)$/i.exec(t))) {
    const w = readWhen(m[2], T), on = w.days || (w.day != null && !/\d/.test(m[2]) ? [weekdayOf(w.day)] : undefined), p = pick(parts.filter(x => x.days && !x.extra), x => x.name, m[1]);
    if (on && p.length === 1 && !titleOf(w.text) && w.s == null) return got({ do: 'workout', name: p[0].name, days: byWeek(on), only: true });
  }
  if ((m = /^(?:rename|change|move|shift|reschedule|postpone|set|make|switch|update|push|put)\s+(?:the |my )*(.+?)\s+(?:to|into|as|on|for)\s+(.+)$/i.exec(t)) || (m = /^(?:reschedule|move|postpone)\s+(?:the |my )*(.+?)\s+((?:tomorrow|next|every|at)\b.*)$/i.exec(t))) {
    const name = /^rename/i.test(t), from = readWhen(m[1], T), hits = pick(current(d, T), x => x.title, from.text), names = [...new Set(hits.map(h => h.title.toLowerCase()))], w = readWhen(/^\d/.test(m[2]) ? 'at ' + m[2] : m[2], T), left = titleOf(w.text);
    if (names.length > 1) return say(which(hits.map(h => h.title), n => t.replace(m![1], n)));
    if (hits.length) {
      const f = hits[0];
      if (name || (left && !w.days && w.day == null && w.s == null)) return got({ do: 'name', ids: hits.flatMap(h => h.ids), title: f.title, to: titleOf(m[2]) });
      if (f.kind === 'routine') return w.days || w.day != null ? got({ do: 'days', id: f.ids[0], title: f.title, days: byWeek(w.days || [weekdayOf(w.day!)]) }) : say({ miss: true, b: `${f.title} repeats with no time.`, s: 'Remove it, then add it again with a time.' });
      const on = from.day, e = f.kind === 'event' ? d.events.filter(x => f.ids.includes(x.id)).sort((a, b) => a.day - b.day).find(x => on == null || x.day === on) : undefined, id = e?.id || f.ids[0];
      if (e?.rep && (w.days || w.day != null)) return say({ miss: true, b: `${f.title} is every week.`, s: 'Remove it, then add it again on the new day.' });
      const len = e ? e.e - e.s : 1; if (w.day == null && w.s == null) return null;
      return got({ do: 'move', kind: f.kind, id, title: f.title, ...(w.day != null ? { day: w.day } : {}), ...(w.s != null ? { s: w.s, ...(f.kind === 'event' ? { e: w.e != null ? ends(w) : Math.min(24, w.s + len) } : {}) } : {}) });
    }
    if (/^(?:rename|reschedule|postpone|shift|change|update|switch)/i.test(t)) return say(noneFor(from.text));
  }
  if ((m = /^(?:add|new|create)\s+(?:a |an |the )?(?:new )?(?:hours? )?category\s+(.+)$/i.exec(t))) { const n = titleOf(m[1]); return d.cats.some(c => same(c.name, n)) ? say({ b: `You already have ${n}.` }) : got({ do: 'cat', name: n }); }

  // hours that have been: "slept 11 pm to 7 am", "log coding 2 to 4 pm"
  const w = readWhen(t.replace(/^(?:add|log|paint|fill|put)\s+(?=.*\b(?:hours?|to|till|-|–)\b)/i, x => (/add|put/i.test(x) ? x : '')), T);
  if (w.s != null && w.e != null && !w.days) {
    const paint = has(/^(?:log|paint|fill)\b/i), did = has(/\b(?:slept|worked|studied|coded|trained|napped|spent|was|went|did)\b/i), cat = paint || did || !has(/^(?:add|schedule|remind)/i) ? catFor(d, w.text) : undefined, over = w.e <= w.s;
    // a night runs into the next day: with no day given, it ended today
    const D = w.day ?? (over ? T - 1 : T), spans: [number, number, number][] = over ? [[D, Math.floor(w.s), 24], [D + 1, 0, Math.ceil(w.e)]] : [[D, Math.floor(w.s), Math.ceil(w.e)]], end = spans[spans.length - 1];
    const been = end[0] < T || (end[0] === T && end[2] <= Math.ceil(nowH));
    if (cat && (paint || did || been)) return been ? got({ do: 'hours', cat: cat.id, spans }) : say({ miss: true, b: 'That hasn’t happened yet.', s: 'Hours are for time you’ve spent. Say “schedule” to put it in the calendar.' });
    if (paint || (did && been)) return say({ miss: true, b: 'No category for that in Hours.', s: `Yours are ${d.cats.map(c => c.name).join(', ')}.` });
  }

  // add
  if ((m = /^(?:add|create|insert|include|new|schedule|set up|remind me(?: to| about| of)?|note down|slot in|pencil in|set (?:a |an )?reminder|put(?= an? |.*\b(?:calendar|list|tasks?|today|tomorrow)\b)|make (?=(?:a |an |new )+(?:task|event|reminder|habit|routine)\b))\b\s*(.*)$/i.exec(t))) return addAll(d, m[1], T);
  // no verb: it has to say when, and be more than words a question would use
  const plain = readWhen(t, T), title = titleOf(plain.text); if (!title || t.endsWith('?') || chatty(title)) return null;
  const said = pick(current(d, T, true), x => x.title, title).some(x => same(x.title, title)), about = stems(title).length > 0;
  if (plain.odd && (want || loose)) return addAll(d, t, T);
  // "buy a gift before Friday": something to do, with a day to come
  if (!said && plain.day != null && plain.day >= T && about && /^(?:buy|call|pay|send|write|clean|post|finish|cook|email|text|message|book|visit|meet|get|pick up|wash|submit|fix|return|renew|order|collect) \S+/i.test(t)) return addAll(d, t, T);
  if (want || (loose && (plain.day ?? T) >= T && (plain.days || plain.day != null || (plain.s != null && plain.e != null)) && !/^(?:i|we|it|this|that|he|she|they|you|move|stop|remove|delete|change|rename|swap|cancel)\b/i.test(t)) || (many && about) || (!said && plain.days && about && /\b(?:every|daily|each|weekly|a day|days|everyday)\b/i.test(t)) || (plain.s != null && (plain.day != null || plain.e != null) && (plain.day ?? T) >= T && !eventsOn(d, plain.day ?? T).some(e => same(e.title, title)))) return addAll(d, t, T);
  return null;
}

const clip = (s: string) => (s.length > 48 ? s.slice(0, 46).trimEnd() + '…' : s);
const leftOut = (l: string[]) => ({ answer: { b: `I left out “${clip(l[0])}”${l.length > 1 ? ` and ${plural(l.length - 1, 'more line')}` : ''}.` } });
/** the changes a message asks for, or what to ask back; null when it's a question for lib/ask.ts. When that has no answer
 *  either, loose takes anything with a day in it as something to add: "mum's birthday on 14 january" */
export function readChange(d: Saved, now: Now, raw: string, loose = false): Got | null {
  const text = fixWhen(raw.replace(/\r/g, '').replace(/[’‘]/g, "'").trim()), first = text.replace(POLITE, ''); if (!first) return null;
  if (!text.includes('\n') && ((ASKS.test(first) && !/^(?:do|list) /i.test(first)) || (/\?$/.test(text) && !/^(?:\w+[\s,]+){0,2}(?:can|could|will|would) (?:you|we)\b/i.test(text)))) return null;
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean), days = lines.filter(l => new RegExp(`^(?:\\d+[.)]\\s*|[*•-]\\s*)?(?:on |every )?(?:${DAYS})(?!\\w)`, 'i').test(l));
  if (days.length && lines.length > 1 && (GYM.test(text) || AMOUNT.test(text) || /\brest\b/i.test(text) || days.filter(l => BODY.test(l)).length > 1)) { const left: string[] = [], week = readWeek(text, left); if (week?.length) return { changes: week, ...(left.length ? leftOut(left) : {}) }; }
  if (lines.length > 2) { const plan = readPlan(lines); if (plan) return { changes: plan.list, ...(plan.left.length ? leftOut(plan.left) : {}) }; }
  // a name and its exercises under it: "Legs on Monday" then a line each
  const bits = text.replace(/\?$/, '').replace(/,\s*\n\s*/g, ', ').split(new RegExp(`\\s*(?:\\n|;|(?<!\\b\\d{1,2})\\.\\s+(?=[A-Za-z]))\\s*|\\s*(?:,|\\band\\b|\\bthen\\b|&)\\s*(?:and |then |also )*(?=(?:please )?(?:${VERB}|i (?:want|need|have|will|am|started|slept|worked)|i'll|i'm|today i|(?:want|need|have) to|wanna)\\b)`, 'i')).map(s => s.trim()).filter(Boolean);
  const all = bits.map(b => clause(d, now, b, lines.length > 1, loose));
  const changes = all.flatMap(a => a?.changes || []), answer = all.find(a => a?.answer)?.answer, missed = bits.filter((_, i) => !all[i]);
  if (!changes.length) return answer ? { changes, answer } : null;
  const rest = [answer && answer.b, missed.length && leftOut(missed).answer.b].filter(Boolean).join(' ');
  return { changes: changes.filter((c, i) => changes.findIndex(x => JSON.stringify(x) === JSON.stringify(c)) === i), ...(rest ? { answer: { b: rest } } : {}) };
}

// ---------- the card ----------
const onDay = (D: number, T: number) => (D === T ? 'today' : D === T + 1 ? 'tomorrow' : D === T - 1 ? 'yesterday' : shortDate(D));
const times = (s: number, e: number) => `${fmtTime(s)}–${e >= 24 ? '12 AM' : fmtTime(e)}`;
/** a change as a line of the card: its name, and what happens to it */
export function describe(d: Saved, c: Change, T: number): Row {
  switch (c.do) {
    case 'task': return { t: c.title, v: `New, ${daySummary(c.days).replace('Every', 'every')}`, c: calColor(c.cal) };
    case 'once': return { t: c.title, v: `New, ${onDay(c.day, T)}${c.s != null ? ' at ' + fmtTime(c.s) : ''}`, c: calColor(c.cal) };
    case 'event': return { t: c.title, v: `New, ${c.days ? daySummary(c.days).replace('Every', 'every') : onDay(c.day, T)}, ${times(c.s, c.e)}`, c: calColor(c.cal) };
    case 'stop': return { t: c.title, v: c.only != null ? `Not ${/^\w+ \d/.test(onDay(c.only, T)) ? 'on ' : ''}${onDay(c.only, T)}` : c.kind === 'routine' ? 'Stops today' : 'Deleted', c: '#FF3B4E', sub: c.only == null && c.kind === 'event' && d.events.some(e => c.ids.includes(e.id) && e.rep) ? 'Every week of it, the past ones too' : c.only == null && c.kind === 'routine' ? 'The days you’ve done stay' : undefined };
    case 'tick': return { t: c.title, v: `${c.on ? 'Done' : 'Not done'}${c.day === T ? '' : ', ' + onDay(c.day, T)}`, c: calColor(c.cal), st: c.on ? 'done' : 'todo' };
    case 'name': return { t: c.title, v: `Now “${c.to}”` };
    case 'days': return { t: c.title, v: `Now ${daySummary(c.days).replace('Every', 'every')}`, c: calColor(d.routines.find(r => r.id === c.id)?.cal || 'life') };
    case 'move': return { t: c.title, v: `Moves to ${[c.day != null && onDay(c.day, T), c.s != null && (c.e != null ? times(c.s, c.e) : fmtTime(c.s))].filter(Boolean).join(', ')}` };
    case 'workout': {
      const f = gymFolder(d), out = c.extra || c.days.length === 7 || !f ? [] : planOf(d, f.id).filter(p => p.days && !p.extra && !same(p.name, c.name) && p.days.some(x => c.days.includes(x))).map(p => `${p.name} on ${daySummary(p.days!.filter(x => c.days.includes(x)))}`);
      return { t: c.name, v: `${daySummary(c.days)}${c.min ? `, ${c.min} min` : ''}`, c: CALS.fit.color, sub: c.extra ? 'Through the day' : [c.only && `Was ${daySummary(planOf(d, f!.id).find(p => same(p.name, c.name))?.days || [])}`, c.steps?.map(s => [s[0], s[1]].filter(Boolean).join(' ')).join(' · '), out.length && `Replaces ${out.join(', ')}`].filter(Boolean).join('. ') || undefined };
    }
    case 'step': return { t: c.step[0], v: c.on ? `${c.step[1] ? c.step[1] + ', ' : ''}added to ${c.name}` : `Out of ${c.name}`, c: c.on ? CALS.fit.color : '#FF3B4E' };
    case 'rest': return { t: c.days.length > 1 ? 'Rest days' : 'Rest day', v: daySummary(c.days), c: '#C9C9CE' };
    case 'usual': return { t: 'Usual gym time', v: `${fmtHour(c.s)}–${fmtHour(c.e)}`, c: CALS.fit.color };
    case 'file': return { t: c.name, v: c.book ? 'New book' : 'New project' };
    case 'close': return { t: c.name, v: 'Finished' };
    case 'log': return { t: c.text, v: c.name };
    case 'hours': { const k = d.cats.find(x => x.id === c.cat), over = c.spans.reduce((n, [D, a, b]) => n + hoursOn(d, D).slice(a, b).filter(x => x && x !== c.cat).length, 0); return { t: k?.name || 'Hours', v: c.spans.map(([D, a, b]) => `${onDay(D, T)} ${fmtHour(a)}–${fmtHour(b)}`).join(', '), c: k?.solid, sub: over ? `Paints over ${plural(over, 'hour')} you already filled in` : undefined }; }
    case 'cat': return { t: c.name, v: 'New category in Hours' };
  }
}
/** "meet Ravi" could be a task: offered as a button, never taken as one */
export const offer = (raw: string, a: Answer): Answer => (a.miss && !/[?\n]/.test(raw) && raw.trim().split(/\s+/).length < 9 && /^(?:buy|call|pay|send|write|read|clean|post|finish|study|run|cook|email|text|message|book|visit|meet|get|pick up|wash|learn|watch|apply|submit|review|check|fix|stretch|meditate|plan|return|renew|order|start|practi[sc]e) \S/i.test(raw.trim()) ? { b: 'Is that a task?', s: 'I can add it for today or for every day.', next: [`add ${raw.trim()}`, `add ${raw.trim()} every day`] } : a);
/** the answer that shows the changes and waits for Apply */
export const cardFor = (d: Saved, g: Got, T: number): Answer => (g.changes.length
  ? { b: g.changes.length === 1 ? 'Here’s the change.' : `Here are the ${g.changes.length} changes.`, s: `Nothing is saved until you press Apply.${g.answer ? ' ' + g.answer.b : ''}`, rows: g.changes.map(c => describe(d, c, T)), changes: g.changes }
  : g.answer!);
/** true for changes that take something away or rewrite the plan */
export const heavy = (c: Change) => ['stop', 'workout', 'rest', 'step'].includes(c.do) || (c.do === 'hours');
