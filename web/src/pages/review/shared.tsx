// Tessera · Review: the pieces its pages share: a file's header, its tiles, the way back, and how things move.
import { useEffect, useState, type ReactNode } from 'react';
import { motion, type TargetAndTransition } from 'motion/react';
import { clock } from '../../store/clock';
import { lookOf } from '../../lib/data';
import { dayIdx, fromKey, shortDate } from '../../lib/dates';
import type { Folder } from '../../lib/types';
import { EASE } from '../../ui/motion';
import { Arrow, Bin } from '../../ui/icons';

export const mark = (s: string) => (/[.!?…]$/.test(s) ? s : s + '.');
// during a morph the box stretches; what's written in it only moves (layout="position"), so words never squash
export const MORPH = { layout: { duration: 0.5, ease: EASE } };
export const BOX = { layout: true, transition: MORPH } as const;
export const POS = { layout: 'position', transition: MORPH } as const;
export const Copy = ({ b, s }: { b: string; s?: ReactNode }) => <motion.div className="copy" {...POS}><b>{mark(b)}</b> <span>{s}</span></motion.div>;
export const href = (id: string) => (id === 'root' ? '#/review' : '#/review/' + id);
export const Back = ({ id, label }: { id: string; label: string }) => <motion.a className="rv-back" href={href(id)} {...POS}><Arrow />{label}</motion.a>;
export const vt = (id: string) => 'rv-' + id;

// how things arrive: tiles rise in order, files slide out of the folder they came from, a new file drops in at the front
export type Anim = { initial: TargetAndTransition; animate: TargetAndTransition };
export const rvIn = (ms: number): Anim => ({ initial: { opacity: 0, y: 16, scale: 0.985 }, animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.55, ease: EASE, delay: ms / 1000 } } });

export const niceDate = (s: string) => { const D = dayIdx(fromKey(s)), T = clock().T; return D === T ? 'today' : D === T - 1 ? 'yesterday' : shortDate(D); };
export const tabOf = (f: Folder) => f.name.replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase().padEnd(3, 'X') + '-' + f.created.slice(2, 4);

/** a delete button that asks once more (a second click within three seconds) */
export function SureDelete({ label, go }: { label: string; go: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3000); return () => clearTimeout(t); }, [sure]);
  return <button className={'hd-ico' + (sure ? ' sure' : '')} title={sure ? 'Click again to delete' : 'Delete'} aria-label={`Delete ${label}`} onClick={() => (sure ? go() : setSure(true))}>{sure ? 'Delete?' : <Bin />}</button>;
}

export function Head({ id, f, title, sub, tools, status, editing, back, extra }: { id: string; f: Folder; title: string; sub: string; tools?: ReactNode; status?: ReactNode; editing?: ReactNode; back?: { id: string; label: string }; extra?: ReactNode }) {
  return (
    <motion.section className="tile fl head" style={{ gridArea: 'head' }} layoutId={vt(id)} transition={MORPH}>
      <motion.span className={'fl-tab ' + lookOf(f).g} {...POS}>{tabOf(f)}</motion.span>
      <motion.div className="fl-body g-white" {...BOX}><Back id={back?.id || f.id} label={back?.label || f.name} /><motion.div className="hd-top" {...POS}>{tools}{status}</motion.div>{editing || <Copy b={title} s={sub} />}{extra}</motion.div>
    </motion.section>
  );
}
export const Tile = ({ area, g, cls, i, children }: { area: string; g: string; cls: string; i: number; children: ReactNode }) =>
  <motion.section className={`tile ${g} ${cls}`} style={{ gridArea: area }} {...rvIn(140 + i * 55)}>{children}</motion.section>;
