import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const STORAGE_KEY = "darkzblox.avatar.loadout.v2";
const root = document.getElementById("view-avatar");
if (root) {
  const host = root.querySelector("#avatar-live-preview");
  const catalog = root.querySelector("#avatar-catalog");
  const status = root.querySelector("#avatar-save-status");
  const modelBase = "./assets/kenney-blocky-characters/Models/GLB%20format/";
  const previewBase = "./assets/kenney-blocky-characters/Previews/";
  const characters = "abcdefghijklmnopqr".split("").map(letter => ({
    id: letter,
    name: "Blocky Character " + letter.toUpperCase(),
    model: "character-" + letter + ".glb",
    image: previewBase + "character-" + letter + ".png",
    category: "Characters",
    license: "CC0"
  }));
  const outfits = [
    { id:"classic", name:"Classic Blue", shirt:"#315B83", pants:"#292F38", skin:"#C78F6B", group:"Outfits" },
    { id:"street", name:"Streetwear Black", shirt:"#24272C", pants:"#17191D", skin:"#C78F6B", group:"Outfits" },
    { id:"sky", name:"Sky Explorer", shirt:"#2B80CA", pants:"#34435A", skin:"#E0B18C", group:"Outfits" },
    { id:"forest", name:"Forest Explorer", shirt:"#477A54", pants:"#303C30", skin:"#A66F50", group:"Outfits" },
    { id:"crimson", name:"Crimson Hero", shirt:"#B82B36", pants:"#27272C", skin:"#D39B7B", group:"Outfits" },
    { id:"violet", name:"Violet Aura", shirt:"#7653A6", pants:"#302A41", skin:"#E3B99A", group:"Outfits" },
    { id:"sand", name:"Desert Nomad", shirt:"#B88B50", pants:"#574635", skin:"#C78F6B", group:"Outfits" },
    { id:"mint", name:"Mint Tech", shirt:"#4D9C8A", pants:"#253D42", skin:"#E0B18C", group:"Outfits" }
  ];
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {}; } catch {}
  let selected = characters.find(x => x.id === saved.character) || characters[0];
  let selectedOutfit = outfits.find(x => x.id === saved.outfit) || outfits[0];
  let category = "Recommended";
  let query = "";
  let scene, camera, renderer, modelGroup, animationFrame, resizeObserver, loader;
  let yaw = 0, pitch = 0, distance = 4.1, dragging = false, pointer = null;
  let disposed = false;
  const fallback = document.createElement("img");
  fallback.className = "avatar-preview-fallback";
  fallback.alt = "Selected blocky character preview";
  fallback.src = selected.image;
  host?.appendChild(fallback);

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        character: selected.id, outfit: selectedOutfit.id,
        updatedAt: new Date().toISOString()
      }));
      if (status) status.textContent = "Saved on this device";
    } catch {
      if (status) status.textContent = "Could not save on this device";
    }
  }

  function tintModel() {
    if (!modelGroup) return;
    const shirt = new THREE.Color(selectedOutfit.shirt);
    const pants = new THREE.Color(selectedOutfit.pants);
    const skin = new THREE.Color(selectedOutfit.skin);
    modelGroup.updateMatrixWorld(true);
    const whole = new THREE.Box3().setFromObject(modelGroup);
    const height = Math.max(.001, whole.max.y - whole.min.y);
    modelGroup.traverse(object => {
      if (!object.isMesh || !object.material) return;
      const part = new THREE.Box3().setFromObject(object);
      const ratio = (part.getCenter(new THREE.Vector3()).y - whole.min.y) / height;
      const name = (object.material.name + " " + object.name).toLowerCase();
      const color = /pant|trouser|bottom|short/.test(name) || ratio < .36 ? pants :
        /skin|face|head|hand/.test(name) || ratio > .79 ? skin : shirt;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material.color) continue;
        material.color.copy(color);
        material.needsUpdate = true;
      }
    });
  }

  function setCamera() {
    if (!camera) return;
    camera.position.set(
      Math.sin(yaw) * distance,
      1.15 + Math.sin(pitch) * distance * .22,
      Math.cos(yaw) * distance
    );
    camera.lookAt(0, 1.12, 0);
  }

  function loadCharacter(character) {
    selected = character;
    const sequence = ++loadSequence;
    fallback.src = character.image;
    if (!loader || !scene) { persist(); renderCatalog(); return; }
    if (modelGroup) {
      scene.remove(modelGroup);
      modelGroup.traverse(object => {
        if (!object.isMesh) return;
        object.geometry?.dispose?.();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose?.());
      });
      modelGroup = null;
    }
    loader.load(modelBase + character.model, gltf => {
      if (disposed || !scene) return;
      modelGroup = gltf.scene;
      modelGroup.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(modelGroup);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const maxDimension = Math.max(size.x, size.y, size.z) || 1;
      const scale = 2.45 / maxDimension;
      modelGroup.scale.setScalar(scale);
      modelGroup.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
      modelGroup.rotation.y = Math.PI;
      modelGroup.traverse(object => {
        if (object.isMesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      scene.add(modelGroup);
      tintModel();
      fallback.style.display = "none";
    }, undefined, () => {
      fallback.style.display = "block";
      if (status) status.textContent = "3D model unavailable — showing preview";
    });
    persist();
    renderCatalog();
  }

  function init3D() {
    if (!host) return;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true, antialias: innerWidth > 700,
        powerPreference: "low-power", preserveDrawingBuffer: false
      });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth <= 700 ? 1.35 : 1.8));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = innerWidth > 700;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.className = "avatar-preview-canvas";
      host.appendChild(renderer.domElement);
      fallback.style.display = "block";
      scene = new THREE.Scene();
      scene.background = null;
      camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
      setCamera();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x8c929a, 2.25));
      const key = new THREE.DirectionalLight(0xffffff, 2.3);
      key.position.set(-3.5, 6, 4);
      key.castShadow = true;
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xdce8ff, 1.0);
      fill.position.set(4, 2, -3);
      scene.add(fill);
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(1.85, 64),
        new THREE.MeshStandardMaterial({ color: 0xe4e6e8, roughness: .95 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -.018;
      scene.add(floor);
      loader = new GLTFLoader();
      const resize = () => {
        const width = Math.max(1, host.clientWidth);
        const height = Math.max(1, host.clientHeight);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
      };
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(host);
      resize();
      const animate = () => {
        if (disposed) return;
        animationFrame = requestAnimationFrame(animate);
        renderer.render(scene, camera);
      };
      animate();
      loadCharacter(selected);
    } catch {
      if (status) status.textContent = "3D preview is unavailable on this device";
      fallback.style.display = "block";
    }
  }

  function cardForCharacter(item) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "avatar-item character-item" + (selected.id === item.id ? " selected" : "");
    button.dataset.character = item.id;
    button.innerHTML =
      '<span class="avatar-item-art avatar-model-art"><img loading="lazy" src="' + item.image + '" alt=""></span>' +
      '<strong></strong><small>CC0 · 3D Character</small>';
    button.querySelector("strong").textContent = item.name;
    return button;
  }

  function cardForOutfit(item) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "avatar-item outfit-item" + (selectedOutfit.id === item.id ? " selected" : "");
    button.dataset.outfit = item.id;
    button.innerHTML =
      '<span class="avatar-item-art outfit-swatch-art"><i></i><b></b></span>' +
      '<strong></strong><small>Outfit color preset</small>';
    button.querySelector(".outfit-swatch-art").style.setProperty("--item-shirt", item.shirt);
    button.querySelector(".outfit-swatch-art").style.setProperty("--item-pants", item.pants);
    button.querySelector("strong").textContent = item.name;
    return button;
  }

  function renderCatalog() {
    if (!catalog) return;
    catalog.replaceChildren();
    const term = query.trim().toLowerCase();
    if (category === "Outfits") {
      outfits.filter(item => !term || item.name.toLowerCase().includes(term)).forEach(item => catalog.appendChild(cardForOutfit(item)));
      return;
    }
    let list = characters;
    if (category === "Recommended") list = characters.slice(0, 6);
    list.filter(item => !term || item.name.toLowerCase().includes(term)).forEach(item => catalog.appendChild(cardForCharacter(item)));
  }

  root.querySelectorAll("[data-avatar-category]").forEach(button => {
    button.addEventListener("click", () => {
      category = button.dataset.avatarCategory;
      root.querySelectorAll("[data-avatar-category]").forEach(item => item.classList.toggle("active", item === button));
      const heading = root.querySelector("#avatar-catalog-heading");
      if (heading) heading.textContent = category === "Outfits" ? "Outfits" : category === "Characters" ? "All Characters" : "Recommended for You";
      renderCatalog();
    });
  });

  catalog?.addEventListener("click", event => {
    const characterButton = event.target.closest("[data-character]");
    if (characterButton) {
      const character = characters.find(item => item.id === characterButton.dataset.character);
      if (character) loadCharacter(character);
      return;
    }
    const outfitButton = event.target.closest("[data-outfit]");
    if (outfitButton) {
      const outfit = outfits.find(item => item.id === outfitButton.dataset.outfit);
      if (outfit) {
        selectedOutfit = outfit;
        tintModel();
        persist();
        renderCatalog();
      }
    }
  });

  root.querySelectorAll("[data-skin-tone]").forEach(button => button.addEventListener("click", () => {
    selectedOutfit = { ...selectedOutfit, skin: button.dataset.skinTone };
    tintModel(); persist();
  }));
  root.querySelectorAll("[data-shirt-color]").forEach(button => button.addEventListener("click", () => {
    selectedOutfit = { ...selectedOutfit, shirt: button.dataset.shirtColor };
    tintModel(); persist();
  }));
  root.querySelectorAll("[data-pants-color]").forEach(button => button.addEventListener("click", () => {
    selectedOutfit = { ...selectedOutfit, pants: button.dataset.pantsColor };
    tintModel(); persist();
  }));
  root.querySelector("#avatar-reset")?.addEventListener("click", () => {
    selectedOutfit = outfits[0];
    loadCharacter(characters[0]);
    tintModel(); persist();
  });

  const search = root.querySelector("#avatar-search");
  search?.addEventListener("input", () => { query = search.value; renderCatalog(); });
  const onDown = event => {
    if (event.button !== 0 || !camera) return;
    dragging = true; pointer = { x:event.clientX, y:event.clientY };
    host.setPointerCapture?.(event.pointerId);
  };
  const onMove = event => {
    if (!dragging || !pointer) return;
    yaw -= (event.clientX - pointer.x) * .008;
    pitch = THREE.MathUtils.clamp(pitch + (event.clientY - pointer.y) * .006, -.6, .6);
    pointer = { x:event.clientX, y:event.clientY };
    setCamera();
  };
  const onUp = () => { dragging = false; pointer = null; };
  const onWheel = event => {
    if (!camera) return;
    event.preventDefault();
    distance = THREE.MathUtils.clamp(distance + Math.sign(event.deltaY) * .22, 2.6, 5.8);
    setCamera();
  };
  host?.addEventListener("pointerdown", onDown);
  host?.addEventListener("pointermove", onMove);
  host?.addEventListener("pointerup", onUp);
  host?.addEventListener("pointercancel", onUp);
  host?.addEventListener("wheel", onWheel, { passive:false });
  renderCatalog();
  init3D();

  window.addEventListener("pagehide", () => {
    disposed = true;
    resizeObserver?.disconnect();
    cancelAnimationFrame(animationFrame);
    host?.removeEventListener("pointerdown", onDown);
    host?.removeEventListener("pointermove", onMove);
    host?.removeEventListener("pointerup", onUp);
    host?.removeEventListener("pointercancel", onUp);
    host?.removeEventListener("wheel", onWheel);
    renderer?.dispose();
  }, { once:true });
}
