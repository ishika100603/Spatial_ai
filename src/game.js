// The rules. No graphics here, so the same code runs on screen and inside Evolve.
// Same generator as board.js rng, but its state can be saved and put back (for undo)
function seq(seed) {
  const f = () => {
    const a = (f.s = (f.s + 0x6d2b79f5) | 0);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.s = seed >>> 0;
  return f;
}

export const YEAR = 365, MAX_GROUPS = 4, HEX_KM = 0.52;
export const SAFE_DAYS = 30, BAD_LIMIT = 10;
// Dice: which land each roll allows
export const LAND_OF = { 2: 'mountain', 3: 'forest', 4: 'forest', 5: 'pasture', 6: 'pasture', 7: 'desert', 8: 'field', 9: 'field', 10: 'hills', 11: 'hills', 12: 'mountain' };
export const CHANCE = { mountain: 2 / 36, forest: 5 / 36, pasture: 9 / 36, desert: 6 / 36, field: 9 / 36, hills: 5 / 36 };
export const GIVES = {
  forest: { lumber: 1 }, hills: { brick: 1 }, pasture: { wool: 1, meat: 1 }, field: { grain: 2 }, mountain: { ore: 1 }, desert: {},
};
export const RES = ['lumber', 'brick', 'wool', 'ore', 'meat', 'grain'];
export const COST = { settlement: { lumber: 2, brick: 2, wool: 1, food: 2 }, city: { ore: 2, brick: 2, food: 3 }, bridge: { lumber: 2 } };
const PEOPLE_PER_FOOD = 5, TOWN_GAP = 3;

// ---- extra rules: each can be switched off to compare with the classic game ----
export const RULES = {
  roads: 'Paths become roads', learn: 'Robbers learn', flood: 'Floods from real rain', seasons: 'Seasons',
  trade: 'Trading', places: 'Landmarks', fade: 'Fog that remembers',
};
export const ROAD_AT = 3, FADE_DAYS = 60, FLOOD_MM = 20, FLOOD_DAYS = 3, GROW = [90, 333]; // growing season: April to November
// Real places on old Manhattan: the first group to settle next to one gets its gift
export const PLACES = [
  { name: 'Collect Pond', at: [40.7155, -74.0013], gift: { grain: 10 }, text: 'a freshwater pond: +10 grain' },
  { name: 'Minetta Brook', at: [40.7322, -73.9985], gift: { meat: 8 }, text: 'a trout stream: +8 meat' },
  { name: 'Turtle Bay', at: [40.7527, -73.9680], gift: { meat: 4, wool: 4 }, text: 'a sheltered cove: +4 meat, +4 wool' },
  { name: 'Murray Hill', at: [40.7489, -73.9780], gift: { brick: 4 }, sees: 4, text: 'high ground: +4 brick, and you see 4 tiles around' },
  { name: 'Harlem Heights', at: [40.8090, -73.9600], gift: { ore: 4 }, text: 'a rocky ridge: +4 ore' },
  { name: 'Inwood Hill', at: [40.8718, -73.9259], gift: { lumber: 6 }, text: 'an old forest: +6 lumber' },
  { name: 'The Battery', at: [40.7033, -74.0170], gift: { lumber: 2, brick: 2, wool: 2 }, text: 'a harbour point: +2 lumber, brick and wool' },
];
const edgeKey = (a, b) => (a.id < b.id ? a.id + '-' + b.id : b.id + '-' + a.id);

export function hexSteps(a, b) {
  const dq = a.q - b.q, dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}
export const food = g => g.res.meat + g.res.grain;

// Expected days to walk from one known tile to another under the dice rules.
// This is the travel-time distance; hexSteps is the plain distance.
export function expectedDays(game, g, target) {
  if (g.cell === target) return 0;
  const set = [...g.known].filter(c => c === target || !game.blocked(g, c) || c === g.cell);
  const E = new Map(set.map(c => [c, c === target ? 0 : 400]));
  for (let k = 0; k < 120; k++) {
    let change = 0;
    for (const c of set) {
      if (c === target) continue;
      const here = E.get(c), best = {};
      for (const n of c.nbrs) if (n && E.has(n)) best[n.terrain] = Math.min(best[n.terrain] ?? Infinity, E.get(n));
      let v = 1, stay = 1, road = Infinity;
      if (game.rules.has('roads')) for (const d of c.road) { const n = c.nbrs[d]; if (n && E.has(n)) road = Math.min(road, E.get(n)); }
      for (const L in CHANCE) {
        const b = best[L] === undefined ? road : best[L]; // no such land next door: follow a road instead
        if (b === Infinity || (L !== 'desert' && b >= here)) continue;
        v += CHANCE[L] * b; stay -= CHANCE[L];
      }
      v = stay < 1 ? Math.min(400, v / (1 - stay)) : 400;
      change = Math.max(change, Math.abs(v - here));
      E.set(c, v);
    }
    if (change < 0.1) break;
  }
  return E.get(g.cell);
}

const copyAgent = a => ({
  ...a, known: new Set(a.known), landmarks: new Map([...a.landmarks].map(([c, l]) => [c, { ...l }])),
  res: a.res && { ...a.res }, towns: a.towns && a.towns.map(t => ({ ...t })), parts: a.parts && { ...a.parts },
  hintDays: a.hintDays && [...a.hintDays], undos: a.undos && [...a.undos],
  seen: a.seen && new Map(a.seen), haunts: a.haunts && new Map([...a.haunts].map(([c, h]) => [c, { ...h }])), ties: a.ties && Object.fromEntries(Object.entries(a.ties).map(([k, t]) => [k, { ...t }])),
});

export class Game {
  constructor(board, world, { dice = 1, startDay = 90, memory = true, rules = Object.keys(RULES) } = {}) {
    Object.assign(this, { board, world, startDay, memory, day: 0, version: 0, over: false });
    this.rules = new Set(rules);
    this.walks = new Map(); this.trades = 0; this.floods = 0; this.roads = 0;
    for (const c of board.cells) { c.flood = 0; if (c.kind === 'land') c.road.clear(); }
    // low land by the shore or a river floods after heavy rain
    for (const c of board.land) c.floodable = c.elev < 5 && (c.coast || c.river.size > 0 || c.nbrs.some(n => n && n.river.size));
    this.places = !this.rules.has('places') ? [] : PLACES.map(p => {
      const cell = board.land.reduce((a, b) => (Math.hypot((b.lat - p.at[0]) * 111, (b.lon - p.at[1]) * 84) < Math.hypot((a.lat - p.at[0]) * 111, (a.lon - p.at[1]) * 84) ? b : a));
      return { ...p, cell, by: -1 };
    });
    this.rand = seq(dice * 7919 + 13);
    this.groups = []; this.log = [];
    this.rebellions = 0; this.thefts = 0; this.hungry = 0; this.sumDev = 0; this.sumLand = 0; this.groupDays = 0;
    this.robbers = board.lairs.map((c, i) => ({ id: i, kind: 'robber', cell: c, from: c, lair: c, rest: 0, loot: 0, known: new Set(), landmarks: new Map(), haunts: new Map(), goal: null, why: 'Prowling' }));
    for (const r of this.robbers) { r.cell.agent = r; this.scan(r); }
  }
  get weather() { return this.world.weather[(this.startDay + this.day) % this.world.weather.length]; }
  get snow() { return this.weather[3] > 0.2; }
  get rain() { return !this.snow && this.weather[2] > 1; }
  get dayOfYear() { return (this.startDay + this.day) % 365; }
  get growing() { return !this.rules.has('seasons') || (this.dayOfYear >= GROW[0] && this.dayOfYear <= GROW[1]); }
  get daysToWinter() { const d = this.dayOfYear; return d >= GROW[0] && d <= GROW[1] ? GROW[1] - d : 0; }
  placeNear(c) { return this.places.find(p => hexSteps(p.cell, c) <= 1); }
  say(text, g = null) { this.log.unshift({ day: this.day, text, id: g ? g.id : -1 }); this.log.length = Math.min(60, this.log.length); }
  dice() { return [1 + Math.floor(this.rand() * 6), 1 + Math.floor(this.rand() * 6)]; }

  canStart(c) { return c.kind === 'land' && c.coast && !c.river.size && !c.agent && c.owner < 0 && c.terrain !== 'mountain' && c.terrain !== 'desert'; }
  addGroup(cell, people, res, bot) {
    const g = {
      id: this.groups.length, kind: 'group', bot, cell, from: cell, home: cell, people, res, towns: [], alive: true, born: this.day,
      known: new Set(), landmarks: new Map(), seen: new Map(), ties: {}, dev: 50, need: 0, bad: 0, calm: this.day + SAFE_DAYS, roll: null, options: null, parts: {}, sum: 0, moved: 0,
    };
    this.groups.push(g);
    cell.agent = g;
    this.scan(g); this.measure(g);
    return g;
  }
  start(cell, bot = false) {
    const g = this.addGroup(cell, 8, { lumber: 0, brick: 0, wool: 0, ore: 0, meat: 12, grain: 18 }, bot);
    for (const c of this.board.land) if (c.coast) { g.known.add(c); g.seen.set(c, this.day); } // the coast was seen from the ship
    this.say('came ashore', g);
    return g;
  }
  // A bot lands on the best of a few coast tiles it happens to pass
  autoStart() {
    const ok = this.board.land.filter(c => this.canStart(c));
    const look = Array.from({ length: 10 }, () => ok[Math.floor(this.rand() * ok.length)]);
    return this.start(look.reduce((a, b) => (this.siteValue(b) > this.siteValue(a) ? b : a)), true);
  }

  // ---- limited knowledge and memory ----
  sight(a) {
    let s = a.cell.terrain === 'mountain' || a.cell.elev > 25 ? 3 : 2; // high ground sees further
    if (this.snow || this.rain) s--;
    return Math.max(1, s);
  }
  scan(a) {
    const look = (from, s) => {
      const seen = [from], got = new Set(seen);
      for (let i = 0; i < seen.length; i++) {
        const c = seen[i];
        a.known.add(c); if (a.seen) a.seen.set(c, this.day); this.notice(a, c);
        if (hexSteps(from, c) >= s || (c.terrain === 'mountain' && c !== from)) continue;
        for (const n of c.nbrs) if (n && !got.has(n)) { got.add(n); seen.push(n); }
      }
    };
    look(a.cell, this.sight(a));
    if (a.towns) for (const t of a.towns) look(t.cell, t.city ? 3 : 2);
  }
  visible(g, c) { return hexSteps(g.cell, c) <= this.sight(g) || g.towns.some(t => hexSteps(t.cell, c) <= (t.city ? 3 : 2)); }
  notice(a, c) {
    const old = a.landmarks.get(c);
    if (a.kind === 'group') {
      if (c.agent?.kind === 'robber') { a.landmarks.set(c, { type: 'danger', day: this.day }); return; }
      if (old?.type === 'danger') a.landmarks.delete(c); // looked again: gone
      if (old?.type === 'rich') return;
      if (this.canSettle(a, c) && this.siteValue(c, a) >= 9) a.landmarks.set(c, { type: 'site', day: this.day, value: this.siteValue(c, a) });
      else if (old?.type === 'site' && !this.canSettle(a, c)) a.landmarks.delete(c);
    } else if (c.village || (c.agent?.kind === 'group')) a.landmarks.set(c, { type: 'prey', day: this.day });
    else if (old?.type === 'prey') a.landmarks.delete(c);
  }
  forget(a) {
    if (!this.memory) { a.known.clear(); a.landmarks.clear(); return; }
    for (const [c, l] of a.landmarks) if ((l.type === 'danger' && this.day - l.day > 15) || (l.type === 'prey' && this.day - l.day > 40)) a.landmarks.delete(c);
    // fog that remembers: land not seen for two months fades back to unknown (our own land never does)
    if (a.kind === 'group' && this.rules.has('fade')) for (const c of a.known) {
      if (c.owner === a.id || this.day - (a.seen.get(c) ?? a.born) <= FADE_DAYS) continue;
      a.known.delete(c); a.seen.delete(c);
      if (a.landmarks.get(c)?.type !== 'rich') a.landmarks.delete(c);
    }
  }

  // ---- obstacles ----
  blocked(g, c) {
    return c.kind !== 'land' || (c.river.size && !c.bridge) || (c.owner >= 0 && c.owner !== g.id) || (c.agent && c.agent !== g) || (c.flood > this.day && c !== g.cell);
  }

  // ---- one day for one group ----
  roll(g) {
    g.roll = this.dice();
    const sum = g.roll[0] + g.roll[1], land = LAND_OF[sum];
    let cells = g.cell.nbrs.filter(n => n && n.terrain === land && !this.blocked(g, n)), road = false;
    if (!cells.length && this.rules.has('roads')) { // no such land next door: we may follow a road instead
      cells = [...g.cell.road].map(d => g.cell.nbrs[d]).filter(n => n && !this.blocked(g, n));
      road = cells.length > 0;
    }
    g.options = { sum, land, cells, road, forced: land === 'desert' && cells.length > 0 && !road };
    return g.options;
  }
  move(g, c) {
    const o = g.options;
    if (!o || (c && !o.cells.includes(c))) return false;
    if (!c && o.forced) return false;
    g.from = g.cell;
    if (c) {
      if (g.cell.agent === g) g.cell.agent = null;
      g.cell = c; c.agent = g; g.moved++;
      if (this.rules.has('roads') && !g.from.road.has(g.from.nbrs.indexOf(c))) { // paths walked often become roads
        const k = edgeKey(g.from, c), n = (this.walks.get(k) || 0) + 1;
        this.walks.set(k, n);
        if (n >= ROAD_AT) {
          const d = g.from.nbrs.indexOf(c);
          g.from.road.add(d); c.road.add((d + 3) % 6);
          this.roads++; this.version++; this.newRoad = c;
          this.say('wore a path into a road', g);
        }
      }
      // walking onto vacant land next to ours makes it ours
      if (c.owner < 0 && c.nbrs.some(n => n && n.owner === g.id)) { this.own(c, g); }
    }
    g.options = null;
    return true;
  }
  own(c, g) { c.owner = g.id; this.version++; }
  land(g) { return this.board.land.reduce((n, c) => n + (c.owner === g.id), 0); }

  // ---- building ----
  canPay(g, cost) { return Object.entries(cost).every(([k, v]) => (k === 'food' ? food(g) : g.res[k]) >= v); }
  pay(g, cost) {
    for (const [k, v] of Object.entries(cost)) {
      if (k !== 'food') { g.res[k] -= v; continue; }
      this.eat(g, v);
    }
  }
  eat(g, v) {
    const m = Math.min(g.res.meat, v); g.res.meat -= m;
    const r = Math.min(g.res.grain, v - m); g.res.grain -= r;
    return v - m - r;
  }
  canSettle(g, c) {
    return c.kind === 'land' && !c.river.size && c.terrain !== 'desert' && c.terrain !== 'mountain' && (c.owner < 0 || c.owner === g.id) && !c.village
      && !this.groups.some(o => o.towns.some(t => hexSteps(t.cell, c) < TOWN_GAP));
  }
  canBuild(g, what) {
    if (!g.alive || !this.canPay(g, COST[what])) return false;
    if (what === 'settlement') return this.canSettle(g, g.cell);
    if (what === 'city') return g.towns.some(t => !t.city);
    return g.cell.nbrs.some(n => n && n.river.size && !n.bridge && (n.owner < 0 || n.owner === g.id));
  }
  build(g, what) {
    if (!this.canBuild(g, what)) return false;
    this.pay(g, COST[what]);
    if (what === 'settlement') {
      const c = g.cell;
      g.towns.push({ cell: c, city: false });
      c.village = 'village'; c.team = g.id;
      for (const n of [c, ...c.nbrs]) if (n && n.kind === 'land' && n.owner < 0) this.own(n, g);
      this.say('built a settlement', g);
      const p = this.places.find(x => x.by < 0 && hexSteps(x.cell, c) <= 1);
      if (p) {
        p.by = g.id;
        for (const [k, v] of Object.entries(p.gift)) g.res[k] += v;
        if (p.sees) for (const n of this.board.cells) if (hexSteps(n, c) <= p.sees) { g.known.add(n); g.seen.set(n, this.day); }
        this.say(`claimed ${p.name}, ${p.text}`, g);
      }
    } else if (what === 'city') {
      const t = g.towns.find(x => !x.city);
      t.city = true; t.cell.village = 'city';
      for (const n of this.board.land) if (n.owner < 0 && hexSteps(n, t.cell) <= 2) this.own(n, g);
      this.say('built a city', g);
    } else {
      const n = g.cell.nbrs.filter(x => x && x.river.size && !x.bridge && (x.owner < 0 || x.owner === g.id));
      n[0].bridge = true;
      this.say('built a bridge', g);
    }
    this.version++;
    this.scan(g);
    return true;
  }

  // ---- gathering and eating ----
  yieldOf(c) {
    if (this.snow && c.terrain === 'field') return {};                       // hindrance: snow on the fields
    if (c.flood > this.day) return {};                                         // under water
    const y = { ...GIVES[c.terrain] };
    if (c.rich) for (const k in y) y[k] *= 2;
    if (c.terrain === 'field' && c.nbrs.some(n => n && n.river.size)) y.grain++; // affordance: river water
    if (!this.growing && y.grain) y.grain = Math.floor(y.grain / 2);              // seasons: winter fields give half
    return y;
  }
  gather(g) {
    const take = c => { for (const [k, v] of Object.entries(this.yieldOf(c))) g.res[k] += v; };
    take(g.cell);
    if (g.cell.rich && !g.landmarks.has(g.cell)) g.landmarks.set(g.cell, { type: 'rich', day: this.day }); // remember it
    for (const t of g.towns) { // a settlement works 2 of its tiles each day, a city 4
      const tiles = this.board.land.filter(c => c.owner === g.id && c.terrain !== 'desert' && c.agent?.kind !== 'robber' && hexSteps(c, t.cell) <= (t.city ? 2 : 1));
      for (let i = 0; i < (t.city ? 4 : 2) && tiles.length; i++) take(tiles.splice(Math.floor(this.rand() * tiles.length), 1)[0]);
    }
    const cap = (30 + 20 * g.towns.length) * (this.rules.has('seasons') && this.daysToWinter < 90 ? 1.5 : 1); // barns: store more for winter
    for (const k of RES) g.res[k] = Math.min(k === 'meat' || k === 'grain' ? cap : 12 + 4 * g.towns.length, g.res[k]);
  }
  housing(g) { return 10 + g.towns.reduce((n, t) => n + (t.city ? 36 : 12), 0); }
  // Development, 0 to 100: food supply, buildings and land, compared with the number of people
  measure(g) {
    const days = food(g) / Math.max(0.5, g.people / PEOPLE_PER_FOOD);
    const points = g.towns.reduce((n, t) => n + (t.city ? 3 : 1), 0);
    g.parts = { food: Math.min(1, days / 10), build: Math.min(1, points / Math.max(1, g.people / 10)), land: Math.min(1, this.land(g) / Math.max(1, g.people / 2)) };
    g.foodDays = days;
    g.dev = Math.max(0, 40 * g.parts.food + 30 * g.parts.build + 30 * g.parts.land - (g.grumble || 0)); // undos make people grumble
    g.need = 35 + 45 * Math.min(1, this.day / YEAR); // people expect more as the year goes on
  }
  live(g) {
    if (g.grumble) g.grumble = Math.max(0, g.grumble - 0.5); // grumbling fades
    const hungry = this.eat(g, g.people / PEOPLE_PER_FOOD) > 1e-6;
    if (hungry) { this.hungry++; if (this.day % 2 === 0) { g.people--; this.say('is starving. One person left', g); } }
    else if (g.people < this.housing(g) && g.foodDays > 4 && this.day % 3 === 0) g.people++;
    if (g.people <= 0) { this.end(g); return; }
    this.measure(g);
    if (g.dev < g.need && this.day >= g.calm) g.bad++; else g.bad = 0;
    if (g.bad >= BAD_LIMIT) this.rebel(g);
  }
  end(g) {
    g.alive = false; g.people = 0;
    if (g.cell.agent === g) g.cell.agent = null;
    for (const t of g.towns) { t.cell.village = null; t.cell.team = -1; }
    for (const c of this.board.land) if (c.owner === g.id) c.owner = -1;
    g.towns = [];
    this.version++;
    this.say('has died out', g);
  }
  // ---- rebellion: part of the group leaves and becomes a bot ----
  rebel(g) {
    g.bad = 0; g.calm = this.day + 20;
    this.rebellions++;
    if (this.groups.length >= MAX_GROUPS || g.people < 4) {
      g.people -= Math.max(1, Math.floor(g.people / 5));
      g.calm = this.day + 40;
      this.say('had a revolt. Some people left', g);
      if (g.people <= 0) this.end(g);
      return;
    }
    const leave = Math.max(2, Math.floor(g.people / 3)), res = {};
    const town = g.towns.length > 1 ? g.towns[g.towns.length - 1] : null;
    const free = c => c.kind === 'land' && !c.agent && !c.river.size && c.terrain !== 'mountain';
    let spot = town && !town.cell.agent ? town.cell : null;
    if (!spot) {
      spot = this.board.land.filter(c => free(c) && c.owner < 0 && c.terrain !== 'desert' && hexSteps(c, g.cell) >= 2).sort((a, b) => hexSteps(a, g.cell) - hexSteps(b, g.cell))[0];
      if (!spot) { g.people -= leave; return; }
    }
    for (const k of RES) { res[k] = Math.floor(g.res[k] / 3); g.res[k] -= res[k]; }
    g.people -= leave;
    res.grain += 6; // they take what they can carry
    const n = this.addGroup(spot, leave, res, true);
    n.parent = g.id;
    if (town) {
      g.towns.pop(); n.towns.push(town); town.cell.team = n.id;
      for (const c of this.board.land) if (c.owner === g.id && hexSteps(c, town.cell) <= (town.city ? 2 : 1) && !g.towns.some(t => hexSteps(c, t.cell) <= 1)) c.owner = n.id;
    }
    for (const c of g.known) if (this.rand() < 0.6) n.known.add(c); // they remember part of the map
    this.version++;
    this.measure(g); this.measure(n);
    this.say('split! Rebels formed a new group', g);
    this.event = { type: 'split', from: g.id, to: n.id };
  }

  // ---- planning ahead (bots, and hints) ----
  siteValue(c, g = null) {
    const kinds = new Set(); let v = 0;
    for (const n of [c, ...c.nbrs]) if (n && n.kind === 'land' && (!g || g.known.has(n)) && n.owner < 0) {
      kinds.add(n.terrain);
      if (g && g.landmarks.get(n)?.type === 'rich') v += 2;
      v += { field: 1, pasture: 1, forest: 0.7, hills: 0.7, mountain: 0.8, desert: -0.5 }[n.terrain];
    }
    return v + kinds.size; // the robot does not chase landmarks: claiming them is the player's edge
  }
  wants(g) {
    const short = k => {
      const set = COST.settlement[k] || 0, city = COST.city[k] || 0;
      const target = g.towns.length === 0 ? set : Math.max(set, g.towns.some(t => !t.city) ? city : 0);
      return Math.max(0, target - g.res[k]);
    };
    const m = g.towns.length ? 3 : 7; // a first home matters most
    let hungry = g.foodDays < 3 ? 4 : g.foodDays < 8 ? 1.5 : 0.2;
    if (this.rules.has('seasons') && this.daysToWinter < 40 && g.foodDays < 25) hungry = Math.max(hungry, 1.5); // store food before winter
    return { lumber: short('lumber') ? m : 0.2, brick: short('brick') ? m : 0.2, wool: short('wool') ? m / 2 : 0.1, ore: short('ore') && g.towns.length ? 4 : 0.2, meat: hungry, grain: hungry };
  }
  // Value of standing on each known tile, looking 24 rolls ahead through the dice odds
  plan(g) {
    const w = this.wants(g), near = [...g.known].filter(c => hexSteps(c, g.cell) <= 7 && (c === g.cell || !this.blocked(g, c)));
    const ready = this.canPay(g, COST.settlement) && this.wantsTown(g);
    const gain = new Map(), U = new Map();
    const why = new Map(); // what each tile is worth, part by part
    for (const c of near) {
      const p = { need: 0, settle: 0, claim: 0, explore: 0, danger: 0 }, rich = g.landmarks.get(c)?.type === 'rich';
      for (const [k, n] of Object.entries(GIVES[c.terrain])) p.need += n * w[k] * (rich ? 2 : 1);
      if (ready && this.canSettle(g, c)) p.settle = 4 + this.siteValue(c, g) * 1.2;
      if (c.owner < 0 && c.nbrs.some(n => n && n.owner === g.id)) p.claim = 1.5;
      p.explore = (g.towns.length ? 0.25 : 0.8) * c.nbrs.filter(n => n && n.kind === 'land' && !g.known.has(n)).length;
      for (const [d, l] of g.landmarks) if (l.type === 'danger' && hexSteps(c, d) <= 1) p.danger -= 2;
      p.rich = rich;
      const v = p.need + p.settle + p.claim + p.explore + p.danger;
      why.set(c, p); gain.set(c, v); U.set(c, v);
    }
    const roads = this.rules.has('roads');
    for (let k = 0; k < 24; k++) {
      const next = new Map();
      for (const c of near) {
        const here = U.get(c), best = {};
        for (const n of c.nbrs) if (n && U.has(n)) best[n.terrain] = Math.max(best[n.terrain] ?? -Infinity, U.get(n));
        let road = here; // with no such land next door, a road is the way out
        if (roads) for (const d of c.road) { const n = c.nbrs[d]; if (n && U.has(n)) road = Math.max(road, U.get(n)); }
        let v = 0;
        for (const L in CHANCE) v += CHANCE[L] * (best[L] === undefined ? road : L === 'desert' ? best[L] : Math.max(here, best[L]));
        next.set(c, gain.get(c) + 0.94 * v);
      }
      for (const [c, v] of next) U.set(c, v);
    }
    g.plan = { U, gain, why, wants: w, ready };
    return U;
  }
  wantsTown(g) { return g.towns.length === 0 || (g.towns.length < 5 && g.people > 8 * g.towns.length); }
  advise(g) { // best answer to the current roll: a tile, or null to stay
    const o = g.options;
    if (!o || !o.cells.length) return null;
    const U = this.plan(g), val = c => U.get(c) ?? 0;
    const best = o.cells.reduce((a, b) => (val(b) > val(a) ? b : a));
    return o.forced || val(best) > val(g.cell) ? best : null;
  }
  think(g) {
    this.roll(g);
    this.move(g, this.advise(g));
    this.botBuild(g);
  }
  botBuild(g) {
    if (this.canBuild(g, 'city')) this.build(g, 'city');
    if (this.wantsTown(g) && this.canBuild(g, 'settlement') && (this.siteValue(g.cell, g) >= 6 || this.day > 60)) this.build(g, 'settlement');
    if (g.res.lumber >= 5 && this.canBuild(g, 'bridge') && this.rand() < 0.15) this.build(g, 'bridge');
  }

  // ---- robbers: one tile a day ----
  robberDay(r) {
    r.from = r.cell;
    this.forget(r); this.scan(r);
    if (r.rest) r.rest--;
    let goal = r.lair; r.why = 'Going home to hide';
    if (!r.rest) {
      let d = 9; r.why = 'Prowling'; goal = null;
      for (const c of r.landmarks.keys()) { const h = hexSteps(c, r.cell); if (h < d) { d = h; goal = c; r.why = 'Going to a place it remembers'; } }
      // robbers learn: a place where they stole before draws them back, more strongly each time
      let hd = Infinity;
      if (this.rules.has('learn') && !goal) for (const [c, h] of r.haunts) {
        const v = hexSteps(c, r.cell) - 3 * h.n;
        if (c !== r.cell && v < hd && hexSteps(c, r.lair) <= 8) { hd = v; goal = c; r.why = `Going back to where it stole ${h.n === 1 ? 'once' : h.n + ' times'}`; }
      }
    }
    r.goal = goal;
    const free = r.cell.nbrs.filter(n => n && n.kind === 'land' && !n.agent && !n.village && (!n.river.size || n.bridge) && hexSteps(n, r.lair) <= 8);
    if (free.length && !(goal === r.cell)) {
      let to;
      if (goal) { // breadth-first path over tiles it has seen
        const prev = new Map([[r.cell, null]]), q = [r.cell];
        let end = null;
        while (q.length && !end) { const c = q.shift(); for (const n of c.nbrs) { if (!n || prev.has(n) || !r.known.has(n)) continue; if (n === goal) { prev.set(n, c); end = n; break; } if (n.kind !== 'land' || n.agent || n.village || (n.river.size && !n.bridge)) continue; prev.set(n, c); q.push(n); } }
        for (let c = end; c && c !== r.cell; c = prev.get(c)) to = c;
        if (!free.includes(to)) to = null;
      } else to = free[Math.floor(this.rand() * free.length)];
      if (to) { r.cell.agent = null; r.cell = to; to.agent = r; this.scan(r); }
    }
    if (r.rest) return;
    for (const g of this.groups) {
      if (!g.alive) continue;
      const hit = hexSteps(g.cell, r.cell) <= 1 || g.towns.some(t => !t.city && hexSteps(t.cell, r.cell) <= 1); // city walls protect
      if (!hit) continue;
      const k = RES.reduce((a, b) => (g.res[b] > g.res[a] ? b : a)), n = Math.min(3, Math.floor(g.res[k]));
      if (!n) continue;
      g.res[k] -= n; r.loot += n; this.thefts += n; r.rest = 14; r.last = { day: this.day, id: g.id, n, k };
      if (this.rules.has('learn')) { const at = g.towns.length ? g.towns.reduce((x, t) => (hexSteps(t.cell, r.cell) < hexSteps(x.cell, r.cell) ? t : x)).cell : g.cell, h = r.haunts.get(at); r.haunts.set(at, { n: (h?.n || 0) + 1, day: this.day }); }
      if (!g.landmarks.has(r.cell)) g.landmarks.set(r.cell, { type: 'danger', day: this.day });
      this.say(`lost ${n} ${k} to robbers`, g);
      break;
    }
  }

  // Everything after the player's move
  endDay() {
    this.event = null; this.newRoad = null;
    if (this.rules.has('flood') && !this.snow && this.weather[2] > FLOOD_MM) this.flood();
    for (const g of [...this.groups]) if (g.alive && g.bot && (g.id > 0 || !g.done)) this.think(g);
    for (const r of this.robbers) this.robberDay(r);
    for (const g of [...this.groups]) {
      if (!g.alive) continue;
      this.forget(g);
      this.gather(g);
      this.live(g);
      if (!g.alive) continue;
      this.scan(g);
      g.sum += g.dev; this.sumDev += g.dev; this.groupDays++;
      g.done = false;
    }
    if (this.rules.has('trade')) this.trade();
    this.sumLand += this.board.land.filter(c => c.owner >= 0).length;
    this.day++;
    if (this.day >= YEAR || !this.groups.some(g => g.alive) || (this.groups.some(g => !g.bot) && this.groups.every(g => g.bot || !g.alive))) this.over = true;
  }
  // ---- floods: heavy rain (real 2025 data) puts low land under water for a few days ----
  flood() {
    let n = 0;
    for (const c of this.board.land) if (c.floodable) { c.flood = this.day + FLOOD_DAYS; n++; }
    this.floods++;
    for (const g of this.groups) {
      if (!g.alive) continue;
      const wet = this.board.land.filter(c => c.floodable && c.owner === g.id).length;
      if (wet) this.say(`was flooded: ${wet} of our tiles are under water for ${FLOOD_DAYS} days`, g);
    }
    return n;
  }
  // ---- trading: neighbours at peace swap what they have spare for what they need, 2 for 2 ----
  trade() {
    const alive = this.groups.filter(g => g.alive);
    for (const a of alive) for (const b of alive) {
      if (a.id >= b.id) continue;
      const near = [a.cell, ...a.towns.map(t => t.cell)].some(x => [b.cell, ...b.towns.map(t => t.cell)].some(y => hexSteps(x, y) <= 6));
      if (!near || (b.parent === a.id && this.day - b.born < 30)) continue; // rebels stay angry for a month
      const t = (a.ties[b.id] ||= { days: 0, n: 0, last: -99 });
      t.days++;
      if (t.days < 5 || this.day - t.last < Math.max(2, 8 - t.n)) continue; // trust grows with every trade
      const wa = this.wants(a), wb = this.wants(b);
      // what one side needs most, that the other has plenty of and doesn't need itself
      const pick = (want, giver, giverWants) => RES.filter(k => want[k] >= 1 && giver.res[k] >= 3 && giverWants[k] < want[k]).sort((x, y) => want[y] - want[x])[0];
      // with nothing the other needs, pay with what we have most of
      const spare = (g, w, not) => RES.filter(k => k !== not && g.res[k] >= 5 && w[k] < 1).sort((x, y) => g.res[y] - g.res[x])[0];
      let ka = pick(wa, b, wb), kb = pick(wb, a, wa);
      if (ka && !kb) kb = spare(a, wa, ka);
      if (kb && !ka) ka = spare(b, wb, kb);
      if (!ka || !kb || ka === kb) continue;
      a.res[ka] += 2; b.res[ka] -= 2; b.res[kb] += 2; a.res[kb] -= 2;
      t.n++; t.last = this.day; this.trades++; // kept by the lower-numbered group of the pair
      this.say(`traded 2 ${kb} for 2 ${ka} with #${b.id}`, a);
      this.say(`traded 2 ${ka} for 2 ${kb} with #${a.id}`, b);
    }
  }
  autoDay() { // a bot plays every group
    const g = this.groups[0];
    if (g.alive) { this.think(g); g.done = true; }
    this.endDay();
  }

  // ---- undo: save everything that changes during a day, and put it back ----
  snapshot() {
    return {
      game: { day: this.day, over: this.over, rebellions: this.rebellions, thefts: this.thefts, hungry: this.hungry, sumDev: this.sumDev, sumLand: this.sumLand, groupDays: this.groupDays, event: this.event, trades: this.trades, floods: this.floods, roads: this.roads, newRoad: this.newRoad },
      walks: new Map(this.walks), places: this.places.map(p => p.by),
      rand: this.rand.s, log: this.log.map(l => ({ ...l })),
      cells: this.board.cells.map(c => [c.owner, c.village, c.team, c.bridge, c.agent, c.flood, [...c.road]]),
      groups: this.groups.map(g => [g, copyAgent(g)]), robbers: this.robbers.map(r => [r, copyAgent(r)]),
    };
  }
  restore(s) {
    Object.assign(this, s.game);
    this.rand.s = s.rand; this.log = s.log.map(l => ({ ...l }));
    this.board.cells.forEach((c, i) => { let road; [c.owner, c.village, c.team, c.bridge, c.agent, c.flood, road] = s.cells[i]; c.road = new Set(road); });
    this.walks = new Map(s.walks); this.places.forEach((p, i) => { p.by = s.places[i]; });
    this.groups.length = s.groups.length; // rebels born since then are gone again
    for (const [a, copy] of [...s.groups, ...s.robbers]) {
      for (const k of Object.keys(a)) if (!(k in copy)) delete a[k];
      Object.assign(a, copyAgent(copy));
    }
    this.version++;
  }

  // ---- how good is this environment? ----
  scores(focus = 'all') {
    const days = Math.max(1, this.day);
    const dev = this.groupDays ? this.sumDev / this.groupDays : 0;
    const growth = Math.min(100, (100 * this.sumLand) / days / this.board.land.length * 2); // half the island counts as full marks
    const peace = Math.max(0, 100 - 12 * this.rebellions - 25 * this.groups.filter(g => !g.alive).length);
    const safety = Math.max(0, 100 - this.thefts / 2);
    return { dev, growth, peace, safety, total: FOCUS[focus].reduce((s, w, i) => s + w * [dev, growth, peace, safety][i], 0) };
  }
}
export const FOCUS = { all: [0.4, 0.25, 0.2, 0.15], dev: [1, 0, 0, 0], growth: [0, 1, 0, 0], peace: [0, 0, 1, 0], safety: [0, 0, 0, 1] };
