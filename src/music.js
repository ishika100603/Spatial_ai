// An original folk loop in D Dorian, 6/8, played on a plucked lute with drone and frame drum.
import { rng } from './board.js';
const BEAT = 0.23, RATE = 44100;
const hz = n => 440 * 2 ** ((n - 69) / 12);
// 16 bars of 6 eighth-notes; 0 = hold
const TUNE = [
  [62, 0, 65, 67, 0, 69], [69, 0, 71, 69, 67, 65], [67, 0, 64, 60, 0, 64], [62, 0, 0, 62, 64, 65],
  [62, 0, 65, 67, 0, 69], [72, 0, 71, 69, 0, 67], [65, 67, 65, 64, 0, 60], [62, 0, 0, 0, 0, 0],
  [74, 0, 72, 71, 0, 69], [72, 0, 69, 67, 0, 64], [65, 0, 67, 69, 67, 65], [64, 0, 60, 64, 0, 67],
  [69, 0, 74, 72, 71, 69], [67, 0, 69, 65, 0, 62], [64, 65, 64, 60, 0, 64], [62, 0, 0, 0, 0, 0],
];
const BASS = [50, 53, 48, 50, 50, 53, 48, 50, 50, 48, 53, 48, 53, 48, 48, 50];

export function renderLoop() {
  const len = Math.round(TUNE.length * 6 * BEAT * RATE), out = new Float32Array(len), rand = rng(12);
  const add = (i, v) => { out[((i % len) + len) % len] += v; }; // tails wrap round, so the loop is seamless
  const pluck = (time, note, vol, secs, soft) => {
    const n = Math.round(RATE / hz(note)), buf = new Float32Array(n);
    let last = 0;
    for (let i = 0; i < n; i++) { last += ((rand() * 2 - 1) - last) * soft; buf[i] = last; }
    const start = Math.round(time * RATE), total = Math.round(secs * RATE);
    for (let i = 0, k = 0; i < total; i++) {
      const v = buf[k], nx = (k + 1) % n;
      buf[k] = (v + buf[nx]) * 0.4985; k = nx;
      add(start + i, v * vol * Math.min(1, i / 60) * Math.min(1, (total - i) / 3000));
    }
  };
  const drum = (time, vol) => {
    const s = Math.round(time * RATE);
    for (let i = 0; i < 9000; i++) add(s + i, Math.sin((i / RATE) * 6.28 * (88 - i * 0.002)) * vol * Math.exp(-i / 1900));
  };
  TUNE.forEach((bar, b) => {
    const t = b * 6 * BEAT;
    bar.forEach((n, i) => { if (n) pluck(t + i * BEAT + rand() * 0.008, n, 0.55, 1.3, 0.55); });
    [0, 3].forEach(i => { pluck(t + i * BEAT, BASS[b], 0.4, 1.6, 0.25); pluck(t + (i + 1) * BEAT, BASS[b] + 7, 0.2, 1, 0.35); pluck(t + (i + 2) * BEAT, BASS[b] + 12, 0.17, 1, 0.35); });
    drum(t, 0.2); drum(t + 3 * BEAT, 0.11);
    if (b % 2) drum(t + 5 * BEAT, 0.07);
  });
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < len; i++) out[i] *= 0.8 / peak;
  return out;
}

let ctx = null, src = null;
export function toggleMusic() {
  if (src) { src.stop(); src = null; return false; }
  ctx ||= new AudioContext({ sampleRate: RATE });
  ctx.resume();
  const data = renderLoop(), buffer = ctx.createBuffer(1, data.length, RATE), gain = ctx.createGain();
  buffer.copyToChannel(data, 0);
  gain.gain.value = 0.35;
  src = ctx.createBufferSource();
  src.buffer = buffer; src.loop = true;
  src.connect(gain).connect(ctx.destination);
  src.start();
  return true;
}
