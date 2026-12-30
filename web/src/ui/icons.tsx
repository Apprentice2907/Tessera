// Tessera · the few line icons the app uses (drawn, not emoji).
/** Tessera's mark: a T made of three tiles, as in the app's icon */
export const Mark = ({ className }: { className?: string }) => (
  <svg className={'mark' + (className ? ' ' + className : '')} viewBox="0 0 300 300" fill="currentColor" aria-hidden="true">
    <path d="M13 0H86.023A13 13 0 0 1 98.877 14.943A100 100 0 0 1 14.943 98.877A13 13 0 0 1 0 86.023V13A13 13 0 0 1 13 0Z" />
    <path d="M113.977 0H287A13 13 0 0 1 300 13V87A13 13 0 0 1 287 100H200A100 100 0 0 1 101.123 14.943A13 13 0 0 1 113.977 0Z" />
    <path d="M100 200A100 100 0 0 1 185.057 101.123A13 13 0 0 1 200 113.977V287A13 13 0 0 1 187 300H113A13 13 0 0 1 100 287Z" />
  </svg>
);
export const Check = () => <svg viewBox="0 0 14 14"><path d="M2.5 7.5 L5.8 10.5 L11.5 3.8" /></svg>;
export const Tick = () => <svg viewBox="0 0 12 12"><path d="M2.5 6.3 L5 8.6 L9.5 3.6" /></svg>;
export const XIcon = () => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></svg>;
export const Star = () => <svg viewBox="0 0 16 16"><path d="M8 1.7l1.93 3.92 4.32.63-3.13 3.05.74 4.3L8 11.57l-3.86 2.03.74-4.3L1.75 6.25l4.32-.63z" /></svg>;
const line = (d: string) => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
export const Left = () => line('M10 3.5 5.5 8l4.5 4.5');
export const Right = () => line('M6 3.5 10.5 8 6 12.5');
export const Up = () => line('M8 13V3.5M3.8 7.5 8 3.3l4.2 4.2');
export const Plus = () => line('M8 3v10M3 8h10');
export const Del = () => <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M3 3l6 6M9 3 3 9" /></svg>;
export const Arrow = () => <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8.5 3 4.5 7l4 4" /></svg>;
export const Pencil = () => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 2.5l2.5 2.5L6 12.5 3 13l.5-3z" /></svg>;
export const Bin = () => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" /></svg>;
export const LinkIcon = () => <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6.9 9.1a2.6 2.6 0 0 0 3.7 0l2.1-2.1a2.6 2.6 0 0 0-3.7-3.7l-.8.8" /><path d="M9.1 6.9a2.6 2.6 0 0 0-3.7 0L3.3 9a2.6 2.6 0 0 0 3.7 3.7l.8-.8" /></svg>;
