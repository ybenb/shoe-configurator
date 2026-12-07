import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildShoe, PARTS, MODELS } from './shoe.js';
import './style.css';

const SWATCHES = [
  '#ffffff', '#f2efe6', '#d9d9d6', '#9a9a96', '#3b3b3b', '#111111',
  '#c8102e', '#e4572e', '#f2a900', '#e8d44d', '#4f7942', '#2e5e4e',
  '#1f4e9c', '#6cace4', '#5b2a86', '#e7a1b0', '#8b5e3c', '#c2b280',
];

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#e9e8e4');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
camera.position.set(3.6, 1.9, 3.4);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.45, 0);
controls.enableDamping = true;
controls.minDistance = 2.2;
controls.maxDistance = 9;
controls.maxPolarAngle = Math.PI * 0.62;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.8;
controls.addEventListener('start', () => (controls.autoRotate = false));

const sun = new THREE.DirectionalLight('#ffffff', 1.6);
sun.position.set(2.5, 5, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = sun.shadow.camera.bottom = -2.5;
sun.shadow.camera.right = sun.shadow.camera.top = 2.5;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 6;
scene.add(sun);
scene.add(new THREE.HemisphereLight('#ffffff', '#cfcac0', 0.4));

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(20, 20),
  new THREE.ShadowMaterial({ opacity: 0.18 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

let model = 'runner';
let shoe = buildShoe(model);
scene.add(shoe.group);

// ---------- state ----------
const defaults = Object.fromEntries(PARTS.map((p) => [p.id, p.color]));
const colors = { ...defaults };
let selected = 'mesh';
let hovered = null;
let pulseUntil = 0;

function applyColor(id, hex) {
  colors[id] = hex;
  shoe.materials[id].color.set(hex);
  const dot = document.querySelector(`[data-part="${id}"] .dot`);
  if (dot) dot.style.background = hex;
  if (id === selected) syncPicker();
}

// ---------- UI ----------
const partsEl = document.getElementById('parts');
const swatchesEl = document.getElementById('swatches');
const nameEl = document.getElementById('current-name');
const picker = document.getElementById('custom-color');

for (const p of PARTS) {
  const li = document.createElement('li');
  li.innerHTML = `<button type="button" data-part="${p.id}"><span class="dot"></span>${p.name}</button>`;
  li.querySelector('.dot').style.background = p.color;
  li.querySelector('button').addEventListener('click', () => select(p.id));
  partsEl.appendChild(li);
}
for (const hex of SWATCHES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'swatch';
  b.style.background = hex;
  b.title = hex;
  b.dataset.hex = hex;
  b.addEventListener('click', () => applyColor(selected, hex));
  swatchesEl.appendChild(b);
}
picker.addEventListener('input', (e) => applyColor(selected, e.target.value));

function syncPicker() {
  picker.value = colors[selected];
  for (const s of swatchesEl.children) {
    s.classList.toggle('active', s.dataset.hex.toLowerCase() === colors[selected].toLowerCase());
  }
}

function select(id) {
  selected = id;
  nameEl.textContent = PARTS.find((p) => p.id === id).name;
  for (const b of partsEl.querySelectorAll('button')) {
    b.classList.toggle('active', b.dataset.part === id);
  }
  syncPicker();
  pulseUntil = performance.now() + 1200;
}

document.getElementById('reset').addEventListener('click', () => {
  for (const p of PARTS) applyColor(p.id, defaults[p.id]);
});
document.getElementById('random').addEventListener('click', () => {
  const pick = () => SWATCHES[Math.floor(Math.random() * SWATCHES.length)];
  const base = pick();
  const accent = pick();
  const pop = pick();
  const scheme = {
    mesh: base, tongue: base, lining: base, eyestay: base,
    mudguard: accent, heel: accent, collar: accent, tab: accent,
    stripe: pop, label: pop, laces: base, eyelets: accent,
    midsole: '#f7f7f4', air: '#dfe6ec', outsole: accent,
  };
  for (const [id, hex] of Object.entries(scheme)) applyColor(id, hex);
});

// ---------- picking ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downAt = null;

function partAt(e) {
  const r = canvas.getBoundingClientRect();
  pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(shoe.meshes, false)[0];
  return hit ? hit.object.userData.part : null;
}

canvas.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY }));
canvas.addEventListener('pointerup', (e) => {
  if (!downAt) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
  downAt = null;
  if (moved > 5) return;
  const id = partAt(e);
  if (id) select(id);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.buttons) return;
  hovered = partAt(e);
  canvas.style.cursor = hovered ? 'pointer' : 'grab';
});
canvas.addEventListener('pointerleave', () => (hovered = null));

// ---------- loop ----------
function resize() {
  const { clientWidth: w, clientHeight: h } = canvas.parentElement;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas.parentElement);
resize();

renderer.setAnimationLoop((t) => {
  for (const [id, mat] of Object.entries(shoe.materials)) {
    let k = 0;
    if (id === selected && t < pulseUntil) k = 0.12 * (0.5 + 0.5 * Math.sin(t / 90));
    else if (id === hovered) k = 0.06;
    mat.emissive.setRGB(k, k * 0.8, k * 0.5);
  }
  controls.update();
  renderer.render(scene, camera);
});

// ---------- models ----------
const modelsEl = document.getElementById('models');
for (const m of MODELS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = m.name;
  b.dataset.model = m.id;
  b.addEventListener('click', () => setModel(m.id));
  modelsEl.appendChild(b);
}

function setModel(id) {
  model = id;
  scene.remove(shoe.group);
  shoe.group.traverse((o) => o.geometry && o.geometry.dispose());
  shoe = buildShoe(id);
  scene.add(shoe.group);
  for (const [pid, hex] of Object.entries(colors)) shoe.materials[pid].color.set(hex);
  const m = MODELS.find((x) => x.id === id);
  document.getElementById('model-name').textContent = m.name;
  for (const b of modelsEl.children) b.classList.toggle('active', b.dataset.model === id);
  for (const b of partsEl.querySelectorAll('button')) {
    b.parentElement.style.display = m.hide.includes(b.dataset.part) ? 'none' : '';
  }
  if (m.hide.includes(selected)) select('mesh');
}

// ---------- screenshots ----------
function capture() {
  renderer.render(scene, camera);
  return canvas.toDataURL('image/png');
}
function download(dataUrl, name) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
document.getElementById('shot').addEventListener('click', () => {
  download(capture(), `shoe-${model}-${stamp()}.png`);
});

// ---------- saved designs ----------
const KEY = 'shoe-configurator.designs';
const galleryEl = document.getElementById('gallery');
const emptyEl = document.getElementById('gallery-empty');
const loadDesigns = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
};
const storeDesigns = (d) => localStorage.setItem(KEY, JSON.stringify(d));

function thumbnail() {
  const full = new Image();
  return new Promise((resolve) => {
    full.onload = () => {
      const c = document.createElement('canvas');
      c.width = 400;
      c.height = 300;
      const g = c.getContext('2d');
      const s = Math.max(c.width / full.width, c.height / full.height);
      const w = full.width * s;
      const h = full.height * s;
      g.drawImage(full, (c.width - w) / 2, (c.height - h) / 2, w, h);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    full.src = capture();
  });
}

function renderGallery() {
  const designs = loadDesigns();
  emptyEl.style.display = designs.length ? 'none' : '';
  galleryEl.innerHTML = '';
  for (const d of designs) {
    const li = document.createElement('li');
    const img = document.createElement('img');
    img.src = d.thumb;
    img.alt = d.name;
    img.title = 'Load this design';
    img.addEventListener('click', () => {
      setModel(d.model);
      for (const [pid, hex] of Object.entries(d.colors)) if (shoe.materials[pid]) applyColor(pid, hex);
    });
    const meta = document.createElement('div');
    meta.className = 'meta';
    const label = document.createElement('span');
    label.textContent = d.name;
    const del = document.createElement('button');
    del.className = 'del';
    del.type = 'button';
    del.title = 'Delete';
    del.textContent = '✕';
    del.addEventListener('click', () => {
      storeDesigns(loadDesigns().filter((x) => x.id !== d.id));
      renderGallery();
    });
    meta.append(label, del);
    li.append(img, meta);
    galleryEl.appendChild(li);
  }
}

document.getElementById('save').addEventListener('click', async () => {
  const designs = loadDesigns();
  const m = MODELS.find((x) => x.id === model);
  designs.unshift({
    id: Date.now().toString(36),
    name: `${m.name} #${designs.length + 1}`,
    model,
    colors: { ...colors },
    thumb: await thumbnail(),
  });
  try {
    storeDesigns(designs);
  } catch {
    designs.pop();
    storeDesigns(designs);
  }
  renderGallery();
});

setModel(model);
renderGallery();
select(selected);
