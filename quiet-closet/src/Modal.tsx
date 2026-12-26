import { useEffect, useRef, type ReactNode } from 'react';

/** A native dialog. It takes focus itself, closes on Escape or a backdrop click, and hands focus back to whatever opened it. */
export function Modal({ open, onClose, label, className = '', children }: { open: boolean; onClose: () => void; label: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), from = useRef<HTMLElement | null>(null), down = useRef(false);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) { from.current = document.activeElement as HTMLElement; d.showModal(); d.scrollTop = 0; d.focus({ preventScroll: true }); }
    if (!open && d.open) { d.close(); const back = from.current?.isConnected ? from.current : document.querySelector<HTMLElement>('[role=tab][aria-selected=true]'); back?.focus({ preventScroll: true }); }
  }, [open]);
  const outside = (e: React.PointerEvent | React.MouseEvent) => { const r = ref.current!.getBoundingClientRect(); return e.target === ref.current && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  return <dialog ref={ref} tabIndex={-1} aria-label={label} className={className} onCancel={e => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }} onClose={e => { if (e.target === e.currentTarget && open) onClose(); }}
    onPointerDown={e => { down.current = outside(e); }} onClick={e => { if (down.current && outside(e)) onClose(); down.current = false; }}>{children}</dialog>;
}
export const CloseButton = ({ onClick }: { onClick: () => void }) => <button type="button" className="close" aria-label="Close" onClick={onClick}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3l14 14M17 3L3 17" /></svg></button>;
