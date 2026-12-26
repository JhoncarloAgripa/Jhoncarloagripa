// Scheduler Bot: gives every clip its own day and time, best clips first.
const TIMES = { 1: ['19:00'], 2: ['12:00', '19:00'], 3: ['07:00', '12:00', '19:00'] };
const APART = 90 * 60e3, SOONEST = 30 * 60e3;

exports.run = async ({ video, say, settings, taken = [], now = Date.now() }) => {
  const todo = video.clips.filter(c => !c.slot);
  if (!todo.length) { say('The plan is already made.'); return {}; }
  say('Checking the calendar...');
  const free = slots(settings.zone, TIMES[settings.perDay] || TIMES[1], now + SOONEST, taken), plan = {};
  for (const c of todo) plan[c.n] = { at: free.next().value };
  const first = new Date(plan[todo[0].n].at).toLocaleString('en-US', { timeZone: settings.zone, weekday: 'long', hour: 'numeric', minute: '2-digit' });
  say(`${todo.length} ${todo.length === 1 ? 'clip' : 'clips'} planned. The first one is on ${first}.`);
  return { clips: video.clips.map(c => plan[c.n] ? { ...c, slot: plan[c.n] } : c) };
};

function* slots(zone, times, from, taken) {
  const today = wall(zone, from), used = [...taken];
  for (let day = 0; day < 3650; day++) for (const time of times) {
    const [h, m] = time.split(':').map(Number), at = moment(zone, today.year, today.month, today.day + day, h, m);
    if (at < from || used.some(t => Math.abs(t - at) < APART)) continue;
    used.push(at);
    yield at;
  }
}
// The office may run on a computer in another country, so clock times always use your own time zone.
function wall(zone, at) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at).map(x => [x.type, Number(x.value)]));
  return { ...p, utc: Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) };
}
function moment(zone, year, month, day, hour, minute) {
  const want = Date.UTC(year, month - 1, day, hour, minute);
  let at = want;
  for (let i = 0; i < 2; i++) at += want - wall(zone, at).utc;
  return at;
}
exports.slots = slots;
