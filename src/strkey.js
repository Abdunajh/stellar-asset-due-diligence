// Stellar StrKey encoding (base32 + CRC16-XModem), zero dependencies.
// Used by the testnet setup tool; the analyzer itself only reads Horizon.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const VERSION_ACCOUNT = 6 << 3; // 'G...'
const VERSION_SEED = 18 << 3; // 'S...'

function crc16(buf) {
  let crc = 0;
  for (const byte of buf) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  let bits = 0, value = 0;
  const out = [];
  for (const ch of str) {
    const idx = ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error(`Invalid base32 character: ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function encodeStrKey(version, payload32) {
  if (payload32.length !== 32) throw new Error('StrKey payload must be 32 bytes');
  const body = Buffer.concat([Buffer.from([version]), payload32]);
  const crc = crc16(body);
  return base32Encode(Buffer.concat([body, Buffer.from([crc & 0xff, crc >> 8])]));
}

export function decodeStrKey(str) {
  const raw = base32Decode(str.trim().toUpperCase());
  if (raw.length !== 35) throw new Error(`Invalid StrKey length: ${str}`);
  const body = raw.subarray(0, 33);
  const expected = crc16(body);
  const actual = raw[33] | (raw[34] << 8);
  if (expected !== actual) throw new Error(`Invalid StrKey checksum: ${str}`);
  return { version: raw[0], payload: Buffer.from(raw.subarray(1, 33)) };
}

export const encodeAccountId = (pub32) => encodeStrKey(VERSION_ACCOUNT, pub32);
export const encodeSeed = (seed32) => encodeStrKey(VERSION_SEED, seed32);

export function decodeAccountId(str) {
  const { version, payload } = decodeStrKey(str);
  if (version !== VERSION_ACCOUNT) throw new Error(`Not an account id (G...): ${str}`);
  return payload;
}

export function isValidAccountId(str) {
  try { decodeAccountId(str); return true; } catch { return false; }
}
