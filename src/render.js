const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function renderText(m) {
  const lines = [
    `${m.code} (${m.network}) — risk ${m.score}/100 · ${m.verdict}`,
    `Issuer: ${m.issuer}`,
    m.summary,
    '',
    ...m.factors.map((f) => `  ${String(f.points).padStart(2)}/${f.max}  ${f.label}\n       ${f.evidence}`),
    '',
    `Source: ${m.sources.asset}`,
  ];
  return lines.join('\n');
}

export function renderMd(m) {
  const rows = m.factors.map((f) => `| ${f.label} | ${f.points}/${f.max} | ${f.evidence} |`).join('\n');
  return `# ${m.code} — Stellar asset due-diligence memo

- **Network:** ${m.network}
- **Issuer:** \`${m.issuer}\`
- **Risk score:** **${m.score}/100 — ${m.verdict}** (0 = safest)
- **Generated:** ${m.generatedAt}

> ${m.summary}

| Factor | Points | Evidence (raw Horizon values) |
| --- | ---: | --- |
${rows}

## Sources

- Asset record: ${m.sources.asset}
- Issuer account: ${m.sources.issuerAccount}
${m.sources.toml ? `- stellar.toml: ${m.sources.toml}\n` : ''}
Method: 8-factor score over issuer flags, issuer control, holder base,
supply concentration, XLM liquidity, and identity transparency. Read-only
Horizon queries, no API key. A score is a starting point for due
diligence, not investment advice.
`;
}

export function renderHtml(m) {
  const rows = m.factors.map((f) => `
      <tr><td>${esc(f.label)}</td><td class="pts">${f.points}/${f.max}</td><td>${esc(f.evidence)}</td></tr>`).join('');
  const hue = m.score < 20 ? '#1a7f37' : m.score < 40 ? '#9a6700' : m.score < 60 ? '#bc4c00' : '#cf222e';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${esc(m.code)} — Stellar asset due diligence</title>
<style>
  body{font-family:system-ui,sans-serif;max-width:820px;margin:40px auto;padding:0 20px;color:#1f2328;background:#fff}
  .score{font-size:56px;font-weight:800;color:${hue}}
  .verdict{font-size:20px;font-weight:700;color:${hue}}
  table{border-collapse:collapse;width:100%;margin-top:20px}
  td,th{border:1px solid #d0d7de;padding:8px 10px;text-align:left;vertical-align:top;font-size:14px}
  .pts{white-space:nowrap;font-weight:700;text-align:right}
  code{word-break:break-all}
  .summary{background:#f6f8fa;border-left:4px solid ${hue};padding:12px 16px}
</style></head><body>
<h1>${esc(m.code)} <small>(${esc(m.network)})</small></h1>
<div class="score">${m.score}<small>/100</small></div>
<div class="verdict">${esc(m.verdict)} risk</div>
<p>Issuer: <code>${esc(m.issuer)}</code></p>
<p class="summary">${esc(m.summary)}</p>
<table><tr><th>Factor</th><th>Points</th><th>Evidence (raw Horizon values)</th></tr>${rows}
</table>
<p>Source: <a href="${esc(m.sources.asset)}">${esc(m.sources.asset)}</a> · Generated ${esc(m.generatedAt)}</p>
</body></html>
`;
}
