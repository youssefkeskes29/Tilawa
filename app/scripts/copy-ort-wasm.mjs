#!/usr/bin/env node
// Copies the onnxruntime-web WASM runtime into public/ort/ so the web build
// serves it from the app's own origin (/ort/...) and never from a CDN.
//   ort.wasm.min.js             UMD build of the WASM-only runtime (sets window.ort)
//   ort-wasm-simd-threaded.mjs  Emscripten glue it imports from env.wasm.wasmPaths
//   ort-wasm-simd-threaded.wasm the runtime itself (~15 MB)
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(appRoot, 'node_modules', 'onnxruntime-web', 'dist');
const dest = join(appRoot, 'public', 'ort');
const FILES = ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'];

if (!existsSync(src)) {
  console.warn('[copy-ort-wasm] onnxruntime-web not installed, skipped');
  process.exit(0);
}
mkdirSync(dest, { recursive: true });
for (const f of FILES) {
  copyFileSync(join(src, f), join(dest, f));
  console.log(`[copy-ort-wasm] ${f} (${statSync(join(dest, f)).size} bytes)`);
}
