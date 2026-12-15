# Stellar Asset Due-Diligence Agent

**Before you trust an asset, check what its issuer can still do to you.**

A zero-dependency Node agent that grades any Stellar classic asset with an
8-factor, 0–100 risk score (0 = safest), where every point is backed by the
raw Horizon value behind it. It answers the question most asset pages bury:
can the issuer freeze your balance, claw tokens back out of your account,
refuse you a trustline — and can those rules change later?

Built for **Stellar Hacks: Full Orbit** (DoraHacks). Read-only, no API key,
no wallet, no cost. Runs on mainnet and testnet.

## Quick start

```sh
node src/cli.js analyze USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN
node src/cli.js analyze SAFE:<issuer> --testnet --md --out memo.md
node src/cli.js scout    # mainnet USDC vs the controlled testnet demo trio
node src/cli.js watch    # re-check watchlist.json, report score/flag changes
node --test              # unit tests (recorded fixtures, no network)
```

Node ≥ 20. There is nothing to install — `package.json` has zero
dependencies, by design: the whole agent is plain `fetch` against Horizon.

## What it checks (8 factors, 100 points)

| # | Factor | Max | What it means |
| --- | --- | ---: | --- |
| 1 | Freeze power (`auth_revocable`) | 20 | Issuer can freeze holder balances |
| 2 | Clawback power (`auth_clawback_enabled`) | 20 | Issuer can take tokens back out of your account |
| 3 | Approval gate (`auth_required`) | 10 | You need issuer approval just to hold it |
| 4 | Flag permanence (`auth_immutable` / issuer control) | 10 | Can the rules be tightened later? |
| 5 | Holder base (authorized trustlines) | 10 | How many people already trust it |
| 6 | Supply concentration | 10 | Top holder's share of issued supply |
| 7 | Liquidity vs XLM (order book + trades) | 10 | Can you actually exit? |
| 8 | Identity transparency (home domain / `stellar.toml`) | 10 | Is there a published identity to check? |

Verdict bands: **Low** <20 · **Moderate** 20–39 · **Elevated** 40–59 ·
**High** 60–79 · **Severe** 80–100.

Two subtleties the scoring handles explicitly:

- **Flags only matter if somebody can sign.** A locked issuer (total signer
  weight below its medium threshold) cannot exercise freeze/clawback/gate
  powers, so set-but-unusable flags score 0 — with the evidence saying why.
- **Multisig is not locked.** Mainnet USDC's master key has weight 0, but
  four active signers (threshold 2) can still freeze and change flags. The
  memo says so instead of calling it immutable.

## Live examples

Example memos live in [`examples/`](examples/) (Markdown + HTML + JSON +
screenshots), generated from live Horizon data on 2026-12-15:

| Asset | Network | Score | Reading |
| --- | --- | ---: | --- |
| USDC | mainnet | **28/100 Moderate** | 2.65M holders, deep liquidity, published TOML — but `auth_revocable=true`, so Circle's 2-of-4 multisig can still freeze balances |
| SAFE | testnet | **31/100 Moderate** | Immutable, no issuer powers at all; points come only from being tiny and unknown |
| FROZ | testnet | **80/100 Severe** | Approval gate + freeze power |
| CLAW | testnet | **90/100 Severe** | Freeze + clawback, 95% held by one account |

The demo trio is created by `tools/setup-testnet.mjs`: three friendbot-funded
testnet assets with deliberately different issuer powers — **SAFE**
(immutable, no powers), **FROZ** (approval gate + freeze), **CLAW** (freeze +
clawback) — plus a two-sided SAFE/XLM order book. The setup tool is also
zero-dependency: minimal Stellar XDR encoding and Ed25519 signing with
`node:crypto`, no SDK. Public addresses are recorded in
`examples/demo-assets.json`; the testnet secret seeds go to `.env.local`
(gitignored, worthless by construction). Re-run the script any time to
regenerate a fresh trio.

## Honest limitations

- **Horizon is legacy.** Stellar flags Horizon as deprecating in favour of
  Stellar RPC. For classic-asset reads (flags, trustlines, order book) it is
  still the straightforward public source, and every memo links to the exact
  Horizon record used. Soroban contract tokens are out of scope.
- **Holder concentration is sampled for large assets.** Horizon cannot rank
  holders by balance. When an asset has ≤200 holders the check is exact;
  above that the memo reports the sampled coverage and scores conservatively
  instead of pretending precision.
- **A score is not advice.** It measures issuer power and market structure,
  not whether an asset is a good investment. A low score on a tiny asset
  still means a tiny asset — holder base, liquidity, and transparency points
  keep that visible.

## How this was built (AI disclosure)

This project was built with an AI coding assistant (Muse) directed by the
author: the scoring model, code, tests, testnet demo assets, and this README
were produced in that collaboration during the hackathon period, then
verified live against Horizon mainnet and testnet. The concept ports the
author's earlier Solana token due-diligence agent
([long-tail-due-diligence](https://github.com/Abdunajh/long-tail-due-diligence))
to Stellar classic assets. All example scores in `examples/` are real outputs
from live data, not mock-ups.

## Layout

```
src/cli.js       analyze / scout / watch commands
src/analyze.js   orchestration: Horizon reads -> scored memo
src/horizon.js   read-only Horizon client + stellar.toml check
src/risk.js      pure 8-factor scoring (unit-tested on fixtures)
src/render.js    text / Markdown / HTML memo rendering
src/strkey.js    StrKey encode/decode (base32 + CRC16)
tools/setup-testnet.mjs  creates the SAFE/FROZ/CLAW demo trio
test/risk.test.js        9 unit tests
examples/        live memos + demo asset addresses + screenshots
watchlist.json   assets for `watch`
```
