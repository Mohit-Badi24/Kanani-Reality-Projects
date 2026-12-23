import { CloseIcon } from './Icons';

export function AlertBanner({ type = 'error', message, onDismiss }) {
  if (!message) return null;

  const styles = {
    error: 'bg-[#FDF4F3] border-[#E5B8B4] text-[#9B2219]',
    success: 'bg-[#F3FAF6] border-[#CBE5D6] text-[#1F6E4A]',
    info: 'bg-[#F6EFE2] border-[#E7D6B1] text-[#72541D]',
  };

  return (
    <div
      className={`flex items-start justify-between gap-3 rounded-[2px] border px-4 py-3 text-sm ${
        styles[type] || styles.error
      }`}
      role="alert"
    >
      <p className="font-medium leading-relaxed">{message}</p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="p-0.5 opacity-70 transition hover:opacity-100"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
