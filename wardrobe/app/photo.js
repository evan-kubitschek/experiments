// Turns a phone photo into a standard product picture: background removed, centred, same size every time.
// The result is transparent; the page paints the one shared background behind every item.
const S = 320, FRAME = 1000, FILL = .86;
export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Could not save the picture')), type, q));

let worker, seq = 0; const waiting = new Map();
function viaWorker(rgba, onProgress) {
  worker ??= (() => {
    const w = new Worker(new URL('./cutout-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => {
      const job = waiting.get(data.id); if (!job) return;
      if (data.progress != null) return job.onProgress?.(data.progress);
      waiting.delete(data.id); data.error ? job.no(new Error(data.error)) : job.ok(data.mask);
    };
    w.onerror = () => { for (const j of waiting.values()) j.no(new Error('worker')); waiting.clear(); };
    return w;
  })();
  return new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no, onProgress }); worker.postMessage({ id, rgba }); });
}
async function segment(rgba, onProgress) {
  try { return await viaWorker(rgba, onProgress); }
  catch { return (await import('./cutout-core.js')).infer(rgba, onProgress); }   // no worker here: run on the page
}

export async function readPhoto(file, max = 1600) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw new Error('This browser can’t read that file. Save it as a JPEG or PNG and add it again.'); }
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = canvas(Math.round(bmp.width * k), Math.round(bmp.height * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return c;
}
export function rotate(src) {
  const c = canvas(src.height, src.width), g = c.getContext('2d');
  g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0); return c;
}

// Drop stray blobs (a sock on the floor, a shadow), but keep pairs such as shoes.
function dropSpecks(m) {
  const seen = new Uint8Array(S * S), groups = [];
  for (let i = 0; i < m.length; i++) {
    if (seen[i] || m[i] < .3) continue;
    const g = [i]; seen[i] = 1;
    for (let k = 0; k < g.length; k++) {
      const p = g[k], x = p % S;
      for (const q of [x && p - 1, x < S - 1 && p + 1, p - S, p + S])
        if (q !== false && q >= 0 && q < m.length && !seen[q] && m[q] >= .3) { seen[q] = 1; g.push(q); }
    }
    groups.push(g);
  }
  const big = Math.max(0, ...groups.map(g => g.length));
  for (const g of groups) if (g.length < big * .06) for (const p of g) m[p] = 0;
}

// Returns a canvas the size of the photo whose alpha channel is the mask.
export async function makeMask(photo, onProgress) {
  const small = canvas(S, S), sg = small.getContext('2d', { willReadFrequently: true });
  sg.imageSmoothingQuality = 'high'; sg.drawImage(photo, 0, 0, S, S);
  const m = await segment(sg.getImageData(0, 0, S, S).data, onProgress);
  dropSpecks(m);
  const id = sg.createImageData(S, S); for (let i = 0; i < m.length; i++) id.data[i * 4 + 3] = m[i] * 255;
  sg.putImageData(id, 0, 0);
  const full = canvas(photo.width, photo.height), g = full.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, full.width, full.height);
  const d = g.getImageData(0, 0, full.width, full.height);
  for (let i = 3; i < d.data.length; i += 4) { const t = Math.min(1, Math.max(0, (d.data[i] / 255 - .4) / .4)); d.data[i] = 255 * t * t * (3 - 2 * t); }
  g.putImageData(d, 0, 0);
  return full;
}

export function applyMask(photo, mask) {
  const c = canvas(photo.width, photo.height), g = c.getContext('2d');
  g.drawImage(mask, 0, 0); g.globalCompositeOperation = 'source-in'; g.drawImage(photo, 0, 0); return c;
}

export function frame(photo, mask) {
  const cut = applyMask(photo, mask), w = cut.width, h = cut.height;
  const a = mask.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (a[(y * w + x) * 4 + 3] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0 || (x1 - x0) * (y1 - y0) < w * h * .004) return null;       // found nothing
  const bw = x1 - x0 + 2, bh = y1 - y0 + 2, k = FRAME * FILL / Math.max(bw, bh);
  const out = canvas(FRAME, FRAME), g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(cut, x0, y0, bw, bh, (FRAME - bw * k) / 2, (FRAME - bh * k) / 2, bw * k, bh * k);
  return out;
}
// WebP where the browser can write it; Safari returns PNG, which also keeps transparency.
export const saveCut = c => toBlob(c, 'image/webp', .88);
