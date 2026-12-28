import { bindExperienceCards, classifyGlobalSearch, formatLastSeen, getRecentExperiences, isSocialTabAvailable } from "./portal-community.mjs";

(function () {
"use strict";
const cfg=window.DARKZ_CONFIG||{};
const API=String(cfg.API_BASE_URL||"").replace(/\/$/,"");
const ONLINE=/^https:\/\//i.test(API);
const PROFILE_KEY=cfg.DEMO_PROFILE_STORAGE_KEY||"darkzblox.demo.profile.v1";
const SESSION_KEY=cfg.DEMO_SESSION_STORAGE_KEY||"darkzblox.demo.session.v1";
const TOKEN_KEY=cfg.API_TOKEN_STORAGE_KEY||"darkzblox.api.access.v1";
function readSessionToken(){return localStorage.getItem(TOKEN_KEY)||sessionStorage.getItem(TOKEN_KEY)||"";}
const USER_GAMES_KEY="darkzblox.user.games.v1";
const FAV_KEY="darkzblox.favorites.v1";
const MAX_AVATAR=Number(cfg.MAX_LOCAL_AVATAR_BYTES||716800);
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const state={profile:null,mode:"login",avatarFile:null,avatarPreview:"",avatarPreset:"",avatarColor:"#d8d1ff",selectedGame:null,filter:"all",studioStep:0,studioIdea:null,catalogItems:null,remoteFavorites:null,remoteProjects:null,friends:null,friendsBusy:false,friendsError:"",friendsTab:"friends",followApiError:"",peopleSearch:[],peopleSearchError:"",peopleSearchTimer:0,groups:[],selectedGroup:null,groupMessages:[],groupMembers:[],groupBusy:false,dmUsername:"",dmMessages:[],avatarChanged:false,toastTimer:0,globalSearch:""};
const GAMES=[
{id:"darkdoors",title:"DARKDOORS",creator:"@DarkzStudio",status:"Prototype 001 · Web Test",category:"Horror / Survival",filters:["Terror"],description:"Open numbered doors in a dark hotel, survive the entities, and hide before the lights begin to flicker.",tags:["Horror","Survival","Exploration"],art:"art-doors",cover:"./assets/covers/darkdoors.webp",mark:"DARKDOORS",sub:"DARK HOTEL"},
{id:"zsaken",title:"ZSAKEN",creator:"@ShadowCore",status:"Em desenvolvimento",category:"Sobrevivência / Assimetria",filters:[],description:"Sobreviva a caçadores implacáveis em mapas sombrios usando habilidades, furtividade e trabalho em equipe.",tags:["Sobrevivência","Assimetria","Equipe"],cover:"./assets/covers/zsaken.svg",art:"art-zsaken",mark:"ZSAKEN",sub:"CAÇADA SOMBRIA"},
{id:"darkz-fruits",title:"DARKBLOX FRUITS",creator:"@OceanForge",status:"Em breve",category:"Aventura / RPG",filters:["Aventura"],description:"Navegue por ilhas, enfrente chefes e domine poderes misteriosos para subir de nível.",tags:["Aventura","RPG","Ilhas"],cover:"./assets/covers/darkblox-fruits.svg",art:"art-fruits",mark:"DARKBLOX",sub:"FRUITS"},
{id:"darkbrookhaven",title:"DARKBROOKHAVEN",creator:"@CityCraftAI",status:"Futuro lançamento",category:"Roleplay / Vida",filters:["Roleplay"],description:"Explore a cidade, escolha casas e veículos e crie histórias com outros jogadores.",tags:["Roleplay","Cidade","Vida"],cover:"./assets/covers/darkbrookhaven.svg",art:"art-brook",mark:"DARKBROOK",sub:"CITY LIFE"},
{id:"shadow-murder",title:"SHADOW MURDER",creator:"@NightBlade",status:"Em breve",category:"Mistério / Ação",filters:["Mistério"],description:"Descubra quem é o assassino antes que seja tarde ou proteja os inocentes em rodadas rápidas.",tags:["Mistério","Ação","Rodadas"],cover:"./assets/covers/shadow-murder.svg",art:"art-murder",mark:"SHADOW",sub:"MURDER"},
{id:"dark-tower",title:"DARK TOWER",creator:"@ObbyLab",status:"Futuro lançamento",category:"Obby / Parkour",filters:["Obby"],description:"Escale torres cheias de obstáculos e armadilhas sem checkpoints antes que o tempo acabe.",tags:["Obby","Parkour","Desafio"],cover:"./assets/covers/dark-tower.svg",art:"art-tower",mark:"DARK TOWER",sub:"NO CHECKPOINTS"}
];
function parse(v){try{return v?JSON.parse(v):null;}catch(_){return null;}}
function demoProfile(){return parse(localStorage.getItem(PROFILE_KEY));}
function saveDemo(p){localStorage.setItem(PROFILE_KEY,JSON.stringify(p));localStorage.setItem(SESSION_KEY,"1");sessionStorage.setItem(SESSION_KEY,"1");}
function userGames(){return parse(localStorage.getItem(USER_GAMES_KEY))||[];}
function saveUserGames(a){localStorage.setItem(USER_GAMES_KEY,JSON.stringify(a));}
function favorites(){return Array.isArray(state.remoteFavorites)?state.remoteFavorites:(parse(localStorage.getItem(FAV_KEY))||[]);}
function saveFavorites(a){localStorage.setItem(FAV_KEY,JSON.stringify(a));}
function escapeHTML(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function initials(p){return ((p&&(p.displayName||p.username))||"DZ").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()||"DZ";}
function avatar(el,p,cls){
 if(!el)return;
 el.className="avatar "+(cls||"")+(p?.avatarPreset?" preset-"+p.avatarPreset:"");
 el.style.backgroundColor=p?.avatarColor||"#d8d1ff";el.replaceChildren();
 if(p?.avatarPreset){const span=document.createElement("span");span.textContent=({shadow:"S",ember:"E",frost:"F",void:"D"})[p.avatarPreset]||initials(p);el.append(span);return;}
 if(p?.avatarUrl){const img=document.createElement("img");img.src=p.avatarUrl;img.alt="Foto de perfil";img.loading="lazy";img.onerror=()=>{el.replaceChildren();const span=document.createElement("span");span.textContent=initials(p);el.append(span);};el.append(img);}
 else{const span=document.createElement("span");span.textContent=initials(p);el.append(span);}
}
function notify(msg,error){const el=$("#toast");if(!el)return;el.textContent=msg;el.className="toast show"+(error?" toast-error":"");clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>el.classList.remove("show"),3600);}
function showDialog(el){if(el?.showModal)el.showModal();else el?.setAttribute("open","");}
function closeDialog(id){const el=document.getElementById(id);if(el?.close)el.close();else el?.removeAttribute("open");}
function api(path,options={}){if(!ONLINE)return Promise.reject(new Error("A API DARKZ não está configurada."));const headers=new Headers(options.headers||{});if(!(options.body instanceof FormData))headers.set("Content-Type","application/json");const token=readSessionToken();if(token)headers.set("Authorization","Bearer "+token);return fetch(API+path,{...options,headers}).then(async r=>{const data=r.status===204?{}:await r.json().catch(()=>({}));if(!r.ok){const error=new Error(data.message||data.error||"API error ("+r.status+")");error.status=r.status;throw error;}return data;});}
async function passwordHash(password,saltHex){if(!window.crypto?.subtle)throw new Error("Este navegador não oferece hash seguro para a senha local. Use um navegador atualizado em HTTPS.");const toHex=a=>Array.from(a).map(x=>x.toString(16).padStart(2,"0")).join("");const fromHex=s=>new Uint8Array((s.match(/.{2}/g)||[]).map(x=>parseInt(x,16)));const salt=saltHex?fromHex(saltHex):crypto.getRandomValues(new Uint8Array(16));const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:120000,hash:"SHA-256"},key,256);return toHex(salt)+"$"+toHex(new Uint8Array(bits));}

function mapCatalogItem(x){
 const map={"darkdoors":"art-doors","zsaken":"art-zsaken","darkblox-fruits":"art-fruits","darkbrookhaven":"art-brook","shadow-murder":"art-murder","dark-tower":"art-tower"};
 const slug=String(x.slug||"");
 const covers={"darkdoors":"./assets/covers/darkdoors.webp","zsaken":"./assets/covers/zsaken.svg","darkblox-fruits":"./assets/covers/darkblox-fruits.svg","darkz-fruits":"./assets/covers/darkblox-fruits.svg","darkbrookhaven":"./assets/covers/darkbrookhaven.svg","shadow-murder":"./assets/covers/shadow-murder.svg","dark-tower":"./assets/covers/dark-tower.svg"};
 return {...x,id:slug,slug,art:map[slug]||"art-custom",cover:covers[slug]||x.cover||"",mark:x.title,sub:"DARKZ ORIGINAL"};
}
function normalizeUser(u){
 const p=u||{};
 return {...p,displayName:p.display_name||p.displayName||p.username||"",username:p.username||"",bio:p.bio||"",
 avatarUrl:p.avatar||p.avatarUrl||"",avatarPreset:p.avatar_preset||p.avatarPreset||"",avatarColor:p.avatarColor||"#393B3D",demo:false};
}
async function loadCatalogFromServer(){
 if(!ONLINE)return;
 try{const result=await api("/api/catalog");state.catalogItems=(result.items||[]).map(mapCatalogItem);renderCatalog();}
 catch(err){state.catalogItems=null;renderCatalog();notify("API do catálogo indisponível; usando cópia local.",true);}
}
async function loadServerCollections(){
 if(!ONLINE||!state.profile)return;
 try{
  const [fav,projects]=await Promise.all([api("/api/profile/favorites"),api("/api/studio/projects")]);
  state.remoteFavorites=(fav.items||[]).map(x=>x.slug);state.remoteProjects=projects.items||[];
  renderProfileCollections();renderCatalog();
 }catch(err){notify("Falha ao sincronizar perfil: "+err.message,true);}
}

function lastSeenLabel(value){return formatLastSeen(value);}
function friendAvatarMarkup(person){
 const raw=String(person.avatar||"");
 const safe=/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(raw)?raw:"";
 return safe
  ?'<span class="friend-avatar"><img src="'+escapeHTML(safe)+'" alt="" loading="lazy"></span>'
  :'<span class="friend-avatar"><span>'+escapeHTML(initials({username:person.username,displayName:person.display_name}))+'</span></span>';
}
function friendCardMarkup(person,action,label,meta){
 const username=String(person.username||"");
 const messageButton=action==="remove"&&ONLINE&&state.profile
  ?'<button class="button button-quiet" type="button" data-direct-message="'+escapeHTML(username)+'">Mensagem</button>'
  :"";
 return '<article class="friend-card">'+friendAvatarMarkup(person)+'<div class="friend-copy"><strong>'+escapeHTML(person.display_name||username)+'</strong><span>@'+escapeHTML(username)+'</span><small>'+escapeHTML(meta||"")+'</small></div><div class="friend-card-actions"><button class="button button-outline friend-action" type="button" data-friend-action="'+action+'" data-friend-username="'+escapeHTML(username)+'">'+label+'</button>'+messageButton+'</div></article>';
}
function switchFriendsTab(tab){
 const target=isSocialTabAvailable(tab)?tab:"friends";
 state.friendsTab=target;
 $$("[data-friends-tab]").forEach(button=>{const active=button.dataset.friendsTab===target;button.classList.toggle("active",active);button.setAttribute("aria-selected",String(active));});
 ["friends","following","followers","requests"].forEach(name=>{const panel=$("#friends-panel-"+name);if(panel)panel.hidden=name!==target;});
}
function renderFriends(){
 const guest=$("#friends-guest"),content=$("#friends-content");
 if(!guest||!content)return;
 const signed=!!state.profile;
 guest.hidden=signed;content.hidden=!signed;
 if(!signed){renderHomeFriends();return;}
 const requestForm=$("#friend-request-form");
 if(requestForm)requestForm.querySelectorAll("input,button").forEach(el=>el.disabled=!ONLINE);
 const note=$("#friends-note");
 if(note)note.textContent=!ONLINE
  ?"Amigos na nuvem exigem uma conta DARK LOGIN conectada. O modo local não simula presença."
  :"A lista de amigos e as solicitações vêm do DARK LOGIN. O status de presença em tempo real ainda não está disponível.";
 const data=state.friends||{friends:[],incoming_requests:[],outgoing_requests:[]};
 const friends=data.friends||[],incoming=data.incoming_requests||[],outgoing=data.outgoing_requests||[];
 const badge=$("#friends-request-badge");
 if(badge){badge.textContent=incoming.length>99?"99+":String(incoming.length);badge.hidden=incoming.length===0;}
 $("#friends-list").innerHTML=state.friendsBusy
  ?'<p class="friends-empty">Carregando seus amigos…</p>'
  :(friends.length?friends.map(person=>friendCardMarkup(person,"remove","Remover",lastSeenLabel(person.last_seen_at))).join(""):'<p class="friends-empty">Você ainda não tem amigos adicionados.</p>');
 $("#friends-incoming").innerHTML=state.friendsBusy
  ?'<p class="friends-empty">Carregando solicitações…</p>'
  :(incoming.length?incoming.map(person=>'<article class="friend-card">'+friendAvatarMarkup(person)+'<div class="friend-copy"><strong>'+escapeHTML(person.display_name||person.username)+'</strong><span>@'+escapeHTML(person.username)+'</span><small>Solicitação recebida</small></div><div class="friend-actions"><button class="button button-green friend-action" type="button" data-friend-action="accept" data-friend-username="'+escapeHTML(person.username)+'">Aceitar</button><button class="button button-outline friend-action" type="button" data-friend-action="decline" data-friend-username="'+escapeHTML(person.username)+'">Recusar</button></div></article>').join(""):'<p class="friends-empty">Nenhuma solicitação recebida.</p>');
 $("#friends-outgoing").innerHTML=state.friendsBusy
  ?'<p class="friends-empty">Carregando solicitações…</p>'
  :(outgoing.length?outgoing.map(person=>friendCardMarkup(person,"cancel","Cancelar","Aguardando resposta")).join(""):'<p class="friends-empty">Nenhuma solicitação enviada.</p>');
 const following=Array.isArray(data.following)?data.following:[];
 const followers=Array.isArray(data.followers)?data.followers:[];
 const unavailable=state.followApiError?escapeHTML(state.followApiError):"Ainda não há pessoas nesta lista.";
 $("#friends-following").innerHTML=following.length?following.map(person=>friendCardMarkup(person,"unfollow","Deixar de seguir",lastSeenLabel(person.last_seen_at))).join(""):'<p class="friends-empty">'+unavailable+'</p>';
 $("#friends-followers").innerHTML=followers.length?followers.map(person=>friendCardMarkup(person,"follow","Seguir",lastSeenLabel(person.last_seen_at))).join(""):'<p class="friends-empty">'+unavailable+'</p>';
 if(state.friendsError&&note)note.textContent=state.friendsError;
 switchFriendsTab(state.friendsTab||"friends");
 renderHomeFriends();
}async function loadFriends(){
 if(!state.profile){renderFriends();return;}
 if(!ONLINE){state.friends={friends:[],incoming_requests:[],outgoing_requests:[],following:[],followers:[]};state.followApiError="Relacionamentos online exigem DARK LOGIN conectado.";renderFriends();return;}
 state.friendsBusy=true;state.friendsError="";renderFriends();
 try{
  state.friends=await api("/api/friends");
  try{
   const [following,followers]=await Promise.all([api("/api/social/following"),api("/api/social/followers")]);
   state.friends.following=following.following||[];state.friends.followers=followers.followers||[];state.followApiError="";
  }catch(error){
   state.friends.following=[];state.friends.followers=[];
   state.followApiError="Seguindo/Seguidores aguardam a migração D1 0003 e a atualização do Worker DARK LOGIN.";
  }
 }catch(error){state.friendsError="Não foi possível carregar amigos: "+error.message;}
 finally{state.friendsBusy=false;renderFriends();}
}
async function submitFollowRequest(event){
 event.preventDefault();
 if(!state.profile||!ONLINE){notify("Entre com DARK LOGIN para seguir pessoas.",true);return;}
 const input=$("#follow-username"),button=$("#follow-submit"),username=String(input?.value||"").trim();
 if(!/^[A-Za-z0-9_]{3,20}$/.test(username)){notify("Use um nome de usuário válido (3–20 caracteres).",true);return;}
 button.disabled=true;
 try{await api("/api/social/follow",{method:"POST",body:JSON.stringify({username})});input.value="";notify("Agora você está seguindo @"+username+".");await loadFriends();}
 catch(error){notify(error.message||"Não foi possível seguir esta pessoa.",true);}
 finally{button.disabled=false;}
}
async function followSearchResult(username,button){
 if(!state.profile||!ONLINE){notify("Entre com DARK LOGIN para seguir pessoas.",true);return;}
 button.disabled=true;
 try{await api("/api/social/follow",{method:"POST",body:JSON.stringify({username})});notify("Agora você está seguindo @"+username+".");await loadFriends();schedulePeopleSearch(state.globalSearch);}
 catch(error){notify(error.message||"Não foi possível seguir esta pessoa.",true);button.disabled=false;}
}
async function searchPeople(query){
 const host=$("#global-people-results"),list=$("#global-people-list");if(!host||!list)return;
 const term=String(query||"").trim();if(term.length<2){host.hidden=true;return;}
 if(!ONLINE||!state.profile){
  const known=[...(state.friends?.friends||[]),...(state.friends?.incoming_requests||[]),...(state.friends?.outgoing_requests||[])];
  const people=known.filter(person=>(String(person.username||"")+" "+String(person.display_name||"")).toLowerCase().includes(term.toLowerCase()));
  host.hidden=people.length===0;
  list.innerHTML=people.map(person=>'<article class="friend-card">'+friendAvatarMarkup(person)+'<div class="friend-copy"><strong>'+escapeHTML(person.display_name||person.username)+'</strong><span>@'+escapeHTML(person.username)+'</span><small>Contato da sua comunidade</small></div></article>').join("");return;
 }
 try{
  const result=await api("/api/users/search?q="+encodeURIComponent(term)),people=result.users||[];
  host.hidden=people.length===0;
  list.innerHTML=people.map(person=>'<article class="friend-card">'+friendAvatarMarkup(person)+'<div class="friend-copy"><strong>'+escapeHTML(person.display_name||person.username)+'</strong><span>@'+escapeHTML(person.username)+'</span><small>Jogador DARK LOGIN</small></div><div class="friend-card-actions"><button type="button" class="button button-outline" data-follow-user="'+escapeHTML(person.username)+'">Seguir</button><button type="button" class="button button-quiet" data-search-friend="'+escapeHTML(person.username)+'">Adicionar amigo</button></div></article>').join("");
 }catch(error){host.hidden=false;list.innerHTML='<p class="friends-empty">Busca de pessoas indisponível: '+escapeHTML(error.message)+'</p>';}
}
function schedulePeopleSearch(query){
 clearTimeout(state.peopleSearchTimer);
 const intent=classifyGlobalSearch(query);
 const host=$("#global-people-results"),list=$("#global-people-list");
 if(intent.kind==="empty"){if(host)host.hidden=true;return;}
 if(intent.kind==="invalid-player"){
  if(host&&list){host.hidden=false;list.innerHTML='<p class="friends-empty">Para pesquisar uma pessoa, use @ seguido de um usuário válido (3–20 letras, números ou _).</p>';}
  return;
 }
 const searchTerm=intent.kind==="player"?intent.username:intent.query;
 state.peopleSearchTimer=setTimeout(()=>searchPeople(searchTerm),260);
}
function renderDirectMessages(){
 const host=$("#dm-messages");if(!host)return;host.replaceChildren();
 if(!state.dmMessages.length){const empty=document.createElement("p");empty.className="friends-empty";empty.textContent="Esta conversa ainda não tem mensagens.";host.append(empty);return;}
 for(const message of state.dmMessages){
  const row=document.createElement("article");row.className="dm-message"+(message.sender===state.profile?.username?" mine":"");
  const sender=document.createElement("strong");sender.textContent=message.sender||"Jogador";
  const body=document.createElement("p");body.textContent=message.body||"";
  const time=document.createElement("small");time.textContent=message.created_at?new Date(Number(message.created_at)*1000).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"";
  row.append(sender,body,time);host.append(row);
 }
 host.scrollTop=host.scrollHeight;
}
async function openDirectMessage(username){
 if(!ONLINE||!state.profile){notify("Entre com DARK LOGIN para acessar mensagens.",true);return;}
 state.dmUsername=String(username||"").trim();state.dmMessages=[];
 $("#dm-title").textContent="Mensagem para @"+state.dmUsername;
 $("#dm-status").textContent="Conversa privada entre amigos aceitos. As mensagens são carregadas do DARK LOGIN.";
 $("#dm-input").disabled=true;$("#dm-send").disabled=true;
 $("#dm-messages").innerHTML='<p class="friends-empty">Carregando conversa…</p>';
 showDialog($("#direct-message-dialog"));
 try{
  const result=await api("/api/chat/messages?with="+encodeURIComponent(state.dmUsername));
  state.dmMessages=result.messages||[];renderDirectMessages();
  $("#dm-input").disabled=false;$("#dm-send").disabled=false;$("#dm-input").focus();
 }catch(error){$("#dm-messages").textContent=error.message||"Não foi possível carregar a conversa.";}
}
async function submitDirectMessage(event){
 event.preventDefault();
 if(!state.dmUsername||!ONLINE)return;
 const input=$("#dm-input"),button=$("#dm-send"),message=String(input.value||"").trim();
 if(!message)return;
 button.disabled=true;
 try{
  const result=await api("/api/chat/messages",{method:"POST",body:JSON.stringify({with:state.dmUsername,message})});
  if(result.message)state.dmMessages.push(result.message);
  input.value="";renderDirectMessages();
 }catch(error){notify(error.message||"Não foi possível enviar a mensagem.",true);}
 finally{button.disabled=false;input.focus();}
}

function renderGroupMessages(){
 const host=$("#group-messages");if(!host)return;host.replaceChildren();
 if(!state.selectedGroup){const empty=document.createElement("p");empty.className="friends-empty";empty.textContent="Selecione um grupo para carregar as mensagens.";host.append(empty);return;}
 if(!state.groupMessages.length){const empty=document.createElement("p");empty.className="friends-empty";empty.textContent="Este grupo ainda não tem mensagens.";host.append(empty);return;}
 for(const message of state.groupMessages){
  const row=document.createElement("article");row.className="group-message";
  const sender=document.createElement("strong");sender.textContent=message.sender||"Jogador";
  const body=document.createElement("p");body.textContent=message.body||"";
  const time=document.createElement("small");time.textContent=message.created_at?new Date(Number(message.created_at)*1000).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"";
  row.append(sender,body,time);host.append(row);
 }
 host.scrollTop=host.scrollHeight;
}
function renderGroups(){
 const guest=$("#groups-guest"),content=$("#groups-content");if(!guest||!content)return;
 const signed=!!state.profile;guest.hidden=signed;content.hidden=!signed;
 if(!signed)return;
 const create=$("#group-create-form");
 if(create)create.querySelectorAll("input,button").forEach(el=>el.disabled=!ONLINE);
 const list=$("#groups-list");
 if(!ONLINE){list.innerHTML='<p class="friends-empty">Grupos exigem uma conta DARK LOGIN conectada.</p>';}
 else if(state.groupBusy&&!state.groups.length){list.innerHTML='<p class="friends-empty">Carregando grupos…</p>';}
 else if(!state.groups.length){list.innerHTML='<p class="friends-empty">Você ainda não participa de grupos. Crie um e convide amigos aceitos.</p>';}
 else list.innerHTML=state.groups.map(group=>'<button type="button" class="group-list-item'+(Number(state.selectedGroup?.id)===Number(group.id)?" active":"")+'" data-group-id="'+Number(group.id)+'"><strong>'+escapeHTML(group.name)+'</strong><small>'+numberLabel(group.member_count||0)+' membros · '+escapeHTML(group.member_role||"membro")+'</small><span>'+escapeHTML(group.last_message||"Sem mensagens")+'</span></button>').join("");
 const selected=state.selectedGroup;
 $("#group-selected-title").textContent=selected?.name||"Selecione um grupo";
 $("#group-selected-meta").textContent=selected?numberLabel(selected.member_count||state.groupMembers.length)+" membros · DARKZ Social":"Suas conversas de grupo aparecem aqui.";
 $("#group-leave").disabled=!selected||!ONLINE;
 $("#group-message-input").disabled=!selected||!ONLINE;
 $("#group-send").disabled=!selected||!ONLINE;
 const memberHost=$("#group-members-list");
 memberHost.innerHTML=state.groupMembers.map(member=>'<span class="group-member-chip">'+escapeHTML(member.username)+(member.member_role==="owner"?" · dono":"")+'</span>').join("");
 renderGroupMessages();
}
async function loadGroups(){
 if(!state.profile){renderGroups();return;}
 if(!ONLINE){state.groups=[];state.selectedGroup=null;renderGroups();return;}
 state.groupBusy=true;renderGroups();
 try{
  const result=await api("/api/groups");state.groups=result.groups||[];
  if(state.selectedGroup&&!state.groups.some(group=>Number(group.id)===Number(state.selectedGroup.id)))state.selectedGroup=null;
 }catch(error){notify("Não foi possível carregar grupos: "+error.message,true);}
 finally{state.groupBusy=false;renderGroups();}
}
async function selectGroup(id){
 const group=state.groups.find(item=>Number(item.id)===Number(id));if(!group)return;
 state.selectedGroup=group;state.groupMessages=[];state.groupMembers=[];renderGroups();
 try{
  const [messages,members]=await Promise.all([api("/api/groups/"+Number(id)+"/messages"),api("/api/groups/"+Number(id)+"/members")]);
  state.groupMessages=messages.messages||[];state.groupMembers=members.members||[];renderGroups();
 }catch(error){notify(error.message||"Não foi possível abrir este grupo.",true);}
}
async function createGroup(event){
 event.preventDefault();
 if(!ONLINE||!state.profile){notify("Entre com DARK LOGIN para criar grupos.",true);return;}
 const name=String($("#group-name").value||"").trim();
 const members=String($("#group-members-input").value||"").split(",").map(value=>value.trim()).filter(Boolean);
 if(name.length<3||name.length>32||members.length<1||members.length>11){notify("Use um nome de 3–32 caracteres e informe de 1 a 11 amigos aceitos.",true);return;}
 const button=$("#group-create-form button[type=submit]");button.disabled=true;
 try{
  const result=await api("/api/groups",{method:"POST",body:JSON.stringify({name,members})});
  $("#group-create-form").reset();notify("Grupo criado.");
  await loadGroups();if(result.group?.id)await selectGroup(result.group.id);
 }catch(error){notify(error.message||"Não foi possível criar o grupo.",true);}
 finally{button.disabled=false;}
}
async function submitGroupMessage(event){
 event.preventDefault();if(!state.selectedGroup||!ONLINE)return;
 const input=$("#group-message-input"),button=$("#group-send"),message=String(input.value||"").trim();if(!message)return;
 button.disabled=true;
 try{
  const result=await api("/api/groups/"+Number(state.selectedGroup.id)+"/messages",{method:"POST",body:JSON.stringify({message})});
  if(result.message)state.groupMessages.push(result.message);input.value="";renderGroupMessages();
 }catch(error){notify(error.message||"Não foi possível enviar a mensagem ao grupo.",true);}
 finally{button.disabled=false;input.focus();}
}
async function leaveGroup(){
 if(!state.selectedGroup||!ONLINE)return;
 const id=Number(state.selectedGroup.id);
 if(!window.confirm("Sair do grupo "+state.selectedGroup.name+"?"))return;
 try{await api("/api/groups/"+id+"/leave",{method:"POST",body:JSON.stringify({})});state.selectedGroup=null;state.groupMessages=[];state.groupMembers=[];notify("Você saiu do grupo.");await loadGroups();}
 catch(error){notify(error.message||"Não foi possível sair do grupo.",true);}
}
async function submitFriendRequest(event){
 event.preventDefault();
 if(!state.profile||!ONLINE){notify("Entre com sua conta DARK LOGIN para adicionar amigos.",true);return;}
 const input=$("#friend-username"),button=$("#friend-request-submit"),username=String(input.value||"").trim();
 if(!/^[A-Za-z0-9_]{3,20}$/.test(username)){notify("Use um nome de usuário válido (3–20 caracteres).",true);return;}
 button.disabled=true;
 try{
  const result=await api("/api/friends/request",{method:"POST",body:JSON.stringify({username})});
  input.value="";
  if(result.status==="accepted")notify("Vocês já são amigos.");
  else if(result.status==="incoming")notify("Esta pessoa já enviou uma solicitação. Confira as recebidas.");
  else notify("Solicitação enviada para @"+(result.username||username)+".");
  await loadFriends();
 }catch(error){notify(error.message||"Não foi possível enviar a solicitação.",true);}
 finally{button.disabled=false;}
}
async function runFriendAction(action,username,button){
 if(!ONLINE||!state.profile){notify("Entre com DARK LOGIN para gerenciar amigos.",true);return;}
 const routes={
  accept:["/api/friends/respond",{username,action:"accept"}],
  decline:["/api/friends/respond",{username,action:"decline"}],
  cancel:["/api/friends/cancel",{username}],
  remove:["/api/friends/remove",{username}],
  follow:["/api/social/follow",{username}],
  unfollow:["/api/social/unfollow",{username}]
 };
 const route=routes[action];if(!route)return;
 button.disabled=true;
 try{
  await api(route[0],{method:"POST",body:JSON.stringify(route[1])});
  notify(action==="accept"?"Solicitação aceita.":action==="remove"?"Amigo removido.":action==="cancel"?"Solicitação cancelada.":action==="follow"?"Agora você está seguindo @"+username+".":action==="unfollow"?"Você deixou de seguir @"+username+".":"Solicitação recusada.");
  await loadFriends();
 }catch(error){notify(error.message||"Não foi possível atualizar a lista.",true);button.disabled=false;}
}
function allGames(){return Array.isArray(state.catalogItems)?state.catalogItems:GAMES.concat(userGames());}
function artMarkup(g,extraClass=""){const cover=g.cover?'<img class="game-cover-image" src="'+escapeHTML(g.cover)+'" alt="'+escapeHTML(g.title||"Experience cover")+'" loading="lazy" decoding="async">':"";const label=g.cover?'<span class="cover-status-chip">'+escapeHTML(g.status||"DARKZ ORIGINAL")+'</span>':'<b>'+escapeHTML(g.mark||g.title)+'</b><small>'+escapeHTML(g.sub||"DARKZ ORIGINAL")+'</small>';return '<div class="game-art '+escapeHTML(g.art||"art-custom")+' '+escapeHTML(extraClass)+(g.cover?" has-cover":"")+'">'+cover+label+'</div>';}
function numberLabel(value){const number=Number(value);return Number.isFinite(number)&&value!==null&&value!==""?new Intl.NumberFormat("pt-BR",{notation:number>=10000?"compact":"standard",maximumFractionDigits:1}).format(number):"—";}
function experienceMetricsMarkup(g){
 const parts=[];
 if(g.likePercent!==undefined&&g.likePercent!==null&&Number.isFinite(Number(g.likePercent)))parts.push('<span title="Taxa de aprovação">👍 '+escapeHTML(String(Math.round(Number(g.likePercent))))+'%</span>');
 if(g.activePlayers!==undefined&&g.activePlayers!==null&&Number.isFinite(Number(g.activePlayers)))parts.push('<span title="Jogadores ativos">♟ '+escapeHTML(numberLabel(g.activePlayers))+'</span>');
 return parts.length?parts.join(""):'<span class="metric-muted">Métricas ainda não publicadas</span>';
}
function cardMarkup(g){
 return '<button type="button" class="game-card experience-card" data-game-id="'+escapeHTML(g.id)+'">'+artMarkup(g,"experience-thumb")+'<span class="game-card-title">'+escapeHTML(g.title)+'</span><span class="game-card-creator">'+escapeHTML(g.creator||"@"+(state.profile?.username||"criador"))+' · '+escapeHTML(g.category)+'</span><span class="experience-card-metrics">'+experienceMetricsMarkup(g)+'</span></button>';
}
function bindGameCards(){return bindExperienceCards(document,openGame);}
function recentGameIds(){const list=parse(localStorage.getItem("darkzblox.recent-games.v1"));return Array.isArray(list)?list:[];}
function rememberRecentGame(id){const next=[String(id),...recentGameIds().filter(item=>item!==String(id))].slice(0,12);try{localStorage.setItem("darkzblox.recent-games.v1",JSON.stringify(next));}catch{}}
function renderHomeFriends(){
 const host=$("#home-friends-carousel");if(!host)return;
 const people=state.friends?.friends||[];const count=$("#home-friends-count");if(count)count.textContent=people.length?"("+people.length+")":"";
 if(!state.profile){host.innerHTML='<div class="friends-carousel-empty"><span>Entre na sua conta DARK LOGIN para ver amigos e suas atividades.</span><button class="button button-outline" type="button" data-home-friends-signin>Entrar</button></div>';host.querySelector("[data-home-friends-signin]")?.addEventListener("click",()=>openAuth("login"));return;}
 if(state.friendsBusy&&!state.friends){host.innerHTML='<p class="muted">Carregando sua comunidade…</p>';return;}
 if(!people.length){host.innerHTML='<button type="button" class="friend-carousel-card add-friend-card" data-home-add-friend><span class="friend-carousel-avatar add-friend-avatar"><b>+</b></span><strong class="friend-carousel-name">Add Friend</strong><small class="friend-carousel-meta">Find players</small></button><div class="friends-carousel-empty">You have no friends yet. Find players to start your community.</div>';return;}
 host.innerHTML='<button type="button" class="friend-carousel-card add-friend-card" data-home-add-friend><span class="friend-carousel-avatar add-friend-avatar"><b>+</b></span><strong class="friend-carousel-name">Add Friend</strong><small class="friend-carousel-meta">Find players</small></button>'+people.map(person=>{
  const raw=String(person.avatar||"");
  const safe=/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(raw)?raw:"";
  const image=safe?'<img src="'+escapeHTML(safe)+'" alt="" loading="lazy">':'<span class="avatar-fallback">'+escapeHTML(initials({username:person.username,displayName:person.display_name}))+'</span>';
  return '<div class="friend-carousel-card"><div class="friend-carousel-avatar">'+image+'<i class="friend-status-dot" title="Status em tempo real indisponível"></i></div><strong class="friend-carousel-name">'+escapeHTML(person.display_name||person.username)+'</strong><small class="friend-carousel-meta">'+escapeHTML(lastSeenLabel(person.last_seen_at))+'</small></div>';
 }).join("");
}
function renderHomeRows(){
 const games=allGames().filter(g=>!String(g.id).startsWith("user-")||g.listed);
 const continueGames=getRecentExperiences(recentGameIds(),games);
 const recentHost=$("#home-continue-grid");
 if(recentHost)recentHost.innerHTML=continueGames.map(cardMarkup).join("");const continueSection=$("#home-continue-section");if(continueSection)continueSection.hidden=!continueGames.length;
 const recommended=$("#home-recommended-grid");
 if(recommended)recommended.innerHTML=games.slice(0,8).map(cardMarkup).join("");
 const ratedGames=games.filter(g=>g.likePercent!==undefined&&g.likePercent!==null&&Number.isFinite(Number(g.likePercent))).sort((a,b)=>Number(b.likePercent)-Number(a.likePercent)).slice(0,8);const ratedHost=$("#home-rated-grid");if(ratedHost)ratedHost.innerHTML=ratedGames.map(cardMarkup).join("");const ratedSection=$("#home-rated-section");if(ratedSection)ratedSection.hidden=!ratedGames.length;const favoriteGames=games.filter(g=>favorites().includes(g.slug||g.id));const favoritesHost=$("#home-favorites-grid");if(favoritesHost)favoritesHost.innerHTML=favoriteGames.map(cardMarkup).join("");const favoritesSection=$("#home-favorites-section");if(favoritesSection)favoritesSection.hidden=!favoriteGames.length;const trending=$("#home-trending-grid");
 if(trending){
  const measured=games.filter(g=>g.activePlayers!==undefined&&g.activePlayers!==null&&Number.isFinite(Number(g.activePlayers))).sort((a,b)=>Number(b.activePlayers)-Number(a.activePlayers)).slice(0,8);
  trending.innerHTML=measured.map(cardMarkup).join("");const trendingSection=$("#home-trending-section");if(trendingSection)trendingSection.hidden=!measured.length;
 }
 bindGameCards();
}
function renderCatalog(){
 const q=($("#catalog-search")?.value||state.globalSearch||"").trim().toLowerCase();
 const items=allGames().filter(g=>(!String(g.id).startsWith("user-")||g.listed)
  &&(state.filter==="all"||(g.filters||[]).includes(state.filter))
  &&(!q||(g.title+" "+g.creator+" "+g.category+" "+g.description).toLowerCase().includes(q)));
 const grid=$("#catalog-grid");if(grid)grid.innerHTML=items.length?items.map(cardMarkup).join(""):'<p class="muted">Nenhum conceito corresponde à pesquisa ou categoria.</p>';
 const peopleHost=$("#global-people-results"),peopleList=$("#global-people-list"),groupsHost=$("#global-groups-results");
 if(peopleHost&&peopleList){
  const known=[...(state.friends?.friends||[]),...(state.friends?.incoming_requests||[]),...(state.friends?.outgoing_requests||[])];
  const unique=Array.from(new Map(known.map(person=>[String(person.username||"").toLowerCase(),person])).values());
  const people=q?unique.filter(person=>(String(person.username||"")+" "+String(person.display_name||"")).toLowerCase().includes(q)):[];
  peopleHost.hidden=people.length===0;
  peopleList.innerHTML=people.map(person=>'<article class="friend-card">'+friendAvatarMarkup(person)+'<div class="friend-copy"><strong>'+escapeHTML(person.display_name||person.username)+'</strong><span>@'+escapeHTML(person.username)+'</span><small>Contato encontrado na sua comunidade</small></div></article>').join("");
 }
 if(groupsHost)groupsHost.hidden=!q;
 const legacy=$("#home-catalog-grid");if(legacy)legacy.innerHTML=gamesForHome().map(cardMarkup).join("");
 renderHomeRows();
 bindGameCards();
}
function gamesForHome(){return allGames().filter(g=>!String(g.id).startsWith("user-")||g.listed).slice(0,6);}
function profileProjectCard(p){
 const g={title:p.title,creator:"Projeto pessoal",category:p.category,status:p.status,art:"art-custom",mark:p.title,sub:"PROJETO R36S"};
 return '<button type="button" class="game-card" data-studio-project-id="'+escapeHTML(p.id)+'">'+artMarkup(g)+'<span class="game-card-title">'+escapeHTML(p.title)+'</span><span class="game-card-creator">'+escapeHTML(p.category)+'</span><span class="status-pill">'+escapeHTML(p.status)+'</span></button>';
}
function openSavedProject(id){window.location.href="./studio.html?project="+encodeURIComponent(id);}

function renderProfileCollections(){
 const mine=ONLINE?(state.remoteProjects||[]):userGames();
 const fav=allGames().filter(g=>favorites().includes(g.slug||g.id));
 $("#profile-games-grid").innerHTML=mine.map(profileProjectCard).join("");
 $("#profile-games-empty").hidden=mine.length>0;
 $("#profile-favorites-grid").innerHTML=fav.map(cardMarkup).join("");
 $("#profile-favorites-empty").hidden=fav.length>0;
 bindGameCards();
 $$("[data-studio-project-id]").forEach(b=>b.addEventListener("click",()=>openSavedProject(b.dataset.studioProjectId)));
}

function setGameTab(tab){
 const allowed=["about","store","servers"],target=allowed.includes(tab)?tab:"about";
 $$("[data-game-tab]").forEach(button=>{const active=button.dataset.gameTab===target;button.classList.toggle("active",active);button.setAttribute("aria-selected",String(active));});
 allowed.forEach(name=>{const panel=$("#game-tab-"+name);if(panel)panel.hidden=name!==target;});
}
function openGame(id){
 const g=allGames().find(x=>x.id===id);if(!g)return;state.selectedGame=g;
 $("#game-detail-art").innerHTML=artMarkup(g,"experience-thumb");
 $("#game-detail-title").textContent=g.title;
 $("#game-detail-creator").textContent="por "+String(g.creator||"Criador DARKZ").replace(/^@?/,"@");
 $("#game-detail-description").textContent=g.description||"Descrição não publicada.";
 $("#game-detail-status").textContent=g.status;
 $("#game-detail-tags").innerHTML=(g.tags||g.filters||[]).map(t=>"<span>"+escapeHTML(t)+"</span>").join("");
 const stats=$("#game-detail-stats");
 if(stats)stats.innerHTML=[
  ["activePlayers","Jogadores",value=>numberLabel(value)],
  ["likePercent","Aprovação",value=>Math.round(Number(value))+"%"],
  ["favorites","Favoritos",value=>numberLabel(value)]
 ].map(([key,label,format])=>'<span><b>'+escapeHTML(g[key]!==undefined&&g[key]!==null?format(g[key]):"—")+'</b><small>'+label+'</small></span>').join("");
 $("#game-favorite").textContent=favorites().includes(id)?"★ Favoritado":"☆ Favoritar";
 const launch=$("#game-coming-soon");
 if(launch){const playable=id==="darkdoors";launch.disabled=!playable;launch.textContent=playable?"Jogar":"Indisponível";launch.dataset.launch=playable?"darkdoors":"";}
 setGameTab("about");
 showDialog($("#game-dialog"));
}
function renderProfile(){
 const signed=!!state.profile;$("#profile-guest").hidden=signed;$("#profile-content").hidden=!signed;if(!signed)return;
 const p=state.profile;avatar($("#profile-avatar"),p,"avatar-profile");$("#profile-display-name").textContent=p.displayName||p.username;$("#profile-username").textContent="@"+p.username;$("#profile-bio").textContent=p.bio||"Adicione uma bio curta.";$("#profile-about-bio").textContent=p.bio||"Adicione uma bio curta em Editar Perfil.";$("#profile-sync-state").textContent=p.demo?"Perfil salvo neste navegador":"Conta DARKZ conectada.";
 renderProfileCollections();
}
function renderAccount(){
 const signed=!!state.profile;$("#guest-actions").hidden=signed;$("#account-menu").hidden=!signed;
 const sideName=$("#sidebar-display-name"),sideUsername=$("#sidebar-username");
 if(sideName)sideName.textContent=signed?(state.profile.displayName||state.profile.username):"Visitante";
 if(sideUsername)sideUsername.textContent=signed?"@"+state.profile.username:"@guest";
 avatar($("#sidebar-avatar"),state.profile||{username:"DARKZ"},"sidebar-avatar-face");
 if(signed){avatar($("#header-avatar"),state.profile,"avatar-small");avatar($("#home-avatar"),state.profile,"avatar-small");$("#header-display-name").textContent=state.profile.displayName||state.profile.username;}
 const welcome=$("#welcome-name");if(welcome)welcome.textContent=signed?(state.profile.displayName||state.profile.username):"jogador";
 renderProfile();renderHomeFriends();
}
function setView(name){
 const aliases={experiences:"discover",store:"avatar",messages:"friends"};
 const allowed=["home","discover","friends","groups","creators","profile","avatar","library"],target=allowed.includes(aliases[name]||name)?(aliases[name]||name):"home";
 $$(".view").forEach(el=>{const on=el.id==="view-"+target;el.hidden=!on;el.classList.toggle("active",on);});
 $$(".nav-link,.side-link").forEach(el=>el.classList.toggle("active",el.dataset.viewTarget===target));
 if($("#account-dropdown"))$("#account-dropdown").hidden=true;
 if(target==="discover")renderCatalog();if(target==="profile")renderProfile();if(target==="friends"){loadFriends();renderFriends();}if(target==="groups"){loadGroups();renderGroups();}
 if(location.hash!=="#"+target)history.replaceState(null,"","#"+target);
 document.body.classList.remove("sidebar-mobile-open");
 window.scrollTo({top:0,behavior:"smooth"});
}
function openAuth(mode){state.mode=mode||"login";renderAuth();const gate=$("#login-worlds");$("#auth-dialog").classList.toggle("login-required",!!gate&&!gate.hidden);showDialog($("#auth-dialog"));}
function renderAuth(){
 const signup=state.mode==="signup";
 $("#auth-birth-field").hidden=!signup;
 $("#auth-gender-field").hidden=!signup;
 $("#auth-title").textContent=signup?"Criar conta DARKZBLOX":"Entrar no DARKZBLOX";
 $("#auth-intro").textContent=ONLINE
  ?(signup?"Crie seu usuário DARKZ para acessar seu perfil em todos os dispositivos.":"Entre com seu usuário e senha DARKZBLOX.")
  :(signup?"Crie seu usuário e senha para salvar o perfil neste navegador.":"Entre com os dados salvos neste navegador.");
 $("#auth-mode-switch").hidden=false;
 $$(".mode-option").forEach(b=>b.classList.toggle("active",b.dataset.authMode===state.mode));
 $("#demo-auth-note").hidden=ONLINE;
 $("#demo-auth-note").innerHTML=ONLINE
  ?"<strong>DARK LOGIN</strong><span>Conta própria com perfil e dados persistentes no servidor DARKZ.</span>"
  :"<strong>Login local</strong><span>Este modo salva os dados neste navegador; não é uma conta na nuvem.</span>";
 $("#auth-username-field").hidden=false;
 $("#auth-display-field").hidden=!signup;
 $("#auth-email-field").hidden=true;
 $("#auth-password-field").hidden=false;
 $("#auth-password").disabled=false;
 $("#auth-password").required=true;
 $("#auth-password").autocomplete=signup?"new-password":"current-password";
 $("#auth-username").required=true;
 $("#auth-username").placeholder=signup?"Escolha um nome de usuário":"Seu nome de usuário";
 $("#auth-username-field span").textContent="Usuário";
 $("#auth-display-name").required=false;
 $("#auth-email").required=false;
 $("#auth-submit").textContent=signup?"Criar conta":"Entrar";
 $("#auth-legal").textContent=ONLINE
  ?"DARK LOGIN valida sua senha no servidor e mantém sessões revogáveis."
  :"A senha local é armazenada como hash neste navegador. Recuperação entre dispositivos exige o servidor DARK LOGIN.";
 $("#auth-password").value="";
}

async function submitAuth(e){
 e.preventDefault();
 const username=$("#auth-username").value.trim();
 const displayName=$("#auth-display-name").value.trim()||username;
 const password=$("#auth-password").value;
 if((!ONLINE||state.mode==="signup")&&!/^[A-Za-z0-9_]{3,20}$/.test(username)){
  notify("Use de 3 a 20 caracteres: letras, números ou _.",true);return;
 }
 if(password.length<10){notify("A senha precisa ter pelo menos 10 caracteres.",true);return;}
 const button=$("#auth-submit");button.disabled=true;button.textContent="Aguarde...";
 try{
  if(ONLINE){
   const signup=state.mode==="signup";
   const result=await api(signup?"/api/auth/register":"/api/auth/login",{method:"POST",body:JSON.stringify({username,password})});
   if(!result.token||!result.user)throw new Error("DARK LOGIN não retornou token e usuário.");
   localStorage.setItem(TOKEN_KEY,result.token);sessionStorage.setItem(TOKEN_KEY,result.token);window.dispatchEvent(new Event("darkz:auth-changed"));
   state.profile=normalizeUser(result.user);
   if(signup){
    const profile=await api("/api/profile/update",{method:"POST",body:JSON.stringify({username,display_name:displayName,bio:"",avatar_preset:"shadow"})});
    state.profile=normalizeUser(profile.user);
   }
   await loadServerCollections();
  }else if(state.mode==="signup"){
   const old=demoProfile();
   if(old&&old.username.toLowerCase()===username.toLowerCase())throw new Error("Esse usuário já existe neste navegador. Entre ou escolha outro nome.");
   state.profile={id:"local-"+(crypto.randomUUID?crypto.randomUUID():Date.now()),username,displayName,bio:"",
    avatarColor:"#393B3D",avatarPreset:"shadow",avatarUrl:"",demo:true,passwordHash:await passwordHash(password)};
   saveDemo(state.profile);
  }else{
   const saved=demoProfile();
   if(!saved||saved.username.toLowerCase()!==username.toLowerCase())throw new Error("Usuário local não encontrado. Crie uma conta primeiro.");
   if(!saved.passwordHash)throw new Error("Esta conta local antiga não tem credencial configurada. Crie outra conta local.");
   const stored=saved.passwordHash.split("$"),computed=await passwordHash(password,stored[0]);
   if(computed!==saved.passwordHash)throw new Error("Usuário ou senha incorretos.");
   state.profile={...saved,demo:true};sessionStorage.setItem(SESSION_KEY,"1");
  }
  closeDialog("auth-dialog");$("#login-worlds").hidden=true;
  $("#auth-dialog").classList.remove("login-required");
  renderAccount();setView("home");
  notify(ONLINE?"Conta DARK LOGIN conectada.":"Login local realizado.");
 }catch(err){notify(err.message||"Não foi possível entrar.",true);}
 finally{button.disabled=false;renderAuth();}
}

async function restoreSession(){
 if(ONLINE&&readSessionToken()){
  try{if(!sessionStorage.getItem(TOKEN_KEY))sessionStorage.setItem(TOKEN_KEY,readSessionToken());}catch{}
  try{
   const r=await api("/api/auth/me");
   if(!r.authenticated||!r.user)throw new Error("Sessão inválida.");
   state.profile=normalizeUser(r.user);
   await loadServerCollections();
  }catch(error){state.profile=null;if(error.status===401||error.status===403){sessionStorage.removeItem(TOKEN_KEY);localStorage.removeItem(TOKEN_KEY);}else{notify("Could not verify your session right now. Your saved session will be checked again next time.",true);}}
 }else if(!ONLINE&&(localStorage.getItem(SESSION_KEY)==="1"||sessionStorage.getItem(SESSION_KEY)==="1"))state.profile=demoProfile();
 renderAccount();
}
async function logout(){
 try{if(ONLINE&&readSessionToken())await api("/api/auth/logout",{method:"POST",body:"{}"});}catch(_){}
 sessionStorage.removeItem(TOKEN_KEY);localStorage.removeItem(TOKEN_KEY);sessionStorage.removeItem(SESSION_KEY);localStorage.removeItem(SESSION_KEY);window.dispatchEvent(new Event("darkz:auth-changed"));
 state.profile=null;state.remoteFavorites=null;state.remoteProjects=null;
 renderAccount();$("#login-worlds").hidden=false;$("#login-worlds").setAttribute("aria-hidden","false");setView("home");openAuth("login");
 notify("Sessão encerrada neste dispositivo.");
}

function editProfile(){
 if(!state.profile){openAuth("signup");return;}
 $("#edit-display-name").value=state.profile.displayName||"";
 $("#edit-username").value=state.profile.username||"";
 $("#edit-bio").value=state.profile.bio||"";
 state.avatarFile=null;state.avatarPreview=state.profile.avatarUrl||"";
 state.avatarPreset=state.profile.avatarPreset||"";state.avatarColor=state.profile.avatarColor||"#393B3D";
 state.avatarChanged=false;
 $$(".color-choice").forEach(b=>b.classList.toggle("selected",b.dataset.avatarColor===state.avatarColor));
 $$(".avatar-preset").forEach(b=>b.classList.toggle("selected",b.dataset.preset===state.avatarPreset));
 avatar($("#edit-avatar-preview"),state.profile,"avatar-editor");
 $("#avatar-file").value="";showDialog($("#profile-dialog"));
}
function imageAsWebp(dataUrl){
 return new Promise((resolve,reject)=>{
  const img=new Image();
  img.onload=()=>{
   const scale=Math.min(1,128/Math.max(img.width,img.height));
   const canvas=document.createElement("canvas");
   canvas.width=Math.max(1,Math.round(img.width*scale));
   canvas.height=Math.max(1,Math.round(img.height*scale));
   canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
   const attempt=quality=>canvas.toBlob(blob=>{
    if(!blob){reject(new Error("Não foi possível converter a foto."));return;}
    const reader=new FileReader();
    reader.onload=()=>{
     const value=String(reader.result||"");
     if(value.length>90000&&quality>.34)attempt(quality-.12);
     else if(value.length>90000)reject(new Error("A foto convertida excede o limite do servidor."));
     else resolve(value);
    };
    reader.onerror=()=>reject(new Error("Falha ao ler a imagem convertida."));
    reader.readAsDataURL(blob);
   },"image/webp",quality);
   attempt(.78);
  };
  img.onerror=()=>reject(new Error("A imagem selecionada não pôde ser aberta."));
  img.src=dataUrl;
 });
}
async function saveProfile(e){
 e.preventDefault();if(!state.profile)return;
 const username=$("#edit-username").value.trim(),displayName=$("#edit-display-name").value.trim(),bio=$("#edit-bio").value.trim();
 if(!/^[A-Za-z0-9_]{3,20}$/.test(username)||!displayName){notify("Confira o nome de usuário e o nome de exibição.",true);return;}
 const button=$("#profile-form button[type=submit]");button.disabled=true;
 try{
  let avatarUrl=state.profile.avatarUrl||"";
  if(ONLINE){
   if(state.avatarChanged){
    if(state.avatarPreset){await api("/api/profile/avatar",{method:"POST",body:JSON.stringify({avatar:""})});avatarUrl="";}
    else if(state.avatarPreview){avatarUrl=await imageAsWebp(state.avatarPreview);await api("/api/profile/avatar",{method:"POST",body:JSON.stringify({avatar:avatarUrl})});}
   }
   const result=await api("/api/profile/update",{method:"POST",body:JSON.stringify({username,display_name:displayName,bio,avatar_preset:state.avatarPreset})});
   state.profile={...normalizeUser(result.user),avatarUrl:avatarUrl||normalizeUser(result.user).avatarUrl,demo:false};
  }else{
   avatarUrl=state.avatarPreview||"";
   state.profile={...state.profile,username,displayName,bio,avatarColor:state.avatarColor,avatarPreset:state.avatarPreset,avatarUrl,demo:true};
   localStorage.setItem(PROFILE_KEY,JSON.stringify(state.profile));
  }
  state.avatarChanged=false;closeDialog("profile-dialog");renderAccount();notify("Perfil atualizado.");
 }catch(err){notify(err.message||"Não foi possível salvar o perfil.",true);}
 finally{button.disabled=false;}
}

function switchProfileTab(name){
 $$(".profile-tab").forEach(b=>b.classList.toggle("active",b.dataset.profileTab===name));
 ["about","games","favorites"].forEach(k=>$("#profile-tab-"+k).hidden=k!==name);
 if(name!=="about")renderProfileCollections();
}
function projectFromForm(){
 const title=$("#studio-title").value.trim(),category=$("#studio-category").value,description=$("#studio-description").value.trim();
 return {title,category,description,status:"Em desenvolvimento",creator:state.profile?"@"+state.profile.username:"@criador",prompt:$("#studio-prompt").value.trim()};
}
function updateStudioPreview(){
 const p=projectFromForm();$("#preview-title").textContent=p.title||"SEU JOGO";$("#preview-category").textContent=p.category.toUpperCase();
 $("#export-summary").textContent=(p.title||"Projeto sem título")+"\nCategoria: "+p.category+"\nStatus: Em desenvolvimento\nAlvo: R36S · 640×480 · ARM64\n"+(p.description||"Adicione uma descrição no passo 1.");
}
function goStudioStep(n){
 const step=Math.max(0,Math.min(4,n));
 if(step>0&&!$("#studio-title")?.value.trim()){notify("Dê um nome ao projeto no passo 1.",true);state.studioStep=0;return;}
 if(step>0&&!$("#studio-description")?.value.trim()){notify("Adicione uma descrição curta no passo 1.",true);state.studioStep=0;return;}
 state.studioStep=step;
 const steps=$$(".studio-step");
 steps.forEach((el,i)=>{el.hidden=i!==step;el.classList.toggle("active",i===step);});
 $$(".studio-step-indicator").forEach((el,i)=>el.classList.toggle("active",i===step));
 updateStudioPreview();
}

function init(){
 // Navegação e autenticação
 $("#login-open")?.addEventListener("click",()=>openAuth("login"));
 $("#signup-open")?.addEventListener("click",()=>openAuth("signup"));
 $("#world-login-open")?.addEventListener("click",()=>openAuth("login"));
 $("#world-signup-open")?.addEventListener("click",()=>openAuth("signup"));
 const continueAsGuest=()=>{
  closeDialog("auth-dialog");
  const gate=$("#login-worlds");
  if(gate){gate.hidden=true;gate.setAttribute("aria-hidden","true");}
  setView("home");
  notify("Você está explorando como visitante. Entre para sincronizar seu perfil.");
 };
 $("#world-guest-open")?.addEventListener("click",continueAsGuest);
 $("#auth-guest-open")?.addEventListener("click",continueAsGuest);
 $("#auth-recovery")?.addEventListener("click",()=>notify("A recuperação de senha ainda não está disponível no servidor DARK LOGIN.",true));
 $("#auth-email-code")?.addEventListener("click",()=>notify("Login por código de e-mail ainda não é oferecido pelo servidor DARK LOGIN.",true));
 $("#auth-device-login")?.addEventListener("click",()=>notify("O login em outro dispositivo ainda não é oferecido pelo servidor DARK LOGIN.",true));
 $$("[data-auth-gender]").forEach(button=>button.addEventListener("click",()=>{
  $$("[data-auth-gender]").forEach(option=>{const selected=option===button;option.classList.toggle("selected",selected);option.setAttribute("aria-pressed",String(selected));});
 }));
 $("#profile-signup")?.addEventListener("click",()=>openAuth("signup"));
 $("#auth-form")?.addEventListener("submit",submitAuth);
 $$("[data-auth-mode]").forEach(b=>b.addEventListener("click",()=>{state.mode=b.dataset.authMode;renderAuth();}));
 $$("[data-close-dialog]").forEach(b=>b.addEventListener("click",()=>closeDialog(b.dataset.closeDialog)));
 $$("[data-view-target]").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.viewTarget)));
  $("#friends-signin")?.addEventListener("click",()=>openAuth("login"));
  $("#friend-request-form")?.addEventListener("submit",submitFriendRequest);
  $("#friends-refresh")?.addEventListener("click",loadFriends);
  $("#follow-user-form")?.addEventListener("submit",submitFollowRequest);
  $("#friends-tabs")?.addEventListener("click",event=>{const button=event.target.closest("[data-friends-tab]");if(button)switchFriendsTab(button.dataset.friendsTab);});
  $("#home-friends-carousel")?.addEventListener("click",event=>{if(event.target.closest("[data-home-friends-open],[data-home-add-friend]"))setView("friends");});
  $("#global-people-results")?.addEventListener("click",event=>{const follow=event.target.closest("[data-follow-user]");if(follow)followSearchResult(follow.dataset.followUser,follow);const friend=event.target.closest("[data-search-friend]");if(friend){setView("friends");$("#friend-username").value=friend.dataset.searchFriend;$("#friend-username")?.focus();}});
  $("#sidebar-toggle")?.addEventListener("click",()=>{const mobile=window.matchMedia("(max-width: 800px)").matches;if(mobile){document.body.classList.toggle("sidebar-mobile-open");const expanded=document.body.classList.contains("sidebar-mobile-open");$("#sidebar-toggle").setAttribute("aria-expanded",String(expanded));$("#sidebar-toggle").setAttribute("aria-label",expanded?"Fechar menu":"Abrir menu");}else{document.body.classList.toggle("sidebar-collapsed");const expanded=!document.body.classList.contains("sidebar-collapsed");$("#sidebar-toggle").setAttribute("aria-expanded",String(expanded));$("#sidebar-toggle").setAttribute("aria-label",expanded?"Recolher menu":"Expandir menu");}});
  $("#notification-button")?.addEventListener("click",()=>{setView("friends");switchFriendsTab("requests");});
  $("#settings-shortcut")?.addEventListener("click",()=>window.DARKZ_PREFERENCES?.openSettings?.());
  $("#view-friends")?.addEventListener("click",event=>{const message=event.target.closest("[data-direct-message]");if(message){openDirectMessage(message.dataset.directMessage);return;}const button=event.target.closest("[data-friend-action]");if(button)runFriendAction(button.dataset.friendAction,button.dataset.friendUsername,button);});
 $("#dm-form")?.addEventListener("submit",submitDirectMessage);
 $("#groups-signin")?.addEventListener("click",()=>openAuth("login"));
 $("#groups-refresh")?.addEventListener("click",loadGroups);
 $("#group-create-form")?.addEventListener("submit",createGroup);
 $("#group-list")?.addEventListener("click",event=>{const button=event.target.closest("[data-group-id]");if(button)selectGroup(button.dataset.groupId);});
 $("#groups-list")?.addEventListener("click",event=>{const button=event.target.closest("[data-group-id]");if(button)selectGroup(button.dataset.groupId);});
 $("#group-message-form")?.addEventListener("submit",submitGroupMessage);
 $("#group-leave")?.addEventListener("click",leaveGroup);
 $("#logout-button")?.addEventListener("click",logout);
 $("#account-trigger")?.addEventListener("click",()=>{$("#account-dropdown").hidden=!$("#account-dropdown").hidden;$("#account-trigger").setAttribute("aria-expanded",String(!$("#account-dropdown").hidden));});

 // Pesquisa e catálogo
 $("#search-shortcut")?.addEventListener("click",()=>{setView("discover");$("#catalog-search")?.focus();});
 $("#top-search")?.addEventListener("keydown",e=>{if(e.key==="Enter"){state.globalSearch=e.currentTarget.value;setView("discover");if($("#catalog-search"))$("#catalog-search").value=state.globalSearch;renderCatalog();schedulePeopleSearch(state.globalSearch);}});
 $("#catalog-search")?.addEventListener("input",()=>{state.globalSearch="";renderCatalog();schedulePeopleSearch($("#catalog-search")?.value||"");});
 $("#catalog-filters")?.addEventListener("click",e=>{const b=e.target.closest("[data-filter]");if(!b)return;state.filter=b.dataset.filter;$$("[data-filter]").forEach(x=>x.classList.toggle("selected",x===b));renderCatalog();});
 $("#game-favorite")?.addEventListener("click",()=>{if(!state.selectedGame)return;const key=state.selectedGame.slug||state.selectedGame.id;const list=favorites();const next=list.includes(key)?list.filter(x=>x!==key):list.concat(key);state.remoteFavorites=null;saveFavorites(next);$("#game-favorite").textContent=next.includes(key)?"★ Favoritado":"☆ Favoritar";renderProfileCollections();});
 $("#game-coming-soon")?.addEventListener("click",()=>{if($("#game-coming-soon").dataset.launch==="darkdoors"){rememberRecentGame("darkdoors");window.location.href="./darkdoors/index.html";}});
 $$("[data-game-tab]").forEach(button=>button.addEventListener("click",()=>setGameTab(button.dataset.gameTab)));
 $("#game-create-similar")?.addEventListener("click",()=>{closeDialog("game-dialog");setView("creators");});

 // Perfil
 $("#edit-profile-open")?.addEventListener("click",editProfile);
 $("#profile-form")?.addEventListener("submit",saveProfile);
 $$("[data-profile-tab]").forEach(b=>b.addEventListener("click",()=>switchProfileTab(b.dataset.profileTab)));
 $$(".avatar-preset").forEach(b=>b.addEventListener("click",()=>{state.avatarPreset=b.dataset.preset;state.avatarPreview="";state.avatarChanged=true;$$(".avatar-preset").forEach(x=>x.classList.toggle("selected",x===b));avatar($("#edit-avatar-preview"),{...state.profile,avatarPreset:state.avatarPreset,avatarUrl:""},"avatar-editor");}));
 $$(".color-choice").forEach(b=>b.addEventListener("click",()=>{state.avatarColor=b.dataset.avatarColor;$$(".color-choice").forEach(x=>x.classList.toggle("selected",x===b));if($("#edit-avatar-preview"))$("#edit-avatar-preview").style.backgroundColor=state.avatarColor;}));
 $("#avatar-file")?.addEventListener("change",e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>MAX_AVATAR){notify("A imagem deve ter até 700 KB.",true);e.target.value="";return;}const reader=new FileReader();reader.onload=()=>{state.avatarPreview=String(reader.result||"");state.avatarPreset="";state.avatarChanged=true;avatar($("#edit-avatar-preview"),{...state.profile,avatarPreset:"",avatarUrl:state.avatarPreview,avatarColor:state.avatarColor},"avatar-editor");};reader.onerror=()=>notify("Não foi possível ler a imagem.",true);reader.readAsDataURL(file);});

 // Estado inicial: visitantes sempre recebem a tela de entrada; sessões válidas seguem para a home.
 $("#status-details")?.addEventListener("click",()=>notify(ONLINE?"API DARKZ configurada.":"Prévia local: os dados ficam neste navegador."));
 document.addEventListener("keydown",e=>{if(e.key==="/"&&!["INPUT","TEXTAREA"].includes(document.activeElement.tagName)){e.preventDefault();setView("discover");$("#catalog-search")?.focus();}});
 if(ONLINE){$("#connection-status")?.classList.add("connected");$("#connection-message").textContent="DARK LOGIN conectado · perfil, catálogo e projetos sincronizados.";}
 else{$("#connection-message").textContent="Prévia local · perfil, favoritos e projetos são salvos neste navegador.";}
 renderCatalog();
 renderAuth();
 loadCatalogFromServer();
 restoreSession().then(()=>{
  if(state.profile){$("#login-worlds").hidden=true;setView("home");loadFriends();if(ONLINE)loadServerCollections();renderHomeRows();}
  else{$("#login-worlds").hidden=false;$("#login-worlds").setAttribute("aria-hidden","false");openAuth("login");}
 }).catch(()=>{state.profile=null;$("#login-worlds").hidden=false;openAuth("login");});
}
document.addEventListener("DOMContentLoaded",init);
})();