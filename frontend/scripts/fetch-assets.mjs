// Self-hosts the MediaPipe assets so the app never loads them from a CDN:
//   1. copies the WASM runtime from node_modules into public/wasm/
//   2. downloads the hand landmarker model into public/models/ (once)
// Runs automatically on `npm install` (postinstall). Both folders are git-ignored.
//
// Set SKIP_MODEL_DOWNLOAD=1 to skip step 2 (CI does this; tests don't need the model).

import { copyFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
// We use the classic (non-ES-module) loader: FilesetResolver.forVisionTasks(base, false).
const WASM_FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const wasmOut = join(root, 'public', 'wasm');
const modelOut = join(root, 'public', 'models', 'hand_landmarker.task');

async function exists(path) {
  try {
    return (await stat(path)).size > 0;
  } catch {
    return false;
  }
}

async function copyWasm() {
  const require = createRequire(import.meta.url);
  // The main entry sits at the package root (works with hoisted workspaces).
  const pkgDir = dirname(require.resolve('@mediapipe/tasks-vision'));
  await mkdir(wasmOut, { recursive: true });
  for (const file of WASM_FILES) {
    await copyFile(join(pkgDir, 'wasm', file), join(wasmOut, file));
  }
  console.log(`[fetch-assets] copied ${WASM_FILES.length} wasm files -> public/wasm/`);
}

async function downloadModel() {
  if (process.env.SKIP_MODEL_DOWNLOAD === '1') {
    console.log('[fetch-assets] SKIP_MODEL_DOWNLOAD=1, not downloading model');
    return;
  }
  if (await exists(modelOut)) {
    console.log('[fetch-assets] model already present');
    return;
  }
  console.log(`[fetch-assets] downloading ${MODEL_URL}`);
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`model download failed: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  await mkdir(dirname(modelOut), { recursive: true });
  await writeFile(modelOut, bytes);
  console.log(`[fetch-assets] saved model (${(bytes.length / 1e6).toFixed(1)} MB)`);
}

try {
  await copyWasm();
  await downloadModel();
} catch (err) {
  // Don't break `npm install` when offline; the app shows an error if assets are missing.
  console.warn(`[fetch-assets] WARNING: ${err.message}. Re-run: npm run fetch-assets -w frontend`);
}
