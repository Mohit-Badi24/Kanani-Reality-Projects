import { useState } from 'react';
import { ChevronDownIcon, EyeIcon, EyeOffIcon } from '../Icons';

const fieldBaseClass = (hasError, hasLeftIcon = false, hasRightAdornment = false) =>
  `w-full rounded-[2px] border bg-white py-3 text-sm text-[#181A1C] placeholder:text-[#77746C] transition duration-150 focus:outline-none focus:ring-1 ${
    hasLeftIcon ? 'pl-10' : 'pl-3.5'
  } ${hasRightAdornment ? 'pr-10' : 'pr-3.5'} ${
    hasError
      ? 'border-red-500 focus:border-red-600 focus:ring-red-200'
      : 'border-[#DED8CA] hover:border-[#CCC3B2] focus:border-[#B38B41] focus:ring-[#B38B41]/30'
  }`;

export function InputField({
  id,
  label,
  hint,
  error,
  icon = null,
  className = '',
  required = false,
  ...props
}) {
  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={id}
          className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#57595D]"
        >
          {label}
          {required && <span className="ml-1 text-[#936F2B]">*</span>}
        </label>
      )}
      <div className="relative">
        {icon && (
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#77746C]">
            {icon}
          </span>
        )}
        <input
          id={id}
          aria-invalid={Boolean(error)}
          className={fieldBaseClass(Boolean(error), Boolean(icon), false)}
          {...props}
        />
      </div>
      {hint && !error && <p className="mt-1.5 text-xs text-[#77746C]">{hint}</p>}
      {error && <p className="mt-1.5 text-xs font-medium text-[#9B2219]">{error}</p>}
    </div>
  );
}

export function PasswordField({ id, label, error, hint, required = false, className = '', ...props }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={id}
          className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#57595D]"
        >
          {label}
          {required && <span className="ml-1 text-[#936F2B]">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          aria-invalid={Boolean(error)}
          className={fieldBaseClass(Boolean(error), false, true)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#77746C] transition hover:text-[#181A1C]"
        >
          {visible ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
        </button>
      </div>
      {hint && !error && <p className="mt-1.5 text-xs text-[#77746C]">{hint}</p>}
      {error && <p className="mt-1.5 text-xs font-medium text-[#9B2219]">{error}</p>}
    </div>
  );
}

export function SelectField({
  id,
  label,
  error,
  children,
  className = '',
  required = false,
  ...props
}) {
  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={id}
          className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#57595D]"
        >
          {label}
          {required && <span className="ml-1 text-[#936F2B]">*</span>}
        </label>
      )}
      <div className="relative">
        <select
          id={id}
          aria-invalid={Boolean(error)}
          className={`${fieldBaseClass(Boolean(error), false, true)} appearance-none`}
          {...props}
        >
          {children}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77746C]" />
      </div>
      {error && <p className="mt-1.5 text-xs font-medium text-[#9B2219]">{error}</p>}
    </div>
  );
}

export function TextareaField({
  id,
  label,
  hint,
  error,
  required = false,
  className = '',
  rows = 4,
  ...props
}) {
  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={id}
          className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#57595D]"
        >
          {label}
          {required && <span className="ml-1 text-[#936F2B]">*</span>}
        </label>
      )}
      <textarea
        id={id}
        rows={rows}
        aria-invalid={Boolean(error)}
        className={fieldBaseClass(Boolean(error), false, false)}
        {...props}
      />
      {hint && !error && <p className="mt-1.5 text-xs text-[#77746C]">{hint}</p>}
      {error && <p className="mt-1.5 text-xs font-medium text-[#9B2219]">{error}</p>}
    </div>
  );
}
