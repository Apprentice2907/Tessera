// Tessera · Review: a folder of notes and links. It counts no hours and keeps no files: opened, it's one page, with what
// you're working on, the links you want to keep and a note to write in.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { update } from '../../store/data';
import { clock } from '../../store/clock';
import { toast } from '../../store/ui';
import { pageOf } from '../../lib/data';
import { keyOf } from '../../lib/dates';
import { cleanUrl, readLink, siteOf } from '../../lib/links';
import type { Folder, FolderPage, KeptLink, Work } from '../../lib/types';
import { TaskLink } from '../../ui/TaskLink';
import { LinkIcon, Pencil, Tick } from '../../ui/icons';
import { AddLine, Copy, Editable, SureDelete, Tile, niceDate } from './shared';

const newId = () => 'n' + Date.now().toString(36);
const opens = (url?: string) => (url && cleanUrl(url)) || undefined; // a link from a backup is checked again before it's shown

/** a row's name and link as two fields: Enter or Save keeps them, Escape doesn't */
function RowForm({ name, url, need, save, close }: { name: string; url: string; need?: boolean; save: (name: string, url?: string) => void; close: () => void }) {
  const n = useRef<HTMLInputElement>(null), u = useRef<HTMLInputElement>(null);
  useEffect(() => { n.current?.focus(); n.current?.select(); }, []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = n.current!.value.trim(), raw = u.current!.value.trim(), link = raw ? cleanUrl(raw) : null;
    if (!v) return n.current!.focus();
    if ((raw && !link) || (need && !raw)) { u.current!.focus(); return toast('That doesn’t look like a link'); }
    save(v, link || undefined); close();
  };
  return (
    <form className="nt-form" onSubmit={submit} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}>
      <input ref={n} defaultValue={name} maxLength={80} aria-label="Name" autoComplete="off" />
      <input ref={u} defaultValue={url} placeholder="Its link, if it has one" aria-label="Link" autoComplete="off" spellCheck={false} />
      <div><button type="button" className="hd-btn" onClick={close}>Cancel</button><button className="hd-btn dark">Save</button></div>
    </form>
  );
}
const ROW = { layout: 'position', initial: { opacity: 0, y: -6 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 } } as const;

export function NotesPage({ f }: { f: Folder }) {
  const page = pageOf(f), [editing, setEditing] = useState<string | null>(null), close = () => setEditing(null);
  const edit = (fn: (p: FolderPage) => void) => update(dr => { const x = dr.archive.folders.find(y => y.id === f.id); if (x) fn(x.page ||= { now: [], links: [], note: '' }); });
  const work = (id: string, fn: (w: Work) => void) => edit(p => { const w = p.now.find(x => x.id === id); if (w) fn(w); });
  const link = (id: string, fn: (l: KeptLink) => void) => edit(p => { const l = p.links.find(x => x.id === id); if (l) fn(l); });
  const open = page.now.filter(w => !w.done), rows = [...open, ...page.now.filter(w => w.done)];
  const addWork = (v: string) => { const { name, url } = readLink(v); edit(p => { p.now.unshift({ id: newId(), name, note: '', ...(url ? { url } : {}) }); }); };
  const addLink = (v: string) => {
    const { name, url } = readLink(v, true);
    if (!url) { toast('Paste a link, like github.com/you/project'); return false; }
    if (page.links.some(l => l.url === url)) { toast('You already keep that link'); return; }
    edit(p => { p.links.unshift({ id: newId(), name, url, added: keyOf(clock().T) }); });
  };
  return <>
    <Tile area="now" g="g-white" cls="lead nt-now" i={0}>
      <Copy b="Working on" s={open.length ? 'Tick one when you’re done with it.' : 'The projects you’re on right now.'} />
      <div className="nt-list">
        <AnimatePresence initial={false}>
          {rows.map(w => (
            <motion.div key={w.id} className={'nt-work' + (w.done ? ' over' : '')} {...ROW}>
              {editing === w.id ? <RowForm name={w.name} url={w.url || ''} close={close} save={(name, url) => work(w.id, x => { x.name = name; if (url) x.url = url; else delete x.url; })} /> : <>
                <button className={'nt-tick' + (w.done ? ' on' : '')} role="checkbox" aria-checked={!!w.done} aria-label={`Done with ${w.name}`} title={w.done ? 'Click to pick it up again' : 'Click when you’re done with it'}
                  onClick={() => work(w.id, x => { if (x.done) delete x.done; else x.done = keyOf(clock().T); })}>{w.done && <Tick />}</button>
                <div className="nt-txt"><b>{w.name}</b>{w.done ? <p>Done {niceDate(w.done)}{w.note && `. ${w.note}`}</p> : <Editable value={w.note} ph="Where are you on it? Click to write." save={v => work(w.id, x => { x.note = v; })} />}</div>
                <span className="nt-acts"><button className="hd-ico" title="Change" aria-label={`Change ${w.name}`} onClick={() => setEditing(w.id)}><Pencil /></button><SureDelete label={w.name} go={() => edit(p => { p.now = p.now.filter(x => x.id !== w.id); })} /></span>
                <TaskLink url={opens(w.url)} title={w.name} />
              </>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <AddLine ph="+ Add a project, with its link if it has one" label="Add a project you’re working on" add={addWork} />
    </Tile>
    <Tile area="links" g="g-night" cls="tall nt-links" i={1}>
      <Copy b="Links" s={page.links.length ? `${page.links.length} kept.` : 'Pages you want to find again.'} />
      <div className="nt-list">
        <AnimatePresence initial={false}>
          {page.links.map(l => (
            <motion.div key={l.id} className="nt-link" {...ROW}>
              {editing === l.id ? <RowForm need name={l.name} url={l.url} close={close} save={(name, url) => link(l.id, x => { x.name = name; x.url = url!; })} /> : <>
                <a href={opens(l.url)} target="_blank" rel="noopener noreferrer" draggable={false} title={l.url}><i><LinkIcon /></i><span><b>{l.name}</b><small>{siteOf(l.url)}</small></span></a>
                <span className="nt-acts"><button className="hd-ico" title="Change" aria-label={`Change ${l.name}`} onClick={() => setEditing(l.id)}><Pencil /></button><SureDelete label={l.name} go={() => edit(p => { p.links = p.links.filter(x => x.id !== l.id); })} /></span>
              </>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <AddLine ph="+ Paste a link" label="Add a link" add={addLink} />
    </Tile>
    <Tile area="note" g="g-yellow" cls="wide rv-note nt-note" i={2}>
      <Copy b="Notes" s="" />
      <Editable value={page.note} ph="Anything you want to remember. Click to write." cls="q" save={v => edit(p => { p.note = v; })} />
    </Tile>
  </>;
}
