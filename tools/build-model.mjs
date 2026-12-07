// Generates model/shoe.forma (a Forma-Pipe script) from the shoe's design
// parameters, then runs Forma to build public/models/shoe.glb.
//
//   npm run model
//
// Forma frame: X = length (heel -, toe +), Y = width, Z = up.
// Forma (https://github.com/wrong-nebula/forma, GPL-3.0) is only used as a
// build tool here; it is not bundled into the web app.

import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------- design parameters ----------
const L = 2.8;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// monotone cubic interpolation through [u, value] pairs
function curve(pts) {
  const n = pts.length;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const d = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m = [d[0]];
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    x = clamp(x, xs[0], xs[n - 1]);
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i]
      + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// half width of the last (top view)
const width = curve([
  [0, 0.06], [0.012, 0.2], [0.045, 0.305], [0.12, 0.36], [0.3, 0.355],
  [0.45, 0.385], [0.63, 0.465], [0.76, 0.465], [0.87, 0.415], [0.94, 0.32],
  [0.98, 0.19], [1, 0.07],
]);
// height of the upper above its base
const height = curve([
  [0, 0.66], [0.1, 0.74], [0.25, 0.72], [0.4, 0.63], [0.55, 0.5],
  [0.7, 0.37], [0.82, 0.29], [0.91, 0.215], [0.97, 0.15], [1, 0.08],
]);
// collar line (absolute z) that the ankle opening is cut along
const collar = curve([
  [-0.05, 0.86], [0, 0.86], [0.06, 0.85], [0.15, 0.76], [0.25, 0.69],
  [0.33, 0.7], [0.4, 0.77], [0.47, 0.9],
]);

const spring = (u) => 0.12 * Math.pow(smooth(0.68, 1, u), 2) + 0.5 * Math.max(0, u - 1); // toe spring
const heelDrop = (u) => 0.09 * Math.pow(1 - clamp(u, 0, 1), 1.4);
const soleTop = (u) => 0.31 + heelDrop(u) + spring(u);
const base = (u) => soleTop(u) - 0.05;
const xOf = (u, o = 0) => (u - 0.5) * (L + 2 * o);
const uOf = (x) => x / L + 0.5;

// point on the upper surface (offset o along the "normal")
function upperZ(u, s, o = 0) {
  const b = base(u) - o;
  const t = base(u) + height(u) + o;
  return b + (t - b) * Math.pow(s, 0.75);
}
function upperY(u, s, o = 0) {
  const c = Math.sqrt(Math.max(0, 1 - s * s));
  return (width(u) + o) * Math.pow(c, 0.85);
}
const topZ = (u, o = 0) => base(u) + height(u) + o;

// ---------- helpers that emit Forma code ----------
const f = (n) => (Math.abs(n) < 1e-9 ? '0' : n.toFixed(4).replace(/\.?0+$/, ''));
const pt2 = ([a, b]) => `(${f(a)},${f(b)})`;
const pt3 = ([a, b, c]) => `(${f(a)},${f(b)},${f(c)})`;
const list2 = (pts) => `[${pts.map(pt2).join(',')}]`;
const list3 = (pts) => `[${pts.map(pt3).join(',')}]`;

// loft of the upper at offset o; sections are given as (-z, y) because the
// loft runs along Z and is then rotated so it runs along X.
function upperLoft(o, u0 = 0.0, u1 = 1.0, n = 64, around = 72) {
  const secs = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const u = lerp(u0, u1, 0.5 - 0.5 * Math.cos(Math.PI * t));
    const pts = [];
    for (let k = 0; k <= around; k++) {
      const v = (k / around) * Math.PI; // 0 .. PI, +y side over the top to -y side
      const s = Math.sin(v);
      const sign = Math.cos(v) >= 0 ? 1 : -1;
      const y = sign * upperY(u, s, o);
      const z = upperZ(u, s, o);
      pts.push([-z, y]);
    }
    // flat bottom back to the start
    const b = base(u) - o;
    for (let k = 1; k < 6; k++) {
      const y = lerp(-(width(u) + o), width(u) + o, k / 6);
      pts.push([-b, y]);
    }
    secs.push(`(${f(xOf(u, o) + (L + 2 * o) / 2)}, ${list2(pts)})`);
  }
  // loft starts at z=0, rot(0,90,0) maps z -> x; shift back by half length
  return `loft([${secs.join(',\n  ')}], segs=96) | rot(0, 90, 0) | move(${f(-(L + 2 * o) / 2)}, 0, 0)`;
}

// side-view region (x, z polygon), extruded through the whole width
const sideRegion = (pts) => `extrude2d(${list2(pts)}, -2, 2) | rot(90, 0, 0)`;
// top-view region (x, y polygon), extruded from z0 to z1
const topRegion = (pts, z0 = -1, z1 = 3) => `extrude2d(${list2(pts)}, ${f(z0)}, ${f(z1)})`;

const sample = (u0, u1, n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(lerp(u0, u1, i / n)));

// sole outline in top view
function outline(scale, extra = 0.04, n = 90) {
  const top = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 0.5 - 0.5 * Math.cos(Math.PI * t);
    top.push([(u - 0.5) * (L + 2 * extra), width(u) * scale + 0.0]);
  }
  const bottom = top.slice(1, -1).reverse().map(([x, y]) => [x, -y]);
  return [...top, ...bottom];
}

// ---------- build the script ----------
const out = [];
const emit = (s) => out.push(s);

emit('# Retro runner, generated by tools/build-model.mjs. Do not edit by hand.');
emit('# Frame: X = length (heel -, toe +), Y = width, Z = up.');
emit('');

// Cutters shared by several parts
const collarCut = sideRegion([
  [xOf(-0.1), 3],
  ...sample(-0.05, 0.47, 40, (u) => [xOf(u), collar(u)]),
  [xOf(0.47), 3],
]);
emit(`_collar_cut = ${collarCut}`);

const throat = [];
for (let i = 0; i <= 24; i++) {
  const u = lerp(0.36, 0.7, i / 24);
  const hw = 0.085 * (1 - Math.pow(smooth(0.6, 0.7, u), 2) * 0.999);
  throat.push([xOf(u), Math.max(hw, 0.004)]);
}
const throatPoly = [...throat, ...throat.slice().reverse().map(([x, y]) => [x, -y])];
emit(`_throat_cut = ${topRegion(throatPoly, 0.45, 3)}`);

// Lofts at several offsets
emit(`_up0 = ${upperLoft(0)}`);
emit(`_up_in = ${upperLoft(-0.035, 0.012, 0.988, 48, 64)}`);
emit(`_up_ln = ${upperLoft(-0.05, 0.02, 0.98, 48, 64)}`);
emit(`_up1 = ${upperLoft(0.014)}`);
emit(`_up2 = ${upperLoft(0.028)}`);
emit(`_up_t = ${upperLoft(0.006, 0.3, 0.76, 32, 64)}`);
emit(`_up_tin = ${upperLoft(-0.03, 0.3, 0.76, 32, 64)}`);
emit('_skin1 = _up1 | cut(_up0)');
emit('_skin2 = _up2 | cut(_up0)');
emit('');

// Mesh base (the upper itself), hollow with ankle opening and throat
emit(`mesh = _up0 | cut(_up_in) | cut(_collar_cut) | cut(_throat_cut)`);
emit(`  | smooth(angle=40) | mat("mesh", color=(0.95,0.95,0.94), roughness=0.9)`);

// Lining (visible inside the opening)
emit(`lining = _up_in | cut(_up_ln) | cut(_collar_cut) | cut(_throat_cut)`);
emit(`  | smooth(angle=40) | mat("lining", color=(0.88,0.88,0.86), roughness=0.85)`);

// Mudguard: low band around the forefoot
const mud = [
  [xOf(0.4), -1],
  ...sample(0.4, 1.06, 44, (u) => {
    const rise = lerp(0.115, 0.2, smooth(0.5, 0.95, u)) * Math.sqrt(smooth(0.4, 0.5, u));
    return [xOf(u), base(u) + rise];
  }),
  [xOf(1.06), -1],
];
emit(`mudguard = _skin1 | intersect(${sideRegion(mud)})`);
emit(`  | smooth(angle=40) | mat("mudguard", color=(0.93,0.93,0.91), roughness=0.45)`);

// Heel overlay: tall at the back, sweeping down towards the midfoot
const heel = [
  [xOf(-0.06), -1],
  [xOf(-0.06), 3],
  ...sample(0.0, 0.52, 40, (u) => {
    const rise = lerp(0.62, 0.1, smooth(0.06, 0.44, u)) * Math.sqrt(1 - smooth(0.44, 0.52, u));
    return [xOf(u), base(u) + rise];
  }),
  [xOf(0.52), -1],
];
emit(`heel = _skin1 | intersect(${sideRegion(heel)}) | cut(_collar_cut)`);
emit(`  | smooth(angle=40) | mat("heel", color=(0.93,0.93,0.91), roughness=0.45)`);

// Eyestay: band along the throat
const eye = [
  [xOf(0.34), 3],
  ...sample(0.34, 0.74, 30, (u) => [xOf(u), topZ(u) - lerp(0.2, 0.15, smooth(0.34, 0.74, u))]),
  [xOf(0.76), 3],
];
emit(`eyestay = _skin1 | intersect(${sideRegion(eye)}) | cut(_collar_cut) | cut(_throat_cut)`);
emit(`  | smooth(angle=40) | mat("eyestay", color=(0.94,0.94,0.92), roughness=0.45)`);

// Side stripe: a slanted band (generic, no brand marks)
const sb = (u) => base(u);
const stripe = [
  [xOf(0.7), sb(0.7) + 0.085],
  [xOf(0.79), sb(0.79) + 0.085],
  [xOf(0.5), sb(0.5) + 0.4],
  [xOf(0.41), sb(0.41) + 0.4],
];
emit(`stripe = _up2 | intersect(${sideRegion(stripe)}) | cut(_up0) | cut(_collar_cut)`);
emit(`  | smooth(angle=40) | mat("stripe", color=(1,1,1), roughness=0.4)`);

// Tongue: follows the original dome, rises above the collar at the back
const tongueReg = [];
for (let i = 0; i <= 20; i++) {
  const u = lerp(0.335, 0.74, i / 20);
  let hw = 0.21;
  if (u < 0.37) hw *= Math.sqrt(Math.max(0.02, 1 - Math.pow((0.37 - u) / 0.035, 2)));
  tongueReg.push([xOf(u), hw]);
}
const tonguePoly = [...tongueReg, ...tongueReg.slice().reverse().map(([x, y]) => [x, -y])];
emit(`tongue = _up_t | cut(_up_tin) | intersect(${topRegion(tonguePoly, 0.5, 3)})`);
emit(`  | smooth(angle=40) | mat("tongue", color=(0.95,0.95,0.94), roughness=0.9)`);

// Tongue label
{
  const u = 0.375;
  const z = topZ(u, 0.006);
  emit(`label = box(0.09, 0.15, 0.02) | bevel(vertical, 0.02, segs=2) | rot(0, -38, 0) | move(${f(xOf(u) + 0.02)}, 0, ${f(z - 0.035)})`);
  emit(`  | mat("label", color=(1,1,1), roughness=0.6)`);
}

// Collar padding following the cut line
{
  const side = [];
  let uFront = 0.45;
  while (uFront > 0.3 && collar(uFront) > topZ(uFront) - 0.02) uFront -= 0.005;
  for (let i = 0; i <= 40; i++) {
    const u = lerp(uFront, 0.0, i / 40);
    const zc = collar(u);
    const s = clamp(Math.pow(clamp((zc - base(u)) / height(u), 0, 1), 1 / 0.75), 0, 1);
    side.push([xOf(u), upperY(u, s, -0.01), zc]);
  }
  const back = [xOf(0) - 0.01, 0, collar(0)];
  const pts = [...side, back, ...side.slice().reverse().map(([x, y, z]) => [x, -y, z])];
  emit(`collar = tube(${list3(pts)}, r=0.045)`);
  emit(`  | smooth(angle=60) | mat("collar", color=(0.94,0.94,0.92), roughness=1.0)`);
}

// Eyelets and laces
{
  const eyelets = [];
  const laces = [];
  for (let i = 0; i < 6; i++) {
    const u = 0.42 + i * 0.049;
    const y = 0.135;
    const hw = width(u) + 0.014;
    const c = Math.pow(y / hw, 1 / 0.85);
    const s = Math.sqrt(1 - c * c);
    const z = upperZ(u, s, 0.014);
    // surface slope across the width, to tilt the eyelet
    const s2 = Math.sqrt(1 - Math.pow((y + 0.01) / hw, 2 / 0.85));
    const dz = upperZ(u, s2, 0.014) - z;
    const tilt = (Math.atan2(-dz, 0.01) * 180) / Math.PI;
    for (const sg of [1, -1]) {
      eyelets.push(`torus(0.028, 0.009) | rot(${f(sg * tilt)}, 0, 0) | move(${f(xOf(u))}, ${f(sg * y)}, ${f(z + 0.004)})`);
    }
    const arc = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const yy = lerp(-y, y, t);
      arc.push([xOf(u), yy, z + 0.012 + 0.06 * Math.sin(Math.PI * t)]);
    }
    laces.push(`tube(${list3(arc)}, r=0.017)`);
  }
  emit(`_e0 = ${eyelets[0]}`);
  emit(`eyelets = _e0${eyelets.slice(1).map((e) => ` | add(${e})`).join('')}`);
  emit(`  | smooth(angle=50) | mat("eyelets", color=(0.92,0.92,0.9), roughness=0.5)`);
  emit(`_l0 = ${laces[0]}`);
  emit(`laces = _l0${laces.slice(1).map((l) => ` | add(${l})`).join('')}`);
  emit(`  | smooth(angle=60) | mat("laces", color=(1,1,1), roughness=0.8)`);
}

// Heel pull tab
{
  const zt = collar(0);
  const w = 0.075;
  const r = 0.03;
  const poly = [];
  // polygon (-z, y), extruded along z, rotated so z -> x
  const z0 = zt - 0.14;
  const z1 = zt + 0.11;
  for (let k = 0; k <= 8; k++) {
    const a = (k / 8) * (Math.PI / 2);
    poly.push([-(z1 - r + r * Math.sin(a)), w - r + r * Math.cos(a)]);
  }
  for (let k = 0; k <= 8; k++) {
    const a = Math.PI / 2 + (k / 8) * (Math.PI / 2);
    poly.push([-(z1 - r + r * Math.sin(a)), -w + r + r * Math.cos(a)]);
  }
  poly.push([-z0, -w], [-z0, w]);
  emit(`tab = extrude2d(${list2(poly)}, 0, 0.03) | rot(0, 90, 0) | move(${f(xOf(0) - 0.045)}, 0, 0)`);
  emit(`  | mat("tab", color=(0.93,0.93,0.91), roughness=0.7)`);
}

// Midsole: top-view outline intersected with the side profile
{
  const side = [
    ...sample(-0.04, 1.04, 50, (u) => [xOf(u), soleTop(clamp(u, 0, 1)) + 0.005]),
    ...sample(1.04, -0.04, 50, (u) => [xOf(u), spring(Math.max(u, 0)) + 0.04]),
  ];
  emit(`_mid_top = ${topRegion(outline(1.12, 0.04), -1, 3)}`);
  emit(`_air_cut = box(0.56, 2, 0.1) | move(${f(xOf(0.17))}, 0, 0.175)`);
  emit(`midsole = _mid_top | intersect(${sideRegion(side)}) | cut(_air_cut)`);
  emit(`  | smooth(angle=35) | mat("midsole", color=(0.97,0.97,0.96), roughness=0.55)`);
  emit(`air = box(0.54, ${f(2 * (width(0.17) * 1.12) + 0.004)}, 0.1) | bevel(vertical, 0.04, segs=3) | move(${f(xOf(0.17))}, 0, 0.175)`);
  emit(`  | mat("air", color=(0.85,0.9,0.95), roughness=0.05, transmission=0.8, ior=1.45)`);
}

// Outsole with waffle lugs
{
  const side = [
    ...sample(-0.04, 1.04, 50, (u) => [xOf(u), spring(Math.max(u, 0)) + 0.05]),
    ...sample(1.04, -0.04, 50, (u) => [xOf(u), spring(Math.max(u, 0)) + 0.018]),
  ];
  emit(`_out_top = ${topRegion(outline(1.1, 0.012), -1, 3)}`);
  emit(`_out_body = _out_top | intersect(${sideRegion(side)})`);
  const lugs = [];
  const step = 0.085;
  for (let x = -L / 2 + 0.06; x <= L / 2 - 0.04; x += step) {
    const u = uOf(x);
    if (spring(u) > 0.02) continue;
    const hw = width(u) * 1.1 - 0.05;
    for (let y = -hw; y <= hw + 1e-6; y += step) {
      lugs.push([x, y, spring(u) + 0.012]);
    }
  }
  emit(`outsole = _out_body | add(box(0.06, 0.06, 0.03), at=${list3(lugs)})`);
  emit(`  | smooth(angle=35) | mat("outsole", color=(0.83,0.83,0.81), roughness=0.85)`);
}

const script = out.join('\n') + '\n';
mkdirSync(resolve(root, 'model'), { recursive: true });
mkdirSync(resolve(root, 'public/models'), { recursive: true });
writeFileSync(resolve(root, 'model/shoe.forma'), script);
console.log(`wrote model/shoe.forma (${script.length} bytes)`);

const args = [
  'forma-3d', 'eval', '--strict', '--scene',
  '--out', resolve(root, 'public/models/shoe.glb'),
  '--render', resolve(root, 'model/preview.png'),
  resolve(root, 'model/shoe.forma'),
];
if (process.argv.includes('--no-run')) process.exit(0);
const res = execFileSync('npx', ['-y', ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
console.log(res);
