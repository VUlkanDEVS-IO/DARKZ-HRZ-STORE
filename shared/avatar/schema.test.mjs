import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LOADOUT, normalizeLoadout, AVATAR_SLOTS } from './schema.mjs';

test('default avatar loadout contains all platform slots', () => {
  assert.deepEqual(Object.keys(DEFAULT_LOADOUT), AVATAR_SLOTS);
});

test('normalizes approved asset IDs and bounded skin colors', () => {
  const result = normalizeLoadout({ body: 'r15-lite', skinTone: '#C78F6B', hair: 'hair-01', shirt: 'shirt-01' }, new Set(['hair-01', 'shirt-01']));
  assert.equal(result.body, 'r15-lite');
  assert.equal(result.hair, 'hair-01');
  assert.equal(result.skinTone, '#C78F6B');
});

test('rejects unapproved assets and malformed color values', () => {
  assert.throws(() => normalizeLoadout({ hair: 'unreviewed' }, new Set()), TypeError);
  assert.throws(() => normalizeLoadout({ skinTone: 'red' }, new Set()), TypeError);
});


test('supports independent skin colors for avatar body parts', () => {
  const result = normalizeLoadout({ skinTone: '#C78F6B', partColors: { head: '#F0C8A0', leftArm: '#C78F6B', rightArm: '#C78F6B' } });
  assert.equal(result.partColors.head, '#F0C8A0');
  assert.equal(result.partColors.leftArm, '#C78F6B');
  assert.throws(() => normalizeLoadout({ partColors: { torso: 'not-a-color' } }), TypeError);
  assert.throws(() => normalizeLoadout({ partColors: { antenna: '#FFFFFF' } }), TypeError);
});
