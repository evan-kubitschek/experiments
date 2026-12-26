import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { startSync, type Closet, type Docs, type SyncState } from './sync';

const BASE = 'quiet-closet-synced-v1';
const readBase = (): Docs | null => { try { const b = JSON.parse(localStorage.getItem(BASE) ?? 'null'); return b && typeof b === 'object' ? b : null; } catch { return null; } };

/** `save` writes the whole closet to this browser and says whether it worked. */
export function useSync(closet: Closet, apply: (c: Closet) => void, swapPhoto: (from: string, to: string) => void, save: (c: Closet) => boolean): SyncState {
  const claude = (window as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
  const [status, setStatus] = useState<SyncState>(() => (!claude?.use ? 'local' : readBase() ? 'saving' : 'opening'));
  const now = useRef({ closet, apply, swapPhoto, save }); now.current = { closet, apply, swapPhoto, save };
  const sync = useRef<ReturnType<typeof startSync> | null>(null);
  useEffect(() => {
    if (!claude?.use) return;
    const s = sync.current = startSync({
      use: n => claude.use!(n), get: () => now.current.closet, base: readBase(), status: setStatus,
      apply: c => flushSync(() => now.current.apply(c)), swapPhoto: (a, b) => flushSync(() => now.current.swapPhoto(a, b)),
      // the closet goes first: a newer base beside an older closet would read as things removed here
      saveBase: b => { if (now.current.save(now.current.closet)) try { localStorage.setItem(BASE, JSON.stringify(b)); } catch { /* the older base still merges safely */ } },
    });
    const hide = () => { if (document.visibilityState === 'hidden') s.flush(); };
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); s.stop(); };
  }, []);
  useEffect(() => { sync.current?.changed(); }, [closet.pieces, closet.outfits, closet.wishes, closet.prefs, closet.hidden]);
  return status;
}
