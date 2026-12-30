// Tessera · tests for changes: what a typed sentence is read as, that questions stay questions, and that carrying a change
// out does what its page would. Everything here is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apply, undo } from '../store/change';
import { useClock } from '../store/clock';
import { data, emptyState, useData } from '../store/data';
import { cardFor, offer, readChange, type Change } from './change';
import { eventsOn, tasksForDay } from './data';
import { DAY_NAMES, dateOf, fmtTime, keyOf } from './dates';
import { nameOf, planOf, planOn } from './plan';
import type { Saved } from './types';

vi.mock('../store/persist', () => ({ backupBefore: async () => {} })); // no saving in tests

const T = 44, now = { T, nowH: 16.5 }; // Wed 30 Dec 2026, 4:30 PM
let d: Saved;
beforeEach(() => {
  useClock.setState({ T, today: dateOf(T), nowH: 16.5 });
  d = emptyState();
  const daily = (id: string, title: string, days = [0, 1, 2, 3, 4, 5, 6]) => d.routines.push({ id, cal: 'life', title, months: { '2026-11': days } });
  daily('guitar', 'Practise guitar'); daily('water', 'Water the plants', [1, 4]); daily('vocab', '12 French words'); daily('vocab2', '3 French songs');
  d.events.push({ id: 'dent', cal: 'life', day: T + 2, s: 9, e: 10, title: 'Dentist' }, { id: 'rev', cal: 'code', day: T, s: 20, e: 22, title: 'Design review' }, { id: 'choir', cal: 'cre', day: 3, s: 18, e: 19, title: 'Choir', rep: 'Weekly · Thu' });
  d.oneoffs.push({ id: 'milk', day: T, cal: 'life', title: 'Buy milk' });
  d.archive.folders.push({ id: 'f', name: 'Gym', ground: 'green', kind: 'month', cat: 'gym', created: '2026-12-01', rest: [0] }, { id: 'b', name: 'Books', ground: 'kraft', kind: 'projects', of: 'books', created: '2026-12-01' }, { id: 'pf', name: 'Projects', ground: 'night', kind: 'projects', created: '2026-12-01' });
  d.archive.plans.f = [{ id: 'w', name: 'Warm-up', min: 5, steps: [['Leg swings', '30 seconds']] }, { id: 'p', name: 'Push', min: 60, steps: [['Bench press', '3 × 12'], ['Dips', '3 × 10']], days: [1] }, { id: 'l', name: 'Legs', min: 45, steps: [['Squats', '4 × 8']], days: [3] }];
  d.archive.projects.q = { id: 'q', folder: 'b', name: 'Quiet Rivers', created: '2026-12-20', status: 'ACTIVE', tagline: '', about: '', note: '', plan: [], entries: [] };
  d.archive.projects.s = { id: 's', folder: 'pf', name: 'Shed', created: '2026-12-20', status: 'ACTIVE', tagline: '', about: '', note: '', plan: [], entries: [] };
});

// a change in short: "task Stretch | Mon Wed", "event Dentist | +1 4 PM-5 PM"
const wk = (days: number[]) => (days.length === 7 ? 'all' : [1, 2, 3, 4, 5, 6, 0].filter(x => days.includes(x)).map(x => DAY_NAMES[x]).join(' '));
const at = (D: number) => (D === T ? 'today' : D > T ? '+' + (D - T) : String(D - T));
const short = (c: Change): string => {
  switch (c.do) {
    case 'task': return `task ${c.title} | ${wk(c.days)}`;
    case 'once': return `once ${c.title} | ${at(c.day)}${c.s != null ? ' ' + fmtTime(c.s) : ''}`;
    case 'event': return `event ${c.title} | ${c.days ? wk(c.days) : at(c.day)} ${fmtTime(c.s)}-${fmtTime(c.e)}`;
    case 'stop': return `stop ${c.title}${c.only != null ? ' | ' + at(c.only) : ''}`;
    case 'tick': return `${c.on ? 'tick' : 'untick'} ${c.title} | ${at(c.day)}`;
    case 'name': return `name ${c.title} | ${c.to}`;
    case 'days': return `days ${c.title} | ${wk(c.days)}`;
    case 'move': return `move ${c.title} |${c.day != null ? ' ' + at(c.day) : ''}${c.s != null ? ' ' + fmtTime(c.s) : ''}${c.e != null ? '-' + fmtTime(c.e) : ''}`;
    case 'workout': return `workout ${c.name} | ${wk(c.days)}${c.min ? ` ${c.min}m` : ''}${c.extra ? ' extra' : ''}${c.steps ? ' | ' + c.steps.map(s => s.filter(Boolean).join(': ')).join(', ') : ''}`;
    case 'step': return `${c.on ? 'step' : 'unstep'} ${c.name} | ${c.step.filter(Boolean).join(': ')}`;
    case 'rest': return `rest | ${wk(c.days)}`;
    case 'usual': return `usual | ${c.s}-${c.e}`;
    case 'file': return `${c.book ? 'book' : 'project'} ${c.name}`;
    case 'close': return `close ${c.name}`;
    case 'log': return `log ${c.name} | ${c.text}`;
    case 'hours': return `hours ${c.cat} | ${c.spans.map(([D, a, b]) => `${at(D)} ${a}-${b}`).join(', ')}`;
    case 'cat': return `cat ${c.name}`;
  }
};
const read = (q: string) => { const g = readChange(d, now, q); return g && (g.changes.length ? g.changes.map(short) : g.answer!.b); };

describe('adding', () => {
  it.each<[string, string[]]>([
    ['add stretch every day', ['task Stretch | all']],
    ['add drink 3 litres of water daily', ['task Drink 3 litres of water | all']],
    ['please add a task to call the bank tomorrow', ['once Call the bank | +1']],
    ['add buy eggs', ['once Buy eggs | today']],
    ['add milk and eggs', ['once Milk and eggs | today']],
    ['can you add yoga on monday wednesday and friday?', ['task Yoga | Mon Wed Fri']],
    ['add yoga mon, wed & fri', ['task Yoga | Mon Wed Fri']],
    ['add revision from monday to saturday', ['task Revision | Mon Tue Wed Thu Fri Sat']],
    ['meditate every day except sunday', ['task Meditate | Mon Tue Wed Thu Fri Sat']],
    ['add standup on weekdays at 9:30 am', ['event Standup | Mon Tue Wed Thu Fri 9:30 AM-10:30 AM']],
    ['dentist tomorrow 4 to 5 pm', ['event Dentist | +1 4 PM-5 PM']],
    ['lunch with Asha on friday at 1', ['event Lunch with Asha | +2 1 PM-2 PM']],
    ['meeting tomorrow at 5 pm for 30 minutes', ['event Meeting | +1 5 PM-5:30 PM']],
    ['i have a flight on 5 january at 6:15 am', ['event Flight | +6 6:15 AM-7:15 AM']],
    ['schedule a call with the plumber next monday 11 to 1 pm', ['event Call with the plumber | +5 11 AM-1 PM']],
    ['remind me to post the letter on friday', ['once Post the letter | +2']],
    ['run every tuesday and thursday from 6 to 7 in the morning', ['event Run | Tue Thu 6 AM-7 AM']],
    ['i want to read 12 pages daily', ['task Read 12 pages | all']],
    ['add 5 pages a day daily', ['task Read 5 pages | all']],
    ['add sketching to my list on weekends', ['task Sketching | Sat Sun']],
    ['add guitar class every saturday 5-6pm', ['event Guitar class | Sat 5 PM-6 PM']],
    ['add water the plants on saturday and monday', ['days Water the plants | Mon Thu Sat']],
    ['add standup meet.google.com/abc tomorrow at 10am', ['event Standup | +1 10 AM-11 AM']],
    ['haircut sat 11am', ['event Haircut | +3 11 AM-12 PM']],
    ['from now on journaling every night', ['task Journaling at night | all']],
    ['dont forget the parcel tomorrow', ['once The parcel | +1']],
    ['wake up at 6 every day', ['event Wake up | all 6 AM-7 AM']],
    ['got a haircut appointment tmrw 4-5', ['event Haircut | +1 4 PM-5 PM']],
    ['buy a gift for Asha before friday', ['once Buy a gift for Asha | +2']],
    ['buy dairy free milk tomorrow at 6 pm', ['event Buy dairy free milk | +1 6 PM-7 PM']],
  ])('%s', (q, want) => { expect(JSON.stringify(read(q))).toBe(JSON.stringify(want)); });
  it('takes several at once, and shares the days between them', () => {
    expect(read('add task 1 sketch and 1 blog post daily, 10 sit ups, 5 letters to friends')).toEqual(['task 1 sketch | all', 'task 1 blog post | all', 'task 10 sit ups | all', 'task 5 letters to friends | all']);
    expect(read('call mom tomorrow and stretch every day')).toEqual(['once Call mom | +1', 'task Stretch | all']);
    expect(read('add call mom tomorrow and stretch every day')).toEqual(['once Call mom | +1', 'task Stretch | all']);
    expect(read('add stretch every day, call the bank tomorrow at 3 pm and buy eggs')).toEqual(['task Stretch | all', 'event Call the bank | +1 3 PM-4 PM', 'once Buy eggs | +1']);
    expect(read('add stretch daily and remove guitar')).toEqual(['task Stretch | all', 'stop Practise guitar']);
    expect(read('add buy eggs\nadd call mom tomorrow')).toEqual(['once Buy eggs | today', 'once Call mom | +1']);
  });
  it('reads misspelled days', () => {
    expect(read('add yoga evry thrusday')).toEqual(['task Yoga | Thu']);
    expect(read('add yoga dialy')).toEqual(['task Yoga | all']);
    expect(read('call the bank tommorow at 3 pm')).toEqual(['event Call the bank | +1 3 PM-4 PM']);
    expect(read('add yoga on modnay and sarurdayt')).toEqual(['task Yoga | Mon Sat']);
  });
  it('says what it can’t do', () => { expect(read('add yoga every other day')).toBe('I can repeat things on weekdays only.'); expect(read('tidy up every other weekend')).toBe('I can repeat things on weekdays only.'); expect(read('add')).toBe('Add what?'); });
});

describe('what’s there already', () => {
  it.each<[string, string[] | string]>([
    ['stop the guitar task', ['stop Practise guitar']], ['remove buy milk', ['stop Buy milk']], ['delete the dentist', ['stop Dentist']],
    ['remove french', 'Which one?'], ['add practise guitar every day', 'Practise guitar is there already, every day.'], ['delete all my tasks', 'I take things out one at a time.'], ['remove piano', 'I couldn’t find “Piano”.'],
    ['no guitar tomorrow', null as unknown as string], ['skip', null as unknown as string], ['can we skip choir this week', ['stop Choir | +1']], ['skip guitar tomorrow', ['stop Practise guitar | +1']], ['skip piano', 'I couldn’t find “Piano”.'], ['take guitar off sunday', ['stop Practise guitar | +4']], ['design review is cancelled', ['stop Design review']], ['i dont do the guitar now', ['stop Practise guitar']], ['dentist needs to be on monday instead', ['move Dentist | +5']], ['call it Evening guitar instead of practise guitar', ['name Practise guitar | Evening guitar']], ['turn guitar into a weekend thing', ['days Practise guitar | Sat Sun']], ['cancel choir tomorrow', ['stop Choir | +1']], ['remove guitar on sunday', ['stop Practise guitar | +4']], ['remove guitar on sundays', ['days Practise guitar | Mon Tue Wed Thu Fri Sat']],
    ['tick guitar', ['tick Practise guitar | today']], ['mark guitar as done', ['tick Practise guitar | today']], ['i did the guitar practice', ['tick Practise guitar | today']], ['i finished buy milk', ['tick Buy milk | today']],
    ['mark guitar as not done', 'Practise guitar is not ticked.'], ['tick guitar yesterday', ['tick Practise guitar | -1']],
    ['rename guitar to Play the guitar', ['name Practise guitar | Play the guitar']], ['change guitar to every monday', ['days Practise guitar | Mon']],
    ['move dentist to 5 pm', ['move Dentist | 5 PM-6 PM']], ['move the dentist to saturday', ['move Dentist | +3']], ['reschedule design review to tomorrow 6 to 7 pm', ['move Design review | +1 6 PM-7 PM']], ['move buy milk to tomorrow', ['move Buy milk | +1']],
    ['drop the kids at school tomorrow at 8 am', ['event Drop the kids at school | +1 8 AM-9 AM']], ['finish the report by friday', ['once Finish the report | +2']],
    ['i finished reading quiet rivers', ['close Quiet Rivers']], ['log shed: painted the door', ['log Shed | painted the door']], ['Shed: painted the door', ['log Shed | painted the door']],
    ['i started reading a book called The Long Field', ['book The Long Field']], ['today i am starting "the long field" book', ['book The long field']], ['add book The Long Field', ['book The Long Field']], ['add The Long Field to my books', ['book The Long Field']], ['new project Garden gate', ['project Garden gate']], ['add book quiet rivers', 'Quiet Rivers is already there.'],
    ['i started reading a book called The Long Field and want to read 12 pages daily', ['book The Long Field', 'task Read 12 pages | all']],
    ['i no longer want to practise guitar', ['stop Practise guitar']], ['dont show me the guitar task anymore', ['stop Practise guitar']], ['i bought milk', ['tick Buy milk | today']], ['already watered the plants today', null as unknown as string],
    ['shift design review by one day', ['move Design review | +1']], ['make design review an hour earlier', ['move Design review | 7 PM-9 PM']], ['dentist got moved to saturday', ['move Dentist | +3']], ['french words should only be on weekdays', ['days 12 French words | Mon Tue Wed Thu Fri']],
    ['add category Piano', ['cat Piano']],
  ])('%s', (q, want) => { expect(JSON.stringify(read(q))).toBe(JSON.stringify(want)); });
});

describe('hours', () => {
  it.each<[string, string[] | string | null]>([
    ['i slept from 11 pm to 7 am', ['hours sleep | -1 23-24, today 0-7']], ['slept 12 am to 6 am', ['hours sleep | today 0-6']], ['log coding 2 to 4 pm', ['hours code | today 14-16']], ['gym yesterday 6 to 8 pm', ['hours gym | -1 18-20']],
    ['log coding 8 to 10 pm', 'That hasn’t happened yet.'], ['i was asleep 11 to 7', ['hours sleep | -1 23-24, today 0-7']], ['did some coding between 10 am and 12 pm', ['hours code | today 10-12']], ['log juggling 2 to 4 pm', 'No category for that in Hours.'], ['gym tomorrow 6 to 8 pm', ['event Gym | +1 6 PM-8 PM']],
  ])('%s', (q, want) => { expect(JSON.stringify(read(q))).toBe(JSON.stringify(want)); });
});

describe('the gym', () => {
  it.each<[string, string[]]>([
    ['sunday is rest day', ['rest | Sun']], ['make saturday and sunday rest days', ['rest | Sat Sun']], ['rest on friday', ['rest | Fri']], ['add gym on fridays', ['task Gym | Fri']], ['my gym is shut on fridays', ['rest | Fri']],
    ['tuesday is chest and triceps', ['workout Chest + triceps | Tue']], ['add leg day on friday', ['workout Leg | Fri']],
    ['add lunges 3x12 to legs', ['step Legs | Lunges: 3 × 12']], ['add lunges 3 sets x 12 reps to wednesday workout', ['step Legs | Lunges: 3 sets × 12 reps']], ['remove dips from push', ['unstep Push | Dips: 3 × 10']],
    ['move legs to friday', ['workout Legs | Fri']], ['my usual gym time is 6 to 8 pm', ['usual | 18-20']],
  ])('%s', (q, want) => { expect(JSON.stringify(read(q))).toBe(JSON.stringify(want)); });
  it('reads a pasted week, a line an exercise', () => {
    expect(read('my gym week:\nMonday: Legs, 60 min\n1. Squat - 4 sets x 8 reps\n2. Calf raise – 3 sets × 20 reps\nTuesday: Swim (40 min)\n1. Freestyle - 10 laps\nWednesday same as Monday\nFriday: Pull\n- Row: 4 sets x 10 reps\nSunday is rest day'))
      .toEqual(['workout Legs | Mon Wed 60m | Squat: 4 sets x 8 reps, Calf raise: 3 sets × 20 reps', 'workout Swim | Tue 40m | Freestyle: 10 laps', 'workout Pull | Fri | Row: 4 sets x 10 reps', 'rest | Sun']);
  });
  it('reads a pasted plan with no days in it as parts for every day', () => {
    const g = readChange(d, now, '1. Loosen up – 5 Minutes\n\n1. Arm circles – 30 seconds\n2. Marching – 1 minute\n\n2. Rowing – 20 Minutes\n\n* Distance: 4 KM\n\nKeep these movements controlled and easy, and stop if anything hurts at all.')!;
    expect(g.changes.map(short)).toEqual(['workout Loosen up | all 5m | Arm circles: 30 seconds, Marching: 1 minute', 'workout Rowing | all 20m | Distance: 4 KM']);
    expect(g.answer!.b).toContain('I left out “Keep these');
  });
  it('offers what could be a task, and nothing else', () => { const miss = { b: 'No.', miss: true }; expect(offer('meet Ravi', miss).next).toEqual(['add meet Ravi', 'add meet Ravi every day']); expect(offer('who won the match', miss)).toBe(miss); });
  it('leaves out talk', () => { expect(read('time is not fixed as some days i go 6-8AM and other days i go 6-8PM so it really depends on the day')).toBeNull(); expect(read('add stretch daily and i will tell you when that is over so do something for it too')).toEqual(['task Stretch | all']); });
  it('reads one typed in a hurry, all on a line, with the sets at the end', () => {
    expect(read('Monday to saturday only, sunday is rest day \n\ntuesday- back+core- single arm row,shrugs,plank\n\nwednesday- shoulder day- shoulder press,front raise\n\nthrusay- leg day- lunges,calf raise\n\nfriday- push- dips,press\n\nsarurdayt - back core same \n\neach exercise 3 set* 15 reps\n\nModnay- 100 star jumps\ntuesday- 50 burpees'))
      .toEqual(['workout Back + core | Tue Sat | Single arm row: 3 set × 15 reps, Shrugs: 3 set × 15 reps, Plank: 3 set × 15 reps', 'workout Shoulder day | Wed | Shoulder press: 3 set × 15 reps, Front raise: 3 set × 15 reps', 'workout Leg day | Thu | Lunges: 3 set × 15 reps, Calf raise: 3 set × 15 reps', 'workout Push | Fri | Dips: 3 set × 15 reps, Press: 3 set × 15 reps', 'workout 100 star jumps | Mon extra', 'workout 50 burpees | Tue extra', 'rest | Sun']);
  });
});

it.each(['What’s left today?', 'tasks tomorrow', 'what did I finish yesterday', 'how long did i sleep yesterday', 'average sleep this week', 'reading streak', 'did i sleep more this week than last week', 'most productive day', 'whats next', 'what do i have on 31 december', 'when is the dentist', 'what was i doing at 6 pm yesterday', 'workout on sunday',
  'how many sets of bench press', 'and yesterday?', 'have i done my guitar today', 'tasks on thursday', 'hours in january', 'where are my backups', 'restore a backup', 'help', 'thanks', 'is sunday a rest day', 'gym today', 'gym plan', 'sleep on monday', 'design review', 'contests this week', 'show my week', 'what about gym?', 'did i finish the report', '2+2', 'who won the match', 'what tasks repeat every day', 'gym this week', 'free on friday?', 'dentist', 'best day', 'my week'])('“%s” is a question', q => { expect(readChange(d, now, q)).toBeNull(); });

describe('carried out', () => {
  const go = async (q: string) => { useData.setState({ d }); const g = readChange(d, now, q)!; return apply(g.changes); };
  const on = (D: number) => tasksForDay(data(), D).map(t => t.title);
  it('nothing changes until then', () => { const was = JSON.stringify(d); const g = readChange(d, now, 'add stretch every day and remove guitar')!; expect(cardFor(d, g, T).rows).toHaveLength(2); expect(JSON.stringify(d)).toBe(was); });
  it('a new daily task starts today, not on the days that have been', async () => { await go('add stretch every day'); expect(on(T)).toContain('Stretch'); expect(on(T + 40)).toContain('Stretch'); expect(on(T - 1)).not.toContain('Stretch'); });
  it('a stopped one keeps its past', async () => { await go('stop guitar'); expect(on(T)).not.toContain('Practise guitar'); expect(on(T + 9)).not.toContain('Practise guitar'); expect(on(T - 1)).toContain('Practise guitar'); });
  it('other days count from today', async () => { await go('change guitar to every friday'); expect([T - 1, T, T + 1, T + 2, T + 9].map(D => on(D).includes('Practise guitar'))).toEqual([true, false, false, true, true]); });
  it('a weekly event lands on each of its days', async () => { await go('add standup on weekdays at 9 am'); expect([T, T + 1, T + 2, T + 3, T + 5].map(D => eventsOn(data(), D).some(e => e.title === 'Standup'))).toEqual([true, true, true, false, true]); });
  it('a week takes the place of the old one, and leaves the shared parts', async () => {
    useData.setState({ d }); const g = readChange(d, now, 'Monday: Pull, 50 min\n- Row 4 sets x 10 reps\nWednesday: Legs\nSaturday: Swim\n- Freestyle 10 laps\nSunday rest')!; await apply(g.changes);
    const f = data().archive.folders.find(x => x.id === 'f')!, day = (wd: number) => nameOf(planOn(data(), f, wd));
    expect([1, 2, 3, 6, 0].map(day)).toEqual(['Pull', '', 'Legs', 'Swim', '']);
    expect(planOf(data(), 'f').map(p => [p.name, p.min, p.steps.length])).toEqual([['Warm-up', 5, 1], ['Legs', 45, 1], ['Pull', 50, 1], ['Swim', 0, 1]]);
    expect(on(T + 3)).toContain('Swim'); expect(on(T + 5)).toContain('Pull');
  });
  it('makes the gym folder when there’s none', async () => { d = emptyState(); await go('sunday is rest day\nmonday: legs\n- squat 3 sets x 8 reps'); expect(data().archive.folders.map(f => [f.name, f.cat, f.rest])).toEqual([['Gym', 'gym', [0]]]); expect(on(T + 5)).toEqual(['Legs']); });
  it('a workout goes to another day', async () => { await go('move legs to monday'); expect(planOf(data(), 'f').map(p => [p.name, p.days])).toEqual([['Warm-up', undefined], ['Legs', [1]]]); });
  it('takes a date with no verb only when it’s no question', () => { const q = 'mum’s birthday on 14 january'; expect(readChange(d, now, q)).toBeNull(); expect(readChange(d, now, q, true)!.changes.map(short)).toEqual(['once Mum\'s birthday | +15']); expect(readChange(d, now, 'i feel tired today', true)).toBeNull(); });
  it('hours, books and ticks', async () => { await go('slept 11 pm to 7 am'); expect(data().hours[keyOf(T - 1)][23]).toBe('sleep'); expect(data().hours[keyOf(T)].filter(x => x === 'sleep')).toHaveLength(7); d = data(); await go('finished reading quiet rivers'); expect(data().archive.projects.q.status).toBe('DONE'); d = data(); await go('tick guitar'); expect(data().status[`${T}|guitar`]).toBe('done'); });
  it('Undo puts it back, and leaves alone what has changed since', async () => {
    const was = d, u = await go('add stretch every day'); expect(undo(u)).toBe(true); expect(data()).toEqual(was);
    const v = await go('add stretch every day'); useData.setState({ d: { ...data(), status: { x: 'done' } } }); expect(undo(v)).toBe(true); expect(data().status).toEqual({ x: 'done' });
    const w = await go('add stretch every day'); useData.setState({ d: { ...data(), routines: [] } }); expect(undo(w)).toBe(false);
  });
  it('a renamed workout keeps its place in the plan', async () => { d.routines.push({ id: 'push', cal: 'fit', title: 'Push', months: { '2026-12': [1] } }); await go('rename push to Chest'); expect(planOf(data(), 'f').map(p => p.name)).toEqual(['Warm-up', 'Chest', 'Legs']); expect(on(T + 5)).toContain('Chest'); });
});
