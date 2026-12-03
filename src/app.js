import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import world from '../data/world.js';
import gallery from '../data/gallery.js';
import { makeBoard, randomGenome, mutate, rng, STEP } from './board.js';
import { Game, YEAR, RES, COST, CHANCE, BAD_LIMIT, GIVES, HEX_KM, RULES, FADE_DAYS, food, hexSteps, expectedDays } from './game.js';
import { GameView, setTall, TERRAINS, tops, TEAM, topY } from './view.js';
import { dotTexture, woodTexture } from './textures.js';
import { toggleMusic } from './music.js';
import { drawChart } from './chart.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const newSeed = () => 1 + Math.floor(Math.random() * 1e6);
const state = {
  mode: 'play', tall: 4, day: Number(params.get('day') ?? 90), genome: randomGenome(Number(params.get('seed')) || newSeed()),
  slots: [], dice: Number(params.get('dice')) || newSeed(), round: 1, focus: 'all', phase: 'pick', auto: false, clock: 0, t: 1, follow: true,
  players: Number(params.get('players')) === 2 ? 2 : 1, turn: 0, speed: 1, plan: false,
  // extra rules, all on unless the link says ?rules=classic or lists some (?rules=roads,flood)
  rules: new Set(params.get('rules') === 'classic' ? [] : params.get('rules') ? params.get('rules').split(',').filter(k => k in RULES) : Object.keys(RULES)),
  cost: 1, // Evolve: points each change to the land costs
};
if (params.get('env')) state.genome = gallery.find(g => g.id === params.get('env'))?.genome || state.genome;
const game = () => state.slots[0].game, view = () => state.slots[0].view;
// people at the table (1 or 2); everyone else is a bot
const humans = () => game().groups.filter(g => !g.bot);
const me = () => humans()[state.turn] ?? game().groups[0];

const NAME = { forest: 'Forest', field: 'Fields', pasture: 'Pasture', hills: 'Hills', mountain: 'Mountains', desert: 'Desert', sea: 'Sea', shore: 'Far shore' };
const ROLLS = [['3, 4', 'forest'], ['5, 6', 'pasture'], ['7', 'desert'], ['8, 9', 'field'], ['10, 11', 'hills'], ['2, 12', 'mountain']];
const COLOR = { forest: '#4f7a3d', pasture: '#93b552', desert: '#e2cb96', field: '#d9b449', hills: '#c27d4e', mountain: '#9a8f7f' };
const COLORS = ['Red', 'Blue', 'Yellow', 'White'];
// "We" with one player; "Red"/"Blue" with two; rebels by colour
function who(id) {
  const g = game().groups[id];
  if (g && !g.bot) return state.players === 1 ? 'We' : COLORS[id];
  return id === 0 && state.mode !== 'play' ? 'The bot' : `${COLORS[id]} rebels`;
}
const ICON = { lumber: '🪵', brick: '🧱', wool: '🧶', ore: '🪨', meat: '🍖', grain: '🌾' };
// autoplay speed: 1× is about 3 seconds a day, slow enough to read the robot's captions
const pace = () => (state.auto ? 2 / state.speed : 1);
const CAP = s => s[0].toUpperCase() + s.slice(1);

// ---------- stage ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: params.has('rec') });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#e9d6ae');
scene.fog = new THREE.Fog('#e9d6ae', 230, 520);
const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 900);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxPolarAngle = 1.38; controls.minDistance = 10; controls.maxDistance = 300;
// pair: Choose shows both boards from straight above (a plan), uptown at the top
const VIEWS = { board: [[-52, 82, 140], [-10, 0, 12]], pair: [[1.5, 282, 7], [2, 0, 7]], plan: [[3.5, 290, 7], [4, 0, 7]], low: [[-150, 16, 46], [10, 0, 6]] };
// Choose: each map moves left, so its score card fits on its right
const PAIR_SHIFT = 95;
function aimCamera(i) {
  if (state.mode !== 'choose') return;
  const w = innerWidth / 2;
  camera.setViewOffset(w, innerHeight, PAIR_SHIFT, 0, w, innerHeight);
}
let glide = null;
function setView(name) {
  const [p, t] = VIEWS[name];
  glide = { p: new THREE.Vector3(...p), t: new THREE.Vector3(...t) };
}
function lookAt(c, near = false) {
  const t = new THREE.Vector3(c.x, topY(c), c.z);
  const p = near || glide ? t.clone().add(new THREE.Vector3(-8, 25, 30)) : camera.position.clone().add(t).sub(controls.target);
  glide = { p, t };
}
const hemi = new THREE.HemisphereLight('#fff3d6', '#8a6a45', 1.15);
const sun = new THREE.DirectionalLight('#ffe2b0', 3);
sun.position.set(-70, 95, 45);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -135, right: 135, top: 85, bottom: -85, near: 1, far: 330 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
scene.add(hemi, sun);
const table = new THREE.Mesh(new THREE.PlaneGeometry(900, 700), new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.75 }));
table.rotation.x = -Math.PI / 2; table.position.y = -0.6; table.receiveShadow = true;
scene.add(table);

// ---------- weather (real, historic) ----------
const DROPS = 2200, dropPos = new Float32Array(DROPS * 3);
for (let i = 0; i < DROPS; i++) dropPos.set([(Math.random() - 0.5) * 240, Math.random() * 60, (Math.random() - 0.5) * 100], i * 3);
const dropGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
const dropMat = new THREE.PointsMaterial({ size: 0.4, map: dotTexture(), transparent: true, opacity: 0.8, depthWrite: false });
const drops = new THREE.Points(dropGeo, dropMat);
drops.frustumCulled = false;
scene.add(drops);
let depth = 0, fallSpeed = 0;
const snowOn = world.weather.map(([, t, , s]) => (depth = Math.max(0, depth + s - Math.max(0, t) * 0.6)));
function showWeather() {
  const g = game(), i = (g.startDay + g.day) % world.weather.length, [date, t] = world.weather[i];
  const kind = g.snow ? 'Snow' : g.rain ? 'Rain' : 'Clear', wet = kind !== 'Clear';
  const flooded = g.board.land.some(c => c.flood > g.day), season = g.rules.has('seasons') && !g.growing ? ' · Winter: half harvest' : '';
  $('weather').textContent = `${new Date(date + 'T12:00').toLocaleDateString('en', { month: 'short', day: 'numeric' })} · ${flooded ? 'Flooding' : kind} · ${Math.round(t)}°C${season}`;
  drops.visible = wet;
  dropMat.color.set(g.snow ? '#fff' : '#8fb4c8'); dropMat.size = g.snow ? 0.6 : 0.3; fallSpeed = g.snow ? 7 : 42;
  sun.intensity = wet ? 1.8 : 3; hemi.intensity = wet ? 1.4 : 1.15;
  const sky = new THREE.Color(wet ? '#c3c5bd' : t < 5 ? '#dcdcd2' : '#e9d6ae');
  scene.background.copy(sky); scene.fog.color.copy(sky);
  const white = Math.min(0.4, snowOn[i] / 12 + (g.snow ? 0.1 : 0));
  for (const k of TERRAINS) if (k !== 'sea') { tops[k].emissive.set('#fff'); tops[k].emissiveIntensity = white; }
}

// ---------- games on stage ----------
function stage(list, auto) {
  for (const s of state.slots) s.view.dispose();
  state.slots = list.map(([genome, change = '']) => {
    const g = new Game(makeBoard(world, genome), world, { dice: state.dice, startDay: state.day, rules: [...state.rules] });
    if (auto) g.autoStart();
    return { genome, change, game: g, view: new GameView(scene, g) };
  });
  state.clock = 0; state.t = 1; setAuto(false);
  $('big').hidden = true;
  if (auto) for (const s of state.slots) s.view.sync();
  showWeather();
}
function newGame() {
  state.dice = params.get('dice') && !state.used ? state.dice : newSeed();
  state.used = true;
  stage([[state.genome]], false);
  state.phase = 'pick'; state.turn = 0; mood.clear(); clearPops(); saved = null;
  state.assist = new Set(params.get('dice') && state.dice === Number(params.get('dice')) ? ['fixed dice from the link'] : []); state.robotDays = 0;
  const g = game(), v = view(), ok = g.board.land.filter(c => g.canStart(c));
  v.startKnown = new Set(g.board.cells.filter(c => c.kind !== 'land' || c.coast)); // seen from the ship
  v.sync(); v.highlight(ok, v.starts);
  setView('board');
  refresh();
}
function begin(c) {
  const g = game(), v = view();
  Object.assign(g.start(c), { hints: HINTS, hintDays: [], undoLeft: UNDOS, undos: [], trust: 0 });
  if (humans().length < state.players) { // the next player lands
    v.highlight(g.board.land.filter(x => g.canStart(x)), v.starts); v.sync();
    message(`${COLORS[humans().length]}: choose a glowing coast tile to land on.`);
    return;
  }
  v.startKnown = null; state.turn = 0; v.viewer = me();
  v.highlight([], v.starts); v.sync();
  state.phase = 'roll';
  message(state.players === 2 ? `${who(me().id)} goes first. Roll the dice.` : 'Roll the dice to begin.');
  lookAt(me().cell, true);
  refresh();
}

// ---------- a day ----------
const PIP = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const face = n => `<svg viewBox="0 0 30 30">${PIP[n].map(i => `<circle cx="${7 + (i % 3) * 8}" cy="${7 + Math.floor(i / 3) * 8}" r="2.9"/>`).join('')}</svg>`;
const showDice = r => { $('d1').innerHTML = face(r[0]); $('d2').innerHTML = face(r[1]); };
let tumble = null;
function rollDice() {
  if (state.phase !== 'roll' || state.mode !== 'play') return;
  state.phase = 'rolling';
  refresh();
  tumble = { left: params.has('rec') ? 0.35 : state.auto ? 0.35 * pace() : 0.9, next: 0 };
}
function landed() {
  const g = me(), o = game().roll(g), G = game();
  showDice(g.roll);
  state.phase = 'move';
  const land = NAME[o.land], name = state.players === 2 ? who(g.id) + ': ' : '';
  if (!o.cells.length) message(`${name}${o.sum}: ${land}. None next to us, so we stay.`);
  else if (o.road) message(`${name}${o.sum}: ${land}. None next to us, but we can follow the road${state.auto ? '.' : ', or stay.'}`);
  else if (o.forced) message(`${name}7: we must go to the desert.${o.cells.length > 1 ? ' Choose which one.' : ''}`);
  else message(state.auto ? `${name}${o.sum}: ${land}.` : `${name}${o.sum}: ${land}. Click a glowing tile, or stay.`);
  view().highlight(o.cells);
  // the robot's thinking: shown when it plays, or as a hint when "Show plan" is on
  const smart = o.cells.length ? G.advise(g) : null; // the full 24-roll planner
  let pick = smart;
  if (state.auto && o.cells.length && !o.forced) {
    // On autoplay the robot plays short-sighted (best tile right now) and keeps its planner as hints.
    // It asks for one only when it is in trouble and its quick idea differs from the planner's.
    const quick = quickPick(g);
    const trouble = (g.dev < g.need && G.day >= g.calm) || g.foodDays < 3;
    if (quick !== smart && Math.random() < g.trust) caption(`Robot: trusting its planner (learned from ${g.undos.length} undo${g.undos.length === 1 ? '' : 's'}): ${explain(G, g, smart)}`);
    else if (quick !== smart && trouble && g.hints > 0) {
      useHint(g);
      caption(`Robot used hint ${HINTS - g.hints} of ${HINTS} (day ${G.day + 1}): ${explain(G, g, smart)}`);
    } else { pick = quick; caption('Robot: ' + explain(G, g, pick)); }
  } else if (state.auto) caption('Robot: ' + explain(G, g, o.forced && !pick ? o.cells[0] : pick));
  else if (state.plan) { state.assist.add('plan shown'); caption('Robot would say: ' + explain(G, g, o.forced && !pick ? o.cells[0] : pick)); }
  else caption('');
  showPlan(g, pick);
  refresh();
  const f = pace();
  if (!o.cells.length) later(state.auto ? 0.6 * f : 1.3, () => go(null));
  else if (o.forced && o.cells.length === 1) later(state.auto ? 0.6 * f : 1.3, () => go(o.cells[0]));
  else if (state.auto) later(0.9 * f, () => go(pick));
}
// ---------- why the robot does what it does ----------
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const heading = (a, b) => COMPASS[(Math.round(Math.atan2(b.z - a.z, b.x - a.x) / (Math.PI / 4)) + 8) % 8]; // board x points uptown
const lower = t => NAME[t].toLowerCase();
function reasons(G, g, c) {
  const P = g.plan, p = P?.why.get(c);
  if (!p) return [];
  const out = [], gives = Object.keys(GIVES[c.terrain]);
  if (p.settle > 0) out.push('it is a good place for a settlement');
  if (p.need >= 1.5 && gives.length) {
    const foodish = gives.some(k => k === 'meat' || k === 'grain');
    if (foodish && g.foodDays < 8) out.push(`it gives food, and we only have ${Math.floor(g.foodDays)} days left`);
    else out.push(`it gives ${gives.join(' and ')}, which we need for ${gives.includes('ore') ? 'a city' : g.towns.length ? 'our next building' : 'our first settlement'}`);
  }
  if (p.rich) out.push('it is rich land and gives double');
  if (p.claim) out.push('stepping there claims land next to ours');
  if (p.explore >= 1.6) out.push('we can see unknown land from there');
  return out;
}
function explain(G, g, choice) {
  const o = g.options, P = g.plan, roll = `Rolled ${o.sum} → ${NAME[o.land]}.`;
  if (!o.cells.length) return `${roll} No ${lower(o.land)} next to us, so we wait here.`;
  if (o.forced) return `${roll} A 7 forces us into the desert. It gives nothing.`;
  if (o.road && !choice) return `${roll} No ${lower(o.land)} next to us. The road leads nowhere better, so we stay.`;
  if (o.road) return `${roll} No ${lower(o.land)} next to us, so we follow the road ${heading(g.cell, choice)}.`;
  if (!P) return roll;
  // what the robot is ultimately heading for: the most valuable known tile nearby
  let goal = null;
  for (const [c, v] of P.gain) if (c !== g.cell && (!goal || v > P.gain.get(goal))) goal = c;
  const goalText = goal && `${P.why.get(goal).settle > 0 ? 'a good settlement site' : (P.why.get(goal).rich ? 'rich ' : '') + lower(goal.terrain)} ${hexSteps(g.cell, goal)} tiles away`;
  if (!choice) {
    const r = reasons(G, g, g.cell);
    const danger = o.cells.some(c => P.why.get(c)?.danger < 0);
    return `${roll} Staying put: ${danger ? 'the ' + lower(o.land) + ' next door is near robbers' : r[0] || `no ${lower(o.land)} next door is worth the move`}.`;
  }
  const r = reasons(G, g, choice);
  if (o.cells.some(c => c !== choice && P.why.get(c)?.danger < 0) && !(P.why.get(choice)?.danger < 0)) r.push('it keeps us away from robbers');
  return `${roll} Moving ${heading(g.cell, choice)} to the ${lower(o.land)}: ${r.length ? r.slice(0, 2).join(', and ') : `on the way to ${goalText}`}.`;
}
// ---------- hints: three per player per game ----------
const HINTS = 3;
function quickPick(g) { // short-sighted: the tile that pays most today
  const o = g.options, gain = c => g.plan.gain.get(c) ?? -Infinity;
  const best = o.cells.reduce((a, b) => (gain(b) > gain(a) ? b : a));
  return gain(best) > gain(g.cell) ? best : null;
}
function useHint(g) {
  g.hints--; g.hintDays.push(game().day + 1);
}
// ---------- undo: take a move back (same roll), but people grumble ----------
// People don't forget a revolt, a split or a group dying out: those days can't be undone
const unforgettable = (G, s) => G.rebellions > s.snap.game.rebellions || G.groups.length > s.snap.groups.length || G.groups.some(g => !g.alive && s.snap.groups.find(([x]) => x === g)?.[1].alive);
const UNDOS = 3, GRUMBLE = 4;
let saved = null; // { snap, id, turn, quick, smart, dev, people, day }
function undo(byRobot = false) {
  if (!saved || state.phase === 'rolling' || state.phase === 'over' || state.phase === 'move' && !byRobot) return false;
  const G = game(), s = saved, a = G.groups[s.id];
  if (unforgettable(G, s)) return false;
  if (!byRobot && !(a.undoLeft > 0)) return false;
  G.restore(s.snap);
  saved = null; clearPops(); timers = [];
  if (!byRobot) a.undoLeft--;
  a.undos.push(G.day + 1);
  a.grumble = (a.grumble || 0) + GRUMBLE; G.measure(a);
  state.turn = s.turn; switchTo(a); view().rebuild(); view().sync();
  state.phase = 'move'; $('big').hidden = true;
  for (const x of [...G.groups, ...G.robbers]) x.from = x.cell;
  view().highlight(a.options.cells); showDice(a.roll);
  message(`${who(a.id)} took the move back. Same roll: ${a.options.sum} → ${NAME[a.options.land]}. ${byRobot ? '' : 'Pick again.'}`);
  refresh();
  return true;
}
function hint() {
  const a = me(), G = game();
  if (state.phase !== 'move' || !a.options?.cells.length || a.hints <= 0 || state.auto) return;
  useHint(a);
  const pick = G.advise(a);
  caption(`Hint ${HINTS - a.hints} of ${HINTS}: ${explain(G, a, a.options.forced && !pick ? a.options.cells[0] : pick)}`);
  showPlan(a, pick, true);
  refresh();
}
function showPlan(g, pick, force = false) {
  const v = view();
  if ((!state.plan && !force) || !g.plan) { v.showPlan(null); unpin('pick'); $('planKey').hidden = true; return; }
  v.showPlan(g.plan.U);
  $('planKey').hidden = false;
  if (pick) pin('pick', pick, 'robot’s pick'); else unpin('pick');
}
const caption = t => { $('why').textContent = t; $('why').hidden = !t; };
let timers = [];
const later = (sec, fn) => timers.push({ left: sec, fn });
function go(c, replay = false) {
  const g = game(), a = me(), hs = humans();
  if (state.phase !== 'move' || !a.options || (c && !a.options.cells.includes(c))) return;
  if (state.auto && !replay) state.robotDays++;
  const snap = g.snapshot(), quick = state.auto && a.options.cells.length && !a.options.forced ? quickPick(a) : undefined;
  const smart = quick !== undefined ? g.advise(a) : undefined, dev = a.dev, people = a.people, thefts = g.thefts;
  if (!g.move(a, c)) return;
  saved = { snap, id: a.id, turn: state.turn, chose: c, quick, smart, dev, people, thefts, replay };
  view().highlight([]); view().showPlan(null); unpin('pick');
  for (const h of hs) if (h !== a) h.from = h.cell; // only the mover animates
  a.done = true;
  if (state.auto) { const n = a.towns.length, cities = a.towns.filter(t => t.city).length; g.botBuild(a); builtNews(a, n, cities, true); }
  state.t = 0;
  // two players: the other one moves before the day ends
  const next = hs.findIndex((h, i) => i > state.turn && h.alive);
  if (next >= 0) {
    state.turn = next; switchTo(me());
    state.phase = 'roll';
    message(`${who(me().id)}'s turn. Roll the dice.`);
    refresh(); return;
  }
  const before = hs.map(h => ({ ...h.res })), from = a.from, day = g.day;
  g.endDay();
  a.from = from;
  state.phase = g.over ? 'over' : 'roll';
  const gotText = hs.map((h, i) => {
    const got = RES.filter(k => Math.floor(h.res[k]) - Math.floor(before[i][k]) > 0).map(k => `+${Math.floor(h.res[k]) - Math.floor(before[i][k])} ${k}`);
    return state.players === 1 ? (got.length ? `We gathered ${got.join(' ')}.` : 'We gathered nothing.') : `${who(h.id)} ${got.join(' ') || 'got nothing'}.`;
  }).join(' ');
  const news = g.log.filter(l => l.day === day && l.id >= 0 && (g.groups[l.id].bot || /split|revolt|robbers|starving|died|road|traded|claimed|flooded/.test(l.text))).map(logText);
  message([gotText, ...news].slice(0, 3).join(' '));
  dayEffects(g, day);
  // the robot looks back: was its short-sighted move a mistake its planner would have avoided?
  const s = saved;
  if (state.auto && s && !s.replay && s.chose === s.quick && s.quick !== s.smart && !g.over && !unforgettable(g, s)) {
    const b = g.groups[s.id];
    if (b.dev < s.dev - 2 || b.people < s.people || g.thefts > s.thefts) {
      const smart = s.smart;
      undo(true);
      b.trust = Math.min(1, b.trust + 0.1); // after the undo, which puts the old state back
      caption(`Robot undo #${b.undos.length} (day ${g.day + 1}): that move went badly. Its planner would have chosen differently, so it tries that instead.`);
      later(0.9 * pace(), () => go(smart, true));
      return;
    }
  }
  if (g.event?.type === 'split') banner('Rebellion!', `${who(g.event.to)} broke away from ${g.groups[g.event.from].bot ? 'the ' : ''}${who(g.event.from) === 'We' ? 'us' : who(g.event.from)}.`);
  state.turn = Math.max(0, hs.findIndex(h => h.alive)); switchTo(me());
  if (state.auto) timers.push({ left: 0.8 * pace(), fn: () => {}, hold: true }); // time to read the caption
  view().sync();
  if (state.follow && me().alive) lookAt(me().cell);
  showWeather();
  if (g.over) finish();
  refresh();
}
// "#2" in the log means group 2: give it its name
const logText = l => `${who(l.id)} ${l.text.replace(/#(\d+)/g, (_, i) => (who(+i) === 'We' ? 'us' : who(+i)))}`.replace(/^We was /, 'We were ').replace(/^We has /, 'We have ');
function switchTo(g) { const v = view(); if (v.viewer !== g) { v.viewer = g; v.sync(); } }
// ---------- feelings: popups, confetti, booms ----------
const mood = new Map(); // group -> was it happy yesterday?
function builtNews(g, towns, cities, robot) {
  const c = g.towns.filter(t => t.city).length;
  if (c > cities) { yay(g, 'A new city'); if (robot) caption(`Robot built a city: more land and harvest, and robbers can't steal here.`); }
  else if (g.towns.length > towns) { yay(g, 'A new settlement'); if (robot) caption(`Robot built a settlement: it claims the land around it and harvests every day.`); }
}
function dayEffects(g, day) {
  for (const l of g.log.filter(x => x.day === day && x.id >= 0)) {
    const grp = g.groups[l.id], human = !grp.bot, at = grp.cell;
    if (!human) continue; // only our own people react on screen
    if (/robbers/.test(l.text)) ohNo(grp, `Robbers took ${l.text.replace('lost ', '').replace(' to robbers', '')}`);
    else if (/starving/.test(l.text)) ohNo(grp, 'We are starving');
    else if (/revolt/.test(l.text)) ohNo(grp, 'A revolt! People left', true);
    else if (/split/.test(l.text)) ohNo(grp, 'Rebels broke away', true);
    else if (/died out/.test(l.text)) ohNo(grp, 'Our people are gone', true);
    else if (/flooded/.test(l.text)) ohNo(grp, 'Flood! Low land is under water');
    else if (/claimed/.test(l.text)) yay(grp, `We claimed ${l.text.match(/claimed ([^,]+)/)[1]}`);
    else if (/road/.test(l.text)) pop(at, 'New road');
  }
  for (const h of g.groups.filter(x => !x.bot && x.alive)) {
    const happy = h.dev >= h.need, was = mood.get(h);
    // a reaction only when the mood really turns, not for every small change
    if (was !== undefined && happy !== was) { if (happy) yay(h, 'People are happy again'); else ohNo(h, 'People are unhappy'); }
    mood.set(h, happy);
  }
}
const fx = $('fx'), pinned = new Map();
let pops = [];
function screenOf(c) {
  const v = new THREE.Vector3(c.x, topY(c) + 4, c.z).project(camera);
  return v.z < 1 ? [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight] : null;
}
function pop(c, text, kind = '') {
  if (state.mode !== 'play' || !c) return;
  const el = document.createElement('div');
  el.className = 'pop ' + kind; el.textContent = text;
  const stack = pops.filter(p => p.c === c).length; // several at once stack upwards
  fx.append(el); pops.push({ el, c, dy: -stack * 34 });
  if (!kind.includes('pin')) setTimeout(() => { el.remove(); pops = pops.filter(p => p.el !== el); }, 2700);
  placePops();
  return el;
}
function pin(id, c, text) { unpin(id); pinned.set(id, pop(c, text, 'pin')); }
function unpin(id) { const el = pinned.get(id); if (el) { el.remove(); pops = pops.filter(p => p.el !== el); pinned.delete(id); } }
function clearPops() { for (const p of pops) p.el.remove(); pops = []; pinned.clear(); }
function placePops() {
  for (const p of pops) {
    const s = screenOf(p.c);
    p.el.style.display = s ? '' : 'none';
    if (s) { p.el.style.left = s[0] + 'px'; p.el.style.top = s[1] + p.dy + 'px'; }
  }
}
function confetti(c) {
  const s = screenOf(c);
  if (!s || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#b3261e', '#1f5fa8', '#e0a91b', '#2f9e44', '#fff6e0', '#8c3b22'];
  for (let i = 0; i < 46; i++) {
    const b = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 140;
    b.className = 'bit';
    b.style.cssText = `left:${s[0]}px;top:${s[1]}px;background:${colors[i % colors.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 60 + Math.random() * 120}px;--r:${Math.random() * 720}deg`;
    fx.append(b); setTimeout(() => b.remove(), 1700);
  }
}
function yay(g, text) { pop(g.cell, `Yay! ${text}`, 'big good'); confetti(g.cell); }
function ohNo(g, text, big = false) { pop(g.cell, `Oh no! ${text}`, 'big bad'); flash(big); }
function flash(big = false) {
  const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  if (big) { document.body.classList.remove('shake'); void document.body.offsetWidth; document.body.classList.add('shake'); }
}
function finish() {
  const g = game(), rank = g.groups.filter(x => x.alive).sort((a, b) => b.dev - a.dev || b.people - a.people);
  setAuto(false);
  if (!humans().some(h => h.alive)) return banner(state.players === 1 ? 'We died out' : 'Everyone died out', `On day ${g.day}. Hints used on day ${humans().flatMap(h => h.hintDays).join(', ') || 'none'}. Try another start or another board.`, true);
  const top = rank[0], human = !top.bot;
  if (human) for (let i = 0; i < 3; i++) setTimeout(() => confetti(top.cell), i * 400);
  const hintText = humans().map(h => `${who(h.id)} used ${h.hintDays.length} hint${h.hintDays.length === 1 ? '' : 's'}${h.hintDays.length ? ` (day ${h.hintDays.join(', ')})` : ''} and ${h.undos.length} undo${h.undos.length === 1 ? '' : 's'}${h.undos.length ? ` (last on day ${h.undos.at(-1)})` : ''}`).join(' · ');
  const help = [...state.assist, ...(state.robotDays ? [`robot played ${state.robotDays} days`] : [])];
  const helpText = help.length ? `<br><small>With help: ${help.join(' · ')}</small>` : '';
  banner(human ? (state.players === 1 ? 'Yay! We won the year' : `Yay! ${who(top.id)} won the year`) : `${who(top.id)} won the year`, rank.map(x => `${who(x.id)}: development ${Math.round(x.dev)}`).join(' · ') + '<br>' + hintText + helpText, true);
}
function banner(title, text, stay = false) {
  $('big').hidden = false;
  $('big').innerHTML = `<h2>${title}</h2><p>${text}</p>`;
  if (!stay) later(3.5, () => { $('big').hidden = true; });
}
const message = t => { $('msg').textContent = t; };
function pulse(id) { const e = $(id); e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse'); }

// ---------- interface ----------
const bar = (label, v, mark = null) => `<div class="m"><span>${label}</span><i><b style="width:${Math.max(0, Math.min(100, v))}%"></b>${mark === null ? '' : `<u style="left:${mark}%"></u>`}</i><em>${Math.round(v)}</em></div>`;
$('rolls').innerHTML = ROLLS.map(([n, t]) => `<li data-t="${t}"><b>${n}</b><s style="background:${COLOR[t]}"></s>${NAME[t]}<em>${Object.keys(GIVES[t]).join(', ') || 'nothing'}</em></li>`).join('');
function refresh() {
  document.body.dataset.mode = state.mode; document.body.dataset.phase = state.phase;
  if (state.mode !== 'play') return refreshBoards();
  const g = game(), a = me();
  $('roll').disabled = $('dice').disabled = state.phase !== 'roll' || state.auto;
  $('stay').hidden = !(state.phase === 'move' && a?.options?.cells.length && !a.options.forced);
  for (const li of $('rolls').children) li.classList.toggle('on', state.phase === 'move' && li.dataset.t === a?.options?.land);
  if (!a) { message(state.players === 2 ? 'Red: choose a glowing coast tile to land on.' : 'Choose a glowing coast tile to land on.'); return; }
  if (state.phase === 'pick') return;
  $('who').textContent = state.players === 2 ? `${who(a.id)}'s turn` : '';
  $('who').style.color = TEAM[a.id] === '#f2ede0' ? '' : TEAM[a.id];
  $('haveTitle').textContent = state.players === 2 ? `${who(a.id)}'s inventory` : 'Inventory';
  $('date').textContent = `Day ${Math.min(YEAR, g.day + 1)} of ${YEAR}`;
  $('people').textContent = a.people;
  const days = a.foodDays;
  $('foodDays').textContent = days > 99 ? '99+' : Math.floor(days);
  $('foodCard').classList.toggle('low', days < 3);
  $('res').innerHTML = RES.map(k => `<li class="${k}" title="${CAP(k)}${k === 'meat' || k === 'grain' ? ' (food)' : ''}"><span aria-hidden="true">${ICON[k]}</span><b>${Math.floor(a.res[k])}</b><span class="sr">${k}</span></li>`).join('');
  moodPanel(g, a);
  const u = $('undo'), mine = saved && g.groups[saved.id];
  u.textContent = `Undo (${(mine || a).undoLeft ?? 0} left)`;
  const locked = saved && unforgettable(g, saved);
  u.disabled = state.auto || !mine || !(mine.undoLeft > 0) || locked || ['move', 'rolling', 'over'].includes(state.phase);
  u.title = locked ? "A revolt can't be undone: people don't forget." : `Take back ${mine && state.players === 2 ? who(mine.id) + "'s" : 'the'} last move and choose again with the same roll. People grumble: development −${GRUMBLE}, fading over a week.`;
  const h = $('hint');
  h.textContent = `Hint (${a.hints ?? 0} left)`;
  h.disabled = state.auto || state.phase !== 'move' || !a.options?.cells.length || !(a.hints > 0);
  h.title = a.hintDays?.length ? `Hints used on day ${a.hintDays.join(', ')}` : 'Shows what the robot would do with this roll. 3 per game.';
  for (const w of ['settlement', 'city', 'bridge']) {
    const b = $('b-' + w), can = state.phase !== 'over' && state.phase !== 'rolling' && g.canBuild(a, w);
    b.disabled = !can;
    b.querySelector('small').innerHTML = Object.entries(COST[w]).map(([k, n]) => `<span class="${(k === 'food' ? food(a) : a.res[k]) >= n ? 'ok' : ''}">${n} ${k}</span>`).join(' ');
    const why = !g.canPay(a, COST[w]) ? '' : can ? 'Ready to build' : w === 'settlement' ? 'Not possible on this tile' : w === 'city' ? 'Needs a settlement' : 'Needs a river next to us';
    b.querySelector('em').textContent = why;
  }
  $('rivals').innerHTML = g.groups.filter(x => x !== a).map(x => `<li><s style="background:${TEAM[x.id]}"></s>${who(x.id)}: ${x.alive ? `${x.people} people, development ${Math.round(x.dev)}` : 'gone'}</li>`).join('')
    + `<li>${g.robbers.length} robber${g.robbers.length === 1 ? '' : 's'} have stolen ${g.thefts} goods</li>`;
  // three frames of reference: board, Earth, home (our landing spot until we build)
  const home = a.towns.length ? `${Math.min(...a.towns.map(t => hexSteps(t.cell, a.cell)))} tiles to home` : `${hexSteps(a.home, a.cell)} tiles from where we landed`;
  $('place').textContent = `Tile ${a.cell.q}, ${a.cell.r} · ${a.cell.lat.toFixed(4)}°N ${Math.abs(a.cell.lon).toFixed(4)}°W, ${Math.round(a.cell.elev)} m high · ${home}`;
  $('legend').hidden = !view().memory;
}
// Mood: are people happy? Race: are we ahead of the rivals? Alarms: are we about to lose?
function moodPanel(g, a) {
  const gap = a.dev - a.need, left = BAD_LIMIT - a.bad, safe = a.calm - g.day;
  $('moodWord').textContent = !a.alive ? 'Gone' : gap >= 15 ? 'Very happy' : gap >= 0 ? 'Happy' : safe > 0 ? 'Unhappy, but patient' : left > 3 ? 'Unhappy' : 'Angry';
  const m = $('moodMeter');
  m.querySelector('i').style.width = `${Math.max(2, Math.min(100, a.dev))}%`;
  m.querySelector('i').style.background = gap >= 0 ? '#2f9e44' : gap > -8 ? '#e0a91b' : '#c0261c';
  m.querySelector('u').style.left = `${a.need}%`;
  $('mood').textContent = gap >= 0 ? `Development ${Math.round(a.dev)}, people expect ${Math.round(a.need)}. Keep it above the line.`
    : safe > 0 ? `Below the line, but they'll wait ${safe} more days.` : `Below the line! They rebel in ${left} day${left === 1 ? '' : 's'}.`;
  $('mood').classList.toggle('bad', gap < 0 && safe <= 0);
  // race against the best rival
  const rivals = g.groups.filter(x => x !== a && x.alive), best = rivals.sort((x, y) => y.dev - x.dev)[0], daysLeft = YEAR - g.day;
  const lead = best ? a.dev - best.dev : null;
  $('raceMeter').querySelector('u').style.left = `${best ? Math.max(3, Math.min(97, 50 + lead * 1.5)) : Math.max(50, Math.min(97, 50 + gap))}%`;
  $('raceWord').textContent = !best ? 'No rivals yet' : Math.abs(lead) < 3 ? 'Neck and neck' : lead > 0 ? (lead > 15 ? 'Winning' : 'Almost winning') : (lead < -15 ? 'Losing' : 'Almost losing');
  $('raceText').textContent = !best ? `Stay happy for ${daysLeft} more days to win the year.` : `${lead >= 0 ? 'Ahead of' : 'Behind'} ${who(best.id)} by ${Math.abs(Math.round(lead))} · ${daysLeft} days left`;
  // about to lose?
  const alarms = [];
  if (a.alive && a.foodDays < 3) alarms.push(`Food for only ${Math.floor(a.foodDays)} day${Math.floor(a.foodDays) === 1 ? '' : 's'}`);
  if (a.alive && a.people <= 3) alarms.push(`Only ${a.people} people left`);
  if (gap < 0 && safe <= 0 && left <= 3) alarms.push(`Revolt in ${left} day${left === 1 ? '' : 's'}`);
  if (a.alive && g.rules.has('seasons') && g.growing && g.daysToWinter <= 21 && a.foodDays < 20) alarms.push(`Winter in ${g.daysToWinter} days: store food`);
  const good = daysLeft <= 30 && best && lead > 0 ? 'Almost there: hold the lead!' : '';
  $('alarms').innerHTML = alarms.map(t => `<li>${t}</li>`).join('') + (good && !alarms.length ? `<li class="good">${good}</li>` : '');
  // why this score: the three parts in plain words
  const pts = a.towns.reduce((n, t) => n + (t.city ? 3 : 1), 0), land = g.land(a);
  $('dev').innerHTML = `<p class="sum">Development <b>${Math.round(a.dev)}</b> = food ${Math.round(40 * a.parts.food)}/40 + buildings ${Math.round(30 * a.parts.build)}/30 + land ${Math.round(30 * a.parts.land)}/30${a.grumble ? ` − ${a.grumble.toFixed(1)} grumbling about undos` : ''}</p>`;
  $('parts').innerHTML = `<p class="part"><b>Food</b>: enough for ${Math.floor(a.foodDays)} days (full marks at 10)</p>${bar('', a.parts.food * 100)}`
    + `<p class="part"><b>Buildings</b>: ${a.towns.length} settlement${a.towns.length === 1 ? '' : 's'}${a.towns.some(t => t.city) ? ' (cities count 3)' : ''} for ${a.people} people (need 1 per 10)</p>${bar('', a.parts.build * 100)}`
    + `<p class="part"><b>Land</b>: ${land} tiles for ${a.people} people (need 1 per 2)</p>${bar('', a.parts.land * 100)}`;
}
const SC = [['dev', 'Development'], ['growth', 'Land'], ['peace', 'Peace'], ['safety', 'Safety']];
function refreshBoards() {
  document.querySelectorAll('.side').forEach((el, i) => {
    const s = state.slots[i];
    el.hidden = !s || (state.mode === 'evolve' && i > 0);
    if (el.hidden) return;
    const q = s.game.scores(state.focus);
    const h = el.querySelector('h2');
    h.textContent = state.mode === 'choose' ? `${'AB'[i]}: ${s.change}` : s.change || '';
    h.hidden = !h.textContent;
    el.querySelector('.total').innerHTML = `${Math.round(q.total)}<small> score</small>`;
    el.querySelector('.ms').innerHTML = SC.map(([k, n]) => bar(n, q[k])).join('') + `<p>Day ${s.game.day} · ${s.game.groups.filter(x => x.alive).length} group${s.game.groups.filter(x => x.alive).length === 1 ? '' : 's'} · ${s.game.rebellions} revolt${s.game.rebellions === 1 ? '' : 's'} · ${s.game.thefts} goods stolen</p>`;
  });
  $('round').textContent = `Round ${state.round}`;
}
function setAuto(v) {
  state.auto = v;
  $('auto').setAttribute('aria-pressed', v); $('manual').setAttribute('aria-pressed', !v);
  $('run').textContent = v ? '❚❚ Pause' : '▶ Run';
  $('roll').disabled = $('dice').disabled = v || state.phase !== 'roll';
  if (v && state.mode === 'play' && state.phase === 'move') { const a = me(); if (a.options?.cells.length && !timers.length) later(0.4, () => go(game().advise(a))); }
  if (!v) caption('');
}
function setMode(mode) {
  stopEvolve = true;
  if (state.mode === 'choose' && mode !== 'choose' && state.parent) state.genome = state.parent;
  state.mode = mode; timers = []; tumble = null;
  for (const b of document.querySelectorAll('#tabs button')) b.setAttribute('aria-pressed', b.dataset.mode === mode);
  if (mode === 'play') newGame();
  else if (mode === 'choose') { state.round = 1; state.parent = state.genome; offerPair(); setView('pair'); }
  else { stage([[state.genome]], true); setView('board'); }
  refresh(); resize();
}
function offerPair() {
  const a = mutate(state.parent, Math.random);
  let b = mutate(state.parent, Math.random);
  while (b.change === a.change) b = mutate(state.parent, Math.random);
  state.dice = newSeed();
  stage([[a.genome, a.change], [b.genome, b.change]], true);
  refresh();
}
function keep(i) { state.parent = state.genome = state.slots[i].genome; state.round++; offerPair(); setAuto(true); }
function runDay() {
  for (const s of state.slots) { if (!s.game.over) s.game.autoDay(); s.view.sync(); }
  showWeather(); refresh();
  if (state.slots.every(s => s.game.over)) setAuto(false);
}
function skip() {
  for (const s of state.slots) { while (!s.game.over) s.game.autoDay(); for (const a of [...s.game.groups, ...s.game.robbers]) a.from = a.cell; s.view.sync(); }
  setAuto(false); showWeather(); refresh();
}

// ---------- automatic evolution ----------
let evolving = false, stopEvolve = false;
// One score per dice seed. A single year swings by about ±11 points with the dice alone.
// Evolve with a cost: how many steps a board is from where Evolve started
function changes(g, from) {
  let n = Object.keys(STEP).reduce((s, k) => s + Math.round(Math.abs(g[k] - from[k]) / STEP[k]), 0);
  for (const k in g.seeds) n += g.seeds[k] !== from.seeds[k];
  return n;
}
function scoresOf(genome, focus, seeds) {
  return seeds.map(dice => {
    const g = new Game(makeBoard(world, genome), world, { dice, startDay: state.day, rules: [...state.rules] });
    g.autoStart();
    while (!g.over) g.autoDay();
    return g.scores(focus).total;
  });
}
const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
const spread = a => 1.96 * Math.sqrt(avg(a.map(x => (x - avg(a)) ** 2)) / a.length); // 95% range of the average
const TRIALS = 8, TEST = 16;
async function evolve() {
  if (evolving) { stopEvolve = true; return; }
  evolving = true; stopEvolve = false; setAuto(false);
  $('evolve').textContent = 'Stop';
  const epochs = Number($('epochs').value), focus = state.focus, runSeed = newSeed(), rand = rng(runSeed);
  const fresh = n => Array.from({ length: n }, () => 1 + Math.floor(rand() * 1e9));
  const start = state.genome, cost = g => state.cost * changes(g, start); // net score = score − cost of the changes
  let best = start, history = scoresOf(best, focus, fresh(TRIALS)); // every score the current best has earned
  const points = [{ epoch: 0, score: avg(history), best: avg(history), change: 'Start', kept: true }];
  for (let e = 1; e <= epochs && !stopEvolve; e++) {
    // new dice every epoch, and both boards play the very same years, so luck cancels out
    const seeds = fresh(TRIALS), m = mutate(best, rand);
    const mine = scoresOf(best, focus, seeds), theirs = scoresOf(m.genome, focus, seeds);
    const kept = avg(theirs) - cost(m.genome) > avg(mine) - cost(best);
    if (kept) { best = m.genome; history = theirs; } else history = history.concat(mine);
    points.push({ epoch: e, score: avg(theirs) - cost(m.genome), best: avg(history) - cost(best), change: m.change, kept });
    if (state.mode !== 'evolve') break;
    const net = state.cost ? ` after costs: ${(avg(theirs) - cost(m.genome)).toFixed(0)} vs ${(avg(mine) - cost(best)).toFixed(0)}` : '';
    $('epochText').textContent = `Epoch ${e} of ${epochs}. ${m.change}: ${kept ? 'kept' : 'dropped'} (${avg(theirs).toFixed(0)} vs ${avg(mine).toFixed(0)} on the same ${TRIALS} new years${net})`;
    drawChart($('chart'), points, epochs);
    if (kept) { state.genome = best; stage([[best, m.change]], true); refresh(); }
    await new Promise(r => setTimeout(r, 0));
  }
  if (state.mode === 'evolve') {
    // the honest check: start and final board on years neither has ever played
    $('epochText').textContent = `Testing start and final board on ${TEST} new years…`;
    await new Promise(r => setTimeout(r, 30));
    const test = fresh(TEST), a = scoresOf(start, focus, test), b = scoresOf(best, focus, test);
    const c = changes(best, start), paid = state.cost ? ` The final board is ${c} change${c === 1 ? '' : 's'} away, costing ${state.cost * c}: net ${(avg(b) - state.cost * c).toFixed(0)}.` : '';
    $('epochText').textContent = `${points.length - 1} epochs, ${points.filter(p => p.kept).length - 1} changes kept. On ${TEST} unseen years: start ${avg(a).toFixed(0)} ± ${spread(a).toFixed(0)} → final ${avg(b).toFixed(0)} ± ${spread(b).toFixed(0)}.${paid} Run ${runSeed}.`;
  }
  evolving = false;
  $('evolve').textContent = 'Evolve';
}

for (const b of document.querySelectorAll('#tabs button')) b.onclick = () => setMode(b.dataset.mode);
$('roll').onclick = rollDice;
$('dice').onclick = rollDice;
$('stay').onclick = () => go(null);
$('auto').onclick = () => { while (state.phase === 'pick') begin(pickStart()); setAuto(true); };
$('manual').onclick = () => setAuto(false);
$('players').value = state.players;
$('players').onchange = e => { state.players = Number(e.target.value); setAuto(false); restart(); };
$('speed').onchange = e => { state.speed = Number(e.target.value); };
$('hint').onclick = hint;
$('undo').onclick = () => undo(false);
$('planBtn').onclick = () => {
  state.plan = !state.plan; $('planBtn').textContent = state.plan ? 'Hide plan' : 'Show plan';
  if (state.plan && state.mode === 'play' && state.phase !== 'pick') state.assist.add('plan shown');
  const a = state.phase === 'move' ? me() : null;
  if (a && state.plan) { const pick = a.options.cells.length ? game().advise(a) : null; if (!state.auto) caption('Robot would say: ' + explain(game(), a, pick)); showPlan(a, pick); }
  else { showPlan(me(), null); if (!state.auto) caption(''); }
};
const togglePanels = () => document.body.classList.toggle('clean'); // key H: just the board, dice and messages
function pickStart() { const g = game(), ok = g.board.land.filter(c => g.canStart(c)); return ok.reduce((a, b) => (g.siteValue(b) > g.siteValue(a) ? b : a)); }
for (const w of ['settlement', 'city', 'bridge']) $('b-' + w).onclick = () => {
  const a = me(), n = a.towns.length, cities = a.towns.filter(t => t.city).length;
  if (!game().build(a, w)) return;
  game().measure(a); message(`${who(a.id)} built a ${w}.`); view().sync();
  if (w !== 'bridge') builtNews(a, n, cities, false);
  refresh();
};
$('new').onclick = () => { stopEvolve = true; state.genome = randomGenome(newSeed()); $('boards').value = ''; restart(); };
$('again').onclick = () => restart();
function restart() { timers = []; tumble = null; clearPops(); caption(''); saved = null; if (state.mode === 'play') newGame(); else if (state.mode === 'choose') { state.parent = state.genome; state.round = 1; offerPair(); } else { stage([[state.genome]], true); refresh(); } }
$('whole').onclick = () => { state.follow = !state.follow; $('whole').textContent = state.follow ? 'Whole island' : 'Follow us'; if (state.follow && me()) lookAt(me().cell, true); else setView('board'); };
$('memory').onclick = () => { const v = view(); v.memory = !v.memory; $('memory').textContent = v.memory ? 'Hide memory' : 'Show memory'; v.sync(); refresh(); };
$('reveal').onclick = () => { const v = view(); v.reveal = !v.reveal; if (v.reveal && state.mode === 'play') state.assist.add('map revealed'); $('reveal').textContent = v.reveal ? 'Hide unknown' : 'Reveal map'; v.sync(); };
$('height').onclick = () => { state.tall = state.tall === 1 ? 4 : 1; setTall(state.tall); $('height').textContent = state.tall === 1 ? 'True height' : 'Height 4×'; for (const s of state.slots) { s.view.rebuild(); s.view.sync(); } };
$('music').onclick = () => { $('music').textContent = toggleMusic() ? 'Music on' : 'Music off'; };
$('more').onclick = () => { const v = document.body.classList.toggle('more'); $('more').textContent = v ? 'Less' : 'More'; };
const ANGLES = [['board', '3/4 view'], ['plan', 'Plan view'], ['low', 'Low view']];
let angle = 0;
$('angle').onclick = () => { // camera angles for screenshots and slides
  angle = (angle + 1) % ANGLES.length;
  state.follow = false; $('whole').textContent = 'Follow us';
  setView(ANGLES[angle][0]); $('angle').textContent = `Camera: ${ANGLES[angle][1]}`;
};
$('help').onclick = () => { $('rules').hidden = !$('rules').hidden; };
$('closeRules').onclick = () => { $('rules').hidden = true; };
$('run').onclick = () => { if (state.slots.every(s => s.game.over)) { stage(state.slots.map(s => [s.genome, s.change]), true); refresh(); } setAuto(!state.auto); };
$('skip').onclick = skip;
$('evolve').onclick = evolve;
$('focus').onchange = e => { state.focus = e.target.value; refresh(); };
$('cost').onchange = e => { state.cost = Number(e.target.value); };
// the new rules: switch any of them off to compare with the classic game
const ruleCount = () => { $('rulesOn').textContent = `${state.rules.size} of ${Object.keys(RULES).length} on`; };
$('ruleList').innerHTML = Object.entries(RULES).map(([k, n]) => `<label><input type="checkbox" value="${k}" ${state.rules.has(k) ? 'checked' : ''}> ${n}</label>`).join('');
$('ruleList').onchange = e => { if (e.target.checked) state.rules.add(e.target.value); else state.rules.delete(e.target.value); ruleCount(); stopEvolve = true; restart(); };
ruleCount();
$('keepA').onclick = () => keep(0);
$('keepB').onclick = () => keep(1);
for (const g of gallery) $('boards').add(new Option(g.name, g.id));
$('boards').onchange = e => { const g = gallery.find(x => x.id === e.target.value); if (g) { stopEvolve = true; state.genome = g.genome; restart(); if (state.mode === 'play') message(`${g.name}: ${g.why}`); } };
addEventListener('keydown', e => {
  if (e.target !== document.body) return;
  if (e.code === 'Space') { e.preventDefault(); rollDice(); }
  if (e.code === 'KeyH') togglePanels();
});

// ---------- pointing ----------
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), tip = $('tip');
function aim(e) {
  const n = state.slots.length, i = n === 2 && e.clientX > innerWidth / 2 ? 1 : 0, w = innerWidth / n;
  mouse.set(((e.clientX - i * w) / w) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  aimCamera(i); ray.setFromCamera(mouse, camera);
  const s = state.slots[i], hit = ray.intersectObjects(s.view.board.children.filter(o => o.userData.cells))[0];
  return { s, cell: hit && hit.object.userData.cells[hit.instanceId] };
}
let down = null, lastHover = null;
renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; glide = null; });
renderer.domElement.addEventListener('wheel', () => { glide = null; }, { passive: true });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || state.mode !== 'play') return;
  const { s, cell } = aim(e);
  if (!cell) return;
  if (state.phase === 'pick' && s.game.canStart(cell)) begin(cell);
  else if (state.phase === 'move' && me().options.cells.includes(cell)) go(cell);
});
renderer.domElement.addEventListener('pointermove', e => {
  if (e.buttons) { tip.hidden = true; return; }
  const { s, cell: c } = aim(e);
  tip.hidden = !c;
  if (!c) return;
  const can = (state.phase === 'pick' && c.kind === 'land' && s.game.canStart(c)) || (state.phase === 'move' && me()?.options?.cells.includes(c));
  renderer.domElement.style.cursor = state.mode === 'play' && can ? 'pointer' : '';
  if (c !== lastHover) { lastHover = c; tip.innerHTML = describe(s, c); }
  tip.style.left = Math.min(e.clientX + 14, innerWidth - 270) + 'px';
  tip.style.top = Math.min(e.clientY + 14, innerHeight - 90) + 'px';
});
function describe(s, c) {
  if (!s.view.knows(c)) return 'Unknown land';
  if (c.kind !== 'land') return NAME[c.terrain];
  const a = s.view.viewer;
  let t = `<b>${c.village === 'city' ? 'City' : c.village ? 'Settlement' : NAME[c.terrain]}</b>`;
  if (c.owner >= 0) t += ` · ${a && c.owner === a.id ? 'ours' : who(c.owner)}`;
  if (c.river.size) t += c.bridge ? ' · bridge' : ' · river, needs a bridge';
  if (a && a.landmarks.get(c)?.type === 'rich') t += ' · rich, gives double';
  if (c.road.size) t += ' · road';
  if (c.flood > s.game.day) t += ` · <b>flooded</b> for ${c.flood - s.game.day} more day${c.flood - s.game.day === 1 ? '' : 's'}`;
  else if (c.floodable && s.game.rules.has('flood')) t += ' · low land, floods after heavy rain';
  const place = s.game.places.find(p => p.cell === c);
  if (place) t += `<br><b>${place.name}</b>: ${place.text}. ${place.by >= 0 ? `Claimed by ${who(place.by) === 'We' ? 'us' : who(place.by)}.` : 'Settle next to it first to claim it.'}`;
  if (a && s.game.rules.has('fade') && a.seen?.has(c) && !s.game.visible(a, c) && c.owner !== a.id) {
    const ago = s.game.day - a.seen.get(c);
    if (ago > 10) t += `<br>Last seen ${ago} days ago${ago > FADE_DAYS - 15 ? ', fading from memory' : ''}`;
  }
  const r = c.agent?.kind === 'robber' && (!a || s.view.reveal || s.game.visible(a, c)) ? c.agent : null;
  if (r) t += `<br><b>Robber</b>: ${r.rest ? `hiding for ${r.rest} more days` : r.why.toLowerCase()} · has stolen ${r.loot} goods · remembers ${[...r.landmarks.values()].filter(l => l.type === 'prey').length} places with people${r.haunts?.size ? ` and ${r.haunts.size} place${r.haunts.size === 1 ? '' : 's'} where it stole` : ''}`;
  t += `<br>${Math.round(c.elev)} m high`;
  if (a && a.alive && c !== a.cell) {
    const n = hexSteps(a.cell, c);
    t += ` · ${(n * HEX_KM).toFixed(1)} km straight (${n} tile${n === 1 ? '' : 's'})`;
    if (!s.game.blocked(a, c)) { const d = expectedDays(s.game, a, c); t += d < 399 ? ` · about ${Math.round(d)} days by dice` : ' · no way there'; }
  }
  if (state.plan && a?.plan?.U.has(c) && state.phase === 'move') t += `<br>Robot's value: ${a.plan.U.get(c).toFixed(0)}`;
  return t;
}

function resize() {
  const w = innerWidth / (state.mode === 'choose' ? 2 : 1);
  camera.aspect = w / innerHeight;
  camera.fov = camera.aspect < 1.4 ? 50 : 36;
  // the left column covers part of the screen, so the board is centred in the space to its right
  const col = state.mode === 'choose' ? 0 : $('side').getBoundingClientRect().right + 12;
  if (col) camera.setViewOffset(w, innerHeight, -col / 2, 0, w, innerHeight); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);

let time = 0;
function frame(dt) {
  time += dt;
  if (tumble) {
    tumble.left -= dt; tumble.next -= dt;
    if (tumble.next <= 0) { tumble.next = 0.07; showDice([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]); }
    $('dice').classList.toggle('shake', tumble.left > 0);
    if (tumble.left <= 0) { tumble = null; $('dice').classList.remove('shake'); landed(); }
  }
  const due = [];
  timers = timers.filter(x => { x.left -= dt; if (x.left <= 0) { due.push(x.fn); return false; } return true; });
  for (const f of due) f();
  state.t = Math.min(1, state.t + dt / (state.mode === 'play' ? 0.7 * pace() : 0.18));
  if (state.auto && !evolving) {
    if (state.mode === 'play') { if (state.phase === 'roll' && state.t >= 1 && !timers.some(x => x.hold)) rollDice(); } else if ((state.clock += dt) > 0.18 / state.speed) { state.clock = 0; state.t = 0; runDay(); }
  }
  if (pops.length) placePops();
  if (glide) {
    const k = 1 - Math.exp(-dt * 3.2);
    camera.position.lerp(glide.p, k); controls.target.lerp(glide.t, k);
    if (camera.position.distanceTo(glide.p) < 0.1) glide = null;
  }
  if (drops.visible) {
    for (let i = 1; i < dropPos.length; i += 3) { dropPos[i] -= fallSpeed * dt; if (dropPos[i] < 0) dropPos[i] += 60; }
    dropGeo.attributes.position.needsUpdate = true;
  }
  controls.update();
  const n = state.slots.length, W = innerWidth / n;
  renderer.setScissorTest(true);
  state.slots.forEach((s, i) => {
    s.view.animate(state.t, time);
    state.slots.forEach(o => { o.view.root.visible = o === s; });
    aimCamera(i);
    renderer.setViewport(i * W, 0, W, innerHeight);
    renderer.setScissor(i * W, 0, W, innerHeight);
    renderer.render(scene, camera);
  });
}

showDice([3, 4]);
camera.position.set(...VIEWS.board[0]); controls.target.set(...VIEWS.board[1]);
setMode(params.get('mode') || 'play');
// used by the video recorder and the tests
if (params.has('rec') || params.has('debug')) window.app = { // only for the video recorder and tests: no console cheats in normal play
  state, frame, setMode, begin, pickStart, go, rollDice, skip, keep, evolve, setAuto, setView, lookAt, camera, controls, game, me, view, refresh, banner, explain,
  busy: () => evolving, settle: () => { if (glide) { camera.position.copy(glide.p); controls.target.copy(glide.t); glide = null; } },
  // play n days instantly with the bot
  jump(n) { if (state.phase === 'pick') begin(pickStart()); const g = game(); for (let i = 0; i < n && !g.over; i++) g.autoDay(); for (const a of [...g.groups, ...g.robbers]) a.from = a.cell; state.phase = g.over ? 'over' : 'roll'; view().highlight([]); view().sync(); if (me().alive) lookAt(me().cell, true); showWeather(); message('Roll the dice.'); refresh(); if (g.over) finish(); },
};
if (!params.has('rec')) {
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => frame(Math.min(clock.getDelta(), 0.1)));
} else frame(0.01);
