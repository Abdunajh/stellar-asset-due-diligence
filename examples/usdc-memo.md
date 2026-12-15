# USDC — Stellar asset due-diligence memo

- **Network:** mainnet
- **Issuer:** `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`
- **Risk score:** **28/100 — Moderate** (0 = safest)
- **Generated:** 2026-12-15T03:02:29.756Z

> The issuer can still freeze your balance.

| Factor | Points | Evidence (raw Horizon values) |
| --- | ---: | --- |
| Freeze power (auth_revocable) | 20/20 | auth_revocable=true — the issuer can freeze holder balances (multisig: 2-of-4 active signers must agree) |
| Clawback power (auth_clawback_enabled) | 0/20 | auth_clawback_enabled=false — the issuer cannot claw tokens back |
| Approval gate (auth_required) | 0/10 | auth_required=false — anyone can open a trustline and hold it |
| Flag permanence (auth_immutable / issuer control) | 6/10 | auth_immutable=false, master key weight 0 but 4 active signers (threshold 2) can still change the flags |
| Holder base (authorized trustlines) | 0/10 | 2,648,522 authorized trustline(s) |
| Supply concentration | 2/10 | Horizon cannot rank holders by balance; sampled 200 of 2,648,522 holders covering 0.00% of supply — concentration not fully measurable, scored conservatively |
| Liquidity vs XLM (order book + trades) | 0/10 | two-sided XLM book, 2,507,996.794 bid / 165,774.589 ask units in top 200 levels, last trade 2026-12-15 |
| Identity transparency (home domain / stellar.toml) | 0/10 | stellar.toml at https://circle.com/.well-known/stellar.toml lists this asset code + issuer |

## Sources

- Asset record: https://horizon.stellar.org/assets?asset_code=USDC&asset_issuer=GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN
- Issuer account: https://horizon.stellar.org/accounts/GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN
- stellar.toml: https://circle.com/.well-known/stellar.toml

Method: 8-factor score over issuer flags, issuer control, holder base,
supply concentration, XLM liquidity, and identity transparency. Read-only
Horizon queries, no API key. A score is a starting point for due
diligence, not investment advice.
