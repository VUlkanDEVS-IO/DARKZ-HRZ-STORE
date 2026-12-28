import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const templates = new Map();
const assetRoot = new URL('../assets/polyhaven/', import.meta.url);

async function loadTemplate(assetId) {
  if (templates.has(assetId)) return templates.get(assetId);
  const modelUrl = new URL(`${encodeURIComponent(assetId)}/model.gltf`, assetRoot).href;
  const task = loader.loadAsync(modelUrl).then(gltf => gltf.scene).catch(error => {
    templates.delete(assetId);
    throw error;
  });
  templates.set(assetId, task);
  return task;
}

export async function addLobbyModel(scene, assetId, position, options = {}) {
  const source = await loadTemplate(assetId);
  const model = source.clone(true);
  model.scale.setScalar(options.scale ?? 0.001); // Poly Haven source dimensions are millimeters.
  model.rotation.y = options.rotation ?? 0;
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.set(position.x - center.x, position.y - bounds.min.y, position.z - center.z);
  model.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });
  scene.add(model);
  return model;
}
