export function LoadingSpinner({ label = 'Loading...', fullScreen = false }) {
  const wrapperClass = fullScreen
    ? 'min-h-[60vh] flex flex-col items-center justify-center gap-3'
    : 'py-12 flex flex-col items-center justify-center gap-3';

  return (
    <div className={wrapperClass} role="status" aria-live="polite">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#E5DFD2] border-t-[#B68D40]" />
      <p className="text-sm font-medium text-[#5A5D62]">{label}</p>
    </div>
  );
}
