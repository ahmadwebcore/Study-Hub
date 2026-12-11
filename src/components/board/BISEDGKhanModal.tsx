import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { BoardDesk } from './BoardDesk';
interface Props { isOpen: boolean; onClose: () => void; initialTab?: 'updates' | 'pairing'; defaultTab?: 'updates' | 'pairing'; }
export const BISEDGKhanModal: React.FC<Props> = ({ isOpen, onClose, initialTab, defaultTab = 'updates' }) => {
  const closeButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    const keydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab') return;
      const nodes = panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input');
      if (!nodes?.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown); previousFocus?.focus(); };
  }, [isOpen, onClose]);
  if (!isOpen) return null;
  return createPortal(<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3 sm:p-6">
    <div ref={panel} role="dialog" aria-modal="true" aria-label="BISE DG Khan board desk" className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-5 pt-14 shadow-xl sm:p-7 sm:pt-14">
      <button ref={closeButton} type="button" aria-label="Close board desk" onClick={onClose} className="absolute right-4 top-3 rounded-lg p-2 text-zinc-700 hover:bg-zinc-100"><X className="h-5 w-5" /></button>
      <BoardDesk key={initialTab || defaultTab} initialCategory={(initialTab || defaultTab) === 'pairing' ? 'schemes' : 'notices'} />
    </div>
  </div>, document.body);
};
