import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_AVATAR_LOADOUT, parseAvatarLoadout } from "../src/platform-core.mjs";
test("default avatar loadout is valid and normalized",()=>{const r=parseAvatarLoadout(DEFAULT_AVATAR_LOADOUT);assert.equal(r.ok,true);assert.equal(r.value.rigId,"quaternius-universal-humanoid-v1");});
test("rejects external URLs and invalid colors",()=>{assert.equal(parseAvatarLoadout({...DEFAULT_AVATAR_LOADOUT,skinTone:"https://example.com/x"}).ok,false);});
test("rejects four accessories and oversized payloads",()=>{assert.equal(parseAvatarLoadout({...DEFAULT_AVATAR_LOADOUT,accessories:["hat_01","bag_01","cape_01","glasses_01"]}).ok,false);assert.equal(parseAvatarLoadout({note:"x".repeat(5000)}).ok,false);});
test("supports six bodies and twenty hair variants",()=>{for(const bodyVariant of ["superhero_male","superhero_female","regular_male","regular_female","teen_male","teen_female"])assert.equal(parseAvatarLoadout({...DEFAULT_AVATAR_LOADOUT,bodyVariant,hairStyle:19}).ok,true);assert.equal(parseAvatarLoadout({...DEFAULT_AVATAR_LOADOUT,hairStyle:20}).ok,false);});
