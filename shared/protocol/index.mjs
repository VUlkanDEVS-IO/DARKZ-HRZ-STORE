import protocol from './protocol.v1.json' with { type: 'json' };

export const PROTOCOL = Object.freeze(protocol);
const CLIENT_TYPES = new Set(protocol.clientToServer);
const SERVER_TYPES = new Set(protocol.serverToClient);
const encoder = new TextEncoder();

function byteLength(value) {
  return encoder.encode(value).byteLength;
}

function safeValue(value, depth = 0) {
  if (depth > 6) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 64 && value.every(item => safeValue(item, depth + 1));
  if (typeof value === 'object') {
    const entries = Object.entries(value);
    return entries.length <= 64 && entries.every(([key, child]) =>
      !['__proto__', 'prototype', 'constructor'].includes(key) && safeValue(child, depth + 1));
  }
  return false;
}

export function validateClientMessage(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message) || typeof message.type !== 'string') {
    return { ok: false, error: 'invalid_message' };
  }
  if (!CLIENT_TYPES.has(message.type)) return { ok: false, error: 'unsupported_message' };

  const value = { ...message };
  if (value.type === 'respawn') {
    // Respawn is a request only; position is always selected by the room server.
    delete value.position; delete value.x; delete value.y; delete value.z;
  }

  if (value.type === 'input') {
    for (const axis of ['axisX', 'axisZ']) {
      if (typeof value[axis] !== 'number' || !Number.isFinite(value[axis]) || value[axis] < -1 || value[axis] > 1) {
        return { ok: false, error: 'invalid_axis' };
      }
    }
    value.jump = value.jump === true;
  }

  if (value.type === 'chat') {
    if (typeof value.body !== 'string') return { ok: false, error: 'invalid_chat' };
    value.body = value.body.normalize('NFC')
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
      .replace(/\s+/g, ' ').trim();
    if (!value.body || value.body.length > 180) return { ok: false, error: 'invalid_chat' };
  }

  if (value.type === 'script') {
    if (typeof value.channel !== 'string' || !/^[a-zA-Z0-9_.:-]{1,48}$/.test(value.channel)) {
      return { ok: false, error: 'invalid_channel' };
    }
    if (!safeValue(value.payload ?? null)) return { ok: false, error: 'invalid_payload' };
    let encoded;
    try { encoded = JSON.stringify(value); } catch { return { ok: false, error: 'invalid_payload' }; }
    if (byteLength(encoded) > 1024) return { ok: false, error: 'custom_payload_too_large' };
  }

  let encoded;
  try { encoded = JSON.stringify(value); } catch { return { ok: false, error: 'invalid_json' }; }
  if (byteLength(encoded) > protocol.maxMessageBytes) return { ok: false, error: 'message_too_large' };
  return { ok: true, value };
}

export function encodeClientMessage(message) {
  const result = validateClientMessage(message);
  if (!result.ok) throw new TypeError(`Invalid DARKZ room message: ${result.error}`);
  return JSON.stringify(result.value);
}

export function decodeServerMessage(raw) {
  if (typeof raw !== 'string' || byteLength(raw) > protocol.maxMessageBytes) {
    return { ok: false, error: 'message_too_large' };
  }
  let value;
  try { value = JSON.parse(raw); } catch { return { ok: false, error: 'invalid_json' }; }
  if (!value || typeof value !== 'object' || Array.isArray(value) || !SERVER_TYPES.has(value.type)) {
    return { ok: false, error: 'unsupported_server_event' };
  }
  return { ok: true, value };
}

export function interpolatePosition(from, to, alpha) {
  const t = Math.max(0, Math.min(1, Number(alpha) || 0));
  return {
    x: Number(from?.x || 0) + (Number(to?.x || 0) - Number(from?.x || 0)) * t,
    y: Number(from?.y || 0) + (Number(to?.y || 0) - Number(from?.y || 0)) * t,
    z: Number(from?.z || 0) + (Number(to?.z || 0) - Number(from?.z || 0)) * t
  };
}
