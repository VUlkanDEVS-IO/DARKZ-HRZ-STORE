const ALLOWED_LICENSES = new Set(['CC0-1.0', 'CC-BY-3.0', 'CC-BY-4.0', 'CC-BY-SA-3.0', 'CC-BY-SA-4.0']);
const ASSET_FORMATS = new Set(['glb', 'gltf']);

export function validateAssetRecord(record, budgets = {}) {
  const limits = {
    maxTriangles: budgets.maxTriangles ?? 30000,
    maxTextureDimension: budgets.maxTextureDimension ?? 2048,
    maxAxisMeters: budgets.maxAxisMeters ?? 25
  };
  const fail = error => ({ ok: false, error });
  if (!record || typeof record !== 'object' || Array.isArray(record)) return fail('invalid_record');
  if (!/^[a-z0-9][a-z0-9._-]{1,80}$/i.test(String(record.id || ''))) return fail('invalid_id');
  if (!String(record.name || '').trim() || !String(record.author || '').trim()) return fail('missing_identity');
  try { if (new URL(record.sourceUrl).protocol !== 'https:') return fail('https_required'); }
  catch { return fail('invalid_source_url'); }
  if (!ALLOWED_LICENSES.has(record.license)) return fail('license_not_allowed');
  if (record.license !== 'CC0-1.0' && !String(record.attribution || '').trim()) return fail('attribution_required');
  if (!ASSET_FORMATS.has(String(record.format || '').toLowerCase())) return fail('format_not_supported');
  if (!/^[a-f0-9]{64}$/i.test(String(record.sha256 || ''))) return fail('invalid_hash');
  if (record.units !== 'meters') return fail('units_must_be_meters');
  if (!Array.isArray(record.dimensions) || record.dimensions.length !== 3 || record.dimensions.some(v => !Number.isFinite(v) || v <= 0 || v > limits.maxAxisMeters)) return fail('invalid_dimensions');
  if (!Number.isInteger(record.triangles) || record.triangles < 1 || record.triangles > limits.maxTriangles) return fail('triangle_budget_exceeded');
  if (!Number.isInteger(record.textureMaxDimension) || record.textureMaxDimension < 1 || record.textureMaxDimension > limits.maxTextureDimension) return fail('texture_budget_exceeded');
  if (record.reviewStatus !== 'approved') return fail('asset_not_reviewed');
  return { ok: true, value: Object.freeze({ ...record }) };
}
