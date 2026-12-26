// Runs the U2-Net-P segmentation model. Loaded by the worker, or directly if workers are unavailable.
import * as ort from './vendor/ort.mjs';

// vendor/ort.mjs also imports ort-wasm-simd-threaded.mjs from its own folder.
const FILES = [['./vendor/ort.wasm', 11210254], ['./vendor/u2netp.onnx', 4574861]];
const SIZE = 320;
let ready;

async function grab(path, tick) {
  const res = await fetch(new URL(path, import.meta.url));
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  if (!res.body) { const b = new Uint8Array(await res.arrayBuffer()); tick(b.length); return b; }
  const reader = res.body.getReader(), parts = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); n += value.length; tick(value.length);
  }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export function load(onProgress = () => {}) {
  return ready ??= (async () => {
    const total = FILES.reduce((a, f) => a + f[1], 0); let got = 0;
    const [wasm, model] = await Promise.all(FILES.map(f => grab(f[0], n => onProgress(Math.min(1, (got += n) / total)))));
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmBinary = wasm.buffer;
    return ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  })().catch(e => { ready = null; throw e; });
}

// rgba: 320x320 RGBA bytes. Returns a 320x320 mask, 0 to 1.
export async function infer(rgba, onProgress) {
  const s = await load(onProgress), n = SIZE * SIZE, x = new Float32Array(n * 3);
  let max = 1; for (let i = 0; i < n * 4; i++) if (i % 4 < 3 && rgba[i] > max) max = rgba[i];
  const mean = [.485, .456, .406], std = [.229, .224, .225];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[c * n + i] = (rgba[i * 4 + c] / max - mean[c]) / std[c];
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, SIZE, SIZE]) }, [s.outputNames[0]]);
  const m = Float32Array.from(out[s.outputNames[0]].data);
  let lo = Infinity, hi = -Infinity; for (const v of m) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < m.length; i++) m[i] = (m[i] - lo) / (hi - lo || 1);
  return m;
}
