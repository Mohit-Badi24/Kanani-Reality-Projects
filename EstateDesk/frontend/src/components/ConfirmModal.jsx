import { useEffect } from 'react';
import { Button } from './ui/Button';

export function ConfirmModal({
  isOpen,
  title = 'Confirm Action',
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  confirmVariant = 'danger',
  loadingLabel = 'Processing...',
  loading = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !loading) onCancel?.();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111214]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={() => {
        if (!loading) onCancel?.();
      }}
    >
      <div
        className="w-full max-w-md rounded-[2px] border border-[#DED8CA] bg-[#F8F6F1] p-7 shadow-[0_24px_56px_-18px_rgba(17,18,20,0.35)]"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9B2219]">
          Confirmation Required
        </p>
        <h3 id="confirm-modal-title" className="mt-2 font-serif text-2xl font-medium text-[#181A1C]">
          {title}
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-[#57595D]">{message}</p>

        <div className="mt-7 flex items-center justify-end gap-3 border-t border-[#DED8CA] pt-5">
          <Button variant="secondary" size="md" disabled={loading} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={confirmVariant} size="md" loading={loading} onClick={onConfirm}>
            {loading ? loadingLabel : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
