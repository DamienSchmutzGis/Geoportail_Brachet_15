// Vue 3D du nuage de points (three.js) avec affichage du plan de coupe
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const box = document.getElementById('viewer3d'), host = document.getElementById('v3dCanvas');
const info = document.getElementById('v3dInfo'), sizeIn = document.getElementById('ptSize');
let renderer, scene, camera, controls, points, cutGroup, center, batGroup, ssGroup, terMesh, running = false;
const $ = id => document.getElementById(id);

async function init() {
  const meta = window.geo.meta, n3 = meta.nuage3d;
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  host.appendChild(renderer.domElement);
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x141816);
  camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000); camera.up.set(0, 0, 1);

  info.textContent = 'chargement…';
  const buf = await (await fetch('data/' + n3.file)).arrayBuffer();
  const n = n3.count, q = new Uint16Array(buf, 0, n * 3), c = new Uint8Array(buf, n * 6, n * 3);
  const [bx0, by0, bx1, by1] = meta.bounds;
  center = [(bx0 + bx1) / 2, (by0 + by1) / 2, meta.zmin];
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[3 * i] = n3.x0 + q[3 * i] / 1000 - center[0];
    pos[3 * i + 1] = n3.y0 + q[3 * i + 1] / 1000 - center[1];
    pos[3 * i + 2] = q[3 * i + 2] / 1000;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
  points = new THREE.Points(g, new THREE.PointsMaterial({ size: 2, vertexColors: true, sizeAttenuation: false }));
  scene.add(points);
  cutGroup = new THREE.Group(); scene.add(cutGroup);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445044, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-30, -40, 60); scene.add(sun);
  addProjet();

  const span = Math.max(bx1 - bx0, by1 - by0);
  camera.position.set(-span * 0.55, -span * 0.75, span * 0.6);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, (meta.zmax - meta.zmin) / 3); controls.enableDamping = true;
  controls.screenSpacePanning = true; controls.update();
  info.textContent = `${n.toLocaleString('fr-CH')} points affichés sur ${meta.points.toLocaleString('fr-CH')} · clic gauche : orbite · droit : déplacer · molette : zoom`;
  setSize(); updateCut();
}

// bâtiment projeté et terrain projeté (données du projet QGIS)
function addProjet() {
  const P = window.geo.projet; if (!P || batGroup || !scene) return;
  const zref = window.geo.meta.zmin, [E0, N0] = P.bat.origine;
  batGroup = new THREE.Group(); ssGroup = new THREE.Group();
  for (const el of P.bat.elements) {
    const T = el.tri, pos = new Float32Array(T.length);
    for (let k = 0; k < T.length; k += 3) {
      pos[k] = T[k] + E0 - center[0]; pos[k + 1] = T[k + 1] + N0 - center[1]; pos[k + 2] = T[k + 2] - zref;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ color: el.couleur, side: THREE.DoubleSide, transparent: el.opacite < 1,
      opacity: el.opacite, depthWrite: el.opacite >= 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = el.opacite < 1 ? 2 : 0;
    (el.id === 'bat_sous_sol_option' ? ssGroup : batGroup).add(mesh);
  }
  scene.add(batGroup); scene.add(ssGroup);
  // terrain projeté : grille 0,5 m
  const t = P.ter, Gd = P.terGrid, W = t.width, H = t.height;
  const pos = new Float32Array(W * H * 3), idx = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const i = r * W + c;
    pos[3 * i] = t.left + (c + 0.5) * t.cell - center[0]; pos[3 * i + 1] = t.top - (r + 0.5) * t.cell - center[1];
    pos[3 * i + 2] = Gd[i] - zref;
  }
  for (let r = 0; r < H - 1; r++) for (let c = 0; c < W - 1; c++) {
    const i = r * W + c; idx.push(i, i + W, i + 1, i + 1, i + W, i + W + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  terMesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xb9a06a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  terMesh.renderOrder = 3; scene.add(terMesh);
  syncVis();
}
function syncVis() {
  if (points) points.visible = $('v3dNuage').checked;
  if (batGroup) { batGroup.visible = $('v3dBat').checked; ssGroup.visible = $('v3dSS').checked; terMesh.visible = $('v3dTer').checked; }
}
['v3dNuage', 'v3dBat', 'v3dSS', 'v3dTer'].forEach(id => $(id).addEventListener('change', syncVis));
window.addEventListener('projetready', addProjet);

function setSize() {
  if (!renderer) return;
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
}
function updateCut() {
  if (!cutGroup) return;
  cutGroup.clear();
  const cut = window.geo.cut, meta = window.geo.meta; if (!cut) return;
  const h = meta.zmax - meta.zmin + 1, mat = new THREE.MeshBasicMaterial({ color: 0xff6a2b, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  const P = cut.pts.map(p => [p[0] - center[0], p[1] - center[1]]);
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b] = [P[i], P[i + 1]];
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute([a[0], a[1], -0.5, b[0], b[1], -0.5, b[0], b[1], h, a[0], a[1], -0.5, b[0], b[1], h, a[0], a[1], h], 3));
    cutGroup.add(new THREE.Mesh(geom, mat));
  }
  const lg = new THREE.BufferGeometry().setFromPoints(P.map(p => new THREE.Vector3(p[0], p[1], h)));
  cutGroup.add(new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xff6a2b })));
}
function loop() { if (!running) return; controls.update(); renderer.render(scene, camera); requestAnimationFrame(loop); }

document.getElementById('btn3d').onclick = async () => {
  if (!window.geo.meta) return;
  box.classList.remove('hidden');
  if (!renderer) await init(); else { setSize(); updateCut(); }
  running = true; loop();
};
document.getElementById('v3dClose').onclick = () => { box.classList.add('hidden'); running = false; };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.classList.contains('hidden')) document.getElementById('v3dClose').click(); });
sizeIn.oninput = () => { if (points) points.material.size = sizeIn.value * 0.5; };
window.addEventListener('resize', setSize);
window.addEventListener('cutchange', updateCut);
