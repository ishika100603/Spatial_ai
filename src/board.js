// Turns real Manhattan data + a random seed into a board layout (no graphics here).
export const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const R = 3; // hex radius: 1 unit = 100 m
export const key = (q, r) => q + ',' + r;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise2(rand) {
  const g = Array.from({ length: 4096 }, rand);
  const at = (x, y) => g[((x & 63) << 6) | (y & 63)];
  const s = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j);
    const a = at(i, j) * (1 - u) + at(i + 1, j) * u;
    const b = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u;
    return a * (1 - v) + b * v;
  };
}

// Cheapest path; cost(a, b) may return Infinity. The frontier is small enough for a linear scan.
function findPath(cells, start, isGoal, cost) {
  const dist = new Map([[start, 0]]), prev = new Map(), done = new Set();
  for (;;) {
    let cur = null, best = Infinity;
    for (const [c, d] of dist) if (!done.has(c) && d < best) { best = d; cur = c; }
    if (!cur) return null;
    if (isGoal(cur)) {
      const path = [cur];
      while (prev.has(path[0])) path.unshift(prev.get(path[0]));
      return path;
    }
    done.add(cur);
    for (const n of cur.nbrs) {
      if (!n) continue;
      const d = best + cost(cur, n);
      if (d < (dist.get(n) ?? Infinity)) { dist.set(n, d); prev.set(n, cur); }
    }
  }
}

function connect(path, field) {
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1], d = a.nbrs.indexOf(b);
    a[field].add(d);
    if (b.kind === 'land') b[field].add((d + 3) % 6);
  }
}

// ---- genome: everything that defines one environment ----
export const LIMITS = { mountains: [0.04, 0.22], rivers: [0, 9], robbers: [0, 6], desert: [0, 0.3], forest: [0.3, 1], hills: [0.3, 1], food: [0.3, 1] };
export function randomGenome(seed) {
  const rand = rng(seed * 31 + 5), g = { seeds: {} };
  for (const k of ['land', 'rivers', 'robbers']) g.seeds[k] = Math.floor(rand() * 1e6);
  g.mountains = 0.08 + rand() * 0.07; g.rivers = 2 + Math.floor(rand() * 4); g.robbers = 2 + Math.floor(rand() * 3);
  g.desert = 0.06 + rand() * 0.1; g.forest = 0.5 + rand() * 0.3; g.hills = 0.5 + rand() * 0.3; g.food = 0.5 + rand() * 0.3;
  return g;
}
const WORDS = {
  mountains: ['Fewer mountains', 'More mountains'], rivers: ['Fewer rivers', 'More rivers'], robbers: ['Fewer robbers', 'More robbers'],
  desert: ['Less desert', 'More desert'], forest: ['Less forest', 'More forest'], hills: ['Fewer hills', 'More hills'], food: ['Less food land', 'More food land'],
};
export const STEP = { mountains: 0.03, rivers: 2, robbers: 1, desert: 0.05, forest: 0.15, hills: 0.15, food: 0.15 };
const MOVES = { land: 'New land mix', rivers: 'Rivers moved', robbers: 'Robbers moved' };
// Change one thing and describe it in plain words
export function mutate(genome, rand) {
  for (;;) {
    const g = structuredClone(genome);
    if (rand() < 0.4) {
      const k = Object.keys(MOVES)[Math.floor(rand() * 3)];
      g.seeds[k] = Math.floor(rand() * 1e6);
      return { genome: g, change: MOVES[k] };
    }
    const keys = Object.keys(STEP), k = keys[Math.floor(rand() * keys.length)], up = rand() < 0.5 ? 1 : 0;
    const v = Math.max(LIMITS[k][0], Math.min(LIMITS[k][1], g[k] + (up ? 1 : -1) * STEP[k]));
    if (Math.abs(v - g[k]) < 1e-6) continue;
    g[k] = v;
    return { genome: g, change: WORDS[k][up] };
  }
}

export function makeBoard(world, genome) {
  const rLand = rng(genome.seeds.land), noise = [0, 1, 2, 3, 4, 5].map(() => noise2(rLand));
  const cells = world.cells.map(([q, r, kind, elev, relief, lon, lat], id) => ({
    id, q, r, kind, elev, relief, lon, lat,
    x: R * Math.sqrt(3) * (q + r / 2), z: R * 1.5 * r,
    terrain: kind, river: new Set(), road: new Set(), bridge: false, village: null, team: -1, owner: -1, agent: null, start: false,
  }));
  const map = new Map(cells.map(c => [key(c.q, c.r), c]));
  for (const c of cells) c.nbrs = DIRS.map(d => map.get(key(c.q + d[0], c.r + d[1])));
  const land = cells.filter(c => c.kind === 'land');
  const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  for (const c of land) c.coast = c.nbrs.some(n => !n || n.kind !== 'land');

  // Mountains prefer ground that is really high and steep
  const rough = c => (c.elev / 62 + c.relief / 65) * 0.6 + noise[0](c.x / 8, c.z / 8) * 1.6;
  [...land].sort((a, b) => rough(b) - rough(a)).slice(0, Math.round(land.length * genome.mountains)).forEach(c => { c.terrain = 'mountain'; });

  // Desert patches
  const dry = c => noise[1](c.x / 9, c.z / 9);
  land.filter(c => c.terrain === 'land').sort((a, b) => dry(b) - dry(a)).slice(0, Math.round(land.length * genome.desert)).forEach(c => { c.terrain = 'desert'; });

  // Everything else: the strongest of four patchy noises
  const pick = [['forest', genome.forest, 2], ['hills', genome.hills, 3], ['pasture', genome.food, 4], ['field', genome.food, 5]];
  for (const c of land) {
    if (c.terrain !== 'land') continue;
    let best = -1;
    for (const [t, w, i] of pick) {
      const v = noise[i](c.x / 6.5 + i * 7, c.z / 6.5) + w * 0.6 + (t === 'hills' ? c.relief / 400 : 0);
      if (v > best) { best = v; c.terrain = t; }
    }
  }

  // Rivers run from inland springs downhill to the sea
  const rand = rng(genome.seeds.rivers), springs = [];
  for (let i = 0; i < 400 && springs.length < genome.rivers; i++) {
    const c = land[Math.floor(rand() * land.length)];
    if (c.coast || c.terrain === 'mountain' || c.elev < 8 || springs.some(s => gap(s, c) < 22)) continue;
    springs.push(c);
  }
  for (const s of springs) {
    const path = findPath(cells, s, c => c.kind === 'sea', (a, b) => (b.terrain === 'mountain' ? 40
      : 1 + Math.max(0, b.elev - a.elev) * 0.6 + noise[2](b.x / 3, b.z / 3) * 5 + (b.river.size ? -0.9 : 0)));
    if (!path) continue;
    for (const c of path) if (c.terrain === 'mountain') c.terrain = 'forest';
    connect(path, 'river');
  }

  // Rich tiles give double, but nobody knows until they visit
  const rich = rng(genome.seeds.land + 9);
  for (const c of land) c.rich = rich() < 0.2 && c.terrain !== "desert";

  // Where robbers begin
  const rr = rng(genome.seeds.robbers);
  const lairs = [];
  for (let i = 0; i < 1000 && lairs.length < genome.robbers; i++) {
    const c = land[Math.floor(rr() * land.length)];
    if (c.river.size || c.coast || lairs.some(o => gap(o, c) < 25)) continue;
    lairs.push(c);
  }
  return { genome, cells, land, lairs, map };
}