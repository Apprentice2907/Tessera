// Tessera · Ask: a chat with your own data, on its own screen. It opens from the Home badge as one text box on a wall of
// small tiles that colour under the cursor (ui/mosaic.ts). Once you've asked something the chat is a card in the middle of
// the wall. lib/ask.ts works the answers out here, from what's saved, and lib/change.ts reads what you want changed: that
// comes back as a card, and nothing is saved until you press Apply. Nothing is sent anywhere. The chat stays until
// Tessera closes, and isn't saved; a new chat keeps the one before it, so you can go back.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { ask, type Answer, type Extra } from '../lib/ask';
import { cardFor, offer, readChange } from '../lib/change';
import { apply, undo, type Undo } from '../store/change';
import { data } from '../store/data';
import { clock } from '../store/clock';
import { reducedMotion } from '../store/ui';
import { data as walls } from '../pages/wall/store';
import { Mosaic } from './mosaic';
import { Check, Plus, Up, XIcon } from './icons';

/** a card of changes waits, then says what became of it; off are the lines you took out */
interface Turn { q: string; a: Answer; is?: 'busy' | 'done' | 'no' | 'undone' | 'moved' | 'failed'; off?: number[]; undo?: Undo }
const useChat = create<{ turns: Turn[]; old: Turn[] }>(() => ({ turns: [], old: [] }));
/** starts afresh; the chat so far can be opened again until the next one */
const newChat = () => useChat.setState(s => (s.turns.length && !s.turns.some(t => t.is === 'busy') ? { turns: [], old: s.turns } : s));
const setTurn = (i: number, t: Partial<Turn>) => useChat.setState(s => ({ turns: s.turns.map((x, k) => (k === i ? { ...x, ...t } : x)) }));
async function applyTurn(i: number) {
  const t = useChat.getState().turns[i]; if (!t?.a.changes || t.is) return;
  const list = t.a.changes.filter((_, k) => !t.off?.includes(k)); if (!list.length) return setTurn(i, { is: 'no' });
  setTurn(i, { is: 'busy' });
  try { setTurn(i, { is: 'done', undo: await apply(list) }); } catch { setTurn(i, { is: 'failed' }); }
}
const undoTurn = (i: number) => { const u = useChat.getState().turns[i]?.undo; if (u) setTurn(i, { is: undo(u) ? 'undone' : 'moved', undo: undefined }); };
const FATE = { busy: 'Saving…', done: 'Done.', no: 'Cancelled. Nothing changed.', undone: 'Undone. It’s all as it was.', moved: 'That has changed since, so I left it. There’s a backup in Review.', failed: 'I couldn’t make a backup, so I changed nothing.' };

/** the notes on the Ideas board and what hangs on the walls, which are saved apart from the rest */
function extras(): Extra {
  let ideas: string[] = [];
  try { ideas = Object.values((JSON.parse(localStorage.getItem('tessera.wb.b.ideas') || 'null')?.objs || {}) as Record<string, { type: string; text?: string }>).filter(o => o.type === 'note').map(o => (o.text || '').trim()); } catch { /* nothing saved yet */ }
  // counted the way Home does: a place's own wall belongs to the wall it hangs on
  const all = walls().walls, on = (id: string): number => all.filter(w => w.id === id || w.parent === id).reduce((n, w) => n + (w.id === id ? w.items.filter(i => i.kind !== 'prop' && i.kind !== 'place').length : on(w.id)), 0);
  return { ideas, walls: all.filter(w => !w.parent).map(w => [w.name, on(w.id)]) };
}

function Said({ t, i: n, last, send }: { t: Turn; i: number; last: boolean; send: (q: string) => void }) {
  const { a, is, off = [] } = t, open = !!a.changes && !is && last;
  return (
    <div className="ask-a">
        <p><b>{a.b}</b>{a.s && <> <span>{a.s}</span></>}</p>
        {!!a.rows?.length && <ul className="ask-rows">
          {a.rows.map((r, i) => (
            <li key={i} className={[r.st, off.includes(i) && 'off'].filter(Boolean).join(' ')} style={{ ['--c' as string]: r.c || '#C9C9CE', ['--i' as string]: Math.min(i, 8) }}>
              {r.st ? <span className="chk"><Check /></span> : r.c && r.w == null && <i className="dot" />}
              <span className="t">{r.t}</span>{r.v && <em>{r.v}</em>}
              {open && a.rows!.length > 1 && <button type="button" className="ask-off" aria-pressed={!off.includes(i)} aria-label={off.includes(i) ? `Put ${r.t} back` : `Leave out ${r.t}`} onClick={() => setTurn(n, { off: off.includes(i) ? off.filter(x => x !== i) : [...off, i] })}>{off.includes(i) ? <Plus /> : <XIcon />}</button>}
              {r.sub && <small>{r.sub}</small>}
              {r.w != null && <span className="bar"><i style={{ width: `${Math.max(0, r.w) * 100}%` }} /></span>}
            </li>
          ))}
        </ul>}
        {open && <div className="ask-more">
          <button type="button" className="ask-go" disabled={off.length === a.rows!.length} onClick={() => applyTurn(n)}>{off.length ? `Apply ${a.rows!.length - off.length}` : 'Apply'}</button>
          <button type="button" className="ask-q" onClick={() => setTurn(n, { is: 'no' })}>Cancel</button>
        </div>}
        {a.changes && !open && <div className="ask-more" role="status"><span className={'ask-fate ' + (is || '')}>{is === 'done' && <Check />}{is ? FATE[is] : 'Not applied.'}</span>{is === 'done' && t.undo && <button type="button" className="ask-q" onClick={() => undoTurn(n)}>Undo</button>}</div>}
        {(a.go || (last && a.next)) && <div className="ask-more">
          {a.go && <a className="plink" href={a.go[1]} onClick={closeAsk}>{a.go[0]}</a>}
          {last && a.next?.map(q => <button key={q} type="button" className="ask-q" onClick={() => send(q)}>{q}</button>)}
        </div>}
    </div>
  );
}

/** the button it opened from, and its middle: the wall spreads out from there and closes back to it */
interface From { x: number; y: number; el: HTMLElement }

/** the screen: the wall of tiles, the chat on it */
function AskScreen({ x, y, el }: From) {
  const turns = useChat(s => s.turns), old = useChat(s => s.old), [text, setText] = useState(''), [shut, setShut] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), wall = useRef<Mosaic | null>(null), box = useRef<HTMLDivElement>(null), input = useRef<HTMLTextAreaElement>(null);
  const talking = turns.length > 0;

  useLayoutEffect(() => {
    const w = wall.current = new Mosaic(canvas.current!, reducedMotion());
    w.open(x, y);
    const fit = () => { w.size(); w.fill(); };
    addEventListener('resize', fit);
    return () => { removeEventListener('resize', fit); w.destroy(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = () => { newChat(); setText(''); };
  // the box grows with what's in it, up to a few lines
  useLayoutEffect(() => { const el = input.current; if (el) { el.style.height = '0'; el.style.height = Math.min(el.scrollHeight, 168) + 'px'; } }, [text, talking]);
  // the newest question sits at the top of the view, so a long answer reads from its start
  useLayoutEffect(() => {
    const el = box.current, q = el?.querySelector<HTMLElement>('.ask-t:last-child'); if (el && q) el.scrollTop = q.offsetTop - 16;
  }, [turns.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => { if (shut) return; setShut(true); wall.current?.close(x, y, () => useAsk.setState({ from: null })); };
  // what's behind stops taking keys and clicks while this is open; Esc closes it
  useEffect(() => {
    const root = document.getElementById('root')!;
    root.inert = true;
    return () => { root.inert = false; el.focus({ preventScroll: true }); };
  }, [el]);
  useEffect(() => { input.current?.focus(); }, [talking]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc);
  });
  const send = (raw: string) => {
    const q = raw.trim(); if (!q || shut) return;
    setText(''); input.current?.focus();
    if (/^(clear( (the |this |my )?chat)?|(start )?(a )?new chat)$/i.test(q)) { fresh(); return; }
    // a word for the card that's waiting, or the one just done
    const at = turns.length - 1, now = turns[at];
    if (now?.a.changes && !now.is && /^(yes|y|ok(ay)?|sure|apply|do it|go ahead|yes please)[.!]?$/i.test(q)) { applyTurn(at); return; }
    if (now?.a.changes && !now.is && /^(no|n|cancel|stop|never ?mind|don['’]?t)[.!]?$/i.test(q)) { setTurn(at, { is: 'no' }); return; }
    if (now?.undo && /^undo( (it|that))?[.!]?$/i.test(q)) { undoTurn(at); return; }
    const { T, nowH } = clock(), prev = now?.a.ctx, sure = readChange(data(), { T, nowH }, q), said = sure ? null : ask(data(), { T, nowH }, q, extras(), prev), change = sure || (said!.miss ? readChange(data(), { T, nowH }, q, true) : null);
    useChat.setState({ turns: [...turns, { q, a: change ? cardFor(data(), change, T) : offer(q, said!) }] });
  };
  // the cursor colours the wall, all but where the chat is
  const over = (e: React.PointerEvent) => {
    if (e.target !== canvas.current) wall.current?.leave(); else wall.current?.move(e.clientX, e.clientY);
  };
  return (
    <div className={'ask' + (talking ? ' talking' : '') + (shut ? ' shut' : '')} role="dialog" aria-modal="true" aria-label="Ask Tessera" data-float="" onPointerMove={over} onPointerLeave={() => wall.current?.leave()}>
      <canvas ref={canvas} aria-hidden="true" onPointerDown={e => wall.current?.ring(e.clientX, e.clientY)} />
      {!talking && <button type="button" className="ask-x" onClick={close} aria-label="Close"><XIcon /></button>}
      <div className="ask-panel" key={talking ? 'chat' : 'start'}>
        {talking && <div className="ask-top">
          <button type="button" className="ask-new" onClick={fresh}><Plus />New chat</button>
          <button type="button" onClick={close} title="Close" aria-label="Close the chat"><XIcon /></button>
        </div>}
        {talking ? <div className="ask-log" ref={box} role="log" aria-label="Your questions and the answers">
          {turns.map((t, i) => <div className="ask-t" key={i}><p className="ask-me">{t.q}</p><Said t={t} i={i} last={i === turns.length - 1} send={send} /></div>)}
        </div> : <h1>What do you want to know?</h1>}
        <form className="ask-in" onSubmit={e => { e.preventDefault(); send(text); }}>
          <textarea ref={input} rows={1} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} placeholder="Ask or change anything" aria-label="Your question, or what to change" maxLength={8000} autoComplete="off" autoFocus />
          <button type="submit" disabled={!text.trim()} aria-label="Ask"><Up /></button>
        </form>
        {!talking && old.length > 0 && <button type="button" className="ask-back" onClick={() => useChat.setState({ turns: old, old: [] })}>Back to the last chat</button>}
      </div>
    </div>
  );
}

const useAsk = create<{ from: From | null }>(() => ({ from: null }));
/** opens the screen; its tiles spread out from what you clicked */
export const openAsk = (el: HTMLElement) => { const r = el.getBoundingClientRect(); useAsk.setState({ from: { x: r.left + r.width / 2, y: r.top + r.height / 2, el } }); };
export const closeAsk = () => useAsk.setState({ from: null });
export function AskHost() { const from = useAsk(s => s.from); return from && createPortal(<AskScreen {...from} />, document.body); }
