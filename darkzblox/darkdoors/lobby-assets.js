import * as THREE from "three";
import { loadPolyHavenModel } from "../platform-ui/asset-library.js";

const templates = new Map();
let catalogPromise = null;

async function readCatalog() {
  if (!catalogPromise) {
    const url = new URL("../assets/catalog.json", import.meta.url);
    catalogPromise = fetch(url, { cache: "force-cache" }).then(async response => {
      if (!response.ok) throw new Error(`Catálogo de assets indisponível (${response.status}).`);
      const payload = await response.json();
      const assets = (Array.isArray(payload.assets) ? payload.assets : []).map(asset => ({
        ...asset,
        license: asset.license || (payload.license === "CC0" ? "CC0-1.0" : payload.license)
      }));
      return new Map(assets
        .filter(asset => asset.license === "CC0-1.0" && asset.sourceId)
        .map(asset => [String(asset.sourceId), asset]));
    }).catch(error => { catalogPromise = null; throw error; });
  }
  return catalogPromise;
}

async function loadTemplate(sourceId) {
  if (templates.has(sourceId)) return templates.get(sourceId);
  const pending = (async () => {
    const catalog = await readCatalog();
    const asset = catalog.get(sourceId);
    if (!asset) throw new Error(`Asset CC0 ${sourceId} não está no catálogo local revisado.`);
    // The model and every glTF dependency are bundled under /assets/polyhaven.
    // No Poly Haven API or CDN request is made while a game is running.
    return loadPolyHavenModel(asset);
  })();
  templates.set(sourceId, pending);
  try { return await pending; }
  catch (error) { templates.delete(sourceId); throw error; }
}

export async function addLobbyModel(scene, sourceId, position, options = {}) {
  const template = await loadTemplate(sourceId);
  const model = template.clone(true);
  model.rotation.y = Number(options.rotation) || 0;
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.set(
    Number(position.x || 0) - center.x,
    Number(position.y || 0) - bounds.min.y,
    Number(position.z || 0) - center.z
  );
  model.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });
  scene.add(model);
  return model;
}
