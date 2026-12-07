// The townspeople of the gated towns and their days (owner 2026-12-07: "The town must also have people. Daily
// routines."). Pure: who lives in which house, what each does at each hour of the world's clock, and what they say.
// The places named here (home, the stalls, the gates, the plaza) are resolved to points by townLife.mjs.

/** Houses with residents, by slot, and who lives there (the other two houses are for sale: townProperty.mjs). */
const HOUSEHOLDS = Object.freeze([
  Object.freeze({ slot: 0, jobs: ['guard_day', 'baker', 'herbalist'] }),
  Object.freeze({ slot: 2, jobs: ['merchant', 'water_carrier'] }),
  Object.freeze({ slot: 3, jobs: ['guard_night', 'carpenter', 'scholar'] }),
  Object.freeze({ slot: 5, jobs: ['tailor', 'elder'] }),
]);

const NAMES = Object.freeze({
  forest: ['Bryn', 'Tamsin', 'Rowan', 'Elowen', 'Hollis', 'Wren', 'Corin', 'Maelis', 'Fennick', 'Ysolde'],
  winter: ['Torvald', 'Signe', 'Halvar', 'Ingrid', 'Bjorn', 'Liv', 'Eirik', 'Astrid', 'Ulf', 'Ragna'],
  desert: ['Karim', 'Samira', 'Tariq', 'Leyla', 'Idris', 'Nadira', 'Faris', 'Zahra', 'Rashid', 'Amira'],
});

/** Each job: a title, where the work is, the work's look, and its clothes (the model's colours). */
export const TOWN_JOBS = Object.freeze({
  guard_day: Object.freeze({ title: 'Gate Guard', work: 'south_gate', pose: 'guard', hat: 'helm', colors: [0x3b4a5e, 0x8a8f98], shift: 'day' }),
  guard_night: Object.freeze({ title: 'Night Watch', work: 'north_gate', pose: 'guard', hat: 'helm', colors: [0x2a2f45, 0x6b7280], shift: 'night' }),
  baker: Object.freeze({ title: 'Baker', work: 'stall_west', pose: 'vendor', hat: 'cap', colors: [0xe9dcc3, 0x9a6b3f] }),
  merchant: Object.freeze({ title: 'Merchant', work: 'stall_east', pose: 'vendor', hat: 'none', colors: [0x7c2d12, 0xd6b25e] }),
  tailor: Object.freeze({ title: 'Tailor', work: 'stall_east', pose: 'vendor', hat: 'scarf', colors: [0x6d28d9, 0xe0d6f5] }),
  herbalist: Object.freeze({ title: 'Herbalist', work: 'home_garden', pose: 'tend', hat: 'hood', colors: [0x3f6212, 0xa3b18a] }),
  carpenter: Object.freeze({ title: 'Carpenter', work: 'plots', pose: 'hammer', hat: 'cap', colors: [0x78350f, 0x4b5563] }),
  scholar: Object.freeze({ title: 'Scholar', work: 'plaza_bench', pose: 'read', hat: 'none', colors: [0x1e3a8a, 0xcbd5e1] }),
  water_carrier: Object.freeze({ title: 'Water Carrier', work: 'water_round', pose: 'carry', hat: 'scarf', colors: [0x0e7490, 0xd4d4d8] }),
  elder: Object.freeze({ title: 'Town Elder', work: 'plaza_bench', pose: 'sit', hat: 'hood', colors: [0x57534e, 0xd6d3d1] }),
});

// The day of everyone but the night watch. Hours of the world clock (0-24): [from, to, activity, place].
const DAY = Object.freeze([
  [0, 6, 'sleep', 'home'],
  [6, 7.25, 'home', 'home'],
  [7.25, 12, 'work', 'work'],
  [12, 13, 'eat', 'plaza'],
  [13, 17.5, 'work', 'work'],
  [17.5, 19, 'stroll', 'market'],
  [19, 21.5, 'chat', 'plaza'],
  [21.5, 22.5, 'home', 'home'],
  [22.5, 24, 'sleep', 'home'],
]);
const NIGHT = Object.freeze([
  [0, 6, 'work', 'work'],
  [6, 7, 'home', 'home'],
  [7, 14, 'sleep', 'home'],
  [14, 15, 'home', 'home'],
  [15, 17.5, 'stroll', 'market'],
  [17.5, 19, 'eat', 'plaza'],
  [19, 24, 'work', 'work'],
]);

/** Everyone's sayings, by what they are doing (the job's own lines first, when it has them). */
const LINES = Object.freeze({
  work: {
    guard_day: ['The south gate stays open while the sun is up. Keep your blade sheathed in town.'],
    guard_night: ['Quiet night so far. The north road is where trouble comes from, if it comes.'],
    baker: ['Fresh loaves until noon! After that it is whatever the crows left.'],
    merchant: ['Rope, lamp oil, travel rations. Fair prices, mostly.'],
    tailor: ['A torn cloak tells a story. A mended one tells a better one.'],
    herbalist: ['Mind the sage. It does not like boots.'],
    carpenter: ['Land outside the walls is for sale, if you want a house of your own. I will raise it for you.'],
    scholar: ['The town records say these walls are older than the roads. I am trying to prove it.'],
    water_carrier: ['Third round from the fountain today. The houses on the hill drink the most.'],
    elder: ['Two houses in town stand empty. Ask at their doors if you are thinking of staying.'],
  },
  home: ['Come in, come in. Mind the stairs, they are steeper than they look.', 'Just finishing breakfast before the day starts.'],
  eat: ['Midday is for bread and gossip.', 'Sit, if you can find a spot by the fountain.'],
  stroll: ['Just seeing what came in on the carts today.', 'Stretching my legs before supper.'],
  chat: ['The lanterns are lit, the gates are watched. A good evening.', 'Did you hear about the storms over the mountains?'],
  sleep: ['...zzz...'],
  walk: ['Can not stop, I am expected.', 'On my way!'],
});

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** The residents of one town: [{ id, name, job, title, homeSlot, shiftHours, seed }]. */
export function planTownResidents(townId, theme) {
  const names = NAMES[theme] || NAMES.forest;
  const out = [];
  let n = hashString(townId) % names.length;
  for (const household of HOUSEHOLDS) {
    for (const job of household.jobs) {
      const id = `${townId}:resident:${out.length}`;
      const seed = hashString(id);
      out.push({
        id, townId, job, title: TOWN_JOBS[job].title, name: names[n % names.length], homeSlot: household.slot,
        // each keeps their own clock: up to 25 minutes either side of the town's hours
        shiftHours: ((seed % 1000) / 1000 - 0.5) * (50 / 60),
        seed,
      });
      n++;
    }
  }
  return out;
}

/** What a resident is doing at `hour` (0-24): { activity, place, from, to }. */
export function residentActivityAt(resident, hour) {
  const job = TOWN_JOBS[resident.job];
  const table = job?.shift === 'night' ? NIGHT : DAY;
  const h = ((((Number(hour) || 0) - (resident.shiftHours || 0)) % 24) + 24) % 24;
  for (const [from, to, activity, place] of table) {
    if (h >= from && h < to) return { activity, place: place === 'work' ? job.work : place, from, to };
  }
  return { activity: 'sleep', place: 'home', from: 0, to: 6 };
}

/** One thing the resident says now (walking somewhere, or doing what the hour holds). */
export function residentLine(resident, activity, walking = false, pick = 0) {
  const list = walking && activity !== 'sleep' ? LINES.walk
    : activity === 'work' ? [LINES.work[resident.job]?.[0] || 'Busy, busy.']
      : LINES[activity] || LINES.walk;
  return list[Math.abs(Math.floor(pick)) % list.length];
}

/** The plain words for an activity (the prompt shows "Bryn · Baker · at work"). */
export const ACTIVITY_LABELS = Object.freeze({
  sleep: 'asleep', home: 'at home', work: 'at work', eat: 'having lunch', stroll: 'out for a stroll', chat: 'chatting',
});
