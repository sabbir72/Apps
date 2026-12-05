import React, { useEffect, useRef } from 'react';
import { ShieldAlert, Trash2 } from 'lucide-react';

interface DeleteConfirmationModalProps {
  title: string;
  description: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const DeleteConfirmationModal: React.FC<DeleteConfirmationModalProps> = ({
  title,
  description,
  onCancel,
  onConfirm,
}) => {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4 overflow-y-auto"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="delete-confirmation-title"
      aria-describedby="delete-confirmation-description"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-rose-200 pb-safe">
        <div className="relative bg-gradient-to-br from-rose-600 via-orange-600 to-amber-500 p-5 sm:p-6 text-white">
          <div className="absolute -right-7 -top-9 h-28 w-28 rounded-full border-[18px] border-white/10" />
          <div className="relative flex items-center gap-3.5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 shadow-inner">
              <ShieldAlert className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase text-amber-100">শেষবার নিশ্চিত করুন</p>
              <h2 id="delete-confirmation-title" className="mt-1 text-xl font-bold leading-snug">
                {title}
              </h2>
            </div>
          </div>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <p id="delete-confirmation-description" className="text-sm leading-relaxed text-slate-600">
            {description} মুছে ফেললে এটি আর ফিরিয়ে আনা যাবে না।
          </p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              ref={cancelButtonRef}
              type="button"
              onClick={onCancel}
              className="min-h-12 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              না, ফিরে যান
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-rose-200 transition hover:from-rose-700 hover:to-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
            >
              <Trash2 className="h-4 w-4" />
              হ্যাঁ, মুছুন
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};