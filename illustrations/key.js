import * as THREE from 'three';
import { V, createIllustration, rounded, solid } from './engine.js';

/* ---------- Key illustration: solid gold ring and stem ---------- */
function circle(cx, cy, r, n) {
  return Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return V(cx + r * Math.cos(a), cy + r * Math.sin(a)); });
}

function keyParts(mats) {
  const ring = new THREE.Mesh(solid(circle(.045, 2.22, 1.44, 128), { hole: circle(.045, 2.22, .68, 80) }), mats.gold);
  const stem = new THREE.Mesh(solid(rounded([
    [-.34, .31, .419], [-.34, -3.42, .4], [.30, -3.42, .4], [.46, -3.15, .06],
    [1.53, -3.15, .405], [1.53, -2.33, .405], [.50, -2.33, .08], [.50, -1.72, .08],
    [1.53, -1.72, .395], [1.53, -.92, .395], [.50, -.92, .08], [.50, .31, .419],
  ])), mats.gold);
  return [ring, stem];
}

export function createKeyIllustration(container, options) {
  return createIllustration(container, keyParts, options);
}
