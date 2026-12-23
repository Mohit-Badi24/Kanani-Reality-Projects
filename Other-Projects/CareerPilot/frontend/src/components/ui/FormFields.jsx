const baseInputClass =
  "w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-zinc-50 disabled:text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-indigo-400";

export function FieldWrapper({ label, required, error, hint, children, htmlFor }) {
  return (
    <div className="space-y-1.5">
      {label ? (
        <label
          htmlFor={htmlFor}
          className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
        >
          {label}
          {required ? <span className="ml-0.5 text-rose-500">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
      ) : hint ? (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>
      ) : null}
    </div>
  );
}

export function InputField({
  label,
  required,
  error,
  hint,
  id,
  className = "",
  ...props
}) {
  return (
    <FieldWrapper label={label} required={required} error={error} hint={hint} htmlFor={id}>
      <input
        id={id}
        className={`${baseInputClass} ${
          error ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20" : ""
        } ${className}`}
        {...props}
      />
    </FieldWrapper>
  );
}

export function SelectField({
  label,
  required,
  error,
  hint,
  id,
  options = [],
  className = "",
  children,
  ...props
}) {
  return (
    <FieldWrapper label={label} required={required} error={error} hint={hint} htmlFor={id}>
      <select
        id={id}
        className={`${baseInputClass} ${
          error ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20" : ""
        } ${className}`}
        {...props}
      >
        {children ||
          options.map((opt) =>
            typeof opt === "string" ? (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ) : (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            )
          )}
      </select>
    </FieldWrapper>
  );
}

export function TextareaField({
  label,
  required,
  error,
  hint,
  id,
  rows = 3,
  className = "",
  ...props
}) {
  return (
    <FieldWrapper label={label} required={required} error={error} hint={hint} htmlFor={id}>
      <textarea
        id={id}
        rows={rows}
        className={`${baseInputClass} resize-y ${
          error ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20" : ""
        } ${className}`}
        {...props}
      />
    </FieldWrapper>
  );
}
