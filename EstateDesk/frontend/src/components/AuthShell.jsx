import defaultAuthImg from '../assets/images/auth-showcase.jpg';
import { ShieldIcon } from './Icons';

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  imageSrc = defaultAuthImg,
  imageAlt = 'Sunlit architectural residence',
  children,
  footer,
}) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-16">
      <div className="grid overflow-hidden rounded-[2px] border border-[#DED8CA] bg-white shadow-[0_18px_40px_-24px_rgba(17,18,20,0.2)] lg:grid-cols-12">
        {/* Architectural Showcase Panel */}
        <div className="relative hidden min-h-[580px] flex-col justify-between overflow-hidden bg-[#141517] p-10 text-white lg:col-span-6 lg:flex">
          <img
            src={imageSrc}
            alt={imageAlt}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#111214]/92 via-[#111214]/40 to-[#111214]/65" />

          <div className="relative">
            <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#D1B273]">
              EstateDesk Portfolio
            </p>
            <h2 className="mt-4 font-serif text-3xl font-normal leading-snug text-white">
              Architectural living, <span className="italic text-[#E7D6B1]">structured</span> for
              clarity and trust.
            </h2>
          </div>

          <div className="relative border-t border-white/20 pt-5">
            <div className="flex items-start gap-3">
              <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#D1B273]" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white">
                  Protected Session Governance
                </p>
                <p className="mt-1 text-xs leading-relaxed text-stone-300">
                  HttpOnly cookie sessions, rotating refresh tokens, and CSRF checks—zero client
                  token storage.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Form Panel */}
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-6 lg:p-14">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
              {eyebrow}
            </p>
            <h1 className="mt-2 font-serif text-3xl font-normal text-[#181A1C] sm:text-4xl">
              {title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#57595D]">{subtitle}</p>
          </div>

          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 border-t border-[#EBE6DC] pt-6">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
