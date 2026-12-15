# CLAW — Stellar asset due-diligence memo

- **Network:** testnet
- **Issuer:** `GCEATK4VL7BQXTPTK4FIYC3PVKUKGNA5VMGAB4NZP754COQC5PIQN335`
- **Risk score:** **90/100 — Severe** (0 = safest)
- **Generated:** 2026-12-15T03:02:56.340Z

> The issuer can still freeze your balance, claw tokens back out of your account.

| Factor | Points | Evidence (raw Horizon values) |
| --- | ---: | --- |
| Freeze power (auth_revocable) | 20/20 | auth_revocable=true — the issuer can freeze holder balances |
| Clawback power (auth_clawback_enabled) | 20/20 | auth_clawback_enabled=true — the issuer can take tokens back out of your account |
| Approval gate (auth_required) | 0/10 | auth_required=false — anyone can open a trustline and hold it |
| Flag permanence (auth_immutable / issuer control) | 10/10 | auth_immutable=false and the issuer key is live — flags can be tightened later |
| Holder base (authorized trustlines) | 10/10 | 2 authorized trustline(s) |
| Supply concentration | 10/10 | top holder holds 95.0% of 1,000 issued (all 2 holders checked) |
| Liquidity vs XLM (order book + trades) | 10/10 | no XLM order book and no recent trades — you may not be able to exit |
| Identity transparency (home domain / stellar.toml) | 10/10 | issuer has no home domain — no published identity to check |

## Sources

- Asset record: https://horizon-testnet.stellar.org/assets?asset_code=CLAW&asset_issuer=GCEATK4VL7BQXTPTK4FIYC3PVKUKGNA5VMGAB4NZP754COQC5PIQN335
- Issuer account: https://horizon-testnet.stellar.org/accounts/GCEATK4VL7BQXTPTK4FIYC3PVKUKGNA5VMGAB4NZP754COQC5PIQN335

Method: 8-factor score over issuer flags, issuer control, holder base,
supply concentration, XLM liquidity, and identity transparency. Read-only
Horizon queries, no API key. A score is a starting point for due
diligence, not investment advice.
