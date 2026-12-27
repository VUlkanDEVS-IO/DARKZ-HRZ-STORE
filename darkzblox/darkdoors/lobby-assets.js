import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const loader = new GLTFLoader();
const templates = new Map();

function resolveIncludedFile(uri, include) {
  if (!uri) return uri;
  const exact = include[uri];
  if (exact?.url) return exact.url;
  const filename = uri.split("/").pop();
  const match = Object.entries(include).find(([key]) => key.split("/").pop() === filename);
  return match?.[1]?.url || uri;
}

async function loadTemplate(assetId) {
  if (templates.has(assetId)) return templates.get(assetId);
  const task = (async () => {
    const response = await fetch(`https://api.polyhaven.com/files/${encodeURIComponent(assetId)}`);
    if (!response.ok) throw new Error(`Poly Haven manifest ${assetId}: HTTP ${response.status}`);
    const manifest = await response.json();
    const variants = manifest.gltf || {};
    const quality = variants["1k"]?.gltf ? "1k" : variants["2k"]?.gltf ? "2k" : "4k";
    const entry = variants[quality]?.gltf;
    if (!entry?.url) throw new Error(`No glTF download for ${assetId}`);
    const modelResponse = await fetch(entry.url);
    if (!modelResponse.ok) throw new Error(`Model ${assetId}: HTTP ${modelResponse.status}`);
    const document = await modelResponse.json();
    const include = entry.include || {};
    for (const buffer of document.buffers || []) buffer.uri = resolveIncludedFile(buffer.uri, include);
    for (const image of document.images || []) image.uri = resolveIncludedFile(image.uri, include);
    const resourcePath = new URL(".", entry.url).href;
    const parsed = await new Promise((resolve, reject) => loader.parse(JSON.stringify(document), resourcePath, resolve, reject));
    return parsed.scene;
  })();
  templates.set(assetId, task);
  try {
    return await task;
  } catch (error) {
    templates.delete(assetId);
    throw error;
  }
}

export async function addLobbyModel(scene, assetId, position, options = {}) {
  const source = await loadTemplate(assetId);
  const model = source.clone(true);
  const scale = options.scale ?? 0.001;
  model.scale.setScalar(scale);
  model.rotation.y = options.rotation ?? 0;
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.set(
    position.x - center.x,
    position.y - bounds.min.y,
    position.z - center.z
  );
  model.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    if (Array.isArray(object.material)) object.material.forEach(material => { material.needsUpdate = true; });
    else if (object.material) object.material.needsUpdate = true;
  });
  scene.add(model);
  return model;
}
