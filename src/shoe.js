import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Retro runner, built procedurally. Every part is its own mesh so it can be
// coloured independently. Coordinates: x = length (heel -, toe +), y = up,
// z = width.

export const PARTS = [
  { id: 'mesh', name: 'Mesh base', color: '#f4f4f1', finish: 'knit' },
  { id: 'mudguard', name: 'Mudguard', color: '#ecece8', finish: 'leather' },
  { id: 'heel', name: 'Heel overlay', color: '#ecece8', finish: 'leather' },
  { id: 'eyestay', name: 'Eyestay', color: '#efefeb', finish: 'leather' },
  { id: 'stripe', name: 'Side stripe', color: '#ffffff', finish: 'leather' },
  { id: 'collar', name: 'Collar', color: '#f0f0ec', finish: 'suede' },
  { id: 'tongue', name: 'Tongue', color: '#f4f4f1', finish: 'knit' },
  { id: 'label', name: 'Tongue label', color: '#ffffff', finish: 'rubber' },
  { id: 'laces', name: 'Laces', color: '#ffffff', finish: 'fabric' },
  { id: 'eyelets', name: 'Eyelets', color: '#e9e9e5', finish: 'rubber' },
  { id: 'tab', name: 'Heel tab', color: '#ecece8', finish: 'rubber' },
  { id: 'lining', name: 'Lining', color: '#e4e4e0', finish: 'fabric' },
  { id: 'midsole', name: 'Midsole', color: '#f7f7f4', finish: 'foam' },
  { id: 'air', name: 'Air window', color: '#dfe6ec', finish: 'clear' },
  { id: 'outsole', name: 'Outsole', color: '#d3d3cf', finish: 'rubber' },
];

const L = 2.8;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function profile(points) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([u, v]) => new THREE.Vector3(u, v, 0)),
    false,
    'centripetal',
  );
  const s = curve.getSpacedPoints(800);
  return (u) => {
    u = clamp(u, 0, 1);
    let lo = 0;
    let hi = s.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (s[m].x < u) lo = m;
      else hi = m;
    }
    const a = s[lo];
    const b = s[hi];
    const t = b.x === a.x ? 0 : clamp((u - a.x) / (b.x - a.x), 0, 1);
    return Math.max(0, a.y + (b.y - a.y) * t);
  };
}

// Half width of the last (foot shape), u: 0 heel .. 1 toe
const width = profile([
  [0, 0], [0.012, 0.19], [0.045, 0.31], [0.12, 0.365], [0.3, 0.36],
  [0.45, 0.39], [0.63, 0.47], [0.76, 0.47], [0.87, 0.42], [0.94, 0.32],
  [0.98, 0.18], [1, 0],
]);
// Height of the upper above the sole
const MODEL_DEFS = {
  runner: {
    name: 'Retro Runner',
    height: [[0, 0.7], [0.1, 0.74], [0.25, 0.72], [0.4, 0.63], [0.55, 0.5],
      [0.7, 0.37], [0.82, 0.29], [0.91, 0.21], [0.97, 0.13], [1, 0.05]],
    collar: 0.95, throat: 0.28, hide: [],
  },
  hightop: {
    name: 'High Top',
    height: [[0, 1.2], [0.1, 1.26], [0.25, 1.2], [0.4, 0.92], [0.55, 0.62],
      [0.7, 0.42], [0.82, 0.3], [0.91, 0.21], [0.97, 0.13], [1, 0.05]],
    collar: 0.7, throat: 0.28, heelH: 0.5, hide: ['air'],
  },
  slipon: {
    name: 'Slip-On',
    height: [[0, 0.6], [0.1, 0.62], [0.25, 0.58], [0.4, 0.5], [0.55, 0.42],
      [0.7, 0.33], [0.82, 0.27], [0.91, 0.2], [0.97, 0.13], [1, 0.05]],
    collar: 1.05, throat: 0, hide: ['laces', 'eyelets', 'tongue', 'label', 'eyestay'],
  },
};
export const MODELS = Object.entries(MODEL_DEFS).map(([id, m]) => ({ id, name: m.name, hide: m.hide }));

// Height of the upper above the sole (set per model in buildShoe)
let height = profile(MODEL_DEFS.runner.height);
let cfg = MODEL_DEFS.runner;

const heelDrop = (u) => 0.08 * Math.pow(1 - clamp(u, 0, 1), 1.5);
const soleTop = (u) => 0.2 + heelDrop(u);
const toeSpring = (u) => 0.13 * Math.pow(smooth(0.7, 1, u), 2);
const xOf = (u) => (u - 0.5) * L;
const uOf = (x) => x / L + 0.5;

// Collar (ankle opening) + throat (under the laces), as angular half width
// around the top line v = PI/2.
function openHalf(u) {
  let a = 0;
  if (u > 0.03 && u < 0.41) {
    const t = (u - 0.22) / 0.19;
    a = cfg.collar * Math.sqrt(Math.max(0, 1 - t * t));
  }
  if (cfg.throat && u > 0.3 && u < 0.72) a = Math.max(a, cfg.throat * (1 - smooth(0.62, 0.72, u)));
  return a;
}
const isOpen = (u, v) => Math.abs(v - Math.PI / 2) < openHalf(u);
// highest sin(v) that is still solid upper at u
const solidLimit = (u) => Math.cos(openHalf(u));

function upperPoint(u, v, offset = 0) {
  const hw = width(u) + offset;
  const h = height(u) + offset;
  const c = Math.cos(v);
  const s = Math.max(0, Math.sin(v));
  return new THREE.Vector3(
    xOf(u),
    soleTop(u) - 0.045 + h * Math.pow(s, 0.75),
    hw * Math.sign(c) * Math.pow(Math.abs(c), 0.85),
  );
}

function upperNormal(u, v) {
  const e = 0.002;
  const du = upperPoint(u + e, v).sub(upperPoint(u - e, v));
  const dv = upperPoint(u, v + e).sub(upperPoint(u, v - e));
  const n = du.cross(dv).normalize();
  if (n.y < 0) n.negate();
  return n;
}

// Generic parametric patch on the upper surface.
function surface(map, segA, segB, offset = 0, keep = null) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= segB; j++) {
    for (let i = 0; i <= segA; i++) {
      const { u, v } = map(i / segA, j / segB);
      const p = upperPoint(u, v, offset);
      pos.push(p.x, p.y, p.z);
      uv.push(u, v / Math.PI);
    }
  }
  const row = segA + 1;
  for (let j = 0; j < segB; j++) {
    for (let i = 0; i < segA; i++) {
      if (keep) {
        const { u, v } = map((i + 0.5) / segA, (j + 0.5) / segB);
        if (!keep(u, v)) continue;
      }
      const p = j * row + i;
      idx.push(p, p + 1, p + row, p + 1, p + row + 1, p + row);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A panel on both sides of the shoe between two sin(v) levels.
function sidePanel(u0, u1, low, high, offset, segA = 140, segB = 30) {
  const side = (sign) =>
    surface(
      (a, b) => {
        const u = lerp(u0, u1, a);
        const hi = Math.min(high(u, a), solidLimit(u) - 0.025);
        const lo = Math.min(low(u, a), hi);
        const s = clamp(lerp(lo, hi, b), 0, 1);
        const v = Math.asin(s);
        return { u, v: sign > 0 ? v : Math.PI - v };
      },
      segA,
      segB,
      offset,
    );
  return mergeGeometries([side(1), side(-1)]);
}

function soleShape(scale) {
  const n = 160;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    pts.push(new THREE.Vector2((u - 0.5) * (L + 0.1), width(u) * scale));
  }
  for (let i = n - 1; i > 0; i--) {
    const u = i / n;
    pts.push(new THREE.Vector2((u - 0.5) * (L + 0.1), -width(u) * scale));
  }
  return new THREE.Shape(pts);
}

function extrudeSole(scale, depth, bevel, yBase) {
  const g = new THREE.ExtrudeGeometry(soleShape(scale), {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 1,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, yBase + bevel, 0);
  return g;
}

function bend(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setY(i, p.getY(i) + toeSpring(uOf(p.getX(i))));
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

function tube(points, radius, closed = false, radial = 10) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  return new THREE.TubeGeometry(curve, points.length * 6, radius, radial, closed);
}

function buildGeometries() {
  const G = {};

  // Upper base and lining, with the ankle opening and throat cut out
  const full = (a, b) => ({ u: a, v: b * Math.PI });
  G.mesh = surface(full, 280, 190, 0, (u, v) => !isOpen(u, v));
  G.lining = surface(full, 200, 140, -0.018, (u, v) => !isOpen(u, v));

  // Mudguard: low band around the forefoot, rising towards the toe
  G.mudguard = sidePanel(
    0.42, 1,
    () => 0,
    (u) => (0.27 + 0.32 * smooth(0.45, 0.97, u)) * Math.sqrt(smooth(0.42, 0.52, u)),
    0.012,
  );

  // Heel overlay: tall at the back, sweeping down towards the midfoot
  G.heel = sidePanel(
    0, 0.5,
    () => 0,
    (u) => (cfg.heelH || 1) * (0.92 - 0.55 * smooth(0.04, 0.42, u)) * Math.sqrt(1 - smooth(0.44, 0.5, u)),
    0.014,
  );

  // Eyestay along the throat
  G.eyestay = sidePanel(
    0.33, 0.74,
    (u) => Math.cos(0.64) - 0.08 * smooth(0.6, 0.74, u),
    () => 1,
    0.016,
    120,
    24,
  );

  // Generic side stripe, rising towards the heel
  G.stripe = sidePanel(
    0.4, 0.78,
    (u) => 0.5 - 0.45 * (u - 0.38) - 0.075,
    (u) => 0.5 - 0.45 * (u - 0.38) + 0.075,
    0.026,
    120,
    16,
  );

  // Padded collar around the ankle opening
  const collarPts = [];
  const closed = !cfg.throat;
  const th0 = closed ? 0 : Math.asin(cfg.throat / cfg.collar);
  for (let i = 0; i < (closed ? 60 : 61); i++) {
    const th = lerp(th0, Math.PI * 2 - th0, i / 60);
    const u = 0.22 + 0.19 * Math.cos(th);
    const v = Math.PI / 2 + cfg.collar * Math.sin(th);
    collarPts.push(upperPoint(u, v, 0.005));
  }
  G.collar = tube(collarPts, 0.042, closed, 14);

  // Tongue
  const p0 = upperPoint(0.72, Math.PI / 2, -0.02);
  const p1 = upperPoint(0.5, Math.PI / 2, 0.035);
  const p2 = new THREE.Vector3(xOf(0.37), soleTop(0.37) + height(0.37) + 0.1, 0);
  const spine = new THREE.QuadraticBezierCurve3(p0, p1, p2);
  const tw = (s) => {
    let w = 0.2 * lerp(0.75, 1, smooth(0, 0.2, s));
    if (s > 0.88) w *= Math.sqrt(Math.max(0, 1 - Math.pow((s - 0.88) / 0.12, 2)));
    return w;
  };
  const tPos = [];
  const tUv = [];
  const tIdx = [];
  const SA = 60;
  const SB = 24;
  for (let j = 0; j <= SB; j++) {
    const t = (j / SB) * 2 - 1;
    for (let i = 0; i <= SA; i++) {
      const s = i / SA;
      const c = spine.getPoint(s);
      tPos.push(c.x, c.y - 0.08 * t * t, t * tw(s));
      tUv.push(s, (t + 1) / 2);
    }
  }
  for (let j = 0; j < SB; j++) {
    for (let i = 0; i < SA; i++) {
      const p = j * (SA + 1) + i;
      tIdx.push(p, p + 1, p + SA + 1, p + 1, p + SA + 2, p + SA + 1);
    }
  }
  G.tongue = new THREE.BufferGeometry();
  G.tongue.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
  G.tongue.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
  G.tongue.setIndex(tIdx);
  G.tongue.computeVertexNormals();

  // Tongue label
  {
    const s = 0.8;
    const c = spine.getPoint(s);
    const t = spine.getTangent(s).normalize();
    const n = new THREE.Vector3(t.y, -t.x, 0).normalize();
    const g = new RoundedBoxGeometry(0.2, 0.12, 0.014, 2, 0.02);
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), t, n);
    m.setPosition(c.clone().addScaledVector(n, 0.012));
    g.applyMatrix4(m);
    G.label = g;
  }

  // Laces (bar lacing) and eyelets
  const laces = [];
  const eyelets = [];
  const off = 0.44;
  for (let i = 0; i < 6; i++) {
    const u = 0.42 + i * 0.047;
    const a = upperPoint(u, Math.PI / 2 - off, 0.03);
    const b = upperPoint(u, Math.PI / 2 + off, 0.03);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y += 0.07;
    laces.push(tube([a, mid, b], 0.019, false, 8));
    for (const v of [Math.PI / 2 - off, Math.PI / 2 + off]) {
      const e = new THREE.TorusGeometry(0.032, 0.011, 8, 20);
      const n = upperNormal(u, v);
      const m = new THREE.Matrix4().makeRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n),
      );
      m.setPosition(upperPoint(u, v, 0.022));
      e.applyMatrix4(m);
      eyelets.push(e);
    }
  }
  G.laces = mergeGeometries(laces);
  G.eyelets = mergeGeometries(eyelets);

  // Heel pull tab
  {
    const w = 0.16;
    const h = 0.26;
    const r = 0.06;
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0);
    sh.lineTo(w / 2, 0);
    sh.lineTo(w / 2, h - r);
    sh.quadraticCurveTo(w / 2, h, w / 2 - r, h);
    sh.lineTo(-w / 2 + r, h);
    sh.quadraticCurveTo(-w / 2, h, -w / 2, h - r);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    g.rotateY(-Math.PI / 2);
    const top = upperPoint(0.0, Math.PI / 2);
    g.translate(xOf(0) - 0.004, top.y - 0.18, 0);
    G.tab = g;
  }

  // Sole unit
  G.midsole = extrudeSole(1.1, 0.075, 0.045, 0.03);
  {
    const p = G.midsole.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > 0.12) p.setY(i, y + heelDrop(uOf(p.getX(i))));
    }
  }
  G.outsole = extrudeSole(1.08, 0.015, 0.018, 0);

  // Visible air window in the heel
  {
    const u = 0.17;
    const zHalf = width(u) * 1.1 + 0.045;
    const g = new RoundedBoxGeometry(0.6, 0.085, zHalf * 2 + 0.012, 4, 0.035);
    g.translate(xOf(u) - 0.05, 0.125, 0);
    G.air = g;
  }

  for (const k of Object.keys(G)) bend(G[k]);
  return G;
}

function knitTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#6a6a6a';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#d8d8d8';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const cx = x * 16 + 8;
      const cy = y * 16 + 8;
      g.beginPath();
      g.ellipse(cx - 3.6, cy, 3, 7, -0.45, 0, Math.PI * 2);
      g.ellipse(cx + 3.6, cy, 3, 7, 0.45, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(70, 22);
  t.anisotropy = 8;
  return t;
}

function waffleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#303030';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#e0e0e0';
  g.fillRect(6, 6, 52, 52);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(9, 9);
  return t;
}

function material(part, tex) {
  const color = new THREE.Color(part.color);
  const base = { color, side: THREE.DoubleSide };
  switch (part.finish) {
    case 'knit':
      return new THREE.MeshPhysicalMaterial({
        ...base, roughness: 0.92, bumpMap: tex.knit, bumpScale: 1.2,
        sheen: 0.6, sheenRoughness: 0.8, sheenColor: new THREE.Color('#ffffff'),
      });
    case 'leather':
      return new THREE.MeshPhysicalMaterial({
        ...base, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5,
        polygonOffset: true, polygonOffsetFactor: -2,
      });
    case 'suede':
      return new THREE.MeshPhysicalMaterial({
        ...base, roughness: 1, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffffff'),
      });
    case 'fabric':
      return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.8, sheen: 0.4 });
    case 'foam':
      return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.55, clearcoat: 0.1 });
    case 'clear':
      return new THREE.MeshPhysicalMaterial({
        ...base, side: THREE.FrontSide, roughness: 0.05, transmission: 0.85,
        thickness: 0.3, ior: 1.45, clearcoat: 1,
      });
    case 'rubber':
    default:
      return new THREE.MeshPhysicalMaterial({
        ...base, roughness: 0.75,
        ...(part.id === 'outsole' ? { bumpMap: tex.waffle, bumpScale: 2 } : {}),
      });
  }
}

export function buildShoe(modelId = 'runner') {
  cfg = MODEL_DEFS[modelId] || MODEL_DEFS.runner;
  height = profile(cfg.height);
  const group = new THREE.Group();
  const geos = buildGeometries();
  const tex = { knit: knitTexture(), waffle: waffleTexture() };
  const materials = {};
  const meshes = [];
  for (const part of PARTS) {
    const mat = material(part, tex);
    materials[part.id] = mat;
    const mesh = new THREE.Mesh(geos[part.id], mat);
    mesh.userData.part = part.id;
    mesh.castShadow = true;
    mesh.receiveShadow = part.finish !== 'clear';
    if (cfg.hide.includes(part.id)) continue;
    group.add(mesh);
    meshes.push(mesh);
  }
  return { group, materials, meshes };
}
