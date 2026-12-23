import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import heroResidenceImg from '../assets/images/hero-residence.jpg';
import manifestoInteriorImg from '../assets/images/manifesto-interior.jpg';
import { AlertBanner } from '../components/AlertBanner';
import { EmptyState } from '../components/EmptyState';
import { ArrowRightIcon, MapPinIcon, SearchIcon } from '../components/Icons';
import { PropertyCard } from '../components/PropertyCard';
import { StatusBadge } from '../components/StatusBadge';
import { PropertyGridSkeleton } from '../components/ui/Skeletons';
import { buttonStyles } from '../components/ui/buttonStyles';
import { useAuth } from '../context/useAuth';
import { extractErrorMessage, isCanceledError } from '../services/api';
import { propertyService } from '../services/propertyService';
import {
  FALLBACK_PROPERTY_IMAGE,
  formatArea,
  formatPrice,
  handlePropertyImageError,
} from '../utils/formatters';

const CATEGORY_SPECS = [
  { index: '01', type: 'Apartment', note: 'Skyline penthouses & light-filled lofts' },
  { index: '02', type: 'Villa', note: 'Private walled estates & coastal sanctuaries' },
  { index: '03', type: 'House', note: 'Architectural single-family residences' },
  { index: '04', type: 'Commercial', note: 'Class-A workspaces & flagship retail' },
];

const DEFAULT_MARKETS = [
  'Austin',
  'Santa Barbara',
  'New York',
  'Bellevue',
  'Boston',
  'Scottsdale',
];

const PILLARS = [
  {
    num: '01',
    title: 'Verified Architectural Data',
    body: 'Every residence carries structured schema validation across interior square footage, bedrooms, bathrooms, and live availability.',
  },
  {
    num: '02',
    title: 'Indexed Editorial Discovery',
    body: 'Full-text relevance ranking paired with prefix matching across neighborhoods, architectural styles, and price parameters.',
  },
  {
    num: '03',
    title: 'Role-Governed Stewardship',
    body: 'Dedicated member workspaces and administrative inventory portals secured with HttpOnly cookies and rotating sessions.',
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const { isAuthenticated, isAdmin } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [listingType, setListingType] = useState('All');
  const [propertyType, setPropertyType] = useState('All');
  const [featured, setFeatured] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadHomeData = async () => {
      try {
        const [propertiesRes, statsRes] = await Promise.all([
          propertyService.getProperties({ limit: 6, sort: 'newest' }, { signal: controller.signal }),
          propertyService.getPropertyStats({ signal: controller.signal }),
        ]);
        if (!active) return;
        setFeatured(propertiesRes.properties || []);
        setStats(statsRes.stats || null);
      } catch (err) {
        if (!active || isCanceledError(err)) return;
        setError(extractErrorMessage(err, 'Unable to load properties right now.'));
      } finally {
        if (active) setLoading(false);
      }
    };

    loadHomeData();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const categoryCounts = useMemo(() => {
    const counts = {};
    for (const item of stats?.byType || []) {
      counts[item.type] = item.count;
    }
    return counts;
  }, [stats]);

  const marketLinks = useMemo(() => {
    const fromLive = featured.map((item) => item.location).filter(Boolean);
    return [...new Set([...fromLive, ...DEFAULT_MARKETS])].slice(0, 6);
  }, [featured]);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    if (listingType !== 'All') params.set('listingType', listingType);
    if (propertyType !== 'All') params.set('propertyType', propertyType);
    const qs = params.toString();
    navigate(qs ? `/properties?${qs}` : '/properties');
  };

  const leadListing = featured[0] || null;
  const secondaryListings = featured.slice(1);

  return (
    <div>
      {/* 1. Art-Directed Architectural Hero */}
      <section className="relative flex min-h-[600px] items-end overflow-hidden bg-[#111214] text-white lg:min-h-[690px]">
        <img
          src={heroResidenceImg}
          alt="Limestone and glass architectural residence at twilight"
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#111214]/90 via-[#111214]/55 to-[#111214]/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#111214]/88 via-transparent to-[#111214]/30" />

        <div className="relative mx-auto w-full max-w-7xl px-4 pb-12 pt-24 sm:px-6 lg:px-8 lg:pb-16">
          <div className="max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#D1B273]">
              Private Residential &amp; Commercial Portfolio
            </p>
            <h1 className="mt-5 font-serif text-4xl font-normal leading-[1.08] tracking-[-0.015em] text-white sm:text-5xl lg:text-[62px]">
              Residences of <span className="italic text-[#E7D6B1]">architectural</span>{' '}
              distinction.
            </h1>
            <p className="mt-5 max-w-xl text-sm leading-relaxed text-stone-200 sm:text-base">
              Curated homes, penthouses, and flagship commercial properties presented with verified
              specifications and structured portfolio governance.
            </p>
          </div>

          {/* Integrated Hairline Search Dock */}
          <form
            onSubmit={handleHeroSearch}
            className="mt-10 rounded-[2px] border border-[#DED8CA]/30 bg-[#F8F6F1] text-[#181A1C] shadow-[0_24px_48px_-18px_rgba(0,0,0,0.55)]"
          >
            <div className="grid divide-y divide-[#DED8CA] md:grid-cols-12 md:divide-x md:divide-y-0">
              <div className="relative md:col-span-5">
                <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77746C]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="City, neighborhood, or residence title..."
                  aria-label="Search properties"
                  className="h-full w-full bg-transparent py-4 pl-11 pr-4 text-sm text-[#181A1C] placeholder:text-[#77746C] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <select
                  value={listingType}
                  onChange={(e) => setListingType(e.target.value)}
                  aria-label="Listing type"
                  className="h-full w-full bg-transparent px-4 py-4 text-sm font-medium text-[#181A1C] focus:bg-white focus:outline-none"
                >
                  <option value="All">Buy or Lease</option>
                  <option value="Buy">For Sale</option>
                  <option value="Rent">For Lease</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={propertyType}
                  onChange={(e) => setPropertyType(e.target.value)}
                  aria-label="Property type"
                  className="h-full w-full bg-transparent px-4 py-4 text-sm font-medium text-[#181A1C] focus:bg-white focus:outline-none"
                >
                  <option value="All">All Asset Classes</option>
                  <option value="Apartment">Apartment</option>
                  <option value="Villa">Villa</option>
                  <option value="House">House</option>
                  <option value="Commercial">Commercial</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="flex h-full w-full items-center justify-center gap-2 bg-[#B38B41] px-6 py-4 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-[#936F2B]"
                >
                  Search
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* 2. Live Portfolio Ledger Strip */}
      <section className="border-b border-[#DED8CA] bg-[#F8F6F1]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 divide-y divide-[#DED8CA] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="py-6 pr-4 sm:py-7">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#77746C]">
                Total Portfolio
              </p>
              <p className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] tabular-nums">
                {stats ? stats.totalProperties : '—'}
              </p>
            </div>
            <div className="py-6 pl-4 sm:px-6 sm:py-7">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#77746C]">
                Available Now
              </p>
              <p className="mt-1.5 font-serif text-3xl font-normal text-[#936F2B] tabular-nums">
                {stats ? stats.availableCount : '—'}
              </p>
            </div>
            <div className="py-6 pr-4 sm:px-6 sm:py-7">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#77746C]">
                Private Sales
              </p>
              <p className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] tabular-nums">
                {stats ? stats.buyCount : '—'}
              </p>
            </div>
            <div className="py-6 pl-4 sm:py-7 sm:pl-6">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#77746C]">
                Executive Leases
              </p>
              <p className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] tabular-nums">
                {stats ? stats.rentCount : '—'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Featured Collection (Asymmetric Flagship + Gallery Grid) */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-b border-[#DED8CA] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
              The Collection
            </p>
            <h2 className="mt-2 font-serif text-3xl font-normal tracking-tight text-[#181A1C] sm:text-4xl">
              Featured Residences
            </h2>
          </div>
          <Link
            to="/properties"
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#181A1C] transition hover:text-[#936F2B]"
          >
            View Complete Directory
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-10">
          {error && (
            <div className="mb-8">
              <AlertBanner type="error" message={error} />
            </div>
          )}

          {loading ? (
            <PropertyGridSkeleton count={6} />
          ) : featured.length === 0 ? (
            <EmptyState
              title="No properties listed yet"
              description="Properties published by portfolio administrators will appear here."
              action={
                <Link to="/properties" className={buttonStyles({ variant: 'primary', size: 'md' })}>
                  Explore Directory
                </Link>
              }
            />
          ) : (
            <div className="space-y-14">
              {/* Flagship Lead Showcase */}
              {leadListing && (
                <article className="group grid gap-8 border-b border-[#DED8CA] pb-12 lg:grid-cols-12 lg:items-center lg:gap-12">
                  <Link
                    to={`/properties/${leadListing._id}`}
                    className="relative block aspect-[16/10] overflow-hidden rounded-[2px] bg-[#EFEAE0] lg:col-span-7"
                  >
                    <img
                      src={leadListing.imageUrl || FALLBACK_PROPERTY_IMAGE}
                      alt={leadListing.title}
                      decoding="async"
                      onError={handlePropertyImageError}
                      className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.03]"
                    />
                    <span className="absolute left-4 top-4 rounded-[2px] bg-[#111214]/85 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#D1B273]">
                      Featured Listing
                    </span>
                  </Link>

                  <div className="lg:col-span-5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
                        {leadListing.location}
                      </span>
                      <StatusBadge value={leadListing.availabilityStatus} minimal />
                    </div>

                    <Link to={`/properties/${leadListing._id}`} className="mt-3 block">
                      <h3 className="font-serif text-3xl font-normal leading-tight text-[#181A1C] transition group-hover:text-[#936F2B] sm:text-4xl">
                        {leadListing.title}
                      </h3>
                    </Link>

                    <p className="mt-4 line-clamp-3 text-sm leading-7 text-[#57595D]">
                      {leadListing.description}
                    </p>

                    <div className="mt-6 flex flex-wrap items-baseline justify-between gap-4 border-y border-[#DED8CA] py-4">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#77746C]">
                          {leadListing.listingType === 'Rent' ? 'Monthly Lease' : 'Asking Valuation'}
                        </p>
                        <p className="mt-1 font-serif text-2xl font-medium text-[#181A1C] tabular-nums">
                          {formatPrice(leadListing.price, leadListing.listingType)}
                        </p>
                      </div>
                      <p className="text-xs font-medium text-[#57595D] tabular-nums">
                        {leadListing.bedrooms} {leadListing.bedrooms === 1 ? 'Bed' : 'Beds'} &middot;{' '}
                        {leadListing.bathrooms} {leadListing.bathrooms === 1 ? 'Bath' : 'Baths'}{' '}
                        &middot; {formatArea(leadListing.areaSqFt)}
                      </p>
                    </div>

                    <div className="mt-6">
                      <Link
                        to={`/properties/${leadListing._id}`}
                        className={buttonStyles({ variant: 'primary', size: 'md' })}
                      >
                        Inspect Residence
                        <ArrowRightIcon className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              )}

              {/* Remaining Gallery Grid */}
              {secondaryListings.length > 0 && (
                <div className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
                  {secondaryListings.map((property) => (
                    <PropertyCard key={property._id} property={property} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 4. Asset Classes Architectural Index */}
      <section className="border-y border-[#DED8CA] bg-[#F1EDE4]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
                Portfolio Taxonomy
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C]">
                Explore by Property Type
              </h2>
            </div>
            <p className="text-xs text-[#57595D]">Live inventory counts across asset classes</p>
          </div>

          <div className="mt-10 grid divide-y divide-[#DED8CA] border-y border-[#DED8CA] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            {CATEGORY_SPECS.map((cat) => {
              const count = categoryCounts[cat.type];
              return (
                <Link
                  key={cat.type}
                  to={`/properties?propertyType=${encodeURIComponent(cat.type)}`}
                  className="group flex flex-col justify-between px-1 py-7 transition hover:bg-[#F8F6F1]/70 sm:px-6"
                >
                  <div className="flex items-baseline justify-between">
                    <span className="font-serif text-sm italic text-[#936F2B]">{cat.index}</span>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#77746C] tabular-nums">
                      {stats ? `${count ?? 0} ${count === 1 ? 'listing' : 'listings'}` : '—'}
                    </span>
                  </div>
                  <div className="mt-8">
                    <h3 className="font-serif text-2xl font-normal text-[#181A1C] transition group-hover:text-[#936F2B]">
                      {cat.type}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#57595D]">{cat.note}</p>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#181A1C] transition group-hover:translate-x-0.5 group-hover:text-[#936F2B]">
                      Explore <ArrowRightIcon className="h-3 w-3" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Editorial Brand Manifesto (#about) */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="aspect-[4/3] overflow-hidden rounded-[2px] bg-[#EFEAE0]">
              <img
                src={manifestoInteriorImg}
                alt="Sculptural travertine staircase inside a sunlit residence"
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
              The EstateDesk Standard
            </p>
            <h2 className="mt-2 font-serif text-3xl font-normal leading-tight text-[#181A1C] sm:text-4xl">
              Stewardship of <span className="italic">extraordinary</span> spaces, built on
              clarity.
            </h2>
            <p className="mt-4 text-sm leading-7 text-[#57595D]">
              EstateDesk pairs an uncluttered architectural presentation with disciplined backend
              validation, fast indexed search, and clear role separation between portfolio
              administrators and prospective buyers.
            </p>

            <div className="mt-8 divide-y divide-[#DED8CA] border-y border-[#DED8CA]">
              {PILLARS.map((item) => (
                <div key={item.num} className="flex gap-5 py-4">
                  <span className="font-serif text-sm italic text-[#936F2B]">{item.num}</span>
                  <div>
                    <h3 className="text-sm font-semibold text-[#181A1C]">{item.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#57595D]">{item.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Featured Markets Index */}
      <section className="border-t border-[#DED8CA] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
                Markets
              </p>
              <h2 className="mt-1.5 font-serif text-2xl font-normal text-[#181A1C] sm:text-3xl">
                Browse by Destination
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#57595D]">
                Filter directly into metropolitan and coastal neighborhoods across the live catalog.
              </p>
            </div>

            <div className="grid divide-y divide-[#DED8CA] border-y border-[#DED8CA] sm:grid-cols-2 sm:divide-y-0 sm:gap-x-8 lg:col-span-8">
              {marketLinks.map((city) => (
                <Link
                  key={city}
                  to={`/properties?search=${encodeURIComponent(city)}`}
                  className="group flex items-center justify-between border-b border-[#DED8CA] py-4 text-sm transition hover:text-[#936F2B]"
                >
                  <span className="flex items-center gap-2.5 font-medium text-[#181A1C] group-hover:text-[#936F2B]">
                    <MapPinIcon className="h-4 w-4 text-[#B38B41]" />
                    {city}
                  </span>
                  <ArrowRightIcon className="h-3.5 w-3.5 text-[#77746C] transition group-hover:translate-x-1 group-hover:text-[#936F2B]" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 7. Closing Editorial CTA */}
      <section className="bg-[#181A1C] text-white">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 px-4 py-16 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div className="max-w-xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#D1B273]">
              Begin Your Search
            </p>
            <h2 className="mt-2 font-serif text-3xl font-normal text-white sm:text-4xl">
              Explore active listings or enter your <span className="italic">workspace</span>.
            </h2>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/properties" className={buttonStyles({ variant: 'gold', size: 'lg' })}>
              Browse All Residences
            </Link>
            {isAuthenticated ? (
              <Link
                to={isAdmin ? '/admin' : '/dashboard'}
                className="inline-flex items-center justify-center rounded-[2px] border border-white/30 px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-white transition hover:border-white hover:bg-white/10"
              >
                {isAdmin ? 'Open Admin Portal' : 'Open Dashboard'}
              </Link>
            ) : (
              <Link
                to="/register"
                className="inline-flex items-center justify-center rounded-[2px] border border-white/30 px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-white transition hover:border-white hover:bg-white/10"
              >
                Create Account
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
