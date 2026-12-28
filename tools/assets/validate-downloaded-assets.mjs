import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateAssetRecord } from './validate-manifest.mjs';

const root = new URL('../../darkzblox/assets/polyhaven/', import.meta.url);
const entries = await readdir(root, { withFileTypes: true });
const records = [];
for (const entry of entries.filter(item => item.isDirectory())) {
  const file = join(root.pathname, entry.name, 'asset.json');
  const record = JSON.parse(await readFile(file, 'utf8'));
  const result = validateAssetRecord(record, { maxTriangles: 30000, maxTextureDimension: 2048, maxAxisMeters: 25 });
  if (!result.ok) throw new Error(`${entry.name}: ${result.error}`);
  records.push(result.value);
}
if (!records.length) throw new Error('No downloaded Poly Haven assets found.');
console.log(`Validated ${records.length} downloaded, hash-pinned CC0 glTF assets.`);
