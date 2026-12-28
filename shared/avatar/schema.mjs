export const AVATAR_SLOTS = Object.freeze([
  'body', 'skinTone', 'partColors', 'shirtColor', 'pantsColor', 'head', 'hair', 'face', 'shirt', 'pants', 'shoes', 'accessories', 'emotes'
]);

export const DEFAULT_LOADOUT = Object.freeze({
  body: 'r15-lite',
  skinTone: '#C78F6B',
  partColors: Object.freeze({}),
  shirtColor: '#263D55',
  pantsColor: '#25282E',
  head: '',
  hair: '',
  face: '',
  shirt: '',
  pants: '',
  shoes: '',
  accessories: Object.freeze([]),
  emotes: Object.freeze(['wave'])
});

const BODY_RIGS = new Set(['r6-lite', 'r15-lite']);
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function normalizeLoadout(input = {}, allowedAssetIds = new Set()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Loadout inválido.');
  const allowed = allowedAssetIds instanceof Set ? allowedAssetIds : new Set(allowedAssetIds || []);
  const result = { ...DEFAULT_LOADOUT, ...input };

  if (!BODY_RIGS.has(result.body)) throw new TypeError('Rig de avatar inválido.');
  if (typeof result.skinTone !== 'string' || !HEX_COLOR.test(result.skinTone)) throw new TypeError('Cor de pele inválida.');
  const colorSlots = ['head', 'torso', 'leftArm', 'rightArm', 'leftHand', 'rightHand', 'leftLeg', 'rightLeg', 'leftFoot', 'rightFoot'];
  if (typeof result.shirtColor !== 'string' || !HEX_COLOR.test(result.shirtColor) || typeof result.pantsColor !== 'string' || !HEX_COLOR.test(result.pantsColor)) throw new TypeError('Cor de roupa inválida.');
  if (!result.partColors || typeof result.partColors !== 'object' || Array.isArray(result.partColors)) throw new TypeError('Cores por parte do corpo inválidas.');
  const partColors = {};
  for (const [slot, value] of Object.entries(result.partColors)) {
    if (!colorSlots.includes(slot) || typeof value !== 'string' || !HEX_COLOR.test(value)) throw new TypeError(`Cor inválida para a parte ${slot}.`);
    partColors[slot] = value.toUpperCase();
  }

  for (const slot of ['head', 'hair', 'face', 'shirt', 'pants', 'shoes']) {
    const assetId = result[slot];
    if (assetId !== '' && (typeof assetId !== 'string' || !allowed.has(assetId))) {
      throw new TypeError(`Asset não aprovado no slot ${slot}.`);
    }
  }

  if (!Array.isArray(result.accessories) || result.accessories.length > 3) {
    throw new TypeError('O avatar aceita até três acessórios.');
  }
  if (result.accessories.some(id => typeof id !== 'string' || !allowed.has(id))) {
    throw new TypeError('Acessório não aprovado.');
  }
  if (!Array.isArray(result.emotes) || result.emotes.length > 8 || result.emotes.some(x => typeof x !== 'string' || !/^[a-z0-9_-]{1,32}$/i.test(x))) {
    throw new TypeError('Lista de emotes inválida.');
  }

  return Object.freeze({
    body: result.body,
    skinTone: result.skinTone.toUpperCase(),
    partColors: Object.freeze(partColors),
    shirtColor: result.shirtColor.toUpperCase(),
    pantsColor: result.pantsColor.toUpperCase(),
    head: result.head,
    hair: result.hair,
    face: result.face,
    shirt: result.shirt,
    pants: result.pants,
    shoes: result.shoes,
    accessories: Object.freeze([...result.accessories]),
    emotes: Object.freeze([...result.emotes])
  });
}
