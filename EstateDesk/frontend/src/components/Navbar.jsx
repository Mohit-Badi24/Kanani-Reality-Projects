import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import brandMark from '../assets/brand-mark.svg';
import { useAuth } from '../context/useAuth';
import { useCompare } from '../context/useCompare';
import { useShortlist } from '../context/useShortlist';
import { useToast } from '../context/useToast';
import {
  BuildingIcon,
  CalculatorIcon,
  ChevronDownIcon,
  CloseIcon,
  CompareIcon,
  HeartIcon,
  LogOutIcon,
  MenuIcon,
  MessageIcon,
  PlusIcon,
  ShieldIcon,
  UserIcon,
} from './Icons';
import { DropdownMenu } from './ui/DropdownMenu';
import { buttonStyles } from './ui/buttonStyles';

export function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { savedCount } = useShortlist();
  const { compareCount } = useCompare();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      setMobileOpen(false);
      notify({
        type: 'info',
        title: 'Signed out',
        message: 'Your EstateDesk session has been closed.',
      });
      navigate('/login');
    } finally {
      setLoggingOut(false);
    }
  };

  const navLinkClass = ({ isActive }) =>
    `relative whitespace-nowrap py-1 text-[13px] font-medium tracking-[0.04em] transition-colors ${
      isActive ? 'text-[#936F2B]' : 'text-[#57595D] hover:text-[#181A1C]'
    }`;

  const initials = (user?.name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

  return (
    <header className="sticky top-0 z-40 border-b border-[#DED8CA] bg-[#F8F6F1]/95 backdrop-blur-xs">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3.5" onClick={() => setMobileOpen(false)}>
          <img src={brandMark} alt="EstateDesk" className="h-9 w-9" />
          <div className="leading-none">
            <span className="font-serif text-[22px] font-semibold tracking-tight text-[#181A1C]">
              Estate<span className="text-[#B38B41]">Desk</span>
            </span>
            <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.26em] text-[#77746C]">
              Fine Properties &middot; India
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Main navigation">
          <NavLink to="/" end className={navLinkClass}>
            {({ isActive }) => (
              <>
                Home
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-1.5 h-px bg-[#B38B41]" />
                )}
              </>
            )}
          </NavLink>
          <NavLink to="/properties" className={navLinkClass}>
            {({ isActive }) => (
              <>
                Residences
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-1.5 h-px bg-[#B38B41]" />
                )}
              </>
            )}
          </NavLink>
          <NavLink to="/compare" className={navLinkClass}>
            {({ isActive }) => (
              <>
                <span className="inline-flex items-center gap-1.5">
                  Compare
                  {compareCount > 0 && (
                    <span className="rounded-[2px] bg-[#181A1C] px-1.5 py-0.5 text-[10px] font-semibold text-[#D1B273] tabular-nums">
                      {compareCount}
                    </span>
                  )}
                </span>
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-1.5 h-px bg-[#B38B41]" />
                )}
              </>
            )}
          </NavLink>
          <NavLink to="/emi-calculator" className={navLinkClass}>
            {({ isActive }) => (
              <>
                EMI Calculator
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-1.5 h-px bg-[#B38B41]" />
                )}
              </>
            )}
          </NavLink>
          {isAuthenticated && (
            <NavLink to="/dashboard" className={navLinkClass}>
              {({ isActive }) => (
                <>
                  Dashboard
                  {isActive && (
                    <span className="absolute inset-x-0 -bottom-1.5 h-px bg-[#B38B41]" />
                  )}
                </>
              )}
            </NavLink>
          )}
          {isAdmin && (
            <NavLink to="/admin" className={navLinkClass}>
              {({ isActive }) => (
                <>
                  Admin Portal
                  {isActive && (
                    <span className="absolute inset-x-0 -bottom-1.5 h-px bg-[#B38B41]" />
                  )}
                </>
              )}
            </NavLink>
          )}
        </nav>

        <div className="hidden items-center gap-4 lg:flex">
          <Link
            to="/shortlist"
            title="View saved shortlist"
            aria-label={`Saved shortlist (${savedCount})`}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-transparent px-2 py-1 text-xs font-medium text-[#57595D] transition hover:border-[#DED8CA] hover:bg-white hover:text-[#936F2B]"
          >
            <HeartIcon filled={savedCount > 0} className="h-3.5 w-3.5 text-[#B38B41]" />
            <span className="hidden lg:inline">Shortlist</span>
            {savedCount > 0 && <span className="tabular-nums">({savedCount})</span>}
          </Link>

          {isAuthenticated ? (
            <>
              <Link
                to={isAdmin ? '/admin/properties/new' : '/properties/new'}
                className={buttonStyles({ variant: 'gold', size: 'sm' })}
              >
                <PlusIcon className="h-3.5 w-3.5" />
                {isAdmin ? 'List Property' : 'Submit Listing'}
              </Link>

              <DropdownMenu
                trigger={({ open }) => (
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-haspopup="menu"
                    className="flex items-center gap-2.5 rounded-[2px] border border-[#DED8CA] bg-white px-2.5 py-1.5 text-left transition hover:border-[#181A1C]"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-[2px] bg-[#181A1C] text-[11px] font-semibold tracking-wider text-[#D1B273]">
                      {initials}
                    </span>
                    <div className="hidden lg:block leading-tight">
                      <p className="max-w-[120px] truncate text-xs font-semibold text-[#181A1C]">
                        {user?.name}
                      </p>
                      <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                        {user?.role}
                      </p>
                    </div>
                    <ChevronDownIcon
                      className={`h-3.5 w-3.5 text-[#77746C] transition-transform ${
                        open ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}
              >
                <div className="border-b border-[#EBE6DC] px-3 py-2.5">
                  <p className="truncate text-sm font-semibold text-[#181A1C]">{user?.name}</p>
                  <p className="truncate text-xs text-[#77746C]">{user?.email}</p>
                </div>
                <div className="py-1">
                  <Link
                    to="/dashboard"
                    role="menuitem"
                    className="flex items-center gap-2.5 rounded-[2px] px-3 py-2 text-sm text-[#181A1C] transition hover:bg-[#F1EDE4]"
                  >
                    <UserIcon className="h-4 w-4 text-[#936F2B]" />
                    Member Dashboard
                  </Link>
                  <Link
                    to="/shortlist"
                    role="menuitem"
                    className="flex items-center gap-2.5 rounded-[2px] px-3 py-2 text-sm text-[#181A1C] transition hover:bg-[#F1EDE4]"
                  >
                    <HeartIcon className="h-4 w-4 text-[#936F2B]" />
                    My Shortlist ({savedCount})
                  </Link>
                  <Link
                    to="/enquiries"
                    role="menuitem"
                    className="flex items-center gap-2.5 rounded-[2px] px-3 py-2 text-sm text-[#181A1C] transition hover:bg-[#F1EDE4]"
                  >
                    <MessageIcon className="h-4 w-4 text-[#936F2B]" />
                    My Enquiries
                  </Link>
                  <Link
                    to={isAdmin ? '/admin/properties/new' : '/properties/new'}
                    role="menuitem"
                    className="flex items-center gap-2.5 rounded-[2px] px-3 py-2 text-sm text-[#181A1C] transition hover:bg-[#F1EDE4]"
                  >
                    <BuildingIcon className="h-4 w-4 text-[#936F2B]" />
                    {isAdmin ? 'Publish Listing' : 'Submit a Listing'}
                  </Link>
                  {isAdmin && (
                    <>
                      <Link
                        to="/admin"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-[2px] px-3 py-2 text-sm text-[#181A1C] transition hover:bg-[#F1EDE4]"
                      >
                        <ShieldIcon className="h-4 w-4 text-[#936F2B]" />
                        Admin Portal
                      </Link>
                      <Link
                        to="/admin/imports"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-[2px] px-3 py-2 text-sm text-[#181A1C] transition hover:bg-[#F1EDE4]"
                      >
                        <BuildingIcon className="h-4 w-4 text-[#936F2B]" />
                        Import Management
                      </Link>
                    </>
                  )}
                </div>
                <div className="border-t border-[#EBE6DC] pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={loggingOut}
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-[2px] px-3 py-2 text-sm font-medium text-[#9B2219] transition hover:bg-red-50 disabled:opacity-50"
                  >
                    <LogOutIcon className="h-4 w-4" />
                    {loggingOut ? 'Signing out...' : 'Sign Out'}
                  </button>
                </div>
              </DropdownMenu>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="text-xs font-semibold uppercase tracking-[0.12em] text-[#181A1C] transition hover:text-[#936F2B]"
              >
                Sign In
              </Link>
              <Link to="/register" className={buttonStyles({ variant: 'primary', size: 'sm' })}>
                Create Account
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="rounded-[2px] border border-[#DED8CA] bg-white p-2 text-[#181A1C] transition hover:border-[#181A1C] lg:hidden"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#DED8CA] bg-[#F8F6F1] px-4 py-6 lg:hidden">
          <div className="flex flex-col gap-3.5">
            <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
              Home
            </NavLink>
            <NavLink
              to="/properties"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              Residences
            </NavLink>
            <NavLink
              to="/compare"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              <span className="inline-flex items-center gap-2">
                <CompareIcon className="h-3.5 w-3.5 text-[#936F2B]" />
                Compare Properties ({compareCount})
              </span>
            </NavLink>
            <NavLink
              to="/emi-calculator"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              <span className="inline-flex items-center gap-2">
                <CalculatorIcon className="h-3.5 w-3.5 text-[#936F2B]" />
                Home Loan EMI Calculator
              </span>
            </NavLink>
            <NavLink
              to="/shortlist"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              <span className="inline-flex items-center gap-2">
                <HeartIcon filled={savedCount > 0} className="h-3.5 w-3.5 text-[#936F2B]" />
                Saved Shortlist ({savedCount})
              </span>
            </NavLink>
            {isAuthenticated && (
              <>
                <NavLink
                  to="/dashboard"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  Member Dashboard
                </NavLink>
                <NavLink
                  to="/enquiries"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  My Enquiries
                </NavLink>
                <NavLink
                  to={isAdmin ? '/admin/properties/new' : '/properties/new'}
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  + {isAdmin ? 'List Property' : 'Submit Listing'}
                </NavLink>
              </>
            )}
            {isAdmin && (
              <>
                <NavLink to="/admin" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                  Admin Portal
                </NavLink>
                <NavLink
                  to="/admin/imports"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  Import Management
                </NavLink>
              </>
            )}
          </div>

          <div className="mt-6 border-t border-[#DED8CA] pt-5">
            {isAuthenticated ? (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#181A1C]">{user?.name}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#936F2B]">
                    {user?.role}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={handleLogout}
                  className={buttonStyles({ variant: 'secondary', size: 'sm' })}
                >
                  {loggingOut ? 'Signing out...' : 'Sign Out'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className={buttonStyles({ variant: 'secondary', size: 'md' })}
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className={buttonStyles({ variant: 'primary', size: 'md' })}
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
