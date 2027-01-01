// Tessera · the shape of what is saved. Every name and field here matches the classic app's saved state
// (the "tessera.state" key), so old data and backups load as they are.

/** the four task categories: Work, Health, Art, Life */
export type CalId = 'code' | 'fit' | 'cre' | 'life';
export type Status = 'todo' | 'prog' | 'done';

/** an Hours category: solid is the block colour, fg the text on it */
export interface Cat { id: string; name: string; solid: string; fg: string; custom?: boolean }

/** a timed event. `rep` ("Weekly · Mon, Wed") repeats it every week on its weekday; `skip` holds deleted single days.
 *  Events, routines and one-offs can carry `url`: a link the task opens (a meeting, a page), shown beside its star. */
export interface CalEvent { id: string; cal: CalId; day: number; s: number; e: number; title: string; short?: string; rep?: string; skip?: number[]; ct?: ContestRef; url?: string }
/** a contest the app put in the calendar by itself: where it's from, its page, and when the site said it runs (ms) */
export interface ContestRef { plat: string; url: string; start: number; end: number }
/** repeats with no time, so it shows as a dot. months: 'YYYY-MM' → getDay() numbers; a month without one carries the last over */
export interface Routine { id: string; cal: CalId; title: string; months: Record<string, number[]>; skip?: number[]; url?: string }
/** a one-off task, from Today, the widget or the Calendar */
export interface OneOff { id: string; day: number; cal: CalId; title: string; s?: number; time?: string; url?: string }

/** hours filled in from a finished task ('YYYY-MM-DD|hour' → this); a stamp from Review is { id: 'stamp', cat, prev };
 *  guess: the folder's usual time, used as the day had no hours of its own */
export interface AutoHour { id: string; cat: string; prev?: string | null; guess?: boolean }

/** one thing you're working on, on a folder's page. done: the day you ticked it */
export interface Work { id: string; name: string; note: string; url?: string; done?: string }
export interface KeptLink { id: string; name: string; url: string; added: string }
/** the one page of a notes folder */
export interface FolderPage { now: Work[]; links: KeptLink[]; note: string }
/** of: a projects folder whose files are books, or a notes folder: no files, no hours, one page. cat stays on a monthly folder turned into notes, so it can turn back. rest: the weekdays its plan leaves empty. usual: a planned monthly folder's usual hours [from, to], for a day you tick its task and fill in no hours */
export interface Folder { id: string; name: string; ground: string; kind: 'month' | 'projects'; cat?: string; created: string; usual?: [number, number]; rest?: number[]; of?: 'books' | 'notes'; page?: FolderPage }
export interface Project {
  id: string; folder: string; name: string; created: string; status: 'ACTIVE' | 'PAUSED' | 'DONE' | string;
  ended?: string; // the day it was completed
  tagline: string; about: string; note: string;
  plan: [number | boolean, string][];
  entries: [string, string][];
}
export interface MonthNote { note: string; also: [string, string][] }
/** one part of a planned day: its minutes, and what's in it as [what, how much]. days: the weekdays (getDay) it's for; without it, every day.
 *  extra: done through the day, outside the session: it's filed when the task of the same name is ticked, and takes no hours */
export interface PlanPart { id: string; name: string; min: number; steps: [string, string][]; note?: string; days?: number[]; extra?: boolean }
/** what a day was made of, copied from the plan when the day got its hours; mine: you changed it, so it stays as you left it */
export interface DayLog { parts: PlanPart[]; mine?: boolean }
export interface Archive {
  folders: Folder[]; projects: Record<string, Project>; months: Record<string, MonthNote>;
  plans: Record<string, PlanPart[]>; // folder id → its plan
  logs: Record<string, DayLog>;      // "folderId|YYYY-MM-DD" → that day
}

export type HourCells = (string | null)[];

/** the saved state, part by part, in the order it is written */
export interface Saved {
  status: Record<string, Status>;   // "day|taskId" → todo | prog | done
  notes: Record<string, string>;    // "day|taskId" → where you stopped
  stars: Record<string, boolean>;   // "day|taskId" → starred
  oneoffs: OneOff[];
  events: CalEvent[];
  routines: Routine[];
  cats: Cat[];
  hours: Record<string, HourCells>; // 'YYYY-MM-DD' → 24 category ids
  auto: Record<string, AutoHour>;
  archive: Archive;
  sort: [string, CalId][];          // what you taught the sorter: [title, category], newest last
}

/** a task on a day: a routine, a one-off or an event */
export interface Task { id: string; title: string; cal: CalId; kind: 'routine' | 'oneoff' | 'event'; s?: number; time?: string; day?: number; url?: string }
