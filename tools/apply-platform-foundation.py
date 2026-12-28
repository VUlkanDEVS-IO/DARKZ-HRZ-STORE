#!/usr/bin/env python3
"""Apply the modular DARKZBLOX UI and asset-library integration to existing pages."""
from __future__ import annotations
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def replace_once(path: str, old: str, new: str) -> None:
    file = ROOT / path
    content = file.read_text(encoding="utf-8")
    # Idempotent: a previous CI run or a manually updated page may already
    # contain the complete replacement. Never duplicate it or overwrite a
    # newer, semantically equivalent version.
    if new in content:
        return
    count = content.count(old)
    if count != 1:
        raise SystemExit(f"Expected exactly one marker in {path}; found {count}: {old[:100]!r}")
    file.write_text(content.replace(old, new, 1), encoding="utf-8")

# Shared game config used by both clients.
config_path = ROOT / "darkzblox/config.js"
config = config_path.read_text(encoding="utf-8")
if "GAME_API_BASE_URL" not in config:
    config = config.replace(
        'API_BASE_URL: "https://darkz-hrz-store-auth.enzolas140.workers.dev",',
        'API_BASE_URL: "https://darkz-hrz-store-auth.enzolas140.workers.dev",\n  GAME_API_BASE_URL: "https://darkz-game-runtime.enzolas140.workers.dev",',
        1,
    )
    config_path.write_text(config, encoding="utf-8")

# Mount the same modular Core UI over the existing Web game without changing its launch route.
replace_once(
    "darkzblox/darkdoors/index.html",
    '<link rel="stylesheet" href="./game.css?v=003">',
    '<link rel="stylesheet" href="./game.css?v=004">\n<link rel="stylesheet" href="../platform-ui/theme.css?v=foundation002">\n<script src="../config.js?v=foundation002"></script>',
)
replace_once(
    "darkzblox/darkdoors/index.html",
    '<script type="module" src="./game.js?v=003"></script>',
    '<script type="module" src="./game.js?v=004"></script>\n<script type="module" src="../platform-ui/bootstrap.js?v=foundation002"></script>',
)
replace_once(
    "darkzblox/darkdoors/index.html",
    '<div id="game-root"><canvas id="game"></canvas>',
    '<div id="game-root"><canvas id="game"></canvas><div id="platform-ui-root" data-device="web" aria-label="DARKZBLOX game interface"></div>',
)

# The archive replaces bootstrap.js and room-client.js with the tested room bridge.
game_path = ROOT / "darkzblox/darkdoors/game.js"
replace_once(
    'darkzblox/darkdoors/game.js',
    'import * as THREE from "three";',
    'import * as THREE from "three";\nimport { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";',
)
replace_once(
    'darkzblox/darkdoors/game.js',
    'lobbyAssetGeneration=0;',
    'lobbyAssetGeneration=0,networkSendElapsed=0,remoteLobbyAvatars=new Map(),kenneyAvatarModel=null,kenneyAvatarPromise=null;',
)
replace_once(
    'darkzblox/darkdoors/game.js',
    'function makeLobbyAvatar(){\n const group=new THREE.Group();scene.add(group);',
    'function makeLobbyAvatar(at=player.pos){\n const group=new THREE.Group();scene.add(group);',
)
replace_once(
    'darkzblox/darkdoors/game.js',
    ' group.position.set(player.pos.x,0,player.pos.z);return group;\n}',
    ' group.position.set(at.x,0,at.z);upgradeLobbyAvatar(group);return group;\n}',
)
if 'function syncLobbyPlayers(players)' not in game_path.read_text(encoding="utf-8"):
        replace_once(
            'darkzblox/darkdoors/game.js',
            'function makeLobby(){',
        r'''function upgradeLobbyAvatar(root){
     if(!root)return;
     if(kenneyAvatarModel){for(const child of [...root.children]){root.remove(child);child.traverse?.(node=>{node.geometry?.dispose?.();if(Array.isArray(node.material))node.material.forEach(material=>material.dispose?.());else node.material?.dispose?.()})}const model=kenneyAvatarModel.clone(true);const bounds=new THREE.Box3().setFromObject(model);const size=bounds.getSize(new THREE.Vector3());const scale=2.25/Math.max(.01,size.y);model.scale.setScalar(scale);model.position.y=-bounds.min.y*scale;root.add(model);root.userData.kenneyModel=true;return}
     if(kenneyAvatarPromise)return;
     kenneyAvatarPromise=(async()=>{
      const response=await fetch("../assets/kenney-blocky-characters/manifest.json",{cache:"force-cache"});
      if(!response.ok)throw new Error("Kenney CC0 pack ainda não foi importado");
      const manifest=await response.json();const files=Array.isArray(manifest.models)?manifest.models:[];
      const candidate=files.find(file=>/\.(glb|gltf)$/i.test(file.path||""));if(!candidate)throw new Error("O pacote não trouxe um GLB/glTF compatível");
      const url=new URL("../assets/kenney-blocky-characters/"+candidate.path,document.baseURI).href;
      const loaded=await new GLTFLoader().loadAsync(url);kenneyAvatarModel=loaded.scene;
      for(const avatarRoot of [lobbyAvatar,...remoteLobbyAvatars.values()])if(avatarRoot)upgradeLobbyAvatar(avatarRoot);
     })().catch(error=>{console.info("DARKZBLOX: modelo Kenney indisponível; mantendo avatar de fallback:",error.message)});
    }
    function syncLobbyPlayers(players){
     if(mode!=="lobby"||!Array.isArray(players))return;
     const seen=new Set();
     for(const item of players){
      const id=String(item.id||"");if(!id||id===window.DARKZ_LOCAL_PLAYER_ID)continue;seen.add(id);
      let root=remoteLobbyAvatars.get(id);if(!root){root=makeLobbyAvatar(new THREE.Vector3());remoteLobbyAvatars.set(id,root)}
      const pos=item.position||{};root.userData.networkTarget=new THREE.Vector3(Number(pos.x)||0,0,Number(pos.z)||0);
     }
     for(const [id,root] of remoteLobbyAvatars){if(!seen.has(id)){scene.remove(root);remoteLobbyAvatars.delete(id)}}
     const me=players.find(item=>String(item.id||"")===window.DARKZ_LOCAL_PLAYER_ID);
     if(me?.position&&lobbyAvatar){const pos=me.position;player.pos.lerp(new THREE.Vector3(Number(pos.x)||0,player.pos.y,Number(pos.z)||0),.22);lobbyAvatar.position.set(player.pos.x,0,player.pos.z)}
    }
    window.addEventListener("darkz:room-state",event=>{const detail=event.detail||{};if(Array.isArray(detail.players))syncLobbyPlayers(detail.players)});
    function makeLobby(){''',
    )
replace_once(
    'darkzblox/darkdoors/game.js',
    'lobbyAvatar=null;opened=[];',
    'lobbyAvatar=null;remoteLobbyAvatars.clear();opened=[];',
)
replace_once(
    'darkzblox/darkdoors/game.js',
    'if(move.lengthSq())move.normalize();player.running=',
    'if(move.lengthSq())move.normalize();for(const remote of remoteLobbyAvatars.values()){const target=remote.userData.networkTarget;if(target)remote.position.lerp(target,1-Math.exp(-12*dt))}player.running=',
)
game_path_for_network = ROOT / "darkzblox/darkdoors/game.js"
game_network_source = game_path_for_network.read_text(encoding="utf-8")
if "networkSendElapsed" not in game_network_source:
    replace_once(
        'darkzblox/darkdoors/game.js',
        'const speed=player.running?6.2:4.2;player.pos.addScaledVector(move,speed*dt);',
        'const speed=player.running?6.2:4.2;if(document.querySelector(".dz-pause-backdrop.is-open"))move.set(0,0,0);if(mode==="lobby"){networkSendElapsed+=dt;if(networkSendElapsed>=1/12){networkSendElapsed=0;const net=window.DARKZ_ROOM_CLIENT;if(net)net.send({type:"input",axisX:move.x*Math.min(1,speed/6),axisZ:move.z*Math.min(1,speed/6),jump:false})}}player.pos.addScaledVector(move,speed*dt);',
    )
replace_once(
    'darkzblox/darkdoors/game.js',
    'const speed=player.running?6.2:4.2;',
    'const speed=mode==="lobby"?6:(player.running?6.2:4.2);',
)

# Add the CC0 library modal and entry point to Studio.
replace_once(
    "darkzblox/studio.html",
    '<link rel="stylesheet" href="./studio-pro.css?v=engine004">',
    '<link rel="stylesheet" href="./studio-pro.css?v=engine004">\n<link rel="stylesheet" href="./platform-ui/studio-assets.css?v=foundation002">',
)
replace_once(
    "darkzblox/studio.html",
    '<button id="import-assets">Importar assets</button><input id="asset-files"',
    '<button id="import-assets">Importar assets</button><button id="asset-library">Modelos CC0 3D</button><input id="asset-files"',
)
modal = '''
<div id="asset-library-modal" hidden>
  <div class="dz-asset-dialog" role="dialog" aria-modal="true" aria-label="Biblioteca de modelos 3D CC0">
    <aside class="dz-asset-sidebar">
      <header><strong>BIBLIOTECA CC0</strong><button type="button" data-asset-close aria-label="Fechar">×</button></header>
      <div data-asset-list class="dz-asset-list">Abra a biblioteca para carregar os modelos revisados.</div>
    </aside>
    <main class="dz-asset-main">
      <div class="dz-asset-title"><div><h2 data-asset-title>Selecione um modelo</h2><p data-asset-metadata>Origem, licença, escala e orçamento de geometria.</p></div><button type="button" data-asset-close aria-label="Fechar biblioteca">×</button></div>
      <div data-asset-preview class="dz-asset-preview">Pré-visualização 3D em 360°.</div>
      <footer class="dz-asset-actions"><a data-asset-source href="#" target="_blank" rel="noopener">Ver modelo e licença</a><button type="button" data-asset-insert disabled>Inserir na cena</button></footer>
    </main>
  </div>
</div>
'''
replace_once("darkzblox/studio.html", "</body>", modal + "</body>")

# Connect Studio's importer to the reviewed Poly Haven model loader and persist references in DZXP.
studio_engine_path = ROOT / "darkzblox/studio-engine.js"
studio_engine = studio_engine_path.read_text(encoding="utf-8")
# Bump the module URL so Pages clients do not keep the previous Studio engine cached.
replace_once(
    "darkzblox/studio.html",
    '<script type="module" src="./studio-engine.js?v=engine007"></script>',
    '<script type="module" src="./studio-engine.js?v=engine008"></script>',
)
if 'from "./platform-ui/asset-library.js"' not in studio_engine:
    studio_engine = studio_engine.replace(
        'import {STLLoader} from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/STLLoader.js";',
        'import {STLLoader} from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/STLLoader.js";\nimport {loadPolyHavenModel} from "./platform-ui/asset-library.js";',
        1,
    )
old_serialize = 'canCollide:o.userData.canCollide!==false})),scripts:state.scripts'
new_serialize = 'canCollide:o.userData.canCollide!==false,asset:o.userData.darkzAsset||null})),scripts:state.scripts'
if old_serialize in studio_engine:
    studio_engine = studio_engine.replace(old_serialize, new_serialize, 1)
elif new_serialize not in studio_engine:
    raise SystemExit("Could not find Studio serialize scene marker or its updated form")

start = studio_engine.index('function restoreScene(items){')
end = studio_engine.index('\nasync function load()', start)
restore = '''async function restoreScene(items){
  for(const o of [...state.objects])state.scene.remove(o);
  state.objects=[];
  state.assets=[];
  const pending=[];
  for(const x of items||[]){
    if(x.type==="AssetReference"&&x.asset?.sourceId){
      pending.push(loadPolyHavenModel(x.asset).then(o=>{
        o.name=x.name||x.asset.name;
        o.userData.darkzType="AssetReference";
        o.userData.darkzAsset=x.asset;
        o.position.fromArray(x.position||[0,0,0]);
        o.rotation.fromArray(x.rotation||[0,0,0]);
        o.scale.fromArray(x.scale||[1,1,1]);
        state.scene.add(o);track(o);if(x.id)o.userData.darkzId=x.id;
        state.assets.push({name:o.name,type:"gltf",size:0,id:o.userData.darkzId,sourceUrl:x.asset.sourceUrl});
      }).catch(error=>log("Asset de catálogo não pôde ser carregado: "+error.message)));
      continue;
    }
    let o;
    const c=x.color?"#"+x.color:"";
    if(x.type==="Sphere")o=new THREE.Mesh(new THREE.SphereGeometry(2,32,20),new THREE.MeshStandardMaterial({color:c||0x8ba99a}));
    else if(x.type==="Cylinder")o=new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.5,3,32),new THREE.MeshStandardMaterial({color:c||0x8ba99a}));
    else if(x.type==="Plane")o=new THREE.Mesh(new THREE.PlaneGeometry(10,10),new THREE.MeshStandardMaterial({color:c||0x637e70,side:THREE.DoubleSide}));
    else if(x.type==="PointLight")o=new THREE.PointLight(0xffffff,30,30);
    else if(x.type==="Spawn")o=new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.5,.3,32),new THREE.MeshStandardMaterial({color:c||0x00b06f}));
    else o=new THREE.Mesh(new THREE.BoxGeometry(4,2,4),new THREE.MeshStandardMaterial({color:c||0x52675c}));
    o.name=x.name||x.type;o.userData.darkzType=x.type;
    o.position.fromArray(x.position||[0,1,0]);o.rotation.fromArray(x.rotation||[0,0,0]);o.scale.fromArray(x.scale||[1,1,1]);
    if(o.isMesh){o.castShadow=true;o.receiveShadow=true}
    state.scene.add(o);track(o);if(x.id)o.userData.darkzId=x.id;
    o.userData.anchored=x.anchored!==false;o.userData.canCollide=x.canCollide!==false;
  }
  await Promise.all(pending);
  renderAssets();renderTree();
  select(state.objects.find(o=>o.userData.darkzType==="Spawn")||state.objects[0]||null);
}'''
studio_engine = studio_engine[:start] + restore + studio_engine[end:]
studio_engine = studio_engine.replace('if(m.scene)restoreScene(m.scene);', 'if(m.scene)await restoreScene(m.scene);', 1)
marker = '$("#import-assets").onclick=()=>$("#asset-files").click();'
listener = '''window.addEventListener("darkz:insert-asset",event=>{
  const {object,asset}=event.detail||{};if(!object||!asset)return;
  object.name=asset.name||"CC0 Asset";object.userData.darkzType="AssetReference";object.userData.darkzAsset=asset;
  object.position.set((state.objects.length%5)*3,0,Math.floor(state.objects.length/5)*3);
  object.traverse?.(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true}});
  state.scene.add(object);track(object);
  state.assets.push({name:object.name,type:"gltf",size:0,id:object.userData.darkzId,sourceUrl:asset.sourceUrl});
  select(object);renderAssets();renderTree();dirty();log("Inserido modelo CC0: "+asset.name+" · "+asset.author);
});
'''
if listener.strip() not in studio_engine:
    if marker not in studio_engine:
        raise SystemExit("Could not find Studio asset import event marker")
    studio_engine = studio_engine.replace(marker, marker + listener, 1)
studio_engine_path.write_text(studio_engine, encoding="utf-8")

# Add Kenney CC0 pack entry to static inventory; only GLTF source entries are 360-previewable in this version.
assets_path = ROOT / "darkzblox/assets/catalog.json"
assets_data = json.loads(assets_path.read_text(encoding="utf-8"))
if not any(item.get("id") == "kenney-blocky-characters-20" for item in assets_data.get("assets", [])):
    assets_data["assets"].append({
        "id": "kenney-blocky-characters-20",
        "name": "Kenney Blocky Characters",
        "author": "Kenney",
        "category": "avatar-pack",
        "assetType": "3D animated character pack",
        "license": "CC0-1.0",
        "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
        "sourcePage": "https://kenney.nl/assets/blocky-characters",
        "downloadUrl": "https://kenney.nl/media/pages/assets/blocky-characters/72bdc6be4c-1749547469/kenney_blocky-characters_20.zip",
        "runtimeQuality": "native-package",
        "assetCount": 20,
        "plannedUse": "Avatar body variants and reference skins"
    })
assets_path.write_text(json.dumps(assets_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

# Bind Web settings to the running game instead of leaving the UI controls decorative.
game = game_path.read_text(encoding="utf-8")
old_state = "orbitDistance=6.2,lobbyAssetGeneration=0;"
new_state = "orbitDistance=6.2,cameraSensitivity=.65,masterVolume=.8,qualitySetting=\"media\",lobbyAssetGeneration=0;"
if old_state in game:
    game = game.replace(old_state, new_state, 1)
if "darkz:setting" not in game:
    game = game.replace("yaw-=dx*.006;pitch=THREE.MathUtils.clamp(pitch+dy*.004,-.12,.78)", "yaw-=dx*.006*cameraSensitivity;pitch=THREE.MathUtils.clamp(pitch+dy*.004*cameraSensitivity,-.12,.78)", 1)
    game = game.replace("yaw-=e.movementX*.0022;pitch=Math.max(-1.35,Math.min(1.35,pitch-e.movementY*.0022))", "yaw-=e.movementX*.0022*cameraSensitivity;pitch=Math.max(-1.35,Math.min(1.35,pitch-e.movementY*.0022*cameraSensitivity))", 1)
    game = game.replace("masterGain.gain.value=.42;", "masterGain.gain.value=.42*masterVolume;", 1)
    game += "\n\ndocument.addEventListener(\"darkz:setting\", event => {\n const detail=event.detail||{};\n if(Number.isFinite(detail.sensitivity))cameraSensitivity=THREE.MathUtils.clamp(detail.sensitivity,.1,2);\n if(Number.isFinite(detail.volume)){masterVolume=THREE.MathUtils.clamp(detail.volume,0,1);if(masterGain&&audioCtx)masterGain.gain.setTargetAtTime(.42*masterVolume,audioCtx.currentTime,.04)}\n if(typeof detail.quality===\"string\"){qualitySetting=detail.quality.normalize(\"NFD\").replace(/\\p{Diacritic}/gu,\"\").toLowerCase();const ratios={baixa:1,media:1.25,alta:1.5,automatica:Math.min(devicePixelRatio||1,1.5)};renderer.setPixelRatio(ratios[qualitySetting]||1.25);renderer.shadowMap.enabled=qualitySetting===\"alta\"}\n});\n"
game_path.write_text(game, encoding="utf-8")
# Add the persistent appearance and approved asset catalog endpoints to the existing DARK LOGIN Worker.
worker_path = ROOT / "darkzblox/backend/worker.js"
worker = worker_path.read_text(encoding="utf-8")
if 'from "../../shared/avatar/schema.mjs"' not in worker:
    worker = 'import { DEFAULT_LOADOUT, normalizeLoadout } from "../../shared/avatar/schema.mjs";\n' + worker
route_marker = 'let a=await auth(r,e);'
route_addition = '''let a=await auth(r,e);
if(p==="/api/assets/catalog"&&r.method==="GET"){
  const rows=await e.DB.prepare("SELECT asset_id,name,asset_type,category,author,source_url,license,attribution,format,sha256,storage_key,external_url,units,dimensions_json,triangles,texture_max_dimension FROM platform_assets WHERE review_status='approved' ORDER BY category,name").all();
  return J({assets:(rows.results||[]).map(row=>({...row,dimensions:JSON.parse(row.dimensions_json||"[1,1,1]")}))});
}
if(p==="/api/profile/appearance"&&r.method==="GET"){
  if(!a)return J({error:"Faça login."},401);
  const row=await e.DB.prepare("SELECT loadout_json,version,updated_at FROM avatar_loadouts WHERE user_id=?").bind(a.u.id).first();
  const approvedRows=await e.DB.prepare("SELECT asset_id FROM platform_assets WHERE review_status='approved' AND asset_type IN ('avatar_part','avatar_accessory')").all();
  const approved=new Set((approvedRows.results||[]).map(item=>item.asset_id));
  let loadout=DEFAULT_LOADOUT;
  if(row){try{loadout=normalizeLoadout(JSON.parse(row.loadout_json),approved);}catch(_){loadout=DEFAULT_LOADOUT;}}
  return J({loadout,version:row?.version||1,updated_at:row?.updated_at||null});
}
if(p==="/api/profile/appearance"&&r.method==="PUT"){
  if(!a)return J({error:"Faça login."},401);
  const length=Number(r.headers.get("Content-Length")||0);
  if(length>4096)return J({error:"Loadout excede o limite permitido."},413);
  const body=await r.json();
  if(new TextEncoder().encode(JSON.stringify(body)).byteLength>4096)return J({error:"Loadout excede o limite permitido."},413);
  const approvedRows=await e.DB.prepare("SELECT asset_id FROM platform_assets WHERE review_status='approved' AND asset_type IN ('avatar_part','avatar_accessory')").all();
  const approved=new Set((approvedRows.results||[]).map(item=>item.asset_id));
  let loadout;
  try{loadout=normalizeLoadout(body.loadout||{},approved);}catch(error){return J({error:error.message||"Loadout inválido."},400);}
  const now=Math.floor(Date.now()/1000),json=JSON.stringify(loadout);
  await e.DB.prepare("INSERT INTO avatar_loadouts(user_id,loadout_json,version,updated_at) VALUES(?,?,1,?) ON CONFLICT(user_id) DO UPDATE SET loadout_json=excluded.loadout_json,version=avatar_loadouts.version+1,updated_at=excluded.updated_at").bind(a.u.id,json,now).run();
  return J({ok:true,loadout,version:(await e.DB.prepare("SELECT version FROM avatar_loadouts WHERE user_id=?").bind(a.u.id).first()).version});
}
'''
if route_marker in worker and '/api/profile/appearance' not in worker:
    worker = worker.replace(route_marker, route_addition, 1)
worker_path.write_text(worker, encoding="utf-8")

print("DARKZBLOX platform integration applied.")
