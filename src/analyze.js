import { Horizon, checkToml } from './horizon.js';
import { scoreAsset } from './risk.js';
import { isValidAccountId } from './strkey.js';

export function parseAssetId(text) {
  const [code, issuer] = String(text).split(':');
  if (!code || !/^[A-Za-z0-9]{1,12}$/.test(code)) {
    throw new Error(`Invalid asset code in "${text}" — expected CODE:ISSUER`);
  }
  if (!issuer || !isValidAccountId(issuer)) {
    throw new Error(`Invalid issuer in "${text}" — expected a G... account id with valid checksum`);
  }
  return { code, issuer };
}

export async function analyzeAsset(code, issuer, network = 'mainnet') {
  const horizon = new Horizon(network);
  const asset = await horizon.getAsset(code, issuer);
  if (!asset) {
    throw new Error(`Asset ${code}:${issuer} not found on ${network} Horizon (${horizon.base})`);
  }
  const [issuerAccount, orderBook, trades, holders] = await Promise.all([
    horizon.getAccount(issuer),
    horizon.getOrderBookVsXlm(code, issuer).catch(() => null),
    horizon.getRecentTradesVsXlm(code, issuer).catch(() => []),
    horizon.getHolders(code, issuer).catch(() => []),
  ]);
  const toml = await checkToml(issuerAccount?.home_domain, code, issuer);
  const result = scoreAsset({ asset, issuerAccount, orderBook, trades, holders, toml });
  return {
    code,
    issuer,
    network,
    generatedAt: new Date().toISOString(),
    sources: {
      asset: horizon.url(`/assets?asset_code=${code}&asset_issuer=${issuer}`),
      issuerAccount: horizon.url(`/accounts/${issuer}`),
      orderBook: horizon.url('/order_book'),
      toml: toml.url,
    },
    flags: asset.flags,
    ...result,
  };
}
