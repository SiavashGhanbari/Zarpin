import * as THREE from 'three';
import { createIllustration, rounded, solid } from './engine.js';

/* ---------- Clock illustration: solid gold hands, fixed at a right angle like a clock icon ---------- */
function clockParts(mats) {
  return [new THREE.Mesh(solid(rounded([
    [-.42, -.42, .4], [2.37, -.42, .418], [2.37, .42, .418],
    [.42, .42, .07], [.42, 3.42, .418], [-.42, 3.42, .418],
  ])), mats.gold)];
}

export function createClockIllustration(container, options) {
  return createIllustration(container, clockParts, options);
}
