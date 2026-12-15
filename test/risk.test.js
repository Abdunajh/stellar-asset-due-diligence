import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreAsset, verdictFor, issuerControl } from '../src/risk.js';
import { parseAssetId } from '../src/analyze.js';
import { encodeAccountId, decodeAccountId, isValidAccountId } from '../src/strkey.js';

const ISSUER = 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN';

function fixture(over = {}) {
  return {
    asset: {
      flags: { auth_required: false, auth_revocable: false, auth_immutable: true, auth_clawback_enabled: false },
      accounts: { authorized: 500000 },
      balances: { authorized: '1000000.0000000', authorized_to_maintain_liabilities: '0.0000000' },
      ...over.asset,
    },
    issuerAccount: {
      account_id: ISSUER,
      signers: [{ key: ISSUER, weight: 1 }],
      thresholds: { low_threshold: 0, med_threshold: 0, high_threshold: 0 },
      ...over.issuerAccount,
    },
    orderBook: { bids: [{ amount: '5000' }], asks: [{ amount: '5000' }] },
    trades: [{ ledger_close_time: new Date().toISOString() }],
    holders: Array.from({ length: 200 }, (_, i) => ({ account: `G${i}`, balance: 10 })),
    toml: { homeDomain: 'example.com', reachable: true, mentionsAsset: true, url: 'https://example.com/.well-known/stellar.toml' },
    ...over.rest,
  };
}

test('clean immutable asset scores near zero', () => {
  const r = scoreAsset(fixture());
  assert.equal(r.score, 2); // sampled-concentration conservative points only
  assert.equal(r.verdict, 'Low');
  assert.match(r.summary, /locked in/);
});

test('freeze + clawback + gate stack to severe for a tiny asset', () => {
  const r = scoreAsset(fixture({
    asset: {
      flags: { auth_required: true, auth_revocable: true, auth_immutable: false, auth_clawback_enabled: true },
      accounts: { authorized: 2 },
      balances: { authorized: '1000.0000000', authorized_to_maintain_liabilities: '0' },
    },
    rest: {
      orderBook: { bids: [], asks: [] },
      trades: [],
      holders: [{ account: 'GA', balance: 950 }, { account: 'GB', balance: 50 }],
      toml: { homeDomain: null, reachable: false, mentionsAsset: false, url: null },
    },
  }));
  // 20 freeze + 20 clawback + 10 gate + 10 permanence + 10 holders
  // + 10 concentration (95%) + 10 liquidity + 10 transparency
  assert.equal(r.score, 100);
  assert.equal(r.verdict, 'Severe');
  assert.match(r.summary, /freeze your balance, claw tokens back/);
});

test('locked issuer neutralizes set flags', () => {
  const r = scoreAsset(fixture({
    asset: {
      flags: { auth_required: true, auth_revocable: true, auth_immutable: false, auth_clawback_enabled: true },
      accounts: { authorized: 500000 },
      balances: { authorized: '1000000', authorized_to_maintain_liabilities: '0' },
    },
    issuerAccount: {
      account_id: ISSUER,
      signers: [{ key: ISSUER, weight: 0 }],
      thresholds: { low_threshold: 1, med_threshold: 1, high_threshold: 1 },
    },
  }));
  const byId = Object.fromEntries(r.factors.map((f) => [f.id, f.points]));
  assert.equal(byId.freeze, 0);
  assert.equal(byId.clawback, 0);
  assert.equal(byId.gate, 0);
  assert.equal(byId.permanence, 0);
  assert.equal(r.control.locked, true);
});

test('multisig issuer (USDC shape) keeps freeze points, partial permanence', () => {
  const r = scoreAsset(fixture({
    asset: {
      flags: { auth_required: false, auth_revocable: true, auth_immutable: false, auth_clawback_enabled: false },
      accounts: { authorized: 2648420 },
      balances: { authorized: '296843279', authorized_to_maintain_liabilities: '979527' },
    },
    issuerAccount: {
      account_id: ISSUER,
      signers: [
        { key: ISSUER, weight: 0 },
        { key: 'GAUKFO2NIYEFO773KJZKLPSPYNQ6M7INPEAIQIJCIH7EEVP2KSVQWGH4', weight: 1 },
        { key: 'GAXFRO4MH6FSBJMNECVZJ6R3ZXANI7CFCMVN47IDNRQDHII3J5HTOZGB', weight: 1 },
      ],
      thresholds: { low_threshold: 2, med_threshold: 2, high_threshold: 2 },
    },
  }));
  const byId = Object.fromEntries(r.factors.map((f) => [f.id, f]));
  assert.equal(byId.freeze.points, 20);
  assert.match(byId.freeze.evidence, /multisig/);
  assert.equal(byId.permanence.points, 6);
  assert.equal(byId.holders.points, 0);
  assert.equal(r.score, 28); // 20 + 6 + 2 sampled concentration
  assert.equal(r.verdict, 'Moderate');
});

test('exact concentration when all holders are fetched', () => {
  const r = scoreAsset(fixture({
    asset: {
      flags: { auth_required: false, auth_revocable: false, auth_immutable: true, auth_clawback_enabled: false },
      accounts: { authorized: 2 },
      balances: { authorized: '1000', authorized_to_maintain_liabilities: '0' },
    },
    rest: { holders: [{ account: 'GA', balance: 600 }, { account: 'GB', balance: 400 }] },
  }));
  const conc = r.factors.find((f) => f.id === 'concentration');
  assert.equal(conc.points, 6); // top holder 60%
  assert.match(conc.evidence, /60\.0%/);
});

test('verdict bands', () => {
  assert.equal(verdictFor(0), 'Low');
  assert.equal(verdictFor(19), 'Low');
  assert.equal(verdictFor(20), 'Moderate');
  assert.equal(verdictFor(40), 'Elevated');
  assert.equal(verdictFor(60), 'High');
  assert.equal(verdictFor(80), 'Severe');
  assert.equal(verdictFor(100), 'Severe');
});

test('issuerControl detects locked vs multisig', () => {
  assert.equal(issuerControl({ account_id: ISSUER, signers: [{ key: ISSUER, weight: 0 }], thresholds: { med_threshold: 1 } }).locked, true);
  assert.equal(issuerControl({ account_id: ISSUER, signers: [{ key: ISSUER, weight: 1 }], thresholds: { med_threshold: 0 } }).locked, false);
});

test('parseAssetId validates code and issuer checksum', () => {
  assert.deepEqual(parseAssetId(`USDC:${ISSUER}`), { code: 'USDC', issuer: ISSUER });
  assert.throws(() => parseAssetId('USDC:notanissuer'), /Invalid issuer/);
  assert.throws(() => parseAssetId('TOOLONGCODE123:' + ISSUER), /Invalid asset code/);
  assert.throws(() => parseAssetId('USDC'), /Invalid issuer/);
});

test('strkey roundtrip and checksum rejection', () => {
  const raw = decodeAccountId(ISSUER);
  assert.equal(raw.length, 32);
  assert.equal(encodeAccountId(raw), ISSUER);
  assert.equal(isValidAccountId(ISSUER), true);
  assert.equal(isValidAccountId(ISSUER.slice(0, -1) + 'A'), false);
});
