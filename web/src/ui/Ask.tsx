// Tessera · Ask: a chat with your own data, on its own screen. It opens from the Home badge as one text box on a wall of
// small tiles that colour under the cursor (ui/mosaic.ts). Once you've asked something the chat moves left and the pets
// play beside it (ui/park.ts). lib/ask.ts works the answers out here, from what's saved; nothing is sent anywhere. The
// chat stays until Tessera closes, and isn't saved; typing "clear" empties it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { ask, type Answer, type Extra } from '../lib/ask';
import { data } from '../store/data';
import { clock } from '../store/clock';
import { reducedMotion } from '../store/ui';
import { data as walls } from '../pages/wall/store';
import { Mosaic } from './mosaic';
import { Park, readyPark } from './park';
import { Check, Up, XIcon } from './icons';

interface Turn { q: string; a: Answer }
const useChat = create<{ turns: Turn[] }>(() => ({ turns: [] }));

/** the notes on the Ideas board and what hangs on the walls, which are saved apart from the rest */
function extras(): Extra {
  let ideas: string[] = [];
  try { ideas = Object.values((JSON.parse(localStorage.getItem('tessera.wb.b.ideas') || 'null')?.objs || {}) as Record<string, { type: string; text?: string }>).filter(o => o.type === 'note').map(o => (o.text || '').trim()); } catch { /* nothing saved yet */ }
  // counted the way Home does: a place's own wall belongs to the wall it hangs on
  const all = walls().walls, on = (id: string): number => all.filter(w => w.id === id || w.parent === id).reduce((n, w) => n + (w.id === id ? w.items.filter(i => i.kind !== 'prop' && i.kind !== 'place').length : on(w.id)), 0);
  return { ideas, walls: all.filter(w => !w.parent).map(w => [w.name, on(w.id)]) };
}

function Said({ a, last, send }: { a: Answer; last: boolean; send: (q: string) => void }) {
  return (
    <div className="ask-a">
        <p><b>{a.b}</b>{a.s && <> <span>{a.s}</span></>}</p>
        {!!a.rows?.length && <ul className="ask-rows">
          {a.rows.map((r, i) => (
            <li key={i} className={r.st} style={{ ['--c' as string]: r.c || '#C9C9CE', ['--i' as string]: Math.min(i, 8) }}>
              {r.st ? <span className="chk"><Check /></span> : r.c && r.w == null && <i className="dot" />}
              <span className="t">{r.t}</span>{r.v && <em>{r.v}</em>}
              {r.w != null && <span className="bar"><i style={{ width: `${Math.max(0, r.w) * 100}%` }} /></span>}
            </li>
          ))}
        </ul>}
        {(a.go || (last && a.next)) && <div className="ask-more">
          {a.go && <a className="plink" href={a.go[1]} onClick={closeAsk}>{a.go[0]}</a>}
          {last && a.next?.map(q => <button key={q} type="button" className="ask-q" onClick={() => send(q)}>{q}</button>)}
        </div>}
    </div>
  );
}

/** the button it opened from, and its middle: the wall spreads out from there and closes back to it */
interface From { x: number; y: number; el: HTMLElement }

/** the screen: the wall of tiles, the chat on it, and the park beside it */
function AskScreen({ x, y, el }: From) {
  const turns = useChat(s => s.turns), [text, setText] = useState(''), [shut, setShut] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), wall = useRef<Mosaic | null>(null), grass = useRef<HTMLCanvasElement>(null), park = useRef<Park | null>(null), screen = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const talking = turns.length > 0;

  useLayoutEffect(() => {
    const w = wall.current = new Mosaic(canvas.current!, reducedMotion());
    w.open(x, y); readyPark().catch(() => { /* the chat works without it */ });
    const fit = () => { w.size(); w.fill(); park.current?.size(); };
    addEventListener('resize', fit);
    return () => { removeEventListener('resize', fit); w.destroy(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the park is there for as long as there's a chat, whatever was asked
  useEffect(() => {
    if (!talking) return;
    const p = park.current = new Park(grass.current!, reducedMotion());
    return () => { p.destroy(); park.current = null; };
  }, [talking]);
  // the newest question sits at the top of the view, so a long answer reads from its start
  const shown = useRef(turns.length);
  useLayoutEffect(() => {
    const el = box.current, q = el?.querySelector<HTMLElement>('.ask-t:last-child'); if (el && q) el.scrollTop = q.offsetTop - 16;
    if (shown.current !== turns.length) { shown.current = turns.length; park.current?.cheer(); }
  }, [turns]);

  const close = () => { if (shut) return; setShut(true); wall.current?.close(x, y, () => useAsk.setState({ from: null })); };
  // what's behind stops taking keys and clicks while this is open; Esc closes it
  useEffect(() => {
    const root = document.getElementById('root')!;
    root.inert = true; input.current?.focus();
    return () => { root.inert = false; el.focus({ preventScroll: true }); };
  }, [el]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc);
  });
  const send = (raw: string) => {
    const q = raw.trim(); if (!q || shut) return;
    setText(''); input.current?.focus();
    if (/^clear( (the |this |my )?chat)?$/i.test(q)) { useChat.setState({ turns: [] }); return; }
    const { T, nowH } = clock(), prev = turns[turns.length - 1]?.a.ctx;
    useChat.setState({ turns: [...turns, { q, a: ask(data(), { T, nowH }, q, extras(), prev) }] });
  };
  // the cursor belongs to whatever it's over: the chat, the park or the wall
  const over = (e: React.PointerEvent) => {
    const on = (e.target as Node) !== canvas.current ? 'chat' : park.current?.point(e.clientX, e.clientY);
    if (on) wall.current?.leave(); else wall.current?.move(e.clientX, e.clientY);
    if (on === 'chat') park.current?.away();
    screen.current!.style.cursor = on === 'pet' ? 'pointer' : '';
  };
  const out = () => { wall.current?.leave(); park.current?.away(); };
  return (
    <div className={'ask' + (talking ? ' talking' : '') + (shut ? ' shut' : '')} ref={screen} role="dialog" aria-modal="true" aria-label="Ask Tessera" data-float="" onPointerMove={over} onPointerLeave={out}>
      <canvas ref={canvas} aria-hidden="true" onPointerDown={e => { if (!park.current?.tap(e.clientX, e.clientY)) wall.current?.ring(e.clientX, e.clientY); }} />
      {talking && <canvas className="ask-park" ref={grass} aria-hidden="true" />}
      <button type="button" className="ask-x" onClick={close} aria-label="Close"><XIcon /></button>
      <div className="ask-panel" ref={panel} key={talking ? 'chat' : 'start'}>
        {talking ? <div className="ask-log" ref={box} role="log" aria-label="Your questions and the answers">
          {turns.map((t, i) => <div className="ask-t" key={i}><p className="ask-me">{t.q}</p><Said a={t.a} last={i === turns.length - 1} send={send} /></div>)}
        </div> : <h1>What do you want to know?</h1>}
        <form className="ask-in" onSubmit={e => { e.preventDefault(); send(text); }}>
          <input ref={input} value={text} onChange={e => setText(e.target.value)} placeholder="Ask Tessera" aria-label="Your question" maxLength={200} autoComplete="off" autoFocus />
          <button type="submit" disabled={!text.trim()} aria-label="Ask"><Up /></button>
        </form>
      </div>
    </div>
  );
}

const useAsk = create<{ from: From | null }>(() => ({ from: null }));
/** opens the screen; its tiles spread out from what you clicked */
export const openAsk = (el: HTMLElement) => { const r = el.getBoundingClientRect(); useAsk.setState({ from: { x: r.left + r.width / 2, y: r.top + r.height / 2, el } }); };
export const closeAsk = () => useAsk.setState({ from: null });
export function AskHost() { const from = useAsk(s => s.from); return from && createPortal(<AskScreen {...from} />, document.body); }
