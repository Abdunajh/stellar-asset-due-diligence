# FROZ — Stellar asset due-diligence memo

- **Network:** testnet
- **Issuer:** `GAQBX6XGL7ARTNMXK2XXMTVWTC6POMMJZYSZDJBCS2RWJCV4F7LH7NUB`
- **Risk score:** **80/100 — Severe** (0 = safest)
- **Generated:** 2026-12-15T03:02:47.457Z

> The issuer can still freeze your balance, refuse you a trustline.

| Factor | Points | Evidence (raw Horizon values) |
| --- | ---: | --- |
| Freeze power (auth_revocable) | 20/20 | auth_revocable=true — the issuer can freeze holder balances |
| Clawback power (auth_clawback_enabled) | 0/20 | auth_clawback_enabled=false — the issuer cannot claw tokens back |
| Approval gate (auth_required) | 10/10 | auth_required=true — you need issuer approval before you can hold this asset |
| Flag permanence (auth_immutable / issuer control) | 10/10 | auth_immutable=false and the issuer key is live — flags can be tightened later |
| Holder base (authorized trustlines) | 10/10 | 2 authorized trustline(s) |
| Supply concentration | 10/10 | top holder holds 90.0% of 1,000 issued (all 2 holders checked) |
| Liquidity vs XLM (order book + trades) | 10/10 | no XLM order book and no recent trades — you may not be able to exit |
| Identity transparency (home domain / stellar.toml) | 10/10 | issuer has no home domain — no published identity to check |

## Sources

- Asset record: https://horizon-testnet.stellar.org/assets?asset_code=FROZ&asset_issuer=GAQBX6XGL7ARTNMXK2XXMTVWTC6POMMJZYSZDJBCS2RWJCV4F7LH7NUB
- Issuer account: https://horizon-testnet.stellar.org/accounts/GAQBX6XGL7ARTNMXK2XXMTVWTC6POMMJZYSZDJBCS2RWJCV4F7LH7NUB

Method: 8-factor score over issuer flags, issuer control, holder base,
supply concentration, XLM liquidity, and identity transparency. Read-only
Horizon queries, no API key. A score is a starting point for due
diligence, not investment advice.
