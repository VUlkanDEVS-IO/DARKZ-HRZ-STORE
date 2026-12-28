import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { addLobbyModel } from "./lobby-assets.js";
import { LOBBY_CAMERA, LobbyOrbitInput, advanceVerticalPhysics, cameraRelativeMovement, dampAngle, isGameUiTarget, orbitCameraPosition, resolveAnimationState } from "./lobby-controller.mjs";
const $=s=>document.querySelector(s);
const canvas=$("#game");
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x090a0d);scene.fog=new THREE.FogExp2(0x090a0d,.026);
const camera=new THREE.PerspectiveCamera(74,innerWidth/innerHeight,.08,180);camera.position.set(0,1.68,6);
const clock=new THREE.Clock();let mode="menu",room=0,health=100,locked=false,near=null,doorMeshes=[],furniture=[],wardrobes=[],lights=[],keys={},yaw=0,pitch=0,velocity=new THREE.Vector3(),entity=null,entityTimer=0,flash=0,shake=0,toastTimer=0,hideSpot=false,hideTimer=0,opened=[],audioCtx=null,masterGain=null,ambientNodes=[],lastStep=0,heartbeat=0,chasePhase="idle",chaseStart=0,doorAnimations=[],wardrobeAnimations=[],lobbyAvatar=null,orbitDistance=6.2,lobbyAssetGeneration=0,networkSendElapsed=0,animationSendElapsed=0,remoteLobbyAvatars=new Map(),groundMeshes=[],solidMeshes=[],jumpQueued=false,cameraSensitivity=.65,masterVolume=.8,qualitySetting="media";
const cameraRaycaster=new THREE.Raycaster(),movementRaycaster=new THREE.Raycaster(),groundRaycaster=new THREE.Raycaster();
const cameraTarget=new THREE.Vector3(),cameraDesired=new THREE.Vector3();
const player={pos:new THREE.Vector3(0,1.68,6),speed:4.2,running:false,velocityY:0,grounded:true,horizontalSpeed:0,facingYaw:0,animationState:"idle"};
const orbitInput=new LobbyOrbitInput(canvas,{getEnabled:()=>mode==="lobby"&&!document.querySelector(".dz-pause-backdrop.is-open")&&!$("#menu-panel")?.classList.contains("menu-open"),sensitivity:cameraSensitivity,yaw,pitch,distance:orbitDistance,onChange:value=>{yaw=value.yaw;pitch=value.pitch;orbitDistance=value.distance;}});
orbitInput.attach();
window.addEventListener("darkz:avatar-animation",event=>{const detail=event.detail||{},payload=detail.payload||{};const id=String(payload.userId||payload.playerId||"");if(!id||id===window.DARKZ_LOCAL_PLAYER_ID)return;const avatar=remoteLobbyAvatars.get(id);if(!avatar)return;avatar.userData.networkYaw=Number(payload.yaw)||0;avatar.userData.networkAnimation={state:["idle","walk","run","jump","fall"].includes(payload.state)?payload.state:"idle",speed:Math.max(0,Math.min(10,Number(payload.speed)||0)),verticalSpeed:Math.max(-30,Math.min(12,Number(payload.verticalSpeed)||0)),grounded:payload.grounded===true};});
const mat=(color,rough=.86,metal=0)=>new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal});
const M={wall:mat(0x4a4035),wall2:mat(0x39332e),floor:mat(0x302a25),ceiling:mat(0x242321),wood:mat(0x422b20),wood2:mat(0x69452c),gold:mat(0xb18b53,.4,.55),dark:mat(0x101114),brass:mat(0x947449,.4,.7),glass:mat(0x4a5654,.25,.4),rug:mat(0x382b25),cloth:mat(0x4c4a43),red:mat(0x5a1718),white:mat(0xb8aa8d)};
function box(w,h,d,material,x,y,z,parent=scene){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;o.userData.solid=true;solidMeshes.push(o);parent.add(o);return o}
function cyl(r1,r2,h,material,x,y,z,parent=scene){const o=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,16),material);o.position.set(x,y,z);o.castShadow=true;o.userData.solid=true;solidMeshes.push(o);parent.add(o);return o}
function point(x,y,z,color=0xffd9a1,intensity=1.3,dist=13){const l=new THREE.PointLight(color,intensity,dist,2);l.position.set(x,y,z);l.castShadow=false;scene.add(l);lights.push(l);return l}
function chandelier(x,z){cyl(.12,.12,.12,M.brass,x,3.35,z);cyl(.025,.025,.65,M.brass,x,3.72,z);for(let i=0;i<4;i++){const a=i*Math.PI/2;const arm=box(.62,.05,.055,M.brass,x+Math.cos(a)*.35,3.28,z+Math.sin(a)*.35);arm.rotation.y=-a;const bulb=new THREE.Mesh(new THREE.SphereGeometry(.105,12,10),new THREE.MeshStandardMaterial({color:0xffdca5,emissive:0xffb85c,emissiveIntensity:1.5}));bulb.position.set(x+Math.cos(a)*.65,3.16,z+Math.sin(a)*.65);scene.add(bulb);cyl(.13,.19,.16,M.brass,x+Math.cos(a)*.65,3.25,z+Math.sin(a)*.65)}point(x,3.02,z,0xffd09a,1.55,16)}
function resetScene(){lobbyAssetGeneration++;for(const c of [...scene.children])if(c!==camera)scene.remove(c);doorMeshes=[];furniture=[];wardrobes=[];lights=[];solidMeshes.length=0;groundMeshes.length=0;entity=null;lobbyAvatar=null;remoteLobbyAvatars.clear();opened=[];hideSpot=false;jumpQueued=false;player.velocityY=0;player.grounded=true;player.horizontalSpeed=0;player.animationState="idle";scene.fog=new THREE.FogExp2(0x090a0d,.026)}
function makeElevator(){const lobbyFloor=box(9,.4,8,M.floor,0,-.25,0);groundMeshes.push(lobbyFloor);box(9,.25,8,M.ceiling,0,4.05,0);box(.3,4,8,M.wall,-4.5,1.8,0);box(.3,4,8,M.wall,4.5,1.8,0);box(9,4,.3,M.wall,0,1.8,4);box(9,4,.3,M.wall,0,1.8,-4);box(2.8,3.4,.22,M.dark,0,1.7,-3.82);box(.12,3.4,.12,M.brass,-1.45,1.7,-3.72);box(.12,3.4,.12,M.brass,1.45,1.7,-3.72);box(1.3,.08,.08,M.brass,0,3.4,-3.68);for(let i=0;i<2;i++){box(1.3,3.1,.1,M.wood2,(i?1:-1)*.68,1.65,-3.62);box(.05,2.8,.08,M.brass,(i?1:-1)*.68,1.65,-3.54)}box(3,.16,.45,M.wood2,0,.08,1.4);box(3,.12,.4,M.rug,0,.18,1.4);for(let x of [-3.5,3.5]){box(.55,2.2,.55,M.wood2,x,1.1,-2.6);cyl(.28,.28,.12,M.brass,x,2.25,-2.6)}chandelier(0,0);for(let x of [-2.5,2.5]){box(.7,.9,.7,M.wood,x,.45,2);cyl(.22,.22,.55,M.cloth,x,.95,2)}}
function makeWallArt(x,y,z,side){const frame=box(.95,1.25,.12,M.brass,x,y,z);frame.rotation.y=side*Math.PI/2;const canvas=box(.78,1.08,.035,M.dark,x-side*.075,y,z);canvas.rotation.y=side*Math.PI/2;const artCanvas=document.createElement("canvas");artCanvas.width=128;artCanvas.height=180;const c=artCanvas.getContext("2d");c.fillStyle="#171614";c.fillRect(0,0,128,180);c.strokeStyle="#88704c";c.lineWidth=5;c.strokeRect(8,8,112,164);c.fillStyle="#43352c";c.beginPath();c.arc(66,64,26,0,Math.PI*2);c.fill();c.fillStyle="#08090b";c.beginPath();c.moveTo(20,155);c.quadraticCurveTo(58,70,108,155);c.fill();c.fillStyle="#b49a6b";c.font="bold 12px Georgia";c.textAlign="center";c.fillText("DARK HOTEL",64,162);const tex=new THREE.CanvasTexture(artCanvas);const art=new THREE.Mesh(new THREE.PlaneGeometry(.72,1.02),new THREE.MeshBasicMaterial({map:tex}));art.position.set(x-side*.1,y,z);art.rotation.y=side*Math.PI/2;scene.add(art)}
function makeWallSconce(x,z,side){const g=new THREE.Group();g.position.set(x,2.5,z);scene.add(g);const base=box(.16,.32,.12,M.brass,0,0,0,g);base.rotation.z=.15;const stem=cyl(.035,.035,.3,M.brass,0,-.18,.06,g);stem.rotation.x=Math.PI/2;const bulb=new THREE.Mesh(new THREE.SphereGeometry(.11,10,8),new THREE.MeshStandardMaterial({color:0xffd7a0,emissive:0xffb65c,emissiveIntensity:1.8}));bulb.position.set(0,-.38,.08);g.add(bulb);point(x-side*.25,2.1,z,0xffc77d,.42,6)}
function makeHotel(){scene.fog=new THREE.FogExp2(0x100f0e,.018);const hotelFloor=box(10,.35,150,M.floor,0,-.2,-65);groundMeshes.push(hotelFloor);box(10,.3,150,M.ceiling,0,4.15,-65);box(.35,4.2,150,M.wall,-5,1.9,-65);box(.35,4.2,150,M.wall,5,1.9,-65);box(.12,.2,150,M.wood2,-4.79,.05,-65);box(.12,.2,150,M.wood2,4.79,.05,-65);box(.16,.18,150,M.brass,-4.8,3.93,-65);box(.16,.18,150,M.brass,4.8,3.93,-65);for(let i=0;i<10;i++){const z=-i*14-7;box(4,4,.35,M.wall,-3,1.9,z-7);box(4,4,.35,M.wall,3,1.9,z-7);box(2,1,.35,M.wall,0,3.5,z-7);chandelier(0,z);if(i%2===0){makeWallArt(-4.78,2.1,z-4,-1);makeWallSconce(4.76,z-9,1)}else{makeWallArt(4.78,2.1,z-4,1);makeWallSconce(-4.76,z-9,-1)}box(1.2,.08,.15,M.brass,0,3.65,z-13.7);const plaque=box(.72,.5,.05,M.dark,0,3.35,z-13.48);const num=new THREE.Mesh(new THREE.PlaneGeometry(.48,.28),new THREE.MeshBasicMaterial({color:0xd5b47c}));num.position.set(0,3.35,z-13.43);scene.add(num);const canvas2=document.createElement("canvas");canvas2.width=128;canvas2.height=64;const ctx=canvas2.getContext("2d");ctx.fillStyle="#d5b47c";ctx.font="bold 48px Georgia";ctx.textAlign="center";ctx.fillText(String(i+1).padStart(2,"0"),64,48);const tex=new THREE.CanvasTexture(canvas2);num.material.map=tex;num.material.color.set(0xffffff);
 const frameZ=z-7;box(1.9,3.5,.2,M.wood2,0,1.65,frameZ);box(1.48,3.08,.14,M.wood,0,1.6,frameZ+.13);box(.08,3.1,.08,M.brass,-.83,1.6,frameZ+.05);box(.08,3.1,.08,M.brass,.83,1.6,frameZ+.05);box(1.45,.08,.08,M.brass,0,3.15,frameZ+.05);const pivot=new THREE.Group();pivot.position.set(-.68,0,frameZ+.24);scene.add(pivot);const leaf=box(1.35,3,.13,M.wood2,.68,1.55,0,pivot);box(.7,1.3,.025,M.wood,.68,1.65,-.08,pivot);cyl(.055,.055,.07,M.brass,1.17,1.45,-.1,pivot).rotation.x=Math.PI/2;doorMeshes.push({pivot,leaf,room:i+1,z:frameZ,open:false,angle:0,target:0});
 if(i%2===0){makeTable(-3.45,z-4);makeLamp(-3.45,z-3.4)}else{makeCabinet(3.55,z-4)}
 if(i===4||i===8)makeWardrobe(3.65,z-9);
 if(i===2||i===6){box(1.8,.12,2.5,M.rug,-2.6,.02,z-9);box(.9,.7,.55,M.wood2,-3.7,.35,z-9);cyl(.2,.2,.5,M.cloth,-3.7,.95,z-9)}
 }
}
function makeTable(x,z){box(1.65,.16,1.08,M.wood2,x,.82,z);box(1.48,.08,.92,M.wood,x,.94,z);for(const dx of [-.67,.67])for(const dz of [-.42,.42]){box(.12,.78,.12,M.wood,x+dx,.39,z+dz);box(.16,.09,.16,M.brass,x+dx,.08,z+dz)}box(.95,.25,.045,M.wood,x,.62,z+.53);box(.08,.05,.06,M.brass,x,.62,z+.58);box(.34,.025,.25,M.rug,x,.99,z);cyl(.12,.12,.06,M.brass,x,.98,z);cyl(.08,.08,.28,M.cloth,x,1.14,z);const vase=cyl(.1,.16,.24,M.white,x+.35,1.1,z-.16);vase.scale.set(.9,1.2,.9)}
function makeLamp(x,z){cyl(.16,.16,.1,M.brass,x,.98,z);cyl(.045,.045,.48,M.brass,x,1.24,z);const shade=new THREE.Mesh(new THREE.ConeGeometry(.32,.42,16,1,true),M.white);shade.position.set(x,1.65,z);scene.add(shade);cyl(.07,.07,.08,M.brass,x,1.43,z);const bulb=new THREE.Mesh(new THREE.SphereGeometry(.075,10,8),new THREE.MeshBasicMaterial({color:0xffd29a}));bulb.position.set(x,1.48,z);scene.add(bulb);point(x,1.5,z,0xffc77d,.75,5)}
function makeCabinet(x,z){box(1.18,2.18,.72,M.wood,x,1.08,z);box(1.08,.08,.66,M.wood2,x,2.2,z);for(let y of [.45,1.05,1.65]){box(.94,.48,.06,M.wood2,x,y,z+.39);box(.78,.04,.025,M.wood,x,y-.17,z+.43);cyl(.035,.035,.045,M.brass,x,y,z+.45).rotation.x=Math.PI/2}box(1.24,.1,.78,M.brass,x,.08,z)}
function makeWardrobe(x,z){const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);box(1.5,2.72,.92,M.wood2,0,1.36,0,g);box(1.25,.08,.82,M.wood,-0,2.68,0,g);box(.12,2.5,.9,M.wood,-.68,1.3,0,g);box(.12,2.5,.9,M.wood,.68,1.3,0,g);const left=new THREE.Group();left.position.set(-.62,0,.49);g.add(left);box(.58,2.35,.1,M.wood2,.29,1.28,0,left);box(.42,1.1,.035,M.wood,.29,1.55,.07,left);box(.42,.12,.04,M.brass,.29,2.12,.08,left);cyl(.035,.035,.05,M.brass,.49,1.35,.1,left).rotation.x=Math.PI/2;const right=new THREE.Group();right.position.set(.62,0,.49);g.add(right);box(.58,2.35,.1,M.wood2,-.29,1.28,0,right);box(.42,1.1,.035,M.wood,-.29,1.55,.07,right);box(.42,.12,.04,M.brass,-.29,2.12,.08,right);cyl(.035,.035,.05,M.brass,-.49,1.35,.1,right).rotation.x=Math.PI/2;wardrobes.push({group:g,left,right,open:false,x,z})}
function decorateLobbyWithModels(){
 const generation=++lobbyAssetGeneration;
 const models=[
  ["Sofa_01",new THREE.Vector3(-2.65,0,.65),{rotation:0}],
  ["Sofa_01",new THREE.Vector3(2.65,0,.65),{rotation:Math.PI}],
  ["ArmChair_01",new THREE.Vector3(-1.75,0,-1.55),{rotation:.18}],
  ["ArmChair_01",new THREE.Vector3(1.75,0,-1.55),{rotation:-.18}],
  ["Chandelier_01",new THREE.Vector3(0,3.18,-.15),{rotation:0}],
  ["ClassicConsole_01",new THREE.Vector3(0,0,3.15),{rotation:Math.PI}],
  ["GothicCabinet_01",new THREE.Vector3(3.35,0,-2.6),{rotation:Math.PI}],
  ["WoodenTable_02",new THREE.Vector3(-3.25,0,1.9),{rotation:0}]
 ];
 let loaded=0,failed=0;
 const status=$("#asset-status");
 if(status)status.textContent="Baixando modelos 3D CC0…";
 Promise.all(models.map(async ([id,pos,options])=>{
  try{
   const model=await addLobbyModel(scene,id,pos,options);
   if(generation!==lobbyAssetGeneration||mode!=="lobby"){scene.remove(model);return}
   model.traverse(node=>{if(node.isMesh){node.userData.solid=true;solidMeshes.push(node)}});
   loaded++;
  }catch(error){failed++;console.warn("[DARKDOORS] Asset load failed:",id,error)}
 })).then(()=>{
  if(generation!==lobbyAssetGeneration)return;
  if(status)status.textContent=loaded+" modelos 3D carregados · Poly Haven CC0"+(failed?" · "+failed+" indisponíveis":"");
 });
}
function upgradeLobbyAvatar(root){
 if(!root)return;
 if(kenneyAvatarModel){for(const child of [...root.children])root.remove(child);const model=kenneyAvatarModel.clone(true);const bounds=new THREE.Box3().setFromObject(model);const size=bounds.getSize(new THREE.Vector3());const scale=2.25/Math.max(.01,size.y);model.scale.setScalar(scale);model.position.y=-bounds.min.y*scale;root.add(model);root.userData.kenneyModel=true;return}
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
  const pos=item.position||{};root.userData.networkTarget=new THREE.Vector3(Number(pos.x)||0,Number(pos.y)||-.05,Number(pos.z)||0);
 }
 for(const [id,root] of remoteLobbyAvatars){if(!seen.has(id)){scene.remove(root);remoteLobbyAvatars.delete(id)}}
 const me=players.find(item=>String(item.id||"")===window.DARKZ_LOCAL_PLAYER_ID);
 if(me?.position&&lobbyAvatar){const pos=me.position;player.pos.lerp(new THREE.Vector3(Number(pos.x)||0,Number(pos.y)||-.05,Number(pos.z)||0),.22);lobbyAvatar.position.copy(player.pos)}
}
window.addEventListener("darkz:room-state",event=>{const detail=event.detail||{};if(Array.isArray(detail.players))syncLobbyPlayers(detail.players)});
function makeLobby(){
 resetScene();makeElevator();
 scene.background=new THREE.Color(0x171a20);scene.fog=new THREE.FogExp2(0x171a20,.012);
 scene.add(new THREE.HemisphereLight(0xc9d9ee,0x45362b,1.25));
 const keyLight=new THREE.DirectionalLight(0xffe0b0,1.45);keyLight.position.set(-3,7,5);scene.add(keyLight);
 point(-2.8,3,1.2,0xffd39a,1.1,11);point(2.8,3,-1.5,0x9bb8e8,.65,10);
 box(5.8,.08,3.4,M.rug,0,-.005,1.05);
 for(const x of [-3.15,3.15]){
  const planter=new THREE.Group();planter.position.set(x,0,-1.25);scene.add(planter);
  cyl(.25,.32,.38,M.wood,0,.19,0,planter);
  for(let i=0;i<5;i++){const leaf=new THREE.Mesh(new THREE.ConeGeometry(.16,.85,7),mat(0x45634c));leaf.position.set(Math.cos(i*1.256)*.17,.45,Math.sin(i*1.256)*.17);leaf.rotation.z=(i-2)*.18;planter.add(leaf)}
 }
 box(2.25,1.35,.12,M.dark,-2.55,2.35,3.79);
 box(2.42,.07,.08,M.brass,-2.55,3.11,3.69);box(2.42,.07,.08,M.brass,-2.55,1.59,3.69);box(.07,1.52,.08,M.brass,-3.72,2.35,3.69);box(.07,1.52,.08,M.brass,-1.38,2.35,3.69);
 const sign=document.createElement("canvas");sign.width=512;sign.height=300;
 const ctx=sign.getContext("2d");ctx.fillStyle="#15191f";ctx.fillRect(0,0,512,300);ctx.strokeStyle="#c8a66a";ctx.lineWidth=7;ctx.strokeRect(13,13,486,274);
 ctx.fillStyle="#e9dfcc";ctx.textAlign="center";ctx.font="bold 46px Arial";ctx.fillText("DARKDOORS",256,88);
 ctx.fillStyle="#c8a66a";ctx.font="bold 23px Arial";ctx.fillText("HOTEL • LOBBY",256,137);
 ctx.fillStyle="#b9c0ca";ctx.font="20px Arial";ctx.fillText("Aguarde o elevador para iniciar",256,194);ctx.fillText("Protótipo 001 · 10 salas",256,232);
 const signMesh=new THREE.Mesh(new THREE.PlaneGeometry(2.08,1.18),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sign)}));signMesh.position.set(-2.55,2.35,3.715);scene.add(signMesh);
 box(.75,.18,.1,M.brass,0,3.35,-3.42);point(0,3.05,-3.35,0xffd18b,.5,5);
 player.pos.set(0,-.05,2.5);player.velocityY=0;player.grounded=true;player.horizontalSpeed=0;player.facingYaw=0;player.animationState="idle";yaw=0;pitch=.2;orbitDistance=6.2;orbitInput.reset({yaw:0,pitch:.2,distance:6.2});lobbyAvatar=makeLobbyAvatar();
 camera.position.set(0,3.2,8.4);camera.lookAt(0,1.25,2.5);
 $("#room-number").textContent="LOBBY";$("#objective").textContent="Explore o lobby. Aproxime-se do elevador e pressione E.";$("#camera-mode-label").textContent="TERCEIRA PESSOA";$("#chat-toggle").hidden=false;
 mode="lobby";document.body.classList.add("lobby-mode");$("#lobby-info")?.classList.remove("hidden");
 decorateLobbyWithModels();
 $("#chat-panel")?.classList.add("chat-open");appendChatMessage("SISTEMA","Bem-vindo ao lobby do DARKDOORS. Use / para conversar.","system");
}
function avatarBlock(parent,w,h,d,material,x,y,z){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function makeLobbyAvatar(at=player.pos){
 const root=new THREE.Group();root.userData.isLobbyAvatar=true;scene.add(root);
 const skin=mat(0xe0b58d),shirt=mat(0x3f638b),pants=mat(0x252c3a),shoe=mat(0x17191e),eye=new THREE.MeshStandardMaterial({color:0x1a1b1e,roughness:.42});
 const torso=avatarBlock(root,.78,.92,.42,shirt,0,1.28,0),neck=avatarBlock(root,.22,.16,.22,skin,0,1.81,0),head=avatarBlock(root,.62,.62,.62,skin,0,2.19,0);
 for(const side of [-1,1]){const eyeMesh=new THREE.Mesh(new THREE.SphereGeometry(.035,8,6),eye);eyeMesh.position.set(side*.13,2.22,-.319);root.add(eyeMesh);}
 const leftShoulder=new THREE.Group();leftShoulder.position.set(-.49,1.66,0);root.add(leftShoulder);avatarBlock(leftShoulder,.27,.57,.28,shirt,0,-.285,0);
 const leftElbow=new THREE.Group();leftElbow.position.set(0,-.53,0);leftShoulder.add(leftElbow);avatarBlock(leftElbow,.25,.44,.27,shirt,0,-.22,0);avatarBlock(leftElbow,.27,.14,.29,skin,0,-.48,0);
 const rightShoulder=new THREE.Group();rightShoulder.position.set(.49,1.66,0);root.add(rightShoulder);avatarBlock(rightShoulder,.27,.57,.28,shirt,0,-.285,0);
 const rightElbow=new THREE.Group();rightElbow.position.set(0,-.53,0);rightShoulder.add(rightElbow);avatarBlock(rightElbow,.25,.44,.27,shirt,0,-.22,0);avatarBlock(rightElbow,.27,.14,.29,skin,0,-.48,0);
 const leftHip=new THREE.Group();leftHip.position.set(-.21,.82,0);root.add(leftHip);avatarBlock(leftHip,.31,.54,.33,pants,0,-.27,0);
 const leftKnee=new THREE.Group();leftKnee.position.set(0,-.5,0);leftHip.add(leftKnee);avatarBlock(leftKnee,.29,.43,.31,pants,0,-.21,0);avatarBlock(leftKnee,.33,.16,.48,shoe,0,-.49,-.065);
 const rightHip=new THREE.Group();rightHip.position.set(.21,.82,0);root.add(rightHip);avatarBlock(rightHip,.31,.54,.33,pants,0,-.27,0);
 const rightKnee=new THREE.Group();rightKnee.position.set(0,-.5,0);rightHip.add(rightKnee);avatarBlock(rightKnee,.29,.43,.31,pants,0,-.21,0);avatarBlock(rightKnee,.33,.16,.48,shoe,0,-.49,-.065);
 root.position.set(at.x,Number.isFinite(at.y)?at.y:-.05,at.z);
 root.userData.rig={torso,neck,head,leftShoulder,rightShoulder,leftElbow,rightElbow,leftHip,rightHip,leftKnee,rightKnee,phase:0,idleTime:0};
 root.userData.networkAnimation={state:"idle",speed:0,verticalSpeed:0,grounded:true};return root;
}
function animateLobbyAvatar(root,state="idle",speed=0,verticalSpeed=0,grounded=true,dt=1/60){
 const rig=root?.userData?.rig;if(!rig)return;const moving=state==="walk"||state==="run";
 rig.phase+=dt*(moving?Math.max(5,speed*(state==="run"?2.55:2.15)):2.1);rig.idleTime+=dt;
 const swing=Math.sin(rig.phase),bounce=Math.abs(swing);
 const poses={idle:{arm:.035,leg:.015,knee:.02,elbow:.04,torso:0,head:.015},walk:{arm:.52,leg:.72,knee:.32,elbow:.18,torso:.025,head:0},run:{arm:.92,leg:1,knee:.62,elbow:.4,torso:.065,head:-.02},jump:{arm:-.78,leg:-.38,knee:.25,elbow:-.25,torso:-.08,head:.04},fall:{arm:-1.02,leg:.18,knee:.08,elbow:-.42,torso:.11,head:-.08}};
 const pose=poses[state]||poses.idle,armSwing=moving?swing*pose.arm:pose.arm,legSwing=moving?-swing*pose.leg:pose.leg;
 const damp=(object,axis,target)=>{object.rotation[axis]=THREE.MathUtils.damp(object.rotation[axis],target,12,dt)};
 damp(rig.leftShoulder,"x",armSwing);damp(rig.rightShoulder,"x",moving?-armSwing:pose.arm);
 damp(rig.leftHip,"x",legSwing);damp(rig.rightHip,"x",moving?-legSwing:pose.leg);
 damp(rig.leftKnee,"x",moving?Math.max(0,swing)*pose.knee:pose.knee);damp(rig.rightKnee,"x",moving?Math.max(0,-swing)*pose.knee:pose.knee);
 damp(rig.leftElbow,"x",pose.elbow+(moving?Math.max(0,-swing)*.16:0));damp(rig.rightElbow,"x",pose.elbow+(moving?Math.max(0,swing)*.16:0));
 damp(rig.torso,"x",pose.torso);damp(rig.head,"x",pose.head);
 rig.torso.position.y=1.28+(state==="idle"?Math.sin(rig.idleTime*2.2)*.018:bounce*.025*(grounded?1:0));
 rig.head.rotation.z=THREE.MathUtils.damp(rig.head.rotation.z,Math.sin(rig.idleTime*1.1)*.018,5,dt);
}
function makeTableLobby(){box(2,.15,1.2,M.wood2,-2,.8,1.2);for(let x of [-2.8,-1.2])for(let z of [.8,1.6])box(.1,.8,.1,M.wood,x,.4,z)}
function startHotel(){resetScene();document.body.classList.remove("lobby-mode");$("#lobby-info")?.classList.add("hidden");$("#chat-panel")?.classList.remove("chat-open");$("#chat-toggle").hidden=true;$("#camera-mode-label").textContent="PRIMEIRA PESSOA";makeHotel();startAmbient();player.pos.set(0,1.68,5.5);player.velocityY=0;camera.position.copy(player.pos);yaw=0;pitch=0;room=0;health=100;$("#health").textContent=health;$("#room-number").textContent="01";$("#objective").textContent="Encontre a porta 01.";mode="playing";showToast("O elevador se fechou. Encontre a primeira porta.");}
function showToast(s){const el=$("#toast");el.textContent=s;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600)}
function nearest(){near=null;let best=2.35;for(const d of doorMeshes){if(d.room<=room)continue;const dist=Math.hypot(player.pos.x,player.pos.z-d.z);if(dist<best){best=dist;near={type:"door",obj:d,dist}}}for(const w of wardrobes){const dist=Math.hypot(player.pos.x-w.x,player.pos.z-w.z);if(dist<1.7){near={type:"wardrobe",obj:w,dist};best=dist}}if(mode==="lobby"&&Math.hypot(player.pos.x,player.pos.z+3.55)<2.4)near={type:"elevator",dist:0};const p=$("#prompt");if(near){p.classList.add("show");p.innerHTML=near.type==="door"?"<b>E</b> ABRIR PORTA "+String(near.obj.room).padStart(2,"0"):near.type==="wardrobe"?"<b>E</b> "+(hideSpot?"SAIR DO ESCONDERIJO":"ESCONDER-SE"):"<b>E</b> ENTRAR NO HOTEL"}else p.classList.remove("show")}
function interact(){if(!near)return;if(near.type==="elevator"){startHotel();return}if(near.type==="wardrobe"){const w=near.obj;if(!hideSpot){hideSpot=true;w.open=true;w.left.userData.target=-1.12;w.right.userData.target=1.12;hideTimer=0;player.pos.set(w.x,1.68,w.z+.15);camera.position.set(w.x,1.55,w.z+.05);playSfx("creak");showToast("Você entrou no armário. Não faça barulho.");}else{hideSpot=false;w.open=false;w.left.userData.target=0;w.right.userData.target=0;player.pos.set(w.x,1.68,w.z+1.4);playSfx("creak");showToast("Você saiu do esconderijo.");}return}const d=near.obj;if(!d.open){d.open=true;d.target=-Math.PI*.49;room=d.room;$("#room-number").textContent=String(room).padStart(2,"0");$("#objective").textContent=room===10?"A última porta está próxima.":"Encontre a porta "+String(room+1).padStart(2,"0")+".";showToast("PORTA "+String(room).padStart(2,"0"));playSfx("door");if(room===5)triggerEntity();if(room===10){setTimeout(()=>{$("#win-screen").classList.remove("hidden");mode="win";document.exitPointerLock?.()},1800)}}}
function triggerEntity(){if(entity||mode!=="playing")return;chasePhase="warning";chaseStart=0;showToast("AS LUZES ESTÃO PISCANDO... ESCONDA-SE!");playSfx("warning");flash=4;setTimeout(()=>{if(mode!=="playing")return;const g=new THREE.Group();const black= new THREE.MeshStandardMaterial({color:0x050608,roughness:.25,metalness:.1,emissive:0x130708});const bone=new THREE.MeshBasicMaterial({color:0xe6d5b9});const torso=new THREE.Mesh(new THREE.SphereGeometry(.72,18,14),black);torso.scale.set(.8,1.35,.62);torso.position.y=1.65;g.add(torso);const head=new THREE.Mesh(new THREE.SphereGeometry(.62,18,14),black);head.scale.set(1.05,.85,.8);head.position.set(0,2.65,.12);g.add(head);for(let i=0;i<7;i++){const a=(i/6-.5)*1.65;const eye=new THREE.Mesh(new THREE.SphereGeometry(.095+(i%3)*.018,10,8),bone);eye.position.set(Math.sin(a)*.48,2.72+Math.cos(a)*.17,.62);g.add(eye)}for(let side of [-1,1]){const arm=new THREE.Group();arm.position.set(side*.56,2.05,0);g.add(arm);const upper=new THREE.Mesh(new THREE.CapsuleGeometry(.14,.72,4,8),black);upper.position.y=-.38;upper.rotation.z=side*-.18;arm.add(upper);const lower=new THREE.Mesh(new THREE.CapsuleGeometry(.1,.65,4,8),black);lower.position.set(side*.12,-.98,.12);lower.rotation.z=side*.35;arm.add(lower);g.userData[side<0?"armL":"armR"]=arm;const leg=new THREE.Group();leg.position.set(side*.28,.95,0);g.add(leg);const thigh=new THREE.Mesh(new THREE.CapsuleGeometry(.17,.72,4,8),black);thigh.position.y=-.36;leg.add(thigh);const shin=new THREE.Mesh(new THREE.CapsuleGeometry(.12,.65,4,8),black);shin.position.set(0,-.94,.05);leg.add(shin);g.userData[side<0?"legL":"legR"]=leg}const spikes=new THREE.Group();for(let i=0;i<5;i++){const spike=new THREE.Mesh(new THREE.ConeGeometry(.12,.65,7),black);spike.position.set((i-2)*.22,3.18,0);spike.rotation.z=(i-2)*-.18;spikes.add(spike)}g.add(spikes);g.position.set(0,0,player.pos.z-52);scene.add(g);entity={mesh:g,z:g.position.z,passed:false};entityTimer=0;chasePhase="approach";playSfx("rush");showToast("CORRA! A ENTIDADE ESTÁ VINDO!");},1450)}
function die(reason){health=0;$("#health").textContent="0";$("#death-reason").textContent=reason;$("#death-screen").classList.remove("hidden");mode="dead";playSfx("impact");stopAmbient();document.exitPointerLock?.()}
function restart(){hideSpot=false;chasePhase="idle";stopAmbient();startAmbient();$("#start-screen").classList.add("hidden");makeLobby();toggleMenu(false);$("#death-screen").classList.add("hidden");$("#win-screen").classList.add("hidden");$("#start-screen").classList.add("hidden");}
function lock(){if(mode==="playing")canvas.requestPointerLock?.()}
$("#start").addEventListener("click",()=>{$("#start-screen").classList.add("hidden");initAudio();startAmbient();makeLobby();canvas.focus({preventScroll:true});});
$("#retry").addEventListener("click",()=>{restart();lock()});$("#again").addEventListener("click",()=>{restart();lock()});
canvas.addEventListener("click",()=>{if(mode==="playing")lock()});
canvas.setAttribute("tabindex","0");
canvas.addEventListener("pointerdown",()=>{if(mode==="lobby")canvas.focus({preventScroll:true})});
// Lobby orbit is handled by LobbyOrbitInput: right-button drag only, without pointer lock.
document.addEventListener("pointerlockchange",()=>{locked=document.pointerLockElement===canvas});
document.addEventListener("mousemove",e=>{if(!locked)return;yaw-=e.movementX*.0022*cameraSensitivity;pitch=Math.max(-1.35,Math.min(1.35,pitch-e.movementY*.0022*cameraSensitivity))});
document.addEventListener("keydown",e=>{
 if(e.key==="Escape"){if($("#chat-panel")?.classList.contains("chat-open")){toggleChat(false);return}if($("#menu-panel")?.classList.contains("menu-open")){toggleMenu(false);return}if(locked)document.exitPointerLock?.()}
 if(isGameUiTarget(e.target))return;
 if(e.key==="/"&&!e.repeat){e.preventDefault();toggleChat(true);return}
 keys[e.code]=true;
 if(e.code==="Space"&&mode==="lobby"&&!e.repeat){e.preventDefault();jumpQueued=true;}
 if(e.code==="KeyE"&&!e.repeat)interact();
});
document.addEventListener("keyup",e=>{keys[e.code]=false;});
window.addEventListener("blur",()=>{keys={};jumpQueued=false;});
$("#mobile-interact").addEventListener("click",interact);
document.querySelectorAll("[data-move]").forEach(b=>{const k=b.dataset.move,map={forward:"KeyW",back:"KeyS",left:"KeyA",right:"KeyD"};b.addEventListener("pointerdown",e=>{e.preventDefault();keys[map[k]]=true});["pointerup","pointercancel","pointerleave"].forEach(t=>b.addEventListener(t,()=>keys[map[k]]=false))});
function lobbyGroundAt(x,z,y){
 groundRaycaster.set(new THREE.Vector3(x,y+.18,z),new THREE.Vector3(0,-1,0));groundRaycaster.far=20;
 const hit=groundRaycaster.intersectObjects(groundMeshes,false)[0];return hit?{height:hit.point.y,hit}:{height:-.05,hit:null};
}
function lobbyAxisBlocked(position,dx,dz){
 const distance=Math.hypot(dx,dz);if(distance<.0001)return false;
 movementRaycaster.set(new THREE.Vector3(position.x,position.y+.78,position.z),new THREE.Vector3(dx/distance,0,dz/distance));movementRaycaster.far=distance+.42;
 return movementRaycaster.intersectObjects(solidMeshes,false).some(item=>item.distance>.12&&item.distance<distance+.42);
}
function lobbyCameraPosition(dt){
 const focus=new THREE.Vector3(player.pos.x,player.pos.y+1.3,player.pos.z),desired=orbitCameraPosition(player.pos,yaw,pitch,orbitDistance,1.3);
 cameraDesired.set(desired.x,desired.y,desired.z);const direction=cameraDesired.clone().sub(focus),distance=direction.length();
 if(distance>.001){direction.normalize();cameraRaycaster.set(focus,direction);cameraRaycaster.far=distance;const hit=cameraRaycaster.intersectObjects(solidMeshes,false).find(item=>item.distance>.18&&!groundMeshes.includes(item.object));if(hit){const safeDistance=Math.max(LOBBY_CAMERA.minDistance,Math.min(distance,hit.distance-.32));cameraDesired.copy(focus).addScaledVector(direction,safeDistance);}}
 camera.position.lerp(cameraDesired,1-Math.exp(-13*dt));cameraTarget.lerp(focus,1-Math.exp(-16*dt));camera.lookAt(cameraTarget);
}
function updateLobby(dt){
 const paused=!!document.querySelector(".dz-pause-backdrop.is-open")||$("#menu-panel")?.classList.contains("menu-open");
 const move=paused?{x:0,z:0,length:0}:cameraRelativeMovement(keys,yaw),running=!paused&&(keys.ShiftLeft||keys.ShiftRight),speed=running?7.1:4.65;
 const dx=move.x*speed*dt,dz=move.z*speed*dt,next=player.pos.clone();
 if(Math.abs(dx)>.00001&&!lobbyAxisBlocked(next,dx,0))next.x+=dx;
 if(Math.abs(dz)>.00001&&!lobbyAxisBlocked(next,0,dz))next.z+=dz;
 player.pos.x=THREE.MathUtils.clamp(next.x,-4,4);player.pos.z=THREE.MathUtils.clamp(next.z,-3.45,3.45);
 const ground=lobbyGroundAt(player.pos.x,player.pos.z,player.pos.y),touchingGround=!!ground.hit&&player.pos.y<=ground.height+.055&&player.velocityY<=0;
 const physics=advanceVerticalPhysics({y:player.pos.y,velocityY:player.velocityY,grounded:touchingGround},dt,ground.height,jumpQueued);
 player.pos.y=physics.y;player.velocityY=physics.velocityY;player.grounded=physics.grounded;jumpQueued=false;
 player.horizontalSpeed=move.length*speed;player.running=running&&player.horizontalSpeed>.1;player.animationState=resolveAnimationState(player.horizontalSpeed,player.velocityY,player.grounded,player.running);
 if(move.length>.01)player.facingYaw=dampAngle(player.facingYaw,Math.atan2(-move.x,-move.z),13,dt);
 if(lobbyAvatar){lobbyAvatar.position.copy(player.pos);lobbyAvatar.rotation.y=player.facingYaw;animateLobbyAvatar(lobbyAvatar,player.animationState,player.horizontalSpeed,player.velocityY,player.grounded,dt);}
 for(const remote of remoteLobbyAvatars.values()){
  const target=remote.userData.networkTarget;if(target)remote.position.lerp(target,1-Math.exp(-11*dt));
  if(Number.isFinite(remote.userData.networkYaw))remote.rotation.y=dampAngle(remote.rotation.y,remote.userData.networkYaw,12,dt);
  const animation=remote.userData.networkAnimation||{state:"idle",speed:0,verticalSpeed:0,grounded:true};
  animateLobbyAvatar(remote,animation.state,animation.speed,animation.verticalSpeed,animation.grounded,dt);
 }
 lobbyCameraPosition(dt);nearest();
 networkSendElapsed+=dt;animationSendElapsed+=dt;const net=window.DARKZ_ROOM_CLIENT;
 if(net&&networkSendElapsed>=1/12){networkSendElapsed=0;net.send({type:"input",axisX:move.x,axisZ:move.z,jump:physics.jumped});}
 if(net&&animationSendElapsed>=1/12){animationSendElapsed=0;net.send({type:"script",channel:"avatar.animation",payload:{yaw:player.facingYaw,state:player.animationState,speed:player.horizontalSpeed,verticalSpeed:player.velocityY,grounded:player.grounded}});}
}
function update(dt){
 if(mode!=="playing"&&mode!=="lobby")return;
 if(mode==="lobby"){updateLobby(dt);return;}
 const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));let move=new THREE.Vector3();
 if(keys.KeyW||keys.ArrowUp)move.add(forward);if(keys.KeyS||keys.ArrowDown)move.sub(forward);if(keys.KeyD||keys.ArrowRight)move.add(right);if(keys.KeyA||keys.ArrowLeft)move.sub(right);
 if(move.lengthSq())move.normalize();player.running=!!(keys.ShiftLeft||keys.ShiftRight);const speed=player.running?6.2:4.2;
 if(document.querySelector(".dz-pause-backdrop.is-open")||$("#menu-panel")?.classList.contains("menu-open"))move.set(0,0,0);
 player.pos.addScaledVector(move,speed*dt);if(!hideSpot)player.pos.x=THREE.MathUtils.clamp(player.pos.x,-4.15,4.15);player.pos.z=THREE.MathUtils.clamp(player.pos.z,-139,6.3);
 if(!hideSpot)camera.position.copy(player.pos);camera.rotation.order="YXZ";camera.rotation.y=yaw;camera.rotation.x=pitch;camera.position.y=1.68+Math.sin(performance.now()*.008)*(move.lengthSq()?.025:0);
 nearest();
 for(const d of doorMeshes){if(Math.abs(d.angle-d.target)>.002){d.angle=THREE.MathUtils.damp(d.angle,d.target,5.5,dt);d.pivot.rotation.y=d.angle}}
for(const w of wardrobes){const lt=w.left.userData.target||0,rt=w.right.userData.target||0;w.left.rotation.y=THREE.MathUtils.damp(w.left.rotation.y,lt,7,dt);w.right.rotation.y=THREE.MathUtils.damp(w.right.rotation.y,rt,7,dt)}
if(entity){entityTimer+=dt;const speedNow=chasePhase==="approach"?Math.min(26,14+entityTimer*1.9):26;entity.z+=dt*speedNow;entity.mesh.position.z=entity.z;entity.mesh.position.x=THREE.MathUtils.damp(entity.mesh.position.x,player.pos.x*.48+Math.sin(entityTimer*9)*.3,2.2,dt);const run=Math.sin(entityTimer*17);entity.mesh.userData.armL.rotation.x=run*.9;entity.mesh.userData.armR.rotation.x=-run*.9;entity.mesh.userData.legL.rotation.x=-run*.85;entity.mesh.userData.legR.rotation.x=run*.85;entity.mesh.rotation.z=Math.sin(entityTimer*8)*.07;entity.mesh.scale.setScalar(1+Math.sin(entityTimer*15)*.045);if(entity.z>player.pos.z-1.4){if(!hideSpot)die("A criatura alcançou você. Entre em um armário antes que ela passe.");else{scene.remove(entity.mesh);entity=null;hideSpot=false;const w=wardrobes.find(v=>v.open);if(w){w.open=false;w.left.userData.target=0;w.right.userData.target=0}camera.position.copy(player.pos);playSfx("creak");chasePhase="passed";showToast("Ela passou... espere o silêncio antes de sair.");playSfx("pass");setTimeout(()=>{if(mode==="playing"){chasePhase="idle";showToast("O corredor está livre.");}},2800)}}}
 if(flash>0){flash-=dt;lights.forEach(l=>l.intensity=Math.random()>.58?0:.72)}else lights.forEach(l=>l.intensity=1.2);
if(move.lengthSq()&&mode==="playing"&&!hideSpot&&audioCtx&&audioCtx.currentTime-lastStep>.34/(player.running?1.45:1)){playSfx("step");lastStep=audioCtx.currentTime}
if(entity&&audioCtx){const t=audioCtx.currentTime;const nearDist=Math.abs(player.pos.z-entity.z);if(t-heartbeat>.7&&nearDist<28){playSfx("heartbeat");heartbeat=t}}
}

// Audio synthesized locally with Web Audio; no external sound files.
function initAudio(){if(audioCtx)return;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audioCtx=new AC();masterGain=audioCtx.createGain();masterGain.gain.value=.42*masterVolume;masterGain.connect(audioCtx.destination)}
function tone(freq,duration,type="sine",gain=.08,slide=0){if(!audioCtx)return;const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type=type;o.frequency.setValueAtTime(freq,audioCtx.currentTime);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,freq+slide),audioCtx.currentTime+duration);g.gain.setValueAtTime(.0001,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(gain,audioCtx.currentTime+.025);g.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+duration);o.connect(g);g.connect(masterGain);o.start();o.stop(audioCtx.currentTime+duration+.03)}
function noise(duration,gain=.08,filter=900){if(!audioCtx)return;const n=Math.floor(audioCtx.sampleRate*duration),buf=audioCtx.createBuffer(1,n,audioCtx.sampleRate),data=buf.getChannelData(0);for(let i=0;i<n;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/n,1.6);const src=audioCtx.createBufferSource(),f=audioCtx.createBiquadFilter(),g=audioCtx.createGain();src.buffer=buf;f.type="lowpass";f.frequency.value=filter;g.gain.value=gain;src.connect(f);f.connect(g);g.connect(masterGain);src.start()}
function playSfx(kind){if(!audioCtx)return;if(audioCtx.state==="suspended")audioCtx.resume();if(kind==="door"){tone(170,.28,"triangle",.09,-100);noise(.42,.1,520)}if(kind==="warning"){for(let i=0;i<4;i++)setTimeout(()=>{tone(72,.34,"sawtooth",.11,-20);noise(.28,.06,260)},i*370)}if(kind==="rush"){noise(2.8,.2,520);tone(48,2.8,"sawtooth",.12,100)}if(kind==="step"){noise(.11,.045,180)}if(kind==="heartbeat"){tone(58,.13,"sine",.16,-15);setTimeout(()=>tone(48,.16,"sine",.13,-12),145)}if(kind==="impact"){noise(.8,.22,240);tone(42,.75,"sawtooth",.18,-22)}if(kind==="pass"){noise(1.8,.12,700);tone(95,1.3,"triangle",.08,-60)}if(kind==="creak"){tone(220,.5,"sawtooth",.025,-160);noise(.35,.025,600)}}
function startAmbient(){if(!audioCtx||ambientNodes.length)return;const osc=audioCtx.createOscillator(),filter=audioCtx.createBiquadFilter(),gain=audioCtx.createGain();osc.type="sawtooth";osc.frequency.value=43;filter.type="lowpass";filter.frequency.value=115;gain.gain.value=.025;osc.connect(filter);filter.connect(gain);gain.connect(masterGain);osc.start();ambientNodes.push(osc,gain);const wob=audioCtx.createOscillator(),wg=audioCtx.createGain();wob.frequency.value=.13;wg.gain.value=8;wob.connect(wg);wg.connect(osc.frequency);wob.start();ambientNodes.push(wob,wg);if(!window.__darkzAmbientCreak){window.__darkzAmbientCreak=setInterval(()=>{if(mode==="playing"&&Math.random()<.45)playSfx("creak")},6500)}}
function stopAmbient(){if(!audioCtx)return;for(const n of ambientNodes){try{n.stop?.();n.disconnect?.()}catch{}}ambientNodes=[];if(window.__darkzAmbientCreak){clearInterval(window.__darkzAmbientCreak);window.__darkzAmbientCreak=null}}

function appendChatMessage(name,message,kind="player"){
 const list=$("#chat-messages");if(!list)return;const row=document.createElement("div");row.className="chat-message "+kind;
 const who=document.createElement("b");who.textContent=name;const body=document.createElement("span");body.textContent=message;row.append(who,body);list.append(row);list.scrollTop=list.scrollHeight;while(list.children.length>40)list.firstElementChild.remove();
}
function toggleChat(force){const panel=$("#chat-panel");if(!panel)return;const open=typeof force==="boolean"?force:!panel.classList.contains("chat-open");panel.classList.toggle("chat-open",open);$("#chat-toggle")?.setAttribute("aria-pressed",String(open));if(open)$("#chat-input")?.focus();else{$("#chat-input")?.blur();if(mode==="lobby")canvas.focus({preventScroll:true})}}
function toggleMenu(force){const panel=$("#menu-panel");if(!panel)return;const open=typeof force==="boolean"?force:!panel.classList.contains("menu-open");panel.classList.toggle("menu-open",open);$("#menu-toggle")?.setAttribute("aria-expanded",String(open));if(!open&&mode==="lobby")canvas.focus({preventScroll:true})}
$("#menu-toggle")?.addEventListener("click",()=>toggleMenu());$("#chat-toggle")?.addEventListener("click",()=>toggleChat());
$("#menu-resume")?.addEventListener("click",()=>toggleMenu(false));$("#menu-restart")?.addEventListener("click",()=>{toggleMenu(false);restart()});
$("#chat-form")?.addEventListener("submit",e=>{e.preventDefault();const input=$("#chat-input"),message=input.value.trim();if(!message)return;appendChatMessage("Você",message);input.value=""});
let animationFrame=0,lastFrameTime=0,accumulator=0;const FIXED_STEP=1/60;
function render(now=performance.now()){
 animationFrame=requestAnimationFrame(render);
 const elapsed=lastFrameTime?Math.min((now-lastFrameTime)/1000,.1):FIXED_STEP;lastFrameTime=now;accumulator=Math.min(accumulator+elapsed,.1);
 while(accumulator>=FIXED_STEP){update(FIXED_STEP);accumulator-=FIXED_STEP;}
 renderer.render(scene,camera);
}
window.addEventListener("resize",()=>{const width=Math.max(1,window.innerWidth),height=Math.max(1,window.innerHeight);camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.setSize(width,height,false);});
makeLobby();$("#start-screen").classList.remove("hidden");render();


document.addEventListener("darkz:setting", event => {
 const detail=event.detail||{};
 if(Number.isFinite(detail.sensitivity)){cameraSensitivity=THREE.MathUtils.clamp(detail.sensitivity,.1,2);orbitInput.setSensitivity(cameraSensitivity);}
 if(Number.isFinite(detail.volume)){masterVolume=THREE.MathUtils.clamp(detail.volume,0,1);if(masterGain&&audioCtx)masterGain.gain.setTargetAtTime(.42*masterVolume,audioCtx.currentTime,.04)}
 if(typeof detail.quality==="string"){qualitySetting=detail.quality;const ratios={baixa:1,media:1.25,alta:1.5,automatica:Math.min(devicePixelRatio||1,1.5)};renderer.setPixelRatio(ratios[qualitySetting]||1.25);renderer.shadowMap.enabled=qualitySetting==="alta"}
});
