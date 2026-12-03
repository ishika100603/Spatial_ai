// Painted textures, drawn in code so everything is original.
import * as THREE from 'three';
import { rng } from './board.js';

const PAINT = {
  forest: ['#4f7a3d', '#3f6833', '#628c48'], field: ['#d9b449', '#c99f38', '#e6c766'],
  desert: ['#e2cb96', '#d3b87c', '#eedbad'], pasture: ['#93b552', '#82a546', '#a6c566'], hills: ['#c27d4e', '#ad683d', '#d29366'],
  mountain: ['#9a8f7f', '#857a6b', '#b0a595'], marsh: ['#8a9a5e', '#748755', '#6f8f86'],
  town: ['#cdb98c', '#bda877', '#dccaa0'], shore: ['#cfc39c', '#c2b48a', '#dacfac'],
  sea: ['#4f93ad', '#468aa5', '#62a3ba'],
};

function canvasTex(size, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function tileTexture(name) {
  const [base, dark, light] = PAINT[name], rand = rng(name.length * 977 + name.charCodeAt(0));
  return canvasTex(256, (c, s) => {
    c.fillStyle = base; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 420; i++) { // brush strokes
      c.globalAlpha = 0.1 + rand() * 0.2;
      c.strokeStyle = rand() < 0.5 ? dark : light;
      c.lineWidth = 1 + rand() * 5;
      const x = rand() * s, y = rand() * s, a = name === 'sea' ? rand() * 0.3 : rand() * 6.3, l = 8 + rand() * 26;
      c.beginPath(); c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 4, y + Math.sin(a) * l * 0.5 - 4, x + Math.cos(a) * l, y + Math.sin(a) * l);
      c.stroke();
    }
    c.globalAlpha = 1;
    // soft darker rim, like a printed tile
    const g = c.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s * 0.5);
    g.addColorStop(0, 'rgba(50,30,10,0)'); g.addColorStop(1, name === 'sea' ? 'rgba(10,40,60,.16)' : 'rgba(60,38,12,.28)');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
  });
}

export function woodTexture() {
  const rand = rng(5);
  const t = canvasTex(1024, (c, s) => {
    for (let p = 0; p < 8; p++) {
      const y = (p * s) / 8, h = s / 8;
      c.fillStyle = `hsl(${24 + rand() * 5},${38 + rand() * 8}%,${36 + rand() * 6}%)`;
      c.fillRect(0, y, s, h);
      for (let i = 0; i < 70; i++) {
        c.strokeStyle = rand() < 0.5 ? 'rgba(20,8,2,.16)' : 'rgba(220,160,100,.07)';
        c.lineWidth = 0.5 + rand() * 2;
        const yy = y + rand() * h;
        c.beginPath(); c.moveTo(0, yy);
        c.bezierCurveTo(s * 0.3, yy + rand() * 8 - 4, s * 0.6, yy + rand() * 8 - 4, s, yy); c.stroke();
      }
      c.fillStyle = 'rgba(12,5,0,.6)'; c.fillRect(0, y, s, 2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 4);
  return t;
}

export function tokenTexture(n) {
  return canvasTex(128, (c, s) => {
    c.fillStyle = '#f0e2bd'; c.fillRect(0, 0, s, s);
    c.strokeStyle = '#a98a55'; c.lineWidth = 4; c.beginPath(); c.arc(s / 2, s / 2, 55, 0, 7); c.stroke();
    const hot = n === 6 || n === 8;
    c.fillStyle = hot ? '#b3261e' : '#3a2a18';
    c.font = 'bold 62px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(n, s / 2, s / 2 - 3);
    const pips = 6 - Math.abs(7 - n);
    for (let i = 0; i < pips; i++) { c.beginPath(); c.arc(s / 2 + (i - (pips - 1) / 2) * 11, s / 2 + 36, 4, 0, 7); c.fill(); }
  });
}

export function dotTexture() {
  return canvasTex(32, c => { c.fillStyle = '#fff'; c.beginPath(); c.arc(16, 16, 14, 0, 7); c.fill(); });
}
