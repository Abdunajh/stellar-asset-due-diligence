#!/usr/bin/env node
// Creates three controlled testnet demo assets so the agent has live cases
// to grade: SAFE (immutable, no issuer powers), FROZ (approval gate +
// freeze power), CLAW (freeze + clawback). Zero dependencies: minimal
// Stellar XDR encoding + Ed25519 signing with node:crypto, funded free
// via friendbot. Testnet only — these keys hold nothing of value, and
// the secret seeds are written to .env.local (gitignored), never committed.
import { generateKeyPairSync, sign, createHash, createPrivateKey, createPublicKey } from 'node:crypto';
import { writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { encodeAccountId, encodeSeed, decodeAccountId, decodeStrKey } from '../src/strkey.js';

const HORIZON = 'https://horizon-testnet.stellar.org';
const PASSPHRASE = 'Test SDF Network ; September 2015';
const FLAGS = { REQUIRED: 1, REVOCABLE: 2, IMMUTABLE: 4, CLAWBACK: 8 };

// ---- minimal XDR ----
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
const i32 = (n) => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; };
const i64 = (n) => { const b = Buffer.alloc(8); b.writeBigInt64BE(BigInt(n)); return b; };
const opt = (v) => (v == null ? i32(0) : Buffer.concat([i32(1), v]));
const vec = (items) => Buffer.concat([u32(items.length), ...items]);
const pad4 = (buf) => Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4)]);
const xdrString = (s) => { const b = Buffer.from(s); return Buffer.concat([u32(b.length), pad4(b)]); };
const accountId = (g) => Buffer.concat([i32(0), decodeAccountId(g)]); // PublicKey union
const muxed = accountId; // MuxedAccount ed25519 variant has the same shape

function assetXdr(code, issuer) {
  if (!code) return i32(0); // native XLM
  const type = code.length <= 4 ? 1 : 2;
  const codeBuf = Buffer.alloc(type === 1 ? 4 : 12);
  codeBuf.write(code, 'ascii');
  return Buffer.concat([i32(type), codeBuf, accountId(issuer)]);
}
const amount = (units) => i64(BigInt(Math.round(units * 1e7))); // stroops

// ---- operations ----
const op = (type, body) => Buffer.concat([opt(null), i32(type), body]); // no source override
const setFlags = (flags) => op(5, Buffer.concat([
  opt(null), opt(null), opt(u32(flags)), // inflationDest, clearFlags, setFlags
  opt(null), opt(null), opt(null), opt(null), opt(null), opt(null),
]));
const changeTrust = (code, issuer) => op(6, Buffer.concat([
  assetXdr(code, issuer), i64(9223372036854775807n),
]));
const allowTrust = (trustor, code) => {
  const codeBuf = Buffer.alloc(4); codeBuf.write(code, 'ascii');
  return op(7, Buffer.concat([accountId(trustor), i32(1), codeBuf, u32(1)]));
};
const payment = (dest, code, issuer, units) => op(1, Buffer.concat([
  muxed(dest), assetXdr(code, issuer), amount(units),
]));
const price = (n, d) => Buffer.concat([i32(n), i32(d)]);
const sellOffer = (sellCode, sellIssuer, units, n, d) => op(3, Buffer.concat([
  assetXdr(sellCode, sellIssuer), assetXdr(null), amount(units), price(n, d), i64(0),
]));
const buyOffer = (buyCode, buyIssuer, units, n, d) => op(12, Buffer.concat([
  assetXdr(null), assetXdr(buyCode, buyIssuer), amount(units), price(n, d), i64(0),
]));

// ---- keypairs + submission ----
function newKeypair() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pubRaw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
  const seedRaw = privateKey.export({ type: 'pkcs8', format: 'der' }).subarray(-32);
  return {
    publicKey: encodeAccountId(Buffer.from(pubRaw)),
    secret: encodeSeed(Buffer.from(seedRaw)),
    privateKey,
    pubRaw: Buffer.from(pubRaw),
  };
}

function keypairFromSeed(secret) {
  const { payload } = decodeStrKey(secret);
  const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), payload]);
  const privateKey = createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
  const pubRaw = createPublicKey(privateKey).export({ type: 'spki', format: 'der' }).subarray(-32);
  return { publicKey: encodeAccountId(Buffer.from(pubRaw)), secret, privateKey, pubRaw: Buffer.from(pubRaw) };
}

async function horizonJson(path) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(`${HORIZON}${path}`, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`Horizon ${res.status} ${path}`);
      return await res.json();
    } catch (err) {
      if (attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

async function submit(source, operations, label) {
  // Horizon testnet POST /transactions holds the request until inclusion
  // and regularly outlives client timeouts; the async endpoint returns a
  // hash immediately-ish, then we poll for the result.
  const account = await horizonJson(`/accounts/${source.publicKey}`);
  const seq = BigInt(account.sequence) + 1n;
  const tx = Buffer.concat([
    muxed(source.publicKey),
    u32(5000000 * operations.length), // testnet fee market surges; friendbot XLM is free
    i64(seq),
    i32(0), i32(0),
    vec(operations),
    i32(0),
  ]);
  const networkId = createHash('sha256').update(PASSPHRASE).digest();
  const hash = createHash('sha256').update(Buffer.concat([networkId, i32(2), tx])).digest();
  const signature = sign(null, hash, source.privateKey);
  const decorated = Buffer.concat([source.pubRaw.subarray(-4), u32(signature.length), pad4(signature)]);
  const envelope = Buffer.concat([i32(2), tx, vec([decorated])]);

  let res;
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch(`${HORIZON}/transactions_async`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ tx: envelope.toString('base64') }),
        signal: AbortSignal.timeout(120000),
      });
      break;
    } catch (err) {
      if (attempt >= 2) throw err;
      console.log(`  submit retry ${label} (${err.message})…`);
    }
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok && body.tx_status !== 'PENDING') {
    throw new Error(`${label} rejected: ${JSON.stringify(body?.extras?.result_codes ?? body)}`);
  }
  const txHash = body.hash ?? hash.toString('hex');
  for (let i = 0; i < 60; i++) {
    const check = await fetch(`${HORIZON}/transactions/${txHash}`, { signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (check?.ok) {
      const rec = await check.json();
      if (!rec.successful) throw new Error(`${label} failed on-chain: ${txHash}`);
      console.log(`  ok ${label} (tx ${txHash.slice(0, 12)}…)`);
      return txHash;
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`${label}: tx ${txHash} not confirmed after polling`);
}

async function fund(kp, label) {
  for (let i = 0; i < 3; i++) {
    const existing = await fetch(`${HORIZON}/accounts/${kp.publicKey}`, { signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (existing?.ok) { console.log(`  already funded ${label} ${kp.publicKey}`); return; }
    if (existing?.status === 404) break;
  }
  let res;
  for (let attempt = 0; ; attempt++) {
    try { res = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey}`, { signal: AbortSignal.timeout(60000) }); break; }
    catch (e) { if (attempt >= 2) throw e; console.log(`  friendbot retry ${label}…`); }
  }
  if (!res.ok) {
    const again = await fetch(`${HORIZON}/accounts/${kp.publicKey}`).catch(() => null);
    if (again?.ok) { console.log(`  already funded ${label} ${kp.publicKey}`); return; }
    throw new Error(`friendbot failed for ${label}: ${res.status}`);
  }
  for (let i = 0; i < 30; i++) {
    const check = await fetch(`${HORIZON}/accounts/${kp.publicKey}`);
    if (check.ok) { console.log(`  funded ${label} ${kp.publicKey}`); return; }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`account ${label} never appeared on testnet`);
}

// ---- build the demo trio ----
const envPath = new URL('../.env.local', import.meta.url);
const saved = existsSync(envPath) && !process.argv.includes('--fresh')
  ? Object.fromEntries((await readFile(envPath, 'utf8')).split('\n')
      .filter((l) => l.includes('=')).map((l) => l.split('=').map((x) => x.trim())))
  : {};
const kpFor = (name) => (saved[name] ? keypairFromSeed(saved[name]) : newKeypair());
if (Object.keys(saved).length) console.log('Resuming with saved testnet demo keys (.env.local); use --fresh to regenerate.');
const issuers = {
  SAFE: { kp: kpFor('SAFE_ISSUER_SECRET'), flags: FLAGS.IMMUTABLE, note: 'immutable, no issuer powers' },
  FROZ: { kp: kpFor('FROZ_ISSUER_SECRET'), flags: FLAGS.REQUIRED | FLAGS.REVOCABLE, note: 'approval gate + freeze power' },
  CLAW: { kp: kpFor('CLAW_ISSUER_SECRET'), flags: FLAGS.REVOCABLE | FLAGS.CLAWBACK, note: 'freeze + clawback power' },
};
const distributor = kpFor('DISTRIBUTOR_SECRET');
const holder2 = kpFor('HOLDER2_SECRET');
const supply = { SAFE: [600, 400], FROZ: [900, 100], CLAW: [950, 50] };

const demoEarly = {
  network: 'testnet',
  createdAt: new Date().toISOString(),
  note: 'Controlled demo assets created by tools/setup-testnet.mjs (friendbot-funded, zero cost). Re-run the script to regenerate fresh ones.',
  assets: Object.entries(issuers).map(([code, { kp, note }]) => ({ code, issuer: kp.publicKey, note })),
  holders: { distributor: distributor.publicKey, holder2: holder2.publicKey },
};
await writeFile(new URL('../examples/demo-assets.json', import.meta.url), JSON.stringify(demoEarly, null, 2));
await writeFile(new URL('../.env.local', import.meta.url),
  '# testnet demo keys only — no value, never commit\n' + [
    ...Object.entries(issuers).map(([code, { kp }]) => `${code}_ISSUER_SECRET=${kp.secret}`),
    `DISTRIBUTOR_SECRET=${distributor.secret}`,
    `HOLDER2_SECRET=${holder2.secret}`,
  ].join('\n') + '\n');
console.log('Saved demo addresses + testnet seeds (.env.local) before submitting anything.');

console.log('Funding testnet accounts via friendbot…');
for (const [code, { kp }] of Object.entries(issuers)) await fund(kp, `${code} issuer`);
await fund(distributor, 'distributor');
await fund(holder2, 'holder2');

console.log('Setting issuer flags…');
for (const [code, { kp, flags }] of Object.entries(issuers)) {
  await submit(kp, [setFlags(flags)], `${code} issuer flags=${flags}`);
}

console.log('Opening trustlines…');
const trustOps = Object.entries(issuers).map(([code, { kp }]) => changeTrust(code, kp.publicKey));
await submit(distributor, trustOps, 'distributor trustlines');
await submit(holder2, trustOps, 'holder2 trustlines');

console.log('Authorizing FROZ trustlines (auth_required)…');
await submit(issuers.FROZ.kp, [
  allowTrust(distributor.publicKey, 'FROZ'),
  allowTrust(holder2.publicKey, 'FROZ'),
], 'FROZ allow-trust');

console.log('Issuing supply…');
for (const [code, { kp }] of Object.entries(issuers)) {
  const [a, b] = supply[code];
  const dist = await horizonJson(`/accounts/${distributor.publicKey}`);
  const held = dist.balances.find((x) => x.asset_code === code && x.asset_issuer === kp.publicKey);
  if (held && Number(held.balance) >= a) { console.log(`  skip ${code} issuance (already issued)`); continue; }
  await submit(kp, [
    payment(distributor.publicKey, code, kp.publicKey, a),
    payment(holder2.publicKey, code, kp.publicKey, b),
  ], `${code} issue ${a}+${b}`);
}

console.log('Posting a two-sided SAFE/XLM book…');
await submit(distributor, [sellOffer('SAFE', issuers.SAFE.kp.publicKey, 100, 1, 1)], 'SAFE sell offer');
await submit(holder2, [buyOffer('SAFE', issuers.SAFE.kp.publicKey, 50, 9, 10)], 'SAFE buy offer');

console.log('\nDemo trio live. Public addresses: examples/demo-assets.json · testnet seeds: .env.local (gitignored).');
console.log(JSON.stringify(demoEarly, null, 2));
