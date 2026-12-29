import * as THREE from 'three';
import { V, createIllustration, solid } from './engine.js';

/* ---------- Clock illustration: solid gold hands that show the device's real time ---------- */
const HAND = { hour: 1.95, minute: 3.0, half: .42 };   // pivot to the centre of the round end, and half the thickness

// Distance from the pivot to the edge of a round-ended hand, `turn` radians away from its direction.
function handReach(length, turn) {
  const { half } = HAND, c = Math.cos(turn), s = Math.abs(Math.sin(turn));
  if (c <= 0) return half;                                                  // round end at the pivot
  if (s * length >= half * c) return half / s;                              // straight side
  return length * c + Math.sqrt(Math.max(0, half * half - length * length * s * s));   // round tip
}

// Both hands as one outline, so they stay a single piece of gold at every time, even when they overlap.
function handsOutline(hour, minute) {
  const TAU = Math.PI * 2, wrap = a => ((a % TAU) + TAU) % TAU;
  const lead = a => handReach(HAND.minute, a - minute) - handReach(HAND.hour, a - hour);
  const at = a => { const r = Math.max(handReach(HAND.minute, a - minute), handReach(HAND.hour, a - hour)); return V(r * Math.cos(a), r * Math.sin(a)); };

  const angles = [];
  for (const [length, dir] of [[HAND.hour, hour], [HAND.minute, minute]]) {
    for (let i = 0; i <= 32; i++) {
      const t = -Math.PI / 2 + Math.PI * i / 32;
      angles.push(wrap(dir + Math.atan2(HAND.half * Math.sin(t), length + HAND.half * Math.cos(t))), wrap(dir + Math.PI + t));
    }
  }
  angles.sort((a, b) => a - b);

  // Walk around the pivot; where one hand takes over from the other there is an inner corner.
  const pts = [], corners = [];
  angles.forEach((a, i) => {
    pts.push(at(a));
    let lo = a, hi = i + 1 < angles.length ? angles[i + 1] : angles[0] + TAU;
    const first = lead(lo) > 0;
    if (first === lead(hi) > 0) return;
    for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (lead(mid) > 0 === first) lo = mid; else hi = mid; }
    corners.push(at(hi));
    pts.push(corners.at(-1));
  });

  // Soften each inner corner with a small curve, like cast metal.
  const SOFT = .1;
  for (const corner of corners) {
    const n = pts.length, here = pts.indexOf(corner);
    if (here < 0) continue;                       // already smoothed away with a corner right next to it
    let after = (here + 1) % n, before = (here + n - 1) % n;
    while (pts[after].distanceTo(corner) < SOFT) after = (after + 1) % n;
    while (pts[before].distanceTo(corner) < SOFT) before = (before + n - 1) % n;
    const from = corner.clone().add(pts[before].clone().sub(corner).setLength(SOFT));
    const to = corner.clone().add(pts[after].clone().sub(corner).setLength(SOFT));
    const curve = Array.from({ length: 9 }, (_, k) => {
      const t = k / 8;
      return from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(corner, 2 * t * (1 - t)).addScaledVector(to, t * t);
    });
    const kept = [];
    for (let i = after; ; i = (i + 1) % n) { kept.push(pts[i]); if (i === before) break; }
    pts.splice(0, n, ...kept, ...curve);
  }
  return pts;
}

function clockParts(mats) {
  const hands = new THREE.Mesh(new THREE.BufferGeometry(), mats.gold);
  let shownSecond = -1;
  // Called by the engine before every frame; the shape only changes once a second.
  hands.userData.update = () => {
    const now = new Date(), second = Math.floor(now / 1000);
    if (second === shownSecond) return;
    shownSecond = second;
    const minutes = now.getMinutes() + now.getSeconds() / 60, hours = now.getHours() % 12 + minutes / 60;
    const toAngle = part => Math.PI / 2 - part * Math.PI * 2;       // 12 o'clock is up, clockwise
    hands.geometry.dispose();
    hands.geometry = solid(handsOutline(toAngle(hours / 12), toAngle(minutes / 60)));
  };
  hands.userData.update();
  return [hands];
}

export function createClockIllustration(container, options) {
  return createIllustration(container, clockParts, options);
}
