// Read-only Horizon client. No SDK, no API key, plain fetch.
// Horizon is flagged legacy/deprecating in favour of Stellar RPC; for
// classic-asset reads (flags, trustlines, order book) it remains the
// straightforward public source, and every memo links back to it.

export const NETWORKS = {
  mainnet: 'https://horizon.stellar.org',
  testnet: 'https://horizon-testnet.stellar.org',
};

async function fetchJson(url, { timeoutMs = 20000 } = {}) {
  // Horizon (testnet especially) drops sockets often enough that a
  // read-only GET is worth retrying a few times.
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'stellar-asset-due-diligence/1.0' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Horizon ${res.status} for ${url}`);
      return await res.json();
    } catch (err) {
      if (attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
}

export function assetParams(prefix, code, issuer) {
  const type = code.length <= 4 ? 'credit_alphanum4' : 'credit_alphanum12';
  return `${prefix}_asset_type=${type}&${prefix}_asset_code=${encodeURIComponent(code)}&${prefix}_asset_issuer=${issuer}`;
}

export class Horizon {
  constructor(network = 'mainnet') {
    if (!NETWORKS[network]) throw new Error(`Unknown network: ${network} (use mainnet|testnet)`);
    this.network = network;
    this.base = NETWORKS[network];
  }

  url(path) { return `${this.base}${path}`; }

  async getAsset(code, issuer) {
    const data = await fetchJson(this.url(`/assets?asset_code=${encodeURIComponent(code)}&asset_issuer=${issuer}`));
    return data?._embedded?.records?.[0] ?? null;
  }

  async getAccount(accountId) {
    return fetchJson(this.url(`/accounts/${accountId}`));
  }

  async getOrderBookVsXlm(code, issuer) {
    const q = `${assetParams('selling', code, issuer)}&buying_asset_type=native&limit=200`;
    return fetchJson(this.url(`/order_book?${q}`));
  }

  async getRecentTradesVsXlm(code, issuer, limit = 50) {
    const q = `${assetParams('base', code, issuer)}&counter_asset_type=native&limit=${limit}&order=desc`;
    const data = await fetchJson(this.url(`/trades?${q}`));
    return data?._embedded?.records ?? [];
  }

  // Horizon cannot rank holders by balance. We fetch up to `limit` holder
  // accounts; scoring treats the result as exact only when that covers
  // every holder, and says so in the evidence either way.
  async getHolders(code, issuer, limit = 200) {
    const q = `asset=${encodeURIComponent(code)}:${issuer}&limit=${limit}`;
    const data = await fetchJson(this.url(`/accounts?${q}`));
    const records = data?._embedded?.records ?? [];
    const balances = [];
    for (const rec of records) {
      const bal = (rec.balances ?? []).find(
        (b) => b.asset_code === code && b.asset_issuer === issuer,
      );
      if (bal) balances.push({ account: rec.account_id, balance: Number(bal.balance) });
    }
    return balances;
  }
}

// stellar.toml transparency check: does the issuer's home domain publish
// a TOML, and does it mention this asset?
export async function checkToml(homeDomain, code, issuer) {
  if (!homeDomain) return { homeDomain: null, reachable: false, mentionsAsset: false, url: null };
  const url = `https://${homeDomain}/.well-known/stellar.toml`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'stellar-asset-due-diligence/1.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { homeDomain, reachable: false, mentionsAsset: false, url, status: res.status };
    const text = await res.text();
    return {
      homeDomain,
      reachable: true,
      mentionsAsset: text.includes(code) && text.includes(issuer),
      url,
    };
  } catch (err) {
    return { homeDomain, reachable: false, mentionsAsset: false, url, error: String(err.message ?? err) };
  }
}
