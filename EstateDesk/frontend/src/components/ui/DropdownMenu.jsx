import { useEffect, useRef, useState } from 'react';

export function DropdownMenu({ trigger, align = 'right', children }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <div onClick={() => setOpen((prev) => !prev)}>{trigger({ open })}</div>
      {open && (
        <div
          role="menu"
          onClick={() => setOpen(false)}
          className={`absolute top-full z-50 mt-2 w-60 rounded-xl border border-[#E5DFD2] bg-white p-1.5 shadow-[0_14px_34px_-10px_rgba(22,24,26,0.18)] ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
