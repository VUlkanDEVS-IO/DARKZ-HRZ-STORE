import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAssetRecord } from './validate-manifest.mjs';

const good = {
  id: 'chair-01', name: 'Chair 01', sourceUrl: 'https://polyhaven.com/a/ArmChair_01',
  author: 'Kenney', license: 'CC0-1.0', format: 'glb', sha256: 'a'.repeat(64),
  units: 'meters', dimensions: [0.8, 0.7, 1.0], triangles: 6000,
  textureMaxDimension: 1024, attribution: '', reviewStatus: 'approved'
};

test('accepts fully attributed CC0 GLB asset records within runtime budgets', () => {
  assert.equal(validateAssetRecord(good).ok, true);
});

test('rejects assets with unknown redistribution license', () => {
  assert.equal(validateAssetRecord({ ...good, license: 'unknown' }).ok, false);
});

test('rejects R36S texture and triangle budget violations', () => {
  assert.equal(validateAssetRecord({ ...good, textureMaxDimension: 4096 }).ok, false);
  assert.equal(validateAssetRecord({ ...good, triangles: 120000 }).ok, false);
});

test('requires author, source URL, hash and attribution for non-CC0 assets', () => {
  assert.equal(validateAssetRecord({ ...good, license: 'CC-BY-4.0', attribution: '' }).ok, false);
});
