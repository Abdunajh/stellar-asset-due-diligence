// 8-factor risk scoring for a Stellar classic asset, 0 (safest) to 100.
// Pure function over Horizon-shaped inputs so it is unit-testable on
// recorded fixtures. Every factor carries the raw evidence behind it.

export function verdictFor(score) {
  if (score < 20) return 'Low';
  if (score < 40) return 'Moderate';
  if (score < 60) return 'Elevated';
  if (score < 80) return 'High';
  return 'Severe';
}

const fmt = (n) => Number(n).toLocaleString('en-US');

// Is the issuer account still able to act? Flags only matter if somebody
// can sign. A locked issuer (total signer weight below the medium
// threshold) cannot freeze, claw back, or change the rules ever again.
export function issuerControl(issuerAccount) {
  const signers = issuerAccount?.signers ?? [];
  const thresholds = issuerAccount?.thresholds ?? {};
  const med = thresholds.med_threshold ?? 0;
  const totalWeight = signers.reduce((s, x) => s + (x.weight ?? 0), 0);
  const master = signers.find((s) => s.key === issuerAccount?.account_id);
  const masterWeight = master?.weight ?? 0;
  return {
    signers: signers.length,
    activeSigners: signers.filter((x) => x.weight > 0).length,
    totalWeight,
    medThreshold: med,
    masterWeight,
    locked: totalWeight < med,
    multisig: masterWeight === 0 && totalWeight >= med && signers.filter((s) => s.weight > 0).length > 1,
  };
}

export function scoreAsset({ asset, issuerAccount, orderBook, trades, holders, toml, now = new Date() }) {
  const flags = asset.flags ?? {};
  const control = issuerControl(issuerAccount);
  const factors = [];
  const add = (id, label, points, max, evidence) =>
    factors.push({ id, label, points, max, evidence });

  const lockedNote = 'flag is set, but the issuer account is locked (signer weight below threshold), so nobody can exercise it';

  // 1. Freeze power
  add('freeze', 'Freeze power (auth_revocable)', flags.auth_revocable && !control.locked ? 20 : 0, 20,
    flags.auth_revocable
      ? (control.locked ? lockedNote : `auth_revocable=true — the issuer can freeze holder balances${control.multisig ? ` (multisig: ${control.medThreshold}-of-${control.activeSigners} active signers must agree)` : ''}`)
      : 'auth_revocable=false — the issuer cannot freeze your balance');

  // 2. Clawback power
  add('clawback', 'Clawback power (auth_clawback_enabled)', flags.auth_clawback_enabled && !control.locked ? 20 : 0, 20,
    flags.auth_clawback_enabled
      ? (control.locked ? lockedNote : 'auth_clawback_enabled=true — the issuer can take tokens back out of your account')
      : 'auth_clawback_enabled=false — the issuer cannot claw tokens back');

  // 3. Approval gate
  add('gate', 'Approval gate (auth_required)', flags.auth_required && !control.locked ? 10 : 0, 10,
    flags.auth_required
      ? (control.locked ? lockedNote : 'auth_required=true — you need issuer approval before you can hold this asset')
      : 'auth_required=false — anyone can open a trustline and hold it');

  // 4. Flag permanence
  let permanence, permanenceEvidence;
  if (flags.auth_immutable) {
    permanence = 0;
    permanenceEvidence = 'auth_immutable=true — issuer flags are locked forever, the rules cannot change';
  } else if (control.locked) {
    permanence = 0;
    permanenceEvidence = 'issuer account is locked — flags can never be changed in practice';
  } else if (control.multisig) {
    permanence = 6;
    permanenceEvidence = `auth_immutable=false, master key weight 0 but ${control.activeSigners} active signers (threshold ${control.medThreshold}) can still change the flags`;
  } else {
    permanence = 10;
    permanenceEvidence = 'auth_immutable=false and the issuer key is live — flags can be tightened later';
  }
  add('permanence', 'Flag permanence (auth_immutable / issuer control)', permanence, 10, permanenceEvidence);

  // 5. Holder base
  const holderCount = asset.accounts?.authorized ?? 0;
  const holderPoints = holderCount >= 100000 ? 0 : holderCount >= 10000 ? 2
    : holderCount >= 1000 ? 4 : holderCount >= 100 ? 6 : holderCount >= 10 ? 8 : 10;
  add('holders', 'Holder base (authorized trustlines)', holderPoints, 10,
    `${fmt(holderCount)} authorized trustline(s)`);

  // 6. Supply concentration
  const totalSupply = Number(asset.balances?.authorized ?? 0)
    + Number(asset.balances?.authorized_to_maintain_liabilities ?? 0);
  const sampled = holders ?? [];
  const complete = holderCount > 0 && sampled.length >= holderCount;
  let concPoints, concEvidence;
  if (totalSupply <= 0 || sampled.length === 0) {
    concPoints = 10;
    concEvidence = 'no issued supply found in holder accounts';
  } else if (complete) {
    const top = Math.max(...sampled.map((h) => h.balance));
    const share = top / totalSupply;
    concPoints = share >= 0.9 ? 10 : share >= 0.75 ? 8 : share >= 0.5 ? 6 : share >= 0.25 ? 4 : share >= 0.1 ? 2 : 0;
    concEvidence = `top holder holds ${(share * 100).toFixed(1)}% of ${fmt(totalSupply)} issued (all ${fmt(holderCount)} holders checked)`;
  } else {
    const sampledSum = sampled.reduce((s, h) => s + h.balance, 0);
    concPoints = holderCount >= 10000 ? 2 : 4;
    concEvidence = `Horizon cannot rank holders by balance; sampled ${fmt(sampled.length)} of ${fmt(holderCount)} holders covering ${((sampledSum / totalSupply) * 100).toFixed(2)}% of supply — concentration not fully measurable, scored conservatively`;
  }
  add('concentration', 'Supply concentration', concPoints, 10, concEvidence);

  // 7. Liquidity vs XLM
  const bids = orderBook?.bids ?? [];
  const asks = orderBook?.asks ?? [];
  const bidDepth = bids.reduce((s, b) => s + Number(b.amount), 0);
  const askDepth = asks.reduce((s, a) => s + Number(a.amount), 0);
  const latestTrade = trades?.[0]?.ledger_close_time ? new Date(trades[0].ledger_close_time) : null;
  const tradeAgeDays = latestTrade ? (now - latestTrade) / 86400000 : Infinity;
  let liqPoints, liqEvidence;
  if (bids.length === 0 && asks.length === 0 && !latestTrade) {
    liqPoints = 10;
    liqEvidence = 'no XLM order book and no recent trades — you may not be able to exit';
  } else if (bids.length === 0 || asks.length === 0) {
    liqPoints = 7;
    liqEvidence = `one-sided XLM book (${bids.length} bids / ${asks.length} asks)`;
  } else if (tradeAgeDays > 7) {
    liqPoints = 5;
    liqEvidence = `two-sided book (${fmt(bidDepth)} bid / ${fmt(askDepth)} ask units) but last trade ${latestTrade ? latestTrade.toISOString().slice(0, 10) : 'unknown'}`;
  } else if (bidDepth + askDepth < 1000) {
    liqPoints = 3;
    liqEvidence = `two-sided book but thin (${fmt(bidDepth)} bid / ${fmt(askDepth)} ask units), last trade ${latestTrade.toISOString().slice(0, 10)}`;
  } else {
    liqPoints = 0;
    liqEvidence = `two-sided XLM book, ${fmt(bidDepth)} bid / ${fmt(askDepth)} ask units in top ${Math.max(bids.length, asks.length)} levels, last trade ${latestTrade.toISOString().slice(0, 10)}`;
  }
  add('liquidity', 'Liquidity vs XLM (order book + trades)', liqPoints, 10, liqEvidence);

  // 8. Identity transparency
  let transPoints, transEvidence;
  if (!toml?.homeDomain) {
    transPoints = 10;
    transEvidence = 'issuer has no home domain — no published identity to check';
  } else if (!toml.reachable) {
    transPoints = 6;
    transEvidence = `home domain ${toml.homeDomain} set, but ${toml.url} is not reachable`;
  } else if (!toml.mentionsAsset) {
    transPoints = 3;
    transEvidence = `stellar.toml reachable at ${toml.url} but does not mention this asset code + issuer`;
  } else {
    transPoints = 0;
    transEvidence = `stellar.toml at ${toml.url} lists this asset code + issuer`;
  }
  add('transparency', 'Identity transparency (home domain / stellar.toml)', transPoints, 10, transEvidence);

  const score = factors.reduce((s, f) => s + f.points, 0);

  const powers = [];
  if (flags.auth_revocable && !control.locked) powers.push('freeze your balance');
  if (flags.auth_clawback_enabled && !control.locked) powers.push('claw tokens back out of your account');
  if (flags.auth_required && !control.locked) powers.push('refuse you a trustline');
  const summary = powers.length
    ? `The issuer can still ${powers.join(', ')}.`
    : 'The issuer cannot freeze, claw back, or gate this asset'
      + (flags.auth_immutable || control.locked ? ', and that is locked in.' : ' today — but the flags are not immutable, so re-check before trusting it with size.');

  return { score, verdict: verdictFor(score), factors, summary, control, holderCount, totalSupply };
}
