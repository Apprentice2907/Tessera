// Tessera · Review: what a day of a monthly folder was made of. The plan is set once, for every day or for some weekdays;
// a day that gets hours takes a copy of it (store/rules.ts, fileDay), which you can then change to what you really did.
import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { update } from '../../store/data';
import { clock } from '../../store/clock';
import { toast } from '../../store/ui';
import { fileDay, setPlan, toggleCatDay } from '../../store/rules';
import { catHours, catOf, lookOf } from '../../lib/data';
import { DAY_LONG, DAY_NAMES, MONTHS, dateOf, fmtTime, fromHHMM, inHM, keyOf, toHHMM } from '../../lib/dates';
import { change, columns, guessed, isHeading, logKey, logOf, minutes, nameOf, planOf, planOn, readSteps, weekdayOf, whenOn, writeSteps } from '../../lib/plan';
import type { Folder, PlanPart, Saved } from '../../lib/types';
import { Pencil } from '../../ui/icons';
import { Copy, Head, SureDelete, Tile, rvIn } from './shared';

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const newPart = (days?: number[]): PlanPart => ({ id: 'n' + Date.now().toString(36), name: '', min: 0, steps: [], ...(days ? { days } : {}) });
const daysText = (days?: number[]) => (!days ? 'every day' : days.length === 1 ? DAY_LONG[days[0]] + 's' : WEEK.filter(w => days.includes(w)).map(w => DAY_NAMES[w]).join(', '));
export const planLabel = (d: Saved, f: Folder) => (planOf(d, f.id).length ? 'Plan' : 'Add a plan');

/** a part, open for changes: its name, its minutes, and a line per step */
function PartForm({ p, wd, save, del, up, close }: { p: PlanPart; wd?: number; save: (p: PlanPart) => void; del?: () => void; up?: () => void; close: () => void }) {
  const [name, setName] = useState(p.name), [min, setMin] = useState(p.min ? String(p.min) : ''), [text, setText] = useState(writeSteps(p.steps)), [note, setNote] = useState(p.note || ''), [days, setDays] = useState(p.days), [extra, setExtra] = useState(!!p.extra);
  // the weekdays it's for: all seven is every day, and it keeps at least one
  const flip = (w: number) => { const now = days || WEEK, next = now.includes(w) ? now.filter(x => x !== w) : [...now, w]; if (next.length) setDays(next.length === 7 ? undefined : next); };
  const go = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast('Give it a name first');
    const q: PlanPart = { id: p.id, name: name.trim(), min: extra ? 0 : Math.max(0, Math.min(1440, Math.round(+min) || 0)), steps: readSteps(text) };
    if (note.trim()) q.note = note.trim();
    if (days) q.days = days;
    if (extra) q.extra = true;
    save(q);
  };
  return (
    <form className="pt-form" onSubmit={go} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
      <div className="pt-top">
        <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Name, e.g. Warm-up" aria-label="Name" maxLength={60} autoComplete="off" />
        {!extra && <label><input value={min} onChange={e => setMin(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="0" aria-label="Minutes" maxLength={4} />min</label>}
      </div>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={Math.max(5, Math.min(16, text.split('\n').length + 1))} placeholder={'One a line:\nBench press – 3 sets × 12 reps\nTriceps:\nPushdown – 3 sets × 12 reps'} aria-label="What’s in it, one a line" />
      <input value={note} onChange={e => setNote(e.target.value)} placeholder="A note, if you want one" aria-label="Note" maxLength={300} autoComplete="off" />
      {wd != null && <>
        <span className="pdays wk" role="group" aria-label="Weekdays">{WEEK.map(w => <button key={w} type="button" className={!days || days.includes(w) ? 'on' : ''} aria-pressed={!days || days.includes(w)} aria-label={DAY_LONG[w]} onClick={() => flip(w)}>{DAY_NAMES[w].slice(0, 2)}</button>)}</span>
        <button type="button" className={'ptog' + (extra ? ' on' : '')} aria-pressed={extra} onClick={() => setExtra(!extra)}><i />Through the day, no hours</button>
        {extra && <small>Filed when you tick a task with this name in Today.</small>}
      </>}
      <div className="pt-acts">
        {del && <SureDelete label={p.name} go={del} />}{up && <button type="button" className="hd-btn" onClick={up}>Move up</button>}
        <button type="button" className="hd-btn" onClick={close}>Cancel</button><button className="hd-btn dark">Save</button>
      </div>
    </form>
  );
}

/** the parts side by side, in order down each column; the pencil opens one for changes */
function Parts({ parts, wd, save, adding, setAdding }: { parts: PlanPart[]; wd?: number; save: (p: PlanPart | null, id: string, up?: boolean) => void; adding: boolean; setAdding: (v: boolean) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const cols = columns(parts, p => 3 + p.steps.length + (p.note ? 1 : 0));
  if (adding) cols.unshift([newPart(wd == null ? undefined : [wd])]);
  return (
    <motion.div className="rv-parts" style={{ gridArea: 'parts', ['--n' as string]: cols.length }} {...rvIn(200)}>
      {cols.map((col, i) => (
        <div key={i}>
          {col.map(p => {
            const fresh = adding && i === 0, close = () => { setOpen(null); setAdding(false); };
            return (
              <section key={fresh ? 'new' : p.id} className={'pt ' + (p.extra ? 'g-lilac' : p.days ? 'g-yellow' : 'g-white')}>
                {fresh || open === p.id
                  ? <PartForm p={p} wd={wd} close={close} save={q => { save(q, q.id); close(); }} del={fresh ? undefined : () => { save(null, p.id); close(); }} up={fresh || parts[0].id === p.id ? undefined : () => save(p, p.id, true)} />
                  : <>
                    {(wd != null || !p.extra) && <button className="hd-ico" title="Change" aria-label={`Change ${p.name}`} onClick={() => { setAdding(false); setOpen(p.id); }}><Pencil /></button>}
                    <h3><b>{p.name}.</b> <span>{[p.extra ? 'Through the day' : p.min ? inHM(p.min / 60) : '', wd != null ? daysText(p.days) : ''].filter(Boolean).join(', ')}</span></h3>
                    <ul>{p.steps.map((s, k) => <li key={k} className={isHeading(s) ? 'h' : ''}><span>{isHeading(s) ? s[0].slice(0, -1) : s[0]}</span>{s[1] && <b>{s[1]}</b>}</li>)}</ul>
                    {p.note && <p>{p.note}</p>}
                  </>}
              </section>
            );
          })}
        </div>
      ))}
    </motion.div>
  );
}

/** how the time splits: a row a part, with when it starts if the day has a time */
function Split({ parts, at }: { parts: PlanPart[]; at?: number }) {
  const mx = Math.max(1, ...parts.map(p => p.min)); let t = 0;
  return (
    <div className="rv-split">
      {parts.filter(p => !p.extra).map(p => { const s = at == null ? '' : fmtTime((at + t / 60) % 24); t += p.min; return <div key={p.id}><span>{p.name}</span><small>{[s, p.min ? inHM(p.min / 60) : ''].filter(Boolean).join(' · ')}</small><i><b style={{ width: `${p.min / mx * 100}%` }} /></i></div>; })}
    </div>
  );
}

// ---------- a day: what you did, and how the time split ----------
export function DayDocs({ d, f, D }: { d: Saved; f: Folder; D: number }) {
  const [adding, setAdding] = useState(false);
  const log = logOf(d, f.id, D), parts = log?.parts || [], when = whenOn(d, f.cat, D), h = catHours(d, f.cat, D), date = dateOf(D), L = lookOf(f), cat = catOf(d, f.cat)?.name || 'a deleted category';
  const plan = planOn(d, f, date.getDay()), rest = f.rest?.includes(date.getDay()), total = minutes(parts), ym = keyOf(D).slice(0, 7);
  const save = (q: PlanPart | null, id: string, up?: boolean) => {
    update(dr => { const k = logKey(f.id, D), l = dr.archive.logs[k] || (dr.archive.logs[k] = { parts: [] }); l.parts = change(l.parts, q, id, up); l.mine = true; });
    if (!up) toast(q ? 'Saved for this day' : 'Taken off this day');
  };
  const clear = () => update(dr => { delete dr.archive.logs[logKey(f.id, D)]; if (f.cat && catHours(dr as Saved, f.cat, D)) toggleCatDay(dr, f.cat, D); });
  return (
    <div className="bento rv rv-file rv-day">
      <Head id={`${f.id}@${keyOf(D)}`} f={f} back={{ id: `${f.id}@${ym}`, label: MONTHS[date.getMonth()] }} title={nameOf(parts) || f.name} sub={`${DAY_LONG[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}${when ? `, ${fmtTime(when.s)} to ${fmtTime(when.e % 24)}`.replace(/ (?=[AP]M)/g, '\u00a0') + (guessed(d, f.cat, D) ? ', your usual time' : '') : ''}.`}
        tools={(h > 0 || log) && <SureDelete label="this day" go={() => { clear(); toast(`Cleared ${cat} from this day, in Hours too`); }} />} />
      <Tile area="time" g={L.g} cls="tall rv-time" i={0}>
        <Copy b="Time" s={total ? `${inHM(total / 60)} planned, ${h} h in Hours.` : `${h} h in Hours.`} />
        <Split parts={parts} at={when?.s} />
        <button className="label rv-new" onClick={() => setAdding(true)}>+ Add a part</button>
      </Tile>
      {parts.length || adding ? <Parts parts={parts} save={save} adding={adding} setAdding={setAdding} /> : (
        <motion.div className="rv-parts none" style={{ gridArea: 'parts' }} {...rvIn(200)}>
          <section className="pt g-white">
            <h3><b>Nothing filed for this day.</b> <span>{rest ? `${DAY_LONG[date.getDay()]} is a rest day in your plan.` : plan.length ? `Your plan has ${nameOf(plan) || 'a day'} for ${DAY_LONG[date.getDay()]}s.` : 'Make a plan, and each day you finish fills itself in from it.'}</span></h3>
            {plan.length && h ? <button className="label" onClick={() => update(dr => fileDay(dr, D))}>Fill it in from the plan</button> : <a className="label" href={`#/review/${f.id}@plan`}>Open the plan</a>}
          </section>
        </motion.div>
      )}
    </div>
  );
}

/** the folder's usual hours, for the days you tick the task and don't fill in Hours */
function Usual({ f }: { f: Folder }) {
  const u = f.usual, set = (v?: [number, number]) => update(dr => { const x = dr.archive.folders.find(y => y.id === f.id); if (x) { if (v) x.usual = v; else delete x.usual; } });
  // whole hours, as Hours has them; the end stays after the start
  const from = (v: string) => { if (!v || !u) return; const s = Math.min(23, Math.floor(fromHHMM(v))); set([s, Math.min(24, s + Math.max(1, u[1] - u[0]))]); };
  const to = (v: string) => { if (!v || !u) return; const e = Math.ceil(fromHHMM(v)) || 24; if (e > u[0]) set([u[0], e]); else toast('It has to end after it starts'); };
  return (
    <div className="rv-usual">
      <button type="button" className={'ptog' + (u ? ' on' : '')} aria-pressed={!!u} onClick={() => set(u ? undefined : [18, 20])}><i />Usual time</button>
      {u && <div className="ptimes"><input type="time" step={3600} value={toHHMM(u[0])} aria-label="From" onChange={e => from(e.target.value)} /><em>to</em><input type="time" step={3600} value={toHHMM(u[1] % 24)} aria-label="To" onChange={e => to(e.target.value)} /></div>}
      <small>{u ? 'Used when you tick it and Hours is empty.' : 'Off: a day is filed once you fill in Hours.'}</small>
    </div>
  );
}

// ---------- the plan: a weekday at a time ----------
export function PlanDocs({ d, f }: { d: Saved; f: Folder }) {
  const [wd, setWd] = useState(() => weekdayOf(clock().T)), [adding, setAdding] = useState(false);
  const plan = planOf(d, f.id), parts = planOn(d, f, wd), L = lookOf(f), rest = !!f.rest?.includes(wd);
  const setRest = () => {
    update(dr => { const x = dr.archive.folders.find(y => y.id === f.id); if (!x) return; const next = rest ? x.rest!.filter(w => w !== wd) : [...(x.rest || []), wd]; if (next.length) x.rest = next; else delete x.rest; setPlan(dr, f.id, planOf(dr as Saved, f.id)); });
    setAdding(false); toast(rest ? `${DAY_LONG[wd]} is back in the plan` : `${DAY_LONG[wd]} is a rest day`);
  };
  const save = (q: PlanPart | null, id: string, up?: boolean) => {
    update(dr => setPlan(dr, f.id, change(planOf(dr as Saved, f.id), q, id, up, wd)));
    if (!up) toast(q ? (q.days ? `Saved for ${daysText(q.days)}` : 'Saved for every day') : 'Taken off the plan');
  };
  return (
    <div className="bento rv rv-file rv-day">
      <Head id={`${f.id}@plan`} f={f} title={`${f.name} plan`} sub="Your usual week." extra={<Usual f={f} />} />
      <Tile area="time" g={L.g} cls="tall rv-time wk" i={0}>
        <Copy b={DAY_LONG[wd]} s={parts.length ? `${nameOf(parts) ? nameOf(parts) + ', ' : ''}${inHM(minutes(parts) / 60)}.` : rest ? 'Rest day.' : 'Nothing planned.'} />
        <div className="rv-wds" role="radiogroup" aria-label="Weekday">{WEEK.map(w => <button key={w} role="radio" aria-checked={w === wd} aria-label={DAY_LONG[w]} className={(w === wd ? 'on' : '') + (!f.rest?.includes(w) && plan.some(p => p.days?.includes(w)) ? ' own' : '')} onClick={() => { setWd(w); setAdding(false); }}>{DAY_NAMES[w].slice(0, 2)}</button>)}</div>
        <Split parts={parts} />
        <div className="rv-intro-acts">{!rest && <button className="label" onClick={() => setAdding(true)}>+ Add a part</button>}{plan.length > 0 && <button className="label ghost" onClick={setRest}>{rest ? 'Train this day' : 'Rest day'}</button>}</div>
      </Tile>
      {parts.length || adding ? <Parts key={wd} parts={parts} wd={wd} save={save} adding={adding} setAdding={setAdding} /> : (
        <motion.div className="rv-parts none" style={{ gridArea: 'parts' }} {...rvIn(200)}>
          <section className="pt g-white">{rest
            ? <h3><b>Rest day.</b> <span>{DAY_LONG[wd]}s have nothing planned.</span></h3>
            : <><h3><b>{plan.length ? 'Nothing planned.' : 'No plan yet.'}</b> <span>Add what you do every day once, then what changes on each weekday.</span></h3><button className="label" onClick={() => setAdding(true)}>+ Add a part</button></>}</section>
        </motion.div>
      )}
    </div>
  );
}
