import { Link } from 'react-router-dom';
import brandMark from '../assets/brand-mark.svg';

const CURRENT_YEAR = new Date().getFullYear();

export function Footer() {
  return (
    <footer className="border-t border-[#DED8CA] bg-[#141517] text-stone-300">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link to="/" className="inline-flex items-center gap-3.5">
              <img src={brandMark} alt="EstateDesk" className="h-9 w-9" />
              <div className="leading-none">
                <p className="font-serif text-xl font-semibold text-white">
                  Estate<span className="text-[#D1B273]">Desk</span>
                </p>
                <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.26em] text-stone-400">
                  Fine Properties
                </p>
              </div>
            </Link>
            <p className="mt-5 max-w-sm font-serif text-base italic leading-relaxed text-stone-300">
              Architectural stewardship and transparent property discovery for discerning buyers,
              tenants, and portfolio managers.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <div>
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D1B273]">
                Collection
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to="/properties" className="text-stone-300 transition hover:text-white">
                    All Residences
                  </Link>
                </li>
                <li>
                  <Link
                    to="/properties?listingType=Buy"
                    className="text-stone-300 transition hover:text-white"
                  >
                    Private Sales
                  </Link>
                </li>
                <li>
                  <Link
                    to="/properties?listingType=Rent"
                    className="text-stone-300 transition hover:text-white"
                  >
                    Executive Leases
                  </Link>
                </li>
                <li>
                  <Link
                    to="/properties?propertyType=Villa"
                    className="text-stone-300 transition hover:text-white"
                  >
                    Architectural Villas
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D1B273]">
                Tools &amp; Services
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to="/compare" className="text-stone-300 transition hover:text-white">
                    Compare Properties
                  </Link>
                </li>
                <li>
                  <Link to="/emi-calculator" className="text-stone-300 transition hover:text-white">
                    INR EMI Calculator
                  </Link>
                </li>
                <li>
                  <Link to="/shortlist" className="text-stone-300 transition hover:text-white">
                    Saved Shortlist
                  </Link>
                </li>
                <li>
                  <Link to="/enquiries" className="text-stone-300 transition hover:text-white">
                    My Enquiries
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D1B273]">
                Account
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to="/login" className="text-stone-300 transition hover:text-white">
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="text-stone-300 transition hover:text-white">
                    Create Account
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs tracking-wide text-stone-400 sm:flex-row sm:items-center">
          <p>&copy; {CURRENT_YEAR} EstateDesk. All rights reserved.</p>
          <p>Curated Residential &amp; Commercial Portfolio Platform</p>
        </div>
      </div>
    </footer>
  );
}
