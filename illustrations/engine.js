// Shared 3D engine for Zarpin illustrations: studio light, gold and white-stone materials,
// bevelled shapes, slow automatic swing and touch rotation. Change it here and every illustration follows.
import * as THREE from 'three';

/* ---------- Settings ---------- */
export const DEFAULTS = {
  speed: 2,            // automatic motion: 1 = one full swing in autoPeriod seconds, 2 = twice as fast, 0 = still
  maxAngle: 45,        // horizontal limit, degrees to each side
  maxTilt: 25,         // vertical limit, degrees up and down
  autoAngle: 30,       // how far the automatic motion swings, degrees to each side
  autoTilt: 3,         // how far the automatic motion tilts, degrees up and down
  autoPeriod: 14,      // seconds for one full slow swing
  dragAngle: 0.3,      // degrees per CSS pixel of finger travel
  friction: 3.2,       // higher = stops sooner after release
  resumeDelay: 1.2,    // seconds of rest before the automatic motion takes over again
};
const DEPTH = 1.08;
const GOLD = 0xffb03c;
const STONE = 0xfff0dc;

/* ---------- Studio: softboxes in a neutral room, as an HDR environment ---------- */
function studioEnvironment(renderer) {
  const W = 1024, H = 512, data = new Float32Array(W * H * 4);
  const norm = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // Direction from azimuth (0 = camera side, 90 = right) and elevation, in degrees.
  const dir = (az, el) => { az *= Math.PI / 180; el *= Math.PI / 180; return norm(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); };

  // w/h: half size (tangent), s: edge softness, i: intensity
  const boxes = [
    { d: dir(-9, 3),    w: .58, h: .66, s: .34, i: 1.9 },   // key softbox beside the camera: what the front faces mirror at rest
    { d: dir(34, 6),    w: .10, h: .75, s: .07, i: 4.4 },   // strip, sweeps across the faces on a right turn
    { d: dir(-64, 10),  w: .20, h: 1.0, s: .08, i: 4.6 },   // tall strip, left
    { d: dir(76, 14),   w: .36, h: .80, s: .16, i: 3.4 },   // softbox, right
    { d: dir(130, 20),  w: .30, h: .60, s: .14, i: 2.8 },   // rim, back right
    { d: dir(-122, 20), w: .34, h: .70, s: .16, i: 2.8 },   // rim, back left
    { d: dir(6, -42),   w: .70, h: .12, s: .07, i: 3.2 },   // low reflector
    { d: dir(0, 88),    w: .80, h: .80, s: .30, i: 2.4 },   // overhead scrim
  ].map(b => {
    const r = norm(b.d[2], 0, -b.d[0]);
    const u = [b.d[1] * r[2] - b.d[2] * r[1], b.d[2] * r[0] - b.d[0] * r[2], b.d[0] * r[1] - b.d[1] * r[0]];
    return { ...b, r, u };
  });

  for (let j = 0; j < H; j++) {
    const lat = ((j + .5) / H - .5) * Math.PI, y = Math.sin(lat), c = Math.cos(lat);
    for (let i = 0; i < W; i++) {
      const az = ((i + .5) / W - .5) * Math.PI * 2, x = Math.cos(az) * c, z = Math.sin(az) * c;
      // Light grey cyclorama: bright floor, darker horizon, soft ceiling.
      let L = .13 + .24 * smooth(.05, .9, y) + .26 * smooth(-.2, -.9, y);
      for (const b of boxes) {
        const f = x * b.d[0] + y * b.d[1] + z * b.d[2];
        if (f <= .05) continue;
        const px = Math.abs((x * b.r[0] + y * b.r[1] + z * b.r[2]) / f);
        const py = Math.abs((x * b.u[0] + y * b.u[1] + z * b.u[2]) / f);
        const m = (1 - smooth(b.w - b.s, b.w + b.s, px)) * (1 - smooth(b.h - b.s, b.h + b.s, py));
        const fall = 1 - .5 * Math.min(1, Math.hypot(px / b.w, py / b.h) * .7);   // brighter in the middle, like a real diffuser
        L += (b.i * fall - L) * m;
      }
      const o = (j * W + i) * 4;
      data[o] = L; data[o + 1] = L * .975; data[o + 2] = L * .94; data[o + 3] = 1;
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(tex);
  pmrem.dispose(); tex.dispose();
  return target;
}

/* ---------- Materials ---------- */
const NOISE = /* glsl */`
  varying vec3 vObj;
  float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float vnoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { return .5 * vnoise(p) + .25 * vnoise(p * 2.03 + 7.1) + .125 * vnoise(p * 4.1 + 3.7) + .0625 * vnoise(p * 8.3 + 1.3); }
`;
// Interpolated normals can tip past the horizon on far edges and sparkle black; keep them facing the camera.
const FACE_CAMERA = `{ vec3 v = normalize(vViewPosition); normal = normalize(normal + v * max(0., .04 - dot(normal, v))); }`;
function patch(material, key, pars, replacements) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    let f = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE + pars);
    for (const [chunk, code] of replacements) f = f.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => key;
  return material;
}

// Cast bullion: pure metal whose polished skin is very slightly wavy, so reflections bend like on a real bar.
function goldMaterial() {
  return patch(new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: .11 }), 'gold', 'uniform mat3 normalMatrix;', [
    ['roughnessmap_fragment', 'roughnessFactor += .09 * (fbm(vObj * 2.6) - .45);'],
    ['normal_fragment_maps', `{
      vec3 p = vObj * 1.15; const float e = .06; float n = vnoise(p);
      vec3 g = vec3(vnoise(p + vec3(e,0,0)) - n, vnoise(p + vec3(0,e,0)) - n, vnoise(p + vec3(0,0,e)) - n) / e;
      normal = normalize(normal - normalMatrix * g * .050);
    }` + FACE_CAMERA],
  ]);
}

// Polished white onyx: milky body, faint warm veins, glassy clear surface.
function stoneMaterial() {
  return patch(new THREE.MeshPhysicalMaterial({
    color: STONE, metalness: 0, roughness: .34, ior: 1.6, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.3,
  }), 'stone', 'float gVein;', [
    ['color_fragment', `{
      vec3 p = vObj * vec3(.62, .62, .9);
      vec3 w = vec3(fbm(p + 2.3), fbm(p + 9.1), fbm(p + 17.7));
      float n = fbm(p * 1.25 + w * 2.6);
      float cloud = smoothstep(.28, .66, n);
      gVein = pow(1. - abs(2. * fract(n * 3.1) - 1.), 9.);
      diffuseColor.rgb *= mix(vec3(.86, .80, .72), vec3(1.), cloud);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .44, .26), gVein * .5);
    }`],
    ['roughnessmap_fragment', 'roughnessFactor += .12 * gVein;'],
    ['normal_fragment_maps', FACE_CAMERA],
    ['clearcoat_normal_fragment_begin', 'clearcoatNormal = normal;'],
    // Light entering the stone and scattering back out keeps the shadow side luminous.
    ['emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(.20, .165, .125);'],
  ]);
}

/* ---------- Geometry: outlines are [x, y] lists in emblem space (outer radius ~5.7) ---------- */
export const V = (x, y) => new THREE.Vector2(x, y);

// Ring segment with round caps; a0/a1 are the cap centres in degrees.
export function arcBar(a0, a1, R = 5.3, half = .425) {
  a0 = THREE.MathUtils.degToRad(a0); a1 = THREE.MathUtils.degToRad(a1);
  const pts = [], N = 56, C = 20;
  for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * i / N; pts.push(V((R + half) * Math.cos(a), (R + half) * Math.sin(a))); }
  for (let i = 1; i < C; i++) { const a = a1 + Math.PI * i / C; pts.push(V(R * Math.cos(a1) + half * Math.cos(a), R * Math.sin(a1) + half * Math.sin(a))); }
  for (let i = N; i >= 0; i--) { const a = a0 + (a1 - a0) * i / N; pts.push(V((R - half) * Math.cos(a), (R - half) * Math.sin(a))); }
  for (let i = 1; i < C; i++) { const a = a0 + Math.PI + Math.PI * i / C; pts.push(V(R * Math.cos(a0) + half * Math.cos(a), R * Math.sin(a0) + half * Math.sin(a))); }
  return pts;
}

// Polygon with a fillet radius on each corner: [[x, y, r], ...]
export function rounded(corners) {
  const pts = [];
  corners.forEach(([x, y, r], i) => {
    const n = corners.length, p = V(x, y);
    const a = V(...corners[(i + n - 1) % n]).sub(p).normalize();
    const b = V(...corners[(i + 1) % n]).sub(p).normalize();
    const half = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1)) / 2;
    const centre = a.clone().add(b).normalize().multiplyScalar(r / Math.sin(half)).add(p);
    const s = a.clone().multiplyScalar(r / Math.tan(half)).add(p).sub(centre);
    const e = b.clone().multiplyScalar(r / Math.tan(half)).add(p).sub(centre);
    const from = Math.atan2(s.y, s.x);
    const sweep = Math.atan2(s.x * e.y - s.y * e.x, s.dot(e));
    const steps = Math.max(5, Math.ceil(Math.abs(sweep) / .12));
    for (let k = 0; k <= steps; k++) { const t = from + sweep * k / steps; pts.push(V(centre.x + r * Math.cos(t), centre.y + r * Math.sin(t))); }
  });
  return pts;
}


// Counter-clockwise outline (clockwise for holes) with exact smooth normals.
function contour(pts, hole = false) {
  pts = pts.filter((p, i) => p.distanceTo(pts[(i + 1) % pts.length]) > 1e-4);
  if (THREE.ShapeUtils.isClockWise(pts) !== hole) pts.reverse();
  const n = pts.length;
  const normals = pts.map((p, i) => {
    const a = p.clone().sub(pts[(i + n - 1) % n]), b = pts[(i + 1) % n].clone().sub(p), la = a.length(), lb = b.length();
    const t = a.multiplyScalar(lb / la).add(b.multiplyScalar(la / lb)).normalize();
    return V(t.y, -t.x);
  });
  return { pts, normals };
}

// Bevelled extrusion between z0 and z1. (ExtrudeGeometry facets curved walls, which ruins reflections.)
// `dome` tilts the flat caps' normals a touch, so light sweeps across a face instead of blinking on and off.
export function solid(outline, { hole = null, z0 = -DEPTH / 2, z1 = DEPTH / 2, bevel = .075, inset = 0, dome = .05 } = {}) {
  const pos = [], nor = [], idx = [], STEPS = 6;
  const rings = [contour(outline), hole && contour(hole, true)].filter(Boolean);
  if (inset) for (const r of rings) r.pts = r.pts.map((p, i) => p.clone().addScaledVector(r.normals[i], -inset));

  for (const { pts, normals } of rings) {
    const n = pts.length, base = pos.length / 3, rows = [];
    for (let k = 0; k <= STEPS; k++) { const f = Math.PI / 2 * (1 - k / STEPS); rows.push([Math.cos(f), Math.sin(f), z1 - bevel]); }
    for (let k = 0; k <= STEPS; k++) { const f = -Math.PI / 2 * k / STEPS; rows.push([Math.cos(f), Math.sin(f), z0 + bevel]); }
    for (const [c, s, z] of rows) for (let i = 0; i < n; i++) {
      const p = pts[i], m = normals[i], d = bevel * (1 - c);
      pos.push(p.x - m.x * d, p.y - m.y * d, z + s * bevel);
      nor.push(m.x * c, m.y * c, s);
    }
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = base + r * n + i, b = base + r * n + j;
      idx.push(a, a + n, b, b, a + n, b + n);
    }
  }

  const caps = rings.map(({ pts, normals }) => pts.map((p, i) => p.clone().addScaledVector(normals[i], -bevel)));
  const tris = THREE.ShapeUtils.triangulateShape(caps[0], caps.slice(1));
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (const p of caps.flat()) {
      pos.push(p.x, p.y, side > 0 ? z1 : z0);
      const l = Math.hypot(p.x * dome, p.y * dome, 1);
      nor.push(p.x * dome / l, p.y * dome / l, side / l);
    }
    for (const [a, b, c] of tris) side > 0 ? idx.push(base + a, base + b, base + c) : idx.push(base + a, base + c, base + b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// A gold body with a polished stone slab set into its front and back, leaving a thin gold rim.
export function inlaid(outline, mats) {
  const g = new THREE.Group(), top = DEPTH / 2;
  const slab = { bevel: .05, inset: .08, dome: .03 };
  g.add(new THREE.Mesh(solid(outline, { bevel: .045 }), mats.gold));
  g.add(new THREE.Mesh(solid(outline, { ...slab, z0: top - .1, z1: top + .045 }), mats.stone));
  g.add(new THREE.Mesh(solid(outline, { ...slab, z0: -top - .045, z1: -top + .1 }), mats.stone));
  return g;
}

// The four frame arcs shared by the illustration family.
function frameArcs(mats) {
  return [[19.5, 75], [107, 160.5], [194, 260], [290.5, 348.5]].map(([a, b]) => inlaid(arcBar(a, b), mats));
}

/* ---------- Scene, motion and touch ---------- */
export function createIllustration(container, buildParts, options = {}) {
  const cfg = { ...DEFAULTS, ...options }, RAD = Math.PI / 180;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  container.append(canvas);
  // Drags in both directions rotate, so the page must not scroll from here.
  Object.assign(container.style, { touchAction: 'none', userSelect: 'none', webkitUserSelect: 'none', cursor: 'grab' });

  const scene = new THREE.Scene();
  const env = studioEnvironment(renderer);
  scene.environment = env.texture;
  const VIEW = 15;     // world units visible across the smaller side
  const camera = new THREE.PerspectiveCamera(16, 1, 1, 400);

  const mats = { gold: goldMaterial(), stone: stoneMaterial() };
  const emblem = new THREE.Group();
  const parts = buildParts(mats);        // a part may carry userData.update(), called before every frame
  emblem.add(...frameArcs(mats), ...parts);
  const turntable = new THREE.Group();   // rests facing the viewer
  turntable.add(emblem);
  scene.add(turntable);

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const limitX = a => Math.max(-cfg.maxAngle, Math.min(cfg.maxAngle, a));
  const limitY = a => Math.max(-cfg.maxTilt, Math.min(cfg.maxTilt, a));
  // x: horizontal turn, y: vertical tilt. Degrees and degrees/s.
  const goal = V(0, 0), shown = V(0, 0), speed = V(0, 0);
  let phase = 0, auto = 1, rest = Infinity;         // automatic swing
  let pointer = null, lastX = 0, lastY = 0, lastT = 0;
  const nudge = (dx, dy) => goal.set(limitX(goal.x + dx), limitY(goal.y + dy));

  const on = (type, fn) => container.addEventListener(type, fn);
  const down = e => {
    if (pointer !== null || e.button) return;
    pointer = e.pointerId; lastX = e.clientX; lastY = e.clientY; lastT = e.timeStamp; speed.set(0, 0);
    container.setPointerCapture(pointer);
    container.style.cursor = 'grabbing';
  };
  const move = e => {
    if (e.pointerId !== pointer) return;
    if (e.pointerType === 'mouse' && !e.buttons) return up(e);   // button was released outside the window
    const dx = (e.clientX - lastX) * cfg.dragAngle, dy = (e.clientY - lastY) * cfg.dragAngle;
    const dt = Math.max(1, e.timeStamp - lastT) / 1000;
    nudge(dx, dy);
    speed.lerp(V(dx / dt, dy / dt), 1 - Math.exp(-dt / .035));
    lastX = e.clientX; lastY = e.clientY; lastT = e.timeStamp;
  };
  const up = e => {
    if (e.pointerId !== pointer) return;
    pointer = null; rest = 0;
    container.style.cursor = 'grab';
    if (e.type === 'pointerup' && e.timeStamp - lastT < 80) speed.clampLength(0, 240); else speed.set(0, 0);
  };
  const key = e => {
    const d = { ArrowLeft: [-9, 0], ArrowRight: [9, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
    if (!d) return;
    e.preventDefault(); nudge(...d); speed.set(0, 0); rest = 0;
  };
  on('pointerdown', down); on('pointermove', move); on('keydown', key);
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(t, up);

  // Where the automatic motion wants to be. With both directions on, it draws a slow figure of eight.
  const swing = () => {
    if (still || !cfg.speed) return V(0, 0);
    return V(Math.min(cfg.autoAngle, cfg.maxAngle) * Math.sin(phase),
             Math.min(cfg.autoTilt, cfg.maxTilt) * Math.sin(cfg.autoAngle ? phase * 2 : phase));
  };
  const gap = V(0, 0);     // distance still to close before the motion follows the swing exactly

  function step(dt) {
    if (pointer !== null) auto = 0;
    else if (rest < cfg.resumeDelay) {
      auto = 0;
      nudge(speed.x * dt, speed.y * dt);
      speed.multiplyScalar(Math.exp(-cfg.friction * dt));
      if (Math.abs(goal.x) >= cfg.maxAngle) speed.x = 0;
      if (Math.abs(goal.y) >= cfg.maxTilt) speed.y = 0;
      if (speed.length() < 4) rest += dt;
      // Pick up the swing from wherever the user left it.
      if (rest >= cfg.resumeDelay) {
        phase = cfg.autoAngle ? Math.asin(Math.max(-1, Math.min(1, goal.x / cfg.autoAngle))) : 0;
        gap.copy(goal).sub(swing());
      }
    } else {
      auto = Math.min(1, auto + dt / 2.5);
      phase += dt * auto * cfg.speed * Math.PI * 2 / cfg.autoPeriod;
      gap.multiplyScalar(Math.exp(-3 * auto * dt));
      goal.copy(swing()).add(gap);
      nudge(0, 0);
    }
    shown.lerp(goal, 1 - Math.exp(-16 * dt));
    turntable.rotation.set(shown.y * RAD, shown.x * RAD, 0);
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 3));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = VIEW / 2 / Math.tan(8 * RAD) / Math.min(1, camera.aspect);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  let prev = 0;
  const frame = now => { step(Math.min(.05, prev ? (now - prev) / 1000 : 0)); prev = now; for (const p of parts) p.userData.update?.(); renderer.render(scene, camera); };
  // Do not spend battery while off screen.
  const io = new IntersectionObserver(([e]) => { prev = 0; renderer.setAnimationLoop(e.isIntersecting ? frame : null); });
  io.observe(container);

  return {
    get angle() { return { x: shown.x, y: shown.y }; },
    // Change any setting while it runs: art.update({ speed: 2, autoAngle: 30 })
    update(next) {
      Object.assign(cfg, next);
      nudge(0, 0);
      gap.copy(goal).sub(swing());
    },
    dispose() {
      renderer.setAnimationLoop(null); ro.disconnect(); io.disconnect();
      container.removeEventListener('pointerdown', down); container.removeEventListener('pointermove', move); container.removeEventListener('keydown', key);
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) container.removeEventListener(t, up);
      scene.traverse(o => o.geometry?.dispose());
      mats.gold.dispose(); mats.stone.dispose(); env.dispose(); renderer.dispose(); canvas.remove();
    },
  };
}
