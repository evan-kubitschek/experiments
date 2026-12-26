import { useEffect, useState } from 'react';

/** Claude, when the page is open on claude.ai. Anywhere else this is null and the features that need it stay hidden. */
interface Sample { json(input: string, o?: object): Promise<unknown>; limits(): Promise<{ images?: boolean; webSearch?: boolean }> }
const use = (window as { claude?: { use?: (n: string) => Promise<unknown> } }).claude?.use;
export const onClaude = !!use;
let got: Promise<Sample | null> | null = null;
export function useClaude() {
  const [c, set] = useState<{ ask: Sample['json']; images: boolean; search: boolean } | null>(null);
  useEffect(() => {
    if (!use) return; let on = true;
    (got ??= use('sample').catch(() => null) as Promise<Sample | null>).then(async s => { if (!s) return; const l = await s.limits().catch(() => ({} as { images?: boolean; webSearch?: boolean })); if (on) set({ ask: (i, o) => s.json(i, o), images: !!l.images, search: !!l.webSearch }); });
    return () => { on = false; };
  }, []);
  return c;
}
export const claudeTrouble = (e: unknown) => { const c = (e as { code?: string } | null)?.code; return c === 'rate_limited' ? 'Claude is busy or you’ve reached a usage limit. Try again later.' : c === 'not_granted' ? 'Claude isn’t allowed on this page yet.' : 'That didn’t work. Try again in a moment.'; };
