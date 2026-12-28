import * as THREE from 'three';
import { V, createIllustration, rounded, solid } from './engine.js';

/* ---------- Check illustration: solid gold tick ---------- */
// Thick "V" stroke p1 -> corner -> p2 with round ends.
function tick(p1, corner, p2, half, outerRadius, innerRadius) {
  const d1 = p1.clone().sub(corner).normalize(), d2 = p2.clone().sub(corner).normalize();
  const n1 = V(d1.y, -d1.x), n2 = V(-d2.y, d2.x);       // both point into the V
  const bis = d1.clone().add(d2).normalize();
  const reach = half / Math.sin(Math.acos(d1.dot(d2)) / 2), r = half * .995;
  const at = (p, d, n, s, rad) => { const q = p.clone().addScaledVector(d, half).addScaledVector(n, s * half); return [q.x, q.y, rad]; };
  const outer = corner.clone().addScaledVector(bis, -reach), inner = corner.clone().addScaledVector(bis, reach);
  return rounded([
    [outer.x, outer.y, outerRadius], at(p2, d2, n2, -1, r), at(p2, d2, n2, 1, r),
    [inner.x, inner.y, innerRadius], at(p1, d1, n1, 1, r), at(p1, d1, n1, -1, r),
  ]);
}

function checkParts(mats) {
  return [new THREE.Mesh(solid(tick(V(-2.05, .37), V(-.24, -1.2), V(2.466, 1.86), .48, .45, .07)), mats.gold)];
}

export function createCheckIllustration(container, options) {
  return createIllustration(container, checkParts, options);
}
