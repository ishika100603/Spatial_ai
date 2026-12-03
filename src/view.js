// Draws one board with Three.js.
import * as THREE from 'three';
import { R, rng } from './board.js';
import { makePieces } from './pieces.js';
import { tileTexture } from './textures.js';

const settings = { tall: 4 };
export const setTall = v => { settings.tall = v; };
// ---------- shared materials ----------
export const TERRAINS = ['forest', 'field', 'pasture', 'hills', 'mountain', 'desert', 'shore', 'sea'];
export const tops = {};
for (const t of TERRAINS) tops[t] = new THREE.MeshStandardMaterial({ map: tileTexture(t), roughness: t === 'sea' ? 0.4 : 0.9 });
const sideLand = new THREE.MeshStandardMaterial({ color: '#b8925f', roughness: 0.9 });
const sideSea = new THREE.MeshStandardMaterial({ color: '#3d7d98', roughness: 0.7 });
const pieceMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 });
const meepleMat = new THREE.MeshStandardMaterial({ roughness: 0.45 });
const riverMat = new THREE.MeshStandardMaterial({ color: '#3f95bd', roughness: 0.25 });
const bankMat = new THREE.MeshStandardMaterial({ color: '#d8c48c', roughness: 1 });
const roadMat = new THREE.MeshStandardMaterial({ color: '#f2e3b8', roughness: 1 });
const roadEdge = new THREE.MeshStandardMaterial({ color: '#8c6b3f', roughness: 1 });
for (const [m, n] of [[roadEdge, 1], [bankMat, 1], [roadMat, 2], [riverMat, 2]]) {
  m.polygonOffset = true; m.polygonOffsetFactor = -n; m.polygonOffsetUnits = -n; 
}
export const TEAM = ['#b3261e', '#1f5fa8', '#e0a91b', '#f2ede0'];
export const pieces = makePieces();
const hexGeo = new THREE.CylinderGeometry(R * 0.985, R * 0.985, 1, 6).translate(0, 0.5, 0);

// ---------- build the board ----------
let group = null, board = null;
export const topY = c => (c.kind === 'sea' ? 0.35 : c.kind === 'shore' ? 0.5 : 0.7 + (c.elev / 100) * settings.tall);

function edge(d) { // midpoint of a hex side
  const a = (-d * Math.PI) / 3, h = (R * Math.sqrt(3)) / 2;
  return new THREE.Vector2(Math.cos(a) * h, Math.sin(a) * h);
}

// Flat ribbon along a curve from a to b that bends through the tile centre
function ribbon(out, c, a, b, w, y) {
  const n = 10, pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, k = 1 - t;
    const x = k * k * a.x + t * t * b.x, z = k * k * a.y + t * t * b.y;
    let dx = -2 * k * a.x + 2 * t * b.x, dz = -2 * k * a.y + 2 * t * b.y;
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    pos.push(c.x + x - dz * w, y, c.z + z + dx * w, c.x + x + dz * w, y, c.z + z - dx * w);
    if (i < n) idx.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
  }
  const base = out.pos.length / 3;
  out.pos.push(...pos);
  out.idx.push(...idx.map(i => i + base));
}
// Vertical face where a river drops to a lower tile
function fall(out, c, d, w, y0, y1) {
  const e = edge(d), l = e.length(), nx = e.x / l, nz = e.y / l, o = 1.004;
  const base = out.pos.length / 3;
  for (const [s, y] of [[-1, y0], [1, y0], [-1, y1], [1, y1]]) out.pos.push(c.x + e.x * o - nz * w * s, y, c.z + e.y * o + nx * w * s);
  out.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base, base + 2, base + 1, base + 1, base + 2, base + 3);
}
function flat(out, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setIndex(out.idx);
  g.computeVertexNormals();
  const n = g.attributes.normal; // ribbons always face up
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  group.add(m);
}

export function buildView(theBoard) {
  board = theBoard;
  group = new THREE.Group();
  let rand = rng(1), curId = -1;
  const bag = {};
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const put = (kind, x, y, z, s = 1, ry = rand() * 6.28, color = null) => {
    M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(UP, ry), new THREE.Vector3(s, s, s));
    (bag[kind] ||= []).push([M.clone(), color, curId]);
  };

  // tiles
  for (const t of TERRAINS) {
    const list = board.cells.filter(c => c.terrain === t);
    if (!list.length) continue;
    const side = t === 'sea' ? sideSea : sideLand;
    const mesh = new THREE.InstancedMesh(hexGeo, [side, tops[t], side], list.length);
    list.forEach((c, i) => {
      M.makeScale(1, topY(c) + 0.5, 1).setPosition(c.x, -0.5, c.z);
      mesh.setMatrixAt(i, M);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.cells = list;
    group.add(mesh);
  }

  // rivers and roads, joined edge to edge
  const layers = { bank: { pos: [], idx: [] }, river: { pos: [], idx: [] }, edge: { pos: [], idx: [] }, road: { pos: [], idx: [] } };
  const O = new THREE.Vector2();
  const draw = (c, set, w, under, over, y) => {
    const ds = [...set];
    if (!ds.length) return;
    const runs = ds.length === 2 ? [[edge(ds[0]), edge(ds[1])]] : ds.map(d => [edge(d), O]);
    for (const [a, b] of runs) {
      ribbon(layers[under], c, a, b, w * 1.35, y);
      ribbon(layers[over], c, a, b, w, y + 0.015);
    }
  };
  for (const c of board.land) {
    const y = topY(c);
    curId = c.id;
    draw(c, c.river, 0.5, 'bank', 'river', y + 0.03);
    draw(c, c.road, 0.24, 'edge', 'road', y + 0.07);
    for (const d of c.river) {
      const n = c.nbrs[d];
      if (n && topY(n) < y) fall(layers.river, c, d, 0.5, y + 0.045, topY(n) + 0.02);
    }
    if (c.bridge) {
      const f = edge([...c.river][0]), e = { x: -f.y, y: f.x };
      put('bridge', c.x, y - 0.1, c.z, 1.3, -Math.atan2(e.y, e.x));
    }
  }
  flat(layers.bank, bankMat); flat(layers.river, riverMat); flat(layers.edge, roadEdge); flat(layers.road, roadMat);
  group.children.slice(-4).forEach(m => { m.userData.own = true; });

  // pieces
  const ways = c => [...c.river, ...c.road].map(edge);
  const clear = (c, x, z) => {
    if (c.token && Math.hypot(x, z) < 1.1) return false;
    for (const e of ways(c)) {
      const t = Math.max(0, Math.min(1, (x * e.x + z * e.y) / e.lengthSq()));
      if (Math.hypot(x - e.x * t, z - e.y * t) < 0.95) return false;
    }
    return true;
  };
  const scatter = (c, n, rMin, rMax, fn) => {
    for (let i = 0, k = 0; i < n * 5 && k < n; i++) {
      const a = rand() * 6.28, d = rMin + Math.sqrt(rand()) * (rMax - rMin), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (clear(c, x, z)) { fn(c.x + x, c.z + z); k++; }
    }
  };
  const town = (c, big) => {
    const y = topY(c);
    if (big) {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const e = edge(i), gate = c.road.has(i);
        put('tower', c.x + Math.sin(a) * 2.35, y, c.z + Math.cos(a) * 2.35, 0.95, 0);
        if (!gate) put('wall', c.x + e.x * 0.785, y, c.z + e.y * 0.785, 1.12, Math.atan2(e.x, e.y));
      }
      put('keep', c.x, y, c.z, 1.05, 0.5);
    } else put('church', c.x, y, c.z, 0.9, rand() * 6.28);
    const n = big ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + 0.4, d = big ? 1.4 : 1.55 + rand() * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d;
      let ok = true;
      for (const r of c.road) { const e = edge(r); if (Math.cos(a - Math.atan2(e.y, e.x)) > 0.93) ok = false; }
      if (ok) put(rand() < 0.5 ? 'houseA' : 'houseB', c.x + x, y, c.z + z, big ? 0.75 : 0.85, -a + Math.PI / 2);
    }
  };
  for (const c of board.cells) {
    const y = topY(c);
    curId = c.id; rand = rng(c.id * 977 + 5);
    if (c.village) { town(c, c.village === 'city'); continue; }
    switch (c.terrain) {
      case 'forest':
        scatter(c, 15, 0, 2.3, (x, z) => put(rand() < 0.65 ? 'pine' : 'tree', x, y, z, 0.7 + rand() * 0.55)); break;
      case 'mountain':
        put(rand() < 0.5 ? 'peakA' : 'peakB', c.x - 0.4, y, c.z - 0.3, 1.2 + rand() * 0.4);
        put('peakB', c.x + 1.15, y, c.z + 0.5, 0.75 + rand() * 0.2);
        put('peakA', c.x - 0.7, y, c.z + 1.35, 0.55 + rand() * 0.2);
        scatter(c, 4, 1.7, 2.4, (x, z) => put('rock', x, y, z, 0.7 + rand())); break;
      case 'field': // wild grain, until somebody owns the land
        if (c.owner < 0) scatter(c, 40, 0.1, 2.35, (x, z) => put('grain', x, y, z, 0.9 + rand() * 0.6));
        else for (const [px, pz] of [[-1, -0.95], [1, -0.95], [-1, 0.95], [1, 0.95]]) if (clear(c, px, pz)) put('wheat', c.x + px, y, c.z + pz, 0.85, 0);
        break;
      case 'pasture':
        scatter(c, 4, 0.8, 2, (x, z) => put('sheep', x, y, z, 1));
        scatter(c, 2, 1.6, 2.3, (x, z) => put('tree', x, y, z, 0.7 + rand() * 0.3)); break;
      case 'hills':
        put('clay', c.x - 0.7, y, c.z - 0.5, 1.5); put('clay', c.x + 0.9, y, c.z + 0.6, 1.25); put('clay', c.x - 0.3, y, c.z + 1.4, 0.9);
        scatter(c, 2, 1.6, 2.3, (x, z) => put('rock', x, y, z, 0.8 + rand() * 0.5)); break;
      case 'desert':
        scatter(c, 4, 0.2, 1.8, (x, z) => put('dune', x, y, z, 0.7 + rand() * 0.5));
        scatter(c, 2, 1, 2.3, (x, z) => put('scrub', x, y, z, 0.9 + rand() * 0.4)); break;
      case 'shore':
        scatter(c, 3, 0, 2.2, (x, z) => put('tree', x, y, z, 0.6 + rand() * 0.3)); break;
    }
  }
  for (const [kind, list] of Object.entries(bag)) {
    const mesh = new THREE.InstancedMesh(pieces[kind], pieceMat, list.length);
    list.forEach(([m], i) => mesh.setMatrixAt(i, m));
    mesh.userData.props = list;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  const view = group;
  view.userData.dispose = () => view.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
  return view;
}

// ---------- things that change during a run ----------
const borderGeo = new THREE.RingGeometry(R * 0.8, R * 0.95, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2);
const borderMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
const fogGeo = new THREE.CylinderGeometry(R, R, 0.3, 6);
const fogMat = new THREE.MeshStandardMaterial({ color: '#d9c79b', roughness: 1 });
export const PIN = { site: '#2f7d3b', rich: '#e8b923', danger: '#c0261c', prey: '#6d2c83', haunt: '#2b1a33', place: '#21a3b5' };
// flood water on low land after heavy rain
const floodGeo = new THREE.CylinderGeometry(R * 0.97, R * 0.97, 0.35, 6);
const floodMat = new THREE.MeshStandardMaterial({ color: '#4f9cc4', transparent: true, opacity: 0.72, roughness: 0.2 });
const tint = new THREE.Color(), m4 = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const glowGeo = new THREE.CylinderGeometry(R * 0.93, R * 0.93, 0.12, 6);
const glowMat = new THREE.MeshBasicMaterial({ color: '#ffe97a', transparent: true, opacity: 0.5, depthWrite: false });
const startMat = new THREE.MeshBasicMaterial({ color: '#fff0a0', transparent: true, opacity: 0.5, depthWrite: false });
const arrowGeo = new THREE.ConeGeometry(0.7, 1.5, 4).rotateX(Math.PI);
const arrowMat = new THREE.MeshBasicMaterial({ color: '#ffd92e' });
const ringGeo = new THREE.TorusGeometry(1.5, 0.16, 8, 36).rotateX(-Math.PI / 2);
const ringMat = new THREE.MeshBasicMaterial({ color: '#fffbe8' });
// the planner's view: how much the robot values each tile it knows
const heatGeo = new THREE.CylinderGeometry(R * 0.9, R * 0.9, 0.1, 6);
const heatMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false });
const LOW = new THREE.Color('#c0261c'), MID = new THREE.Color('#f2d14b'), HIGH = new THREE.Color('#2f9e44');
const goalMat = new THREE.LineBasicMaterial({ color: PIN.prey });
const teamMats = {};
const teamMat = c => (teamMats[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }));

function dynamicMesh(geo, mat, n, color = true) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  if (color) m.setColorAt(0, tint.set('#fff'));
  m.count = 0; m.frustumCulled = false;
  return m;
}

// Shows a Game through the eyes of one group (viewer), or everything (viewer = null)
export class GameView {
  constructor(scene, game) {
    this.scene = scene; this.game = game;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.border = dynamicMesh(borderGeo, borderMat, 300);
    this.fog = dynamicMesh(fogGeo, fogMat, 700, false);
    this.glow = dynamicMesh(glowGeo, glowMat, 8, false);
    this.starts = dynamicMesh(glowGeo, startMat, 200, false);
    this.arrows = dynamicMesh(arrowGeo, arrowMat, 200, false);
    this.root.add(this.arrows);
    this.targets = [];
    this.pins = dynamicMesh(pieces.pin, meepleMat, 300);
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.visible = false;
    this.heat = dynamicMesh(heatGeo, heatMat, 400);
    this.goals = new THREE.LineSegments(new THREE.BufferGeometry(), goalMat);
    this.goals.frustumCulled = false;
    this.flood = dynamicMesh(floodGeo, floodMat, 300, false);
    this.marks = dynamicMesh(pieces.pin, meepleMat, 12); // landmarks: big gold pins (team colour once claimed)
    this.root.add(this.border, this.fog, this.glow, this.starts, this.pins, this.ring, this.heat, this.goals, this.flood, this.marks);
    this.actors = new Map();
    this.viewer = null; this.reveal = false; this.memory = false; this.startKnown = null;
    this.rebuild();
  }
  actor(a) {
    let g = this.actors.get(a);
    if (g) return g;
    g = new THREE.Group();
    const color = a.kind === 'robber' ? '#3b332f' : TEAM[a.id];
    const n = a.kind === 'robber' ? 1 : 3; // a small crowd stands for a people on the move
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(pieces.meeple, teamMat(color));
      m.castShadow = true;
      m.position.set([0, -0.75, 0.75][i], 0, [0, 0.45, 0.45][i]);
      m.scale.setScalar(i ? 0.75 : 1);
      g.add(m);
    }
    g.scale.setScalar(a.kind === 'robber' ? 1.8 : 1.6);
    g.userData.actor = a;
    this.root.add(g);
    this.actors.set(a, g);
    return g;
  }
  rebuild() {
    if (this.board) { this.root.remove(this.board); this.board.userData.dispose(); }
    this.board = buildView(this.game.board);
    this.root.add(this.board);
    this.version = this.game.version; this.fogKey = null;
  }
  knows(c) {
    if (this.startKnown) return this.startKnown.has(c);
    return !this.viewer || this.reveal || this.viewer.known.has(c) || c.kind !== 'land';
  }
  sync() {
    if (this.version !== this.game.version) this.rebuild();
    const g = this.viewer, cells = this.game.board.cells;
    const key = (this.startKnown ? 's' : '') + (g && !this.reveal ? g.id + ':' + g.known.size : 'all') + ':' + this.game.day + ':' + this.game.places.map(p => p.by).join();
    if (key !== this.fogKey) {
      this.fogKey = key;
      this.board.traverse(o => {
        if (!o.userData.props) return;
        o.userData.props.forEach(([m, , id], i) => o.setMatrixAt(i, id < 0 || this.knows(cells[id]) ? m : ZERO));
        o.instanceMatrix.needsUpdate = true;
      });
      let n = 0, b = 0;
      for (const c of cells) {
        if (!this.knows(c)) this.fog.setMatrixAt(n++, m4.makeTranslation(c.x, topY(c) + 0.25, c.z));
        else if (c.owner >= 0) { this.border.setMatrixAt(b, m4.makeTranslation(c.x, topY(c) + 0.06, c.z)); this.border.setColorAt(b++, tint.set(TEAM[c.owner])); }
      }
      this.fog.count = n; this.fog.instanceMatrix.needsUpdate = true;
      let f = 0, k = 0;
      for (const c of this.game.board.land) if (c.flood > this.game.day && this.knows(c) && f < 300) this.flood.setMatrixAt(f++, m4.makeTranslation(c.x, topY(c) + 0.12, c.z));
      this.flood.count = f; this.flood.instanceMatrix.needsUpdate = true;
      for (const p of this.game.places) {
        if (!this.knows(p.cell) || this.startKnown) continue;
        this.marks.setMatrixAt(k, m4.makeScale(1.7, 1.7, 1.7).setPosition(p.cell.x - 1.3, topY(p.cell), p.cell.z + 1.1));
        this.marks.setColorAt(k++, tint.set(p.by >= 0 ? TEAM[p.by] : PIN.place));
      }
      this.marks.count = k; this.marks.instanceMatrix.needsUpdate = true; if (this.marks.instanceColor) this.marks.instanceColor.needsUpdate = true;
      this.border.count = b; this.border.instanceMatrix.needsUpdate = true; this.border.instanceColor.needsUpdate = true;
    }
    let p = 0;
    if (g && this.memory) for (const [c, l] of g.landmarks) {
      if (p >= 300) break;
      this.pins.setMatrixAt(p, m4.makeTranslation(c.x + 1.2, topY(c), c.z - 1));
      this.pins.setColorAt(p++, tint.set(PIN[l.type]));
    }
    const seg = [];
    if (g && this.memory) for (const r of this.game.robbers) {
      if (!this.reveal && !this.game.visible(g, r.cell)) continue; // only robbers we can see
      for (const [c, l] of r.landmarks) {
        if (p >= 300 || l.type !== 'prey') continue;
        this.pins.setMatrixAt(p, m4.makeTranslation(c.x - 1.2, topY(c), c.z - 1));
        this.pins.setColorAt(p++, tint.set(PIN.prey));
      }
      for (const c of r.haunts?.keys() || []) { // robbers learn: where it stole before
        if (p >= 300) break;
        this.pins.setMatrixAt(p, m4.makeTranslation(c.x, topY(c), c.z + 1.4));
        this.pins.setColorAt(p++, tint.set(PIN.haunt));
      }
      if (r.goal && r.goal !== r.cell) seg.push(r.cell.x, topY(r.cell) + 1.2, r.cell.z, r.goal.x, topY(r.goal) + 1.2, r.goal.z);
    }
    this.goals.geometry.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    this.goals.visible = seg.length > 0;
    this.pins.count = p; this.pins.instanceMatrix.needsUpdate = true; this.pins.instanceColor.needsUpdate = true;
  }
  // U: Map of tile -> value from Game.plan, or null to clear
  showPlan(U) {
    let n = 0;
    if (U && U.size) {
      const vals = [...U.values()], lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
      for (const [c, v] of U) {
        if (n >= 400) break;
        const t = (v - lo) / span;
        this.heat.setMatrixAt(n, m4.makeTranslation(c.x, topY(c) + 0.1, c.z));
        this.heat.setColorAt(n++, t < 0.5 ? tint.copy(LOW).lerp(MID, t * 2) : tint.copy(MID).lerp(HIGH, t * 2 - 1));
      }
    }
    this.heat.count = n; this.heat.instanceMatrix.needsUpdate = true;
    if (this.heat.instanceColor) this.heat.instanceColor.needsUpdate = true;
  }
  highlight(list, mesh = this.glow) {
    list.forEach((c, i) => mesh.setMatrixAt(i, m4.makeTranslation(c.x, topY(c) + 0.12, c.z)));
    mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true;
    this.targets = list;
  }
  // t: 0..1 of the move from yesterday's tile to today's
  animate(t, time) {
    glowMat.opacity = 0.5 + 0.2 * Math.sin(time * 4);
    const small = this.startKnown ? 0.8 : 1;
    this.targets.forEach((c, i) => this.arrows.setMatrixAt(i, m4.makeScale(small, small, small).setPosition(c.x, topY(c) + (this.startKnown ? 2.2 : 3.6) + 0.4 * Math.sin(time * 4), c.z)));
    this.arrows.count = this.targets.length; this.arrows.instanceMatrix.needsUpdate = true;
    const ease = t * t * (3 - 2 * t), g = this.game;
    for (const a of [...g.groups, ...g.robbers]) {
      const o = this.actor(a), f = a.from, c = a.cell;
      o.visible = !this.startKnown && (a.kind === 'robber' || a.alive) && (!this.viewer || this.reveal || a === this.viewer || (!this.startKnown && g.visible(this.viewer, c)));
      const out = c.village || c.terrain === 'mountain' ? 2.1 : 0;
      o.position.set(f.x + (c.x - f.x) * ease + out * 0.5, topY(f) + (topY(c) - topY(f)) * ease + (f === c ? 0 : Math.sin(ease * Math.PI) * 1.6), f.z + (c.z - f.z) * ease + out);
    }
    const v = this.viewer;
    this.ring.visible = !!v && v.alive && !this.startKnown;
    if (this.ring.visible) { const p = this.actor(v).position; this.ring.position.set(p.x, p.y + 0.2, p.z + 0.2); }
  }
  dispose() {
    this.board.userData.dispose();
    for (const m of [this.arrows, this.border, this.fog, this.glow, this.starts, this.pins, this.heat, this.flood, this.marks]) m.dispose();
    this.goals.geometry.dispose();
    this.scene.remove(this.root);
  }
}
