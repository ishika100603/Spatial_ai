// Wooden game pieces, all low-poly and vertex-coloured.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

const col = new THREE.Color();
function part(geo, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.rotateX(rx); g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z);
  g.deleteAttribute('uv');
  col.set(color);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, s = 7) => new THREE.CylinderGeometry(a, b, h, s);
const cone = (r, h, s = 7) => new THREE.ConeGeometry(r, h, s);
const ball = (r) => new THREE.IcosahedronGeometry(r, 1);
function merge(parts) {
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

// Triangular prism roof, ridge along x
function roof(w, h, d) {
  const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
  return g;
}

function peak(seed) {
  const g = new THREE.ConeGeometry(1.25, 2.5, 7, 4).toNonIndexed();
  g.deleteAttribute('uv');
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = (y + 1.25) / 2.5;
    const h = Math.sin(x * 9.1 + seed * 3 + y * 5.3) * Math.cos(z * 7.7 + seed) * 0.22 * (1 - t);
    p.setXYZ(i, x * (1 + h), y + h * 0.5 + 1.2, z * (1 + h));
  }
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    col.set(y > 1.75 ? '#f1ece0' : y > 0.9 ? '#93887b' : '#776b5e');
    col.offsetHSL(0, 0, Math.sin(i * 12.9 + seed) * 0.025);
    for (let k = 0; k < 3; k++) c.set([col.r, col.g, col.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

function house(wall, tile) {
  return merge([
    part(box(0.7, 0.42, 0.5), wall, 0, 0.21, 0),
    part(roof(0.8, 0.36, 0.62), tile, 0, 0.42, 0),
    part(box(0.12, 0.3, 0.12), '#8d6f58', 0.2, 0.7, 0.08),
    part(box(0.14, 0.22, 0.03), '#5b3b24', 0, 0.11, 0.26),
  ]);
}

// Profile spun like a lathe-turned peg
function meeple() {
  const body = new THREE.Shape();
  body.moveTo(-0.34, 0); body.lineTo(-0.1, 0); body.lineTo(0, 0.2); body.lineTo(0.1, 0); body.lineTo(0.34, 0);
  body.lineTo(0.2, 0.42); body.lineTo(0.46, 0.56); body.lineTo(0.42, 0.72); body.lineTo(0.16, 0.76);
  body.absarc(0, 0.92, 0.19, -0.6, Math.PI + 0.6, false);
  body.lineTo(-0.42, 0.72); body.lineTo(-0.46, 0.56); body.lineTo(-0.2, 0.42); body.lineTo(-0.34, 0);
  const g = new THREE.ExtrudeGeometry(body, { depth: 0.22, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 8 });
  g.translate(0, 0.03, -0.11);
  return g;
}

export function makePieces() {
  const wheat = [];
  for (let i = -3; i <= 3; i++) wheat.push(part(box(1.5 - Math.abs(i) * 0.12, 0.24, 0.13), i % 2 ? '#e0b23c' : '#d09d2c', 0, 0.12, i * 0.22));

  const wall = [part(box(1.75, 0.6, 0.2), '#b9a788', 0, 0.3, 0)];
  for (let i = -3; i <= 3; i++) wall.push(part(box(0.14, 0.14, 0.22), '#c6b596', i * 0.25, 0.66, 0));

  const tower = [part(cyl(0.27, 0.31, 1.05, 8), '#ad9a7b', 0, 0.52, 0), part(cone(0.38, 0.55, 8), '#a8452e', 0, 1.32, 0)];

  return {
    pine: merge([part(cyl(0.06, 0.08, 0.3, 5), '#6b4a2f', 0, 0.12, 0), part(cone(0.36, 0.6, 6), '#2f5d34', 0, 0.48, 0), part(cone(0.27, 0.5, 6), '#386b3b', 0, 0.8, 0), part(cone(0.17, 0.38, 6), '#437a44', 0, 1.08, 0)]),
    tree: merge([part(cyl(0.06, 0.09, 0.4, 5), '#6b4a2f', 0, 0.18, 0), part(ball(0.34), '#5f8a3a', 0, 0.6, 0), part(ball(0.22), '#6f9a44', 0.18, 0.78, 0.08)]),
    peakA: peak(1), peakB: peak(4.2),
    rock: merge([part(new THREE.DodecahedronGeometry(0.2), '#8a7f72', 0, 0.1, 0)]),
    wheat: merge(wheat),
    sheep: merge([part(new THREE.DodecahedronGeometry(0.17), '#f4efe2', 0, 0.24, 0), part(new THREE.DodecahedronGeometry(0.13), '#f4efe2', -0.12, 0.23, 0), part(box(0.11, 0.1, 0.1), '#3e342c', 0.2, 0.29, 0), part(box(0.2, 0.14, 0.12), '#3e342c', 0, 0.07, 0)]),
    clay: merge([part(cone(0.8, 0.5, 8), '#b4613a', 0, 0.22, 0), part(cone(0.5, 0.36, 7), '#c67548', 0.55, 0.16, 0.2)]),
    grain: merge([-1, 0, 1].map(i => part(cyl(0.03, 0.04, 0.5, 4), i ? '#cfa235' : '#e0b84a', i * 0.09, 0.24, (i * i) * 0.08, 0, 0, i * 0.18))),
    dune: merge([part(cone(0.95, 0.28, 9), '#e3c88a', 0, 0.13, 0)]),
    scrub: merge([part(cyl(0.03, 0.05, 0.45, 4), '#8a6b45', 0, 0.2, 0), part(cyl(0.02, 0.03, 0.35, 4), '#8a6b45', 0.12, 0.35, 0, 0, 0, -0.8), part(cyl(0.02, 0.03, 0.3, 4), '#8a6b45', -0.1, 0.33, 0, 0, 0, 0.8)]),
    reed: merge([-1, 0, 1].map(i => part(cyl(0.02, 0.03, 0.5, 4), '#7d8a45', i * 0.09, 0.24, (i * i) * 0.08, 0, 0, i * 0.15))),
    houseA: house('#efe1c0', '#b5482d'), houseB: house('#e2cda4', '#8f4a2b'),
    church: merge([part(box(0.95, 0.6, 0.55), '#e8dcc0', 0, 0.3, 0), part(roof(1.02, 0.42, 0.68), '#6d4632', 0, 0.6, 0), part(box(0.4, 1.15, 0.4), '#ddcfae', -0.6, 0.57, 0), part(cone(0.34, 0.8, 4), '#6d4632', -0.6, 1.54, 0, Math.PI / 4), part(box(0.04, 0.26, 0.04), '#c9a13b', -0.6, 2.05, 0)]),
    wall: merge(wall), tower: merge(tower),
    keep: merge([part(box(0.9, 1.5, 0.9), '#b5a283', 0, 0.75, 0), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [part(cyl(0.19, 0.21, 1.85, 7), '#a69375', a * 0.45, 0.92, b * 0.45), part(cone(0.27, 0.46, 7), '#a8452e', a * 0.45, 2.06, b * 0.45)])]),
    mill: merge([part(cyl(0.22, 0.36, 0.95, 8), '#e6d8b8', 0, 0.47, 0), part(cone(0.3, 0.36, 8), '#7a4a30', 0, 1.1, 0), ...[0, 1].map(i => part(box(1.5, 0.12, 0.03), '#f0e6cc', 0, 0.88, 0.36, 0, 0, Math.PI / 4 + i * Math.PI / 2))]),
    ship: merge([part(box(1.1, 0.22, 0.42), '#7a4e2c', 0, 0.12, 0), part(box(0.25, 0.22, 0.4), '#8d5d36', -0.45, 0.3, 0), part(cone(0.2, 0.4, 4), '#7a4e2c', 0.7, 0.14, 0, 0, 0, -Math.PI / 2), part(cyl(0.03, 0.03, 1.3, 5), '#5c3a20', 0.05, 0.8, 0), part(box(0.05, 0.7, 0.75), '#f3e8cd', 0.1, 0.95, 0), part(box(0.06, 0.14, 0.76), '#b23a2a', 0.1, 0.95, 0)]),
    tent: merge([part(cone(0.6, 0.75, 5), '#4a3a30', 0, 0.37, 0), part(cyl(0.02, 0.02, 1.1, 4), '#2a201a', 0, 0.55, 0), part(box(0.34, 0.2, 0.02), '#1d1a1a', 0.18, 1, 0)]),
    bridge: merge([part(box(1.5, 0.14, 0.75), '#a78659', 0, 0.3, 0), part(box(1.5, 0.16, 0.07), '#7d5c36', 0, 0.43, 0.36), part(box(1.5, 0.16, 0.07), '#7d5c36', 0, 0.43, -0.36)]),
    disc: merge([part(cyl(0.72, 0.72, 0.14, 24), '#eedfb9', 0, 0.07, 0)]),
    meeple: meeple(),
    cart: merge([part(box(0.9, 0.14, 0.5), '#8a5f38', 0, 0.28, 0), ...[-0.28, 0.28].flatMap(x => [-0.28, 0.28].map(z => part(cyl(0.18, 0.18, 0.07, 10), '#4d3320', x, 0.18, z, 0, Math.PI / 2))), part(box(0.5, 0.06, 0.06), '#6b4a2f', 0.68, 0.26, 0), part(box(0.42, 0.22, 0.2), '#7c5a40', 1.0, 0.42, 0), part(box(0.12, 0.3, 0.14), '#7c5a40', 1.22, 0.6, 0), ...[0.86, 1.14].map(x => part(box(0.07, 0.34, 0.16), '#5d4330', x, 0.16, 0))]),
    canopy: merge([part(cyl(0.3, 0.3, 0.8, 12), '#fff', 0, 0.5, 0, 0, 0, Math.PI / 2)]),
    pin: merge([part(cyl(0.05, 0.05, 1.9, 5), '#fff', 0, 0.95, 0), part(ball(0.36), '#fff', 0, 2.1, 0)]),
  };
}
