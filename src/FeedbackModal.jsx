import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CircleAlert, CheckCircle2, X } from 'lucide-react';

export default function FeedbackModal({ open, status = 'success', title, message, onClose }) {
  const isError = status === 'error';
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === 'Tab') {
        const buttons = dialogRef.current?.querySelectorAll('button:not(:disabled)');
        if (!buttons?.length) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  return <AnimatePresence>
    {open && <motion.div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#211f1a]/55 p-5 backdrop-blur-sm" role="presentation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="feedback-modal-title" aria-describedby="feedback-modal-message" className="relative w-full max-w-[470px] border border-[#dcd6c9] bg-[#fbf9f4] p-7 shadow-[0_30px_100px_rgba(0,0,0,.25)] sm:p-10" initial={{ opacity: 0, y: 16, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: .98 }} transition={{ duration: .24, ease: [.22, 1, .36, 1] }}>
        <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Close message" className="absolute right-4 top-4 grid h-9 w-9 place-items-center text-[#716b60] transition hover:bg-[#eee8d9] hover:text-ink"><X size={18}/></button>
        <div className={`mb-6 grid h-14 w-14 place-items-center rounded-full ${isError ? 'bg-red-50 text-red-700' : 'bg-[#eee8d9] text-gold'}`}>{isError ? <CircleAlert size={27} strokeWidth={1.6}/> : <CheckCircle2 size={27} strokeWidth={1.6}/>}</div>
        <p className="mb-3 text-[10px] font-semibold tracking-[.18em] text-[#766b53]">{isError ? 'PLEASE TRY AGAIN' : 'LUXE VERTEX / CONFIRMATION'}</p>
        <h2 id="feedback-modal-title" className="mb-3 pr-5 font-serif text-3xl font-normal tracking-[-.03em]">{title || (isError ? 'We couldn’t complete that.' : 'Thank you.')}</h2>
        <p id="feedback-modal-message" className="mb-8 text-sm leading-7 text-[#716b60]">{message}</p>
        <button type="button" onClick={onClose} className="inline-flex w-full items-center justify-center bg-ink px-5 py-4 text-xs text-paper transition hover:bg-[#51442a]">{isError ? 'Close and review' : 'Done'}</button>
      </motion.section>
    </motion.div>}
  </AnimatePresence>;
}
