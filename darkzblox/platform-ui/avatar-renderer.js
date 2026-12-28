import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DEFAULT_LOADOUT, normalizeLoadout } from '../../shared/avatar/schema.mjs';

const loader = new GLTFLoader();
const color = hex => new THREE.Color(hex);
const palette = Object.freeze({ shirt: '#263D55', pants: '#25282E', shoes: '#17191D', hair: '#2B211E' });
const PART_COLOR_KEYS = Object.freeze(['head', 'torso', 'leftArm', 'rightArm', 'leftHand', 'rightHand', 'leftLeg', 'rightLeg', 'leftFoot', 'rightFoot']);

export class AvatarRenderer {
  static mount(container, inputLoadout = DEFAULT_LOADOUT, options = {}) {
    if (!container) throw new TypeError('Container do avatar ausente.');
    const lowPower = options.deviceMode === 'r36s';
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !lowPower, powerPreference: lowPower ? 'low-power' : 'high-performance' });
    renderer.setPixelRatio(lowPower ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(container.clientWidth || 220, container.clientHeight || 150, false);
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xe6efff, 0x40352e, 1.15));
    const key = new THREE.DirectionalLight(0xffe5c6, 1.5); key.position.set(-3, 5, 4); scene.add(key);
    const fill = new THREE.DirectionalLight(0x9bb8e8, .45); fill.position.set(4, 2, -3); scene.add(fill);
    const camera = new THREE.PerspectiveCamera(34, (container.clientWidth || 220) / (container.clientHeight || 150), .1, 20);
    camera.position.set(0, 1.35, 4.2); camera.lookAt(0, 1.05, 0);
    let orbitYaw = 0, orbitPitch = 0, orbitDistance = 4.2, dragging = false, lastPointer = null;
    const updateOrbitCamera = () => {
      const targetY = 1.05;
      camera.position.set(
        Math.sin(orbitYaw) * orbitDistance,
        targetY + Math.sin(orbitPitch) * orbitDistance * .24,
        Math.cos(orbitYaw) * orbitDistance
      );
      camera.lookAt(0, targetY, 0);
    };
    const onPointerDown = event => {
      if (event.button !== 0) return;
      dragging = true; lastPointer = { x: event.clientX, y: event.clientY };
      container.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = event => {
      if (!dragging || !lastPointer) return;
      orbitYaw -= (event.clientX - lastPointer.x) * .009;
      orbitPitch = THREE.MathUtils.clamp(orbitPitch + (event.clientY - lastPointer.y) * .006, -.65, .65);
      lastPointer = { x: event.clientX, y: event.clientY };
      updateOrbitCamera();
    };
    const onPointerUp = () => { dragging = false; lastPointer = null; };
    const onWheel = event => {
      event.preventDefault();
      orbitDistance = THREE.MathUtils.clamp(orbitDistance + Math.sign(event.deltaY) * .28, 3.1, 6.2);
      updateOrbitCamera();
    };
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', onPointerUp);
    container.addEventListener('wheel', onWheel, { passive: false });
    const actor = new THREE.Group(); scene.add(actor);
    const material = (hex, roughness = .8, metalness = 0) => new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
    const rounded = (w, h, d, m, x, y, z, radius = .07) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, radius), m);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; actor.add(mesh); return mesh;
    };
    let avatarParts = {};

    function rebuild(loadout) {
      for (const child of [...actor.children]) {
        actor.remove(child);
        child.traverse?.(node => { if (node.geometry) node.geometry.dispose(); if (node.material?.dispose) node.material.dispose(); });
      }
      avatarParts = {};
      const skin = loadout.skinTone;
      const part = key => loadout.partColors?.[key] || skin;
      const skinMaterial = material(skin);
      const headMaterial = material(part('head'));
      const torsoMaterial = loadout.partColors?.torso ? material(part('torso')) : material(loadout.shirtColor || palette.shirt);
      const leftArmSkin = material(part('leftArm'));
      const rightArmSkin = material(part('rightArm'));
      const leftHandSkin = material(part('leftHand'));
      const rightHandSkin = material(part('rightHand'));
      const leftLegSkin = material(part('leftLeg'));
      const rightLegSkin = material(part('rightLeg'));
      const leftFootMaterial = material(part('leftFoot') === skin ? palette.shoes : part('leftFoot'));
      const rightFootMaterial = material(part('rightFoot') === skin ? palette.shoes : part('rightFoot'));
      const shirtMaterial = material(loadout.shirtColor || palette.shirt);
      const pantsMaterial = material(loadout.pantsColor || palette.pants);
      const shoeMaterial = material(palette.shoes);
      const hairMaterial = material(palette.hair);
      // Clean, articulated R15-lite silhouette: rounded proportions, separate limbs and visible joints.
      avatarParts.torso = rounded(.82, .92, .38, torsoMaterial, 0, 1.55, 0, .09);
      avatarParts.head = new THREE.Mesh(new THREE.SphereGeometry(.29, 24, 18), headMaterial); avatarParts.head.position.y = 2.27; avatarParts.head.castShadow = true; actor.add(avatarParts.head);
      avatarParts.neck = rounded(.22, .16, .2, skinMaterial, 0, 2.02, 0, .05);
      const arm = (side, keyName, limbSkin, handSkin) => {
        const pivot = new THREE.Group(); pivot.position.set(side * .53, 1.89, 0); actor.add(pivot);
        const upper = new THREE.Mesh(new RoundedBoxGeometry(.25, .52, .27, 3, .07), shirtMaterial); upper.position.y = -.27; pivot.add(upper);
        const lower = new THREE.Mesh(new RoundedBoxGeometry(.23, .45, .25, 3, .06), limbSkin); lower.position.y = -.74; pivot.add(lower);
        const hand = new THREE.Mesh(new RoundedBoxGeometry(.22, .18, .24, 3, .05), handSkin); hand.position.y = -1.035; pivot.add(hand);
        avatarParts[keyName] = pivot;
      };
      arm(-1, 'leftArm', leftArmSkin, leftHandSkin); arm(1, 'rightArm', rightArmSkin, rightHandSkin);
      for (const [side, name, legSkin, footMaterial] of [[-1, 'leftLeg', leftLegSkin, leftFootMaterial], [1, 'rightLeg', rightLegSkin, rightFootMaterial]]) {
        const pivot = new THREE.Group(); pivot.position.set(side * .22, 1.08, 0); actor.add(pivot);
        const upper = new THREE.Mesh(new RoundedBoxGeometry(.32, .57, .33, 3, .055), pantsMaterial); upper.position.y = -.24; pivot.add(upper);
        const lower = new THREE.Mesh(new RoundedBoxGeometry(.29, .5, .31, 3, .05), legSkin); lower.position.y = -.75; pivot.add(lower);
        const shoe = new THREE.Mesh(new RoundedBoxGeometry(.34, .18, .48, 3, .04), footMaterial || shoeMaterial); shoe.position.set(0, -1.04, .07); pivot.add(shoe);
        avatarParts[name] = pivot;
      }
      // Hair is a cosmetic slot, not a permanent body mesh.
      if (loadout.hair) {
        const cap = rounded(.56, .18, .58, hairMaterial, 0, 2.49, -.015, .08);
        cap.name = `hair:${loadout.hair}`;
      }
      // Face detail is deliberately geometry-based; approved face textures can replace it later.
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: .9 });
      for (const x of [-.09, .09]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(.025, 8, 6), eyeMat); eye.position.set(x, 2.29, .267); actor.add(eye); }
      const ground = new THREE.Mesh(new THREE.CircleGeometry(.48, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .16 }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = .015; actor.add(ground);
      actor.userData.loadout = loadout;
      actor.userData.skinColorSlots = PART_COLOR_KEYS;
    }

    let current = normalizeLoadout(inputLoadout, new Set(options.allowedAssetIds || []));
    rebuild(current);
    let animationTime = 0;
    let frame = 0;
    let resizeObserver;
    const render = () => {
      frame = requestAnimationFrame(render);
      animationTime += 1 / 60;
      avatarParts.leftArm && (avatarParts.leftArm.rotation.x = Math.sin(animationTime * 1.1) * .045);
      avatarParts.rightArm && (avatarParts.rightArm.rotation.x = -Math.sin(animationTime * 1.1) * .045);
      renderer.render(scene, camera);
    };
    const animate = () => { if (!frame) frame = requestAnimationFrame(render); };
    animate();
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(entries => {
        const { width, height } = entries[0].contentRect;
        if (width > 0 && height > 0) { camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height, false); animate(); }
      }); resizeObserver.observe(container);
    }

    return {
      setLoadout(next) { current = normalizeLoadout(next, new Set(options.allowedAssetIds || [])); rebuild(current); animate(); },
      update(deltaSeconds = 1 / 60) { animationTime += Math.max(0, Math.min(.05, deltaSeconds)); animate(); },
      async addApprovedModel(url) {
        if (!options.isAssetApproved?.(url)) throw new Error('O modelo não foi aprovado no catálogo de assets.');
        const gltf = await loader.loadAsync(url); actor.add(gltf.scene); animate(); return gltf.scene;
      },
      dispose() { resizeObserver?.disconnect(); container.removeEventListener('pointerdown', onPointerDown); container.removeEventListener('pointermove', onPointerMove); container.removeEventListener('pointerup', onPointerUp); container.removeEventListener('pointercancel', onPointerUp); container.removeEventListener('wheel', onWheel); cancelAnimationFrame(frame); renderer.dispose(); container.replaceChildren(); }
    };
  }
}
