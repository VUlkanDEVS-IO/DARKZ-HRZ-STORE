export const DEFAULT_AVATAR_LOADOUT = Object.freeze({
  schemaVersion: 1, rigId: "quaternius-universal-humanoid-v1", bodyVariant: "regular_female",
  skinTone: "#B97C5B", hairStyle: 0, faceStyle: 0,
  clothing: { top: null, bottom: null, shoes: null }, accessories: [], emotes: ["wave", "dance"]
});
const BODY_VARIANTS = new Set(["superhero_male","superhero_female","regular_male","regular_female","teen_male","teen_female"]);
const ID = /^[a-z0-9][a-z0-9._-]{2,95}$/i;
const HEX = /^#[0-9a-f]{6}$/i;
export function parseAvatarLoadout(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {ok:false,error:"Formato de avatar inválido."};
  let encoded; try { encoded=JSON.stringify(input); } catch { return {ok:false,error:"Avatar inválido."}; }
  if (new TextEncoder().encode(encoded).byteLength>4096) return {ok:false,error:"A configuração do avatar excede 4 KB."};
  const bodyVariant=String(input.bodyVariant||DEFAULT_AVATAR_LOADOUT.bodyVariant);
  const skinTone=String(input.skinTone||DEFAULT_AVATAR_LOADOUT.skinTone);
  const hairStyle=Number(input.hairStyle??0), faceStyle=Number(input.faceStyle??0);
  if (!BODY_VARIANTS.has(bodyVariant)) return {ok:false,error:"Variante de corpo não reconhecida."};
  if (!HEX.test(skinTone)) return {ok:false,error:"Cor de pele inválida."};
  if (!Number.isInteger(hairStyle)||hairStyle<0||hairStyle>19) return {ok:false,error:"Cabelo fora do intervalo disponível."};
  if (!Number.isInteger(faceStyle)||faceStyle<0||faceStyle>15) return {ok:false,error:"Rosto fora do intervalo disponível."};
  const raw=input.clothing&&typeof input.clothing==="object"?input.clothing:{}, clothing={};
  for(const slot of ["top","bottom","shoes"]) { const value=raw[slot]??null; if(value!==null&&(typeof value!=="string"||!ID.test(value)))return {ok:false,error:"Referência de roupa inválida."}; clothing[slot]=value; }
  const accessories=Array.isArray(input.accessories)?input.accessories:[];
  if(accessories.length>3||accessories.some(v=>typeof v!=="string"||!ID.test(v)))return {ok:false,error:"O avatar aceita até três acessórios válidos."};
  const emotes=Array.isArray(input.emotes)?input.emotes:DEFAULT_AVATAR_LOADOUT.emotes;
  if(emotes.length>8||emotes.some(v=>typeof v!=="string"||!/^[a-z0-9_-]{2,32}$/i.test(v)))return {ok:false,error:"Lista de emotes inválida."};
  return {ok:true,value:{schemaVersion:1,rigId:DEFAULT_AVATAR_LOADOUT.rigId,bodyVariant,skinTone:skinTone.toUpperCase(),hairStyle,faceStyle,clothing,accessories:[...new Set(accessories)],emotes:[...new Set(emotes)]}};
}
