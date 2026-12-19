#!/usr/bin/env node
// Puts the model + data files into assets/model and creates the .bin copies of
// the JSON files (so Metro ships them as assets instead of parsing ~15 MB of
// JSON into the JS bundle).
//
// Source, in order: the local cache ../assets-cache (or
// $QURAN_AUDIO_ASSETS_CACHE), else https://huggingface.co/muhdur/tilawi-fastconformer-quran.
// Every file with a known SHA-256 is verified; a mismatch aborts.
//
// Usage: npm run fetch-assets [-- --force]
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, '..');
const outDir = join(appRoot, 'assets', 'model');
const cacheDir = resolve(process.env.QURAN_AUDIO_ASSETS_CACHE ?? join(appRoot, '..', 'assets-cache'));
const HF_BASE = 'https://huggingface.co/muhdur/tilawi-fastconformer-quran/resolve/main/';
const force = process.argv.includes('--force');

const FILES = ['fastconformer_full_mixed.onnx', 'vocab.json', 'quran_ctc_tokens.json', 'quran.json', 'TANZIL-NOTICE.txt'];
const BIN_COPIES = { 'vocab.json': 'vocab.bin', 'quran_ctc_tokens.json': 'quran_ctc_tokens.bin', 'quran.json': 'quran.bin' };
// Fallback hashes (measured on the cached files) used when SHA256SUMS is unavailable.
const KNOWN_SHA256 = {
  'fastconformer_full_mixed.onnx': '4767182cd92975869f81a7e32700b14ca2b04e8dc97a15ff220a8697f4639488',
  'vocab.json': 'c55877f3bff8bc3aaefc160e8c2fb88cb349088d092513d40210ccfe535e671b',
  'quran_ctc_tokens.json': '96aa32d188d075598536fcbb936dc793466fce2a8da331e48f15932022f4dce8',
  'quran.json': '6e6f31f642c701b49a1ba090311ca4c7a97c6a5b79a302712dff815a9d7b3d03',
};

function sha256(file) {
  return new Promise((ok, ko) => {
    const h = createHash('sha256');
    createReadStream(file).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', ko);
  });
}

function parseSums(text) {
  const sums = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/i);
    if (m) sums[m[2].trim()] = m[1].toLowerCase();
  }
  return sums;
}

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(dest, buf);
  return buf.length;
}

async function loadSums() {
  const local = join(cacheDir, 'SHA256SUMS');
  if (existsSync(local)) return { ...KNOWN_SHA256, ...parseSums(readFileSync(local, 'utf8')) };
  try {
    const res = await fetch(HF_BASE + 'SHA256SUMS', { redirect: 'follow' });
    if (res.ok) return { ...KNOWN_SHA256, ...parseSums(await res.text()) };
  } catch {
    /* offline: use the embedded hashes */
  }
  return { ...KNOWN_SHA256 };
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const sums = await loadSums();
  const useCache = existsSync(cacheDir);
  console.log(`[fetch-assets] source: ${useCache ? cacheDir : HF_BASE}`);

  for (const name of FILES) {
    const dest = join(outDir, name);
    const expected = sums[name];
    if (!force && existsSync(dest) && (!expected || (await sha256(dest)) === expected)) {
      console.log(`  ok      ${name} (already present${expected ? ', sha256 verified' : ''})`);
      continue;
    }
    const cached = join(cacheDir, name);
    if (useCache && existsSync(cached)) {
      copyFileSync(cached, dest);
      console.log(`  copied  ${name} (${statSync(dest).size} bytes)`);
    } else {
      const n = await download(HF_BASE + encodeURIComponent(name), dest);
      console.log(`  fetched ${name} (${n} bytes)`);
    }
    if (expected) {
      const got = await sha256(dest);
      if (got !== expected) throw new Error(`sha256 mismatch for ${name}: expected ${expected}, got ${got}`);
      console.log(`          sha256 verified`);
    }
  }

  for (const [json, bin] of Object.entries(BIN_COPIES)) {
    const src = join(outDir, json);
    const dest = join(outDir, bin);
    if (!force && existsSync(dest) && statSync(dest).size === statSync(src).size) {
      console.log(`  ok      ${bin}`);
      continue;
    }
    copyFileSync(src, dest);
    console.log(`  wrote   ${bin} (${statSync(dest).size} bytes)`);
  }
  console.log('[fetch-assets] done');
}

main().catch((e) => {
  console.error('[fetch-assets] FAILED:', e.message ?? e);
  process.exit(1);
});
