#!/usr/bin/env node
// Stellar Asset Due-Diligence Agent
//   analyze CODE:ISSUER [--network mainnet|testnet] [--json|--md|--html] [--out file]
//   scout               compare mainnet USDC with the testnet demo trio
//   watch               re-check watchlist.json, report score/flag changes
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { analyzeAsset, parseAssetId } from './analyze.js';
import { renderText, renderMd, renderHtml } from './render.js';

const USDC = 'USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN';

function parseArgs(argv) {
  const opts = { network: 'mainnet', format: 'text' };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--network') opts.network = argv[++i];
    else if (a === '--testnet') opts.network = 'testnet';
    else if (a === '--json') opts.format = 'json';
    else if (a === '--md') opts.format = 'md';
    else if (a === '--html') opts.format = 'html';
    else if (a === '--out') opts.out = argv[++i];
    else positional.push(a);
  }
  return { opts, positional };
}

function render(memo, format) {
  if (format === 'json') return JSON.stringify(memo, null, 2);
  if (format === 'md') return renderMd(memo);
  if (format === 'html') return renderHtml(memo);
  return renderText(memo);
}

async function emit(text, out) {
  if (out) { await writeFile(out, text); console.log(`Wrote ${out}`); }
  else console.log(text);
}

async function cmdAnalyze(positional, opts) {
  if (!positional[0]) throw new Error('Usage: analyze CODE:ISSUER [--network mainnet|testnet]');
  const { code, issuer } = parseAssetId(positional[0]);
  const memo = await analyzeAsset(code, issuer, opts.network);
  await emit(render(memo, opts.format), opts.out);
}

async function cmdScout() {
  const targets = [{ id: USDC, network: 'mainnet', note: 'real mainnet stablecoin' }];
  const demoPath = new URL('../examples/demo-assets.json', import.meta.url);
  if (existsSync(demoPath)) {
    const demo = JSON.parse(await readFile(demoPath, 'utf8'));
    for (const a of demo.assets) targets.push({ id: `${a.code}:${a.issuer}`, network: 'testnet', note: a.note });
  }
  console.log('Scout — same scoring engine, real asset vs controlled testnet cases\n');
  for (const t of targets) {
    const { code, issuer } = parseAssetId(t.id);
    const m = await analyzeAsset(code, issuer, t.network);
    console.log(`${m.code.padEnd(6)} ${t.network.padEnd(8)} ${String(m.score).padStart(3)}/100  ${m.verdict.padEnd(9)} ${t.note}`);
    console.log(`       ${m.summary}`);
  }
}

async function cmdWatch() {
  const listPath = new URL('../watchlist.json', import.meta.url);
  const snapPath = new URL('../data/last-watch.json', import.meta.url);
  const list = JSON.parse(await readFile(listPath, 'utf8'));
  const prev = existsSync(snapPath) ? JSON.parse(await readFile(snapPath, 'utf8')) : {};
  const next = {};
  let changes = 0;
  for (const entry of list) {
    const { code, issuer } = parseAssetId(entry.id);
    const m = await analyzeAsset(code, issuer, entry.network ?? 'mainnet');
    next[entry.id] = { score: m.score, verdict: m.verdict, flags: m.flags, at: m.generatedAt };
    const before = prev[entry.id];
    if (!before) {
      console.log(`${m.code}: ${m.score}/100 ${m.verdict} (first snapshot)`);
    } else if (before.score !== m.score || JSON.stringify(before.flags) !== JSON.stringify(m.flags)) {
      changes++;
      console.log(`${m.code}: CHANGED ${before.score} -> ${m.score}/100 (${before.verdict} -> ${m.verdict}) flags ${JSON.stringify(before.flags)} -> ${JSON.stringify(m.flags)}`);
    } else {
      console.log(`${m.code}: ${m.score}/100 ${m.verdict} (unchanged)`);
    }
  }
  await writeFile(snapPath, JSON.stringify(next, null, 2));
  console.log(changes ? `\n${changes} change(s) since last watch.` : '\nNo changes since last watch.');
}

const [command, ...rest] = process.argv.slice(2);
const { opts, positional } = parseArgs(rest);
try {
  if (command === 'analyze') await cmdAnalyze(positional, opts);
  else if (command === 'scout') await cmdScout();
  else if (command === 'watch') await cmdWatch();
  else {
    console.log('Usage:\n  node src/cli.js analyze CODE:ISSUER [--network mainnet|testnet] [--json|--md|--html] [--out file]\n  node src/cli.js scout\n  node src/cli.js watch');
    process.exit(command ? 1 : 0);
  }
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
