const VARIANT_CLASSES = {
  primary:
    'bg-[#181A1C] text-[#F8F6F1] border border-[#181A1C] hover:bg-[#26292D] focus-visible:ring-[#B38B41]/40',
  gold:
    'bg-[#B38B41] text-white border border-[#B38B41] hover:bg-[#936F2B] focus-visible:ring-[#B38B41]/40',
  secondary:
    'bg-transparent text-[#181A1C] border border-[#CCC3B2] hover:border-[#181A1C] hover:bg-[#F1EDE4]/60 focus-visible:ring-[#B38B41]/30',
  ghost:
    'bg-transparent text-[#57595D] border border-transparent hover:text-[#181A1C] hover:bg-[#F1EDE4]/70 focus-visible:ring-[#B38B41]/30',
  danger:
    'bg-[#9B2219] text-white border border-[#9B2219] hover:bg-[#7A1912] focus-visible:ring-red-200',
  dangerSoft:
    'bg-transparent text-[#9B2219] border border-[#E5B8B4] hover:bg-[#FDF2F2] focus-visible:ring-red-200',
};

const SIZE_CLASSES = {
  xs: 'px-3 py-1.5 text-[11px] tracking-[0.06em] uppercase gap-1.5',
  sm: 'px-4 py-2 text-xs tracking-[0.05em] uppercase gap-1.5',
  md: 'px-5 py-2.5 text-xs tracking-[0.06em] uppercase gap-2',
  lg: 'px-7 py-3.5 text-xs tracking-[0.08em] uppercase gap-2',
};

export const buttonStyles = ({ variant = 'primary', size = 'md', className = '' } = {}) =>
  `inline-flex items-center justify-center rounded-[2px] font-semibold transition duration-200 focus:outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 ${
    VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
  } ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`.trim();
