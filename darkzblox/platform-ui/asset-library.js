import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const MODEL_CACHE = new Map();
const CATALOG_URL = new URL('../assets/catalog.json', import.meta.url);
const ASSET_ROOT = new URL('../assets/polyhaven/', import.meta.url);

/** Load a bundled, reviewed CC0 GLTF. The complete 1K dependency tree is local. */
export async function loadPolyHavenModel(asset) {
  if (!asset || asset.license !== 'CC0-1.0' || !asset.sourceId) {
    throw new TypeError('Asset não aprovado no catálogo CC0.');
  }
  if (MODEL_CACHE.has(asset.id)) return MODEL_CACHE.get(asset.id).clone(true);
  const modelUrl = new URL(`${encodeURIComponent(asset.sourceId)}/model.gltf`, ASSET_ROOT).href;
  const gltf = await loader.loadAsync(modelUrl);
  const model = gltf.scene;
  // Catalog dimensions are in millimeters; Three.js scene units are meters.
  // Keep that conversion inside the asset root so Studio transforms remain normalized.
  model.scale.setScalar(Number(asset.runtimeScale) || 0.001);
  model.traverse(node => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
      if (node.material) {
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) material.needsUpdate = true;
      }
    }
  });
  const assetRoot = new THREE.Group();
  assetRoot.name = `Asset:${asset.id}`;
  assetRoot.add(model);
  MODEL_CACHE.set(asset.id, assetRoot);
  return assetRoot.clone(true);
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function startPreview(host, model) {
  host.replaceChildren();
  const width = Math.max(240, host.clientWidth || 420);
  const height = Math.max(180, host.clientHeight || 270);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#202329');
  scene.add(new THREE.HemisphereLight('#e7efff', '#463c34', 1.35));
  const key = new THREE.DirectionalLight('#ffe6c9', 1.5); key.position.set(-4, 6, 5); scene.add(key);
  const fill = new THREE.DirectionalLight('#a9c4ef', .42); fill.position.set(4, 3, -4); scene.add(fill);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.2, 36), new THREE.MeshStandardMaterial({ color: '#34383f', roughness: .95 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -.02; scene.add(floor);
  const object = model.clone(true);
  const bounds = new THREE.Box3().setFromObject(object);
  const center = bounds.getCenter(new THREE.Vector3());
  object.position.sub(center);
  object.position.y += Math.max(.1, bounds.getSize(new THREE.Vector3()).y * .5);
  scene.add(object);
  const size = bounds.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z, 1);
  const camera = new THREE.PerspectiveCamera(42, width / height, .05, 100);
  camera.position.set(radius * 2.4, radius * 1.45, radius * 2.7);
  camera.lookAt(0, size.y * .45, 0);
  let frame = 0;
  let dragging = false;
  let lastX = 0;
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', event => { dragging = true; lastX = event.clientX; canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener('pointermove', event => { if (!dragging) return; object.rotation.y += (event.clientX - lastX) * .009; lastX = event.clientX; });
  canvas.addEventListener('pointerup', () => { dragging = false; });
  const animate = () => { frame = requestAnimationFrame(animate); if (!dragging) object.rotation.y += .0025; renderer.render(scene, camera); };
  animate();
  return () => { cancelAnimationFrame(frame); renderer.dispose(); host.replaceChildren(); };
}

function bootAssetLibrary() {
  const button = document.getElementById('asset-library');
  const modal = document.getElementById('asset-library-modal');
  if (!button || !modal) return;
  const list = modal.querySelector('[data-asset-list]');
  const preview = modal.querySelector('[data-asset-preview]');
  const title = modal.querySelector('[data-asset-title]');
  const metadata = modal.querySelector('[data-asset-metadata]');
  const insert = modal.querySelector('[data-asset-insert]');
  const closeButtons = modal.querySelectorAll('[data-asset-close]');
  let assets = [];
  let selected = null;
  let selectedModel = null;
  let disposePreview = null;
  const close = () => { modal.hidden = true; disposePreview?.(); disposePreview = null; selectedModel = null; };
  closeButtons.forEach(node => node.addEventListener('click', close));
  modal.addEventListener('click', event => { if (event.target === modal) close(); });
  button.addEventListener('click', async () => {
    modal.hidden = false;
    list.textContent = 'Carregando catálogo local…';
    try {
      const response = await fetch(CATALOG_URL, { cache: 'force-cache' });
      if (!response.ok) throw new Error(`Catálogo indisponível (${response.status}).`);
      const payload = await response.json();
      assets = (payload.assets || []).map(asset => ({ ...asset, license: asset.license || (payload.license === 'CC0' ? 'CC0-1.0' : payload.license) }))
        .filter(asset => asset.license === 'CC0-1.0' && asset.sourceId && asset.sourcePage);
      renderList();
      if (assets.length) await selectAsset(assets[0]);
    } catch (error) { list.textContent = error.message; }
  });
  function renderList() {
    list.replaceChildren();
    for (const asset of assets) {
      const item = element('button', 'dz-asset-item'); item.type = 'button';
      item.append(element('strong', '', asset.name), element('small', '', `${asset.category} · CC0 · ${Number(asset.polycount || 0).toLocaleString('pt-BR')} tris`));
      item.addEventListener('click', () => selectAsset(asset)); list.append(item);
    }
  }
  async function selectAsset(asset) {
    selected = asset; insert.disabled = true; title.textContent = asset.name;
    metadata.textContent = `${asset.author} · CC0 1.0 · ${asset.dimensionsMm.map(v => (v / 1000).toFixed(2)).join(' × ')} m · ${Number(asset.polycount).toLocaleString('pt-BR')} triângulos`;
    disposePreview?.(); disposePreview = null; preview.textContent = 'Carregando pré-visualização 3D…';
    try {
      selectedModel = await loadPolyHavenModel(asset);
      disposePreview = startPreview(preview, selectedModel); insert.disabled = false;
      modal.querySelector('[data-asset-source]').href = asset.sourcePage;
    } catch (error) { preview.textContent = error.message; }
  }
  insert.addEventListener('click', () => {
    if (!selected || !selectedModel) return;
    const object = selectedModel.clone(true); object.name = selected.name || 'CC0 Asset';
    window.dispatchEvent(new CustomEvent('darkz:insert-asset', { detail: { object, asset: {
      id: selected.id, sourceId: selected.sourceId, name: selected.name, author: selected.author,
      license: selected.license, sourceUrl: selected.sourcePage, format: 'gltf', units: 'meters',
      dimensions: selected.dimensionsMm.map(value => value / 1000), triangles: selected.polycount,
      textureMaxDimension: 1024, reviewStatus: 'approved', assetPath: selected.assetPath || `assets/polyhaven/${selected.sourceId}/model.gltf`
    } } }));
    close();
  });
}

document.addEventListener('DOMContentLoaded', bootAssetLibrary, { once: true });
