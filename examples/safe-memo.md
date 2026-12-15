# SAFE — Stellar asset due-diligence memo

- **Network:** testnet
- **Issuer:** `GCRHIQEDCVJPVH22BT5QRU4F4AWKUPRTRDKADHSKP6AMNRGQ2K3F46IS`
- **Risk score:** **31/100 — Moderate** (0 = safest)
- **Generated:** 2026-12-15T03:02:38.112Z

> The issuer cannot freeze, claw back, or gate this asset, and that is locked in.

| Factor | Points | Evidence (raw Horizon values) |
| --- | ---: | --- |
| Freeze power (auth_revocable) | 0/20 | auth_revocable=false — the issuer cannot freeze your balance |
| Clawback power (auth_clawback_enabled) | 0/20 | auth_clawback_enabled=false — the issuer cannot claw tokens back |
| Approval gate (auth_required) | 0/10 | auth_required=false — anyone can open a trustline and hold it |
| Flag permanence (auth_immutable / issuer control) | 0/10 | auth_immutable=true — issuer flags are locked forever, the rules cannot change |
| Holder base (authorized trustlines) | 10/10 | 2 authorized trustline(s) |
| Supply concentration | 6/10 | top holder holds 60.0% of 1,000 issued (all 2 holders checked) |
| Liquidity vs XLM (order book + trades) | 5/10 | two-sided book (45 bid / 100 ask units) but last trade unknown |
| Identity transparency (home domain / stellar.toml) | 10/10 | issuer has no home domain — no published identity to check |

## Sources

- Asset record: https://horizon-testnet.stellar.org/assets?asset_code=SAFE&asset_issuer=GCRHIQEDCVJPVH22BT5QRU4F4AWKUPRTRDKADHSKP6AMNRGQ2K3F46IS
- Issuer account: https://horizon-testnet.stellar.org/accounts/GCRHIQEDCVJPVH22BT5QRU4F4AWKUPRTRDKADHSKP6AMNRGQ2K3F46IS

Method: 8-factor score over issuer flags, issuer control, holder base,
supply concentration, XLM liquidity, and identity transparency. Read-only
Horizon queries, no API key. A score is a starting point for due
diligence, not investment advice.
