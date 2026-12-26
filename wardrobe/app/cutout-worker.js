import { infer } from './cutout-core.js';
onmessage = async ({ data: { id, rgba } }) => {
  try {
    const mask = await infer(rgba, p => postMessage({ id, progress: p }));
    postMessage({ id, mask }, [mask.buffer]);
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
