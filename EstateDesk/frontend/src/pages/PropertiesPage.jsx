import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { EmptyState } from '../components/EmptyState';
import {
  CloseIcon,
  CompareIcon,
  GridIcon,
  HeartIcon,
  ListIcon,
  SearchIcon,
  SlidersIcon,
} from '../components/Icons';
import { PropertyCard } from '../components/PropertyCard';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { Button } from '../components/ui/Button';
import { Pagination } from '../components/ui/Pagination';
import { PropertyGridSkeleton } from '../components/ui/Skeletons';
import { buttonStyles } from '../components/ui/buttonStyles';
import { useCompare } from '../context/useCompare';
import { useShortlist } from '../context/useShortlist';
import { extractErrorMessage, isCanceledError } from '../services/api';
import { propertyService } from '../services/propertyService';
import {
  DEFAULT_PROPERTY_FILTERS,
  buildPropertiesSearchParams,
  parsePropertiesSearchParams,
} from '../utils/filterParams';
import { formatArea, formatINR } from '../utils/formatters';

const PROPERTY_TYPES = ['All', 'Apartment', 'Villa', 'House', 'Commercial'];
const LISTING_TYPES = ['All', 'Buy', 'Rent'];
const DEBOUNCE_MS = 350;

export function PropertiesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { savedIds, savedCount, isSaved } = useShortlist();
  const { compareCount, maxCompare, clearCompare } = useCompare();
  const [viewMode, setViewMode] = useState('grid');
  const shortlistOnly = searchParams.get('shortlist') === '1';

  const committedFilters = useMemo(
    () => parsePropertiesSearchParams(searchParams),
    [searchParams]
  );

  const hasAdvancedInit = Boolean(
    committedFilters.location ||
      committedFilters.minPrice ||
      committedFilters.maxPrice ||
      committedFilters.minBedrooms ||
      committedFilters.minBathrooms ||
      committedFilters.minArea ||
      committedFilters.maxArea ||
      committedFilters.sort !== 'newest'
  );
  const [filtersOpen, setFiltersOpen] = useState(hasAdvancedInit);

  const urlSyncKey = `${committedFilters.search}|${committedFilters.location}|${committedFilters.minPrice}|${committedFilters.maxPrice}|${committedFilters.minArea}|${committedFilters.maxArea}`;
  const [prevUrlSyncKey, setPrevUrlSyncKey] = useState(urlSyncKey);

  const [searchInput, setSearchInput] = useState(committedFilters.search);
  const [locationInput, setLocationInput] = useState(committedFilters.location);
  const [minPriceInput, setMinPriceInput] = useState(committedFilters.minPrice);
  const [maxPriceInput, setMaxPriceInput] = useState(committedFilters.maxPrice);
  const [minAreaInput, setMinAreaInput] = useState(committedFilters.minArea);
  const [maxAreaInput, setMaxAreaInput] = useState(committedFilters.maxArea);

  if (urlSyncKey !== prevUrlSyncKey) {
    setPrevUrlSyncKey(urlSyncKey);
    setSearchInput(committedFilters.search);
    setLocationInput(committedFilters.location);
    setMinPriceInput(committedFilters.minPrice);
    setMaxPriceInput(committedFilters.maxPrice);
    setMinAreaInput(committedFilters.minArea);
    setMaxAreaInput(committedFilters.maxArea);
  }

  const [properties, setProperties] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');

  const currentFilterKey = `${JSON.stringify(committedFilters)}|${shortlistOnly ? '1' : '0'}`;
  const loading = loadedKey !== currentFilterKey && !error;

  const commitFilters = useCallback(
    (nextFilters, keepShortlist = shortlistOnly) => {
      setError('');
      const params = buildPropertiesSearchParams(nextFilters);
      if (keepShortlist) params.set('shortlist', '1');
      setSearchParams(params, { replace: true });
    },
    [setSearchParams, shortlistOnly]
  );

  useEffect(() => {
    const trimmedSearch = searchInput.trim();
    const trimmedLocation = locationInput.trim();
    const hasPendingChange =
      trimmedSearch !== committedFilters.search ||
      trimmedLocation !== committedFilters.location ||
      minPriceInput !== committedFilters.minPrice ||
      maxPriceInput !== committedFilters.maxPrice ||
      minAreaInput !== committedFilters.minArea ||
      maxAreaInput !== committedFilters.maxArea;

    if (!hasPendingChange) return undefined;

    const timer = setTimeout(() => {
      commitFilters({
        ...committedFilters,
        search: trimmedSearch,
        location: trimmedLocation,
        minPrice: minPriceInput,
        maxPrice: maxPriceInput,
        minArea: minAreaInput,
        maxArea: maxAreaInput,
        page: 1,
      });
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [
    searchInput,
    locationInput,
    minPriceInput,
    maxPriceInput,
    minAreaInput,
    maxAreaInput,
    committedFilters,
    commitFilters,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    propertyService
      .getProperties(
        {
          ...committedFilters,
          limit: shortlistOnly ? 50 : 9,
        },
        { signal: controller.signal }
      )
      .then((res) => {
        if (!active) return;
        setProperties(res.properties || []);
        setPagination(res.pagination || { total: 0, page: 1, totalPages: 1 });
        setError('');
        setLoadedKey(currentFilterKey);
      })
      .catch((err) => {
        if (!active || isCanceledError(err)) return;
        setError(extractErrorMessage(err, 'Failed to fetch properties.'));
        setLoadedKey(currentFilterKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [committedFilters, currentFilterKey, shortlistOnly]);

  const updateFilter = useCallback(
    (key, value) => {
      commitFilters({
        ...committedFilters,
        search: searchInput.trim(),
        location: locationInput.trim(),
        minPrice: minPriceInput,
        maxPrice: maxPriceInput,
        minArea: minAreaInput,
        maxArea: maxAreaInput,
        [key]: value,
        page: key === 'page' ? value : 1,
      });
    },
    [
      committedFilters,
      searchInput,
      locationInput,
      minPriceInput,
      maxPriceInput,
      minAreaInput,
      maxAreaInput,
      commitFilters,
    ]
  );

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    commitFilters({
      ...committedFilters,
      search: searchInput.trim(),
      location: locationInput.trim(),
      minPrice: minPriceInput,
      maxPrice: maxPriceInput,
      minArea: minAreaInput,
      maxArea: maxAreaInput,
      page: 1,
    });
  };

  const handleReset = () => {
    setSearchInput('');
    setLocationInput('');
    setMinPriceInput('');
    setMaxPriceInput('');
    setMinAreaInput('');
    setMaxAreaInput('');
    setError('');
    setSearchParams(buildPropertiesSearchParams(DEFAULT_PROPERTY_FILTERS), { replace: true });
  };

  const toggleShortlistView = () => {
    commitFilters({ ...committedFilters, page: 1 }, !shortlistOnly);
  };

  const displayedProperties = useMemo(() => {
    if (!shortlistOnly) return properties;
    return properties.filter((item) => isSaved(item._id));
  }, [properties, shortlistOnly, isSaved]);

  const activeChips = useMemo(() => {
    const chips = [];
    if (shortlistOnly) {
      chips.push({ key: 'shortlist', label: `Shortlist (${savedIds.length})`, resetValue: false });
    }
    if (committedFilters.search) {
      chips.push({ key: 'search', label: `Search: "${committedFilters.search}"`, resetValue: '' });
    }
    if (committedFilters.location) {
      chips.push({
        key: 'location',
        label: `Location: "${committedFilters.location}"`,
        resetValue: '',
      });
    }
    if (committedFilters.listingType !== 'All') {
      chips.push({
        key: 'listingType',
        label: `Intent: ${committedFilters.listingType}`,
        resetValue: 'All',
      });
    }
    if (committedFilters.propertyType !== 'All') {
      chips.push({
        key: 'propertyType',
        label: `Type: ${committedFilters.propertyType}`,
        resetValue: 'All',
      });
    }
    if (committedFilters.minPrice) {
      chips.push({
        key: 'minPrice',
        label: `Min: ${formatINR(committedFilters.minPrice)}`,
        resetValue: '',
      });
    }
    if (committedFilters.maxPrice) {
      chips.push({
        key: 'maxPrice',
        label: `Max: ${formatINR(committedFilters.maxPrice)}`,
        resetValue: '',
      });
    }
    if (committedFilters.minBedrooms) {
      chips.push({
        key: 'minBedrooms',
        label: `${committedFilters.minBedrooms}+ Beds`,
        resetValue: '',
      });
    }
    if (committedFilters.minBathrooms) {
      chips.push({
        key: 'minBathrooms',
        label: `${committedFilters.minBathrooms}+ Baths`,
        resetValue: '',
      });
    }
    if (committedFilters.minArea) {
      chips.push({
        key: 'minArea',
        label: `Min Area: ${formatArea(committedFilters.minArea)}`,
        resetValue: '',
      });
    }
    if (committedFilters.maxArea) {
      chips.push({
        key: 'maxArea',
        label: `Max Area: ${formatArea(committedFilters.maxArea)}`,
        resetValue: '',
      });
    }
    if (committedFilters.sort && committedFilters.sort !== 'newest') {
      chips.push({
        key: 'sort',
        label: `Sort: ${committedFilters.sort.replace('_', ' ')}`,
        resetValue: 'newest',
      });
    }
    return chips;
  }, [committedFilters, shortlistOnly, savedIds.length]);

  const handleRemoveChip = (chip) => {
    if (chip.key === 'shortlist') {
      commitFilters(committedFilters, false);
      return;
    }
    if (chip.key === 'search') setSearchInput('');
    if (chip.key === 'location') setLocationInput('');
    if (chip.key === 'minPrice') setMinPriceInput('');
    if (chip.key === 'maxPrice') setMaxPriceInput('');
    if (chip.key === 'minArea') setMinAreaInput('');
    if (chip.key === 'maxArea') setMaxAreaInput('');

    commitFilters({
      ...committedFilters,
      ...(chip.key === 'search' ? { search: '' } : {}),
      ...(chip.key === 'location' ? { location: '' } : {}),
      ...(chip.key === 'minPrice' ? { minPrice: '' } : {}),
      ...(chip.key === 'maxPrice' ? { maxPrice: '' } : {}),
      ...(chip.key === 'minArea' ? { minArea: '' } : {}),
      ...(chip.key === 'maxArea' ? { maxArea: '' } : {}),
      [chip.key]: chip.resetValue,
      page: 1,
    });
  };

  const secondaryCount = [
    Boolean(committedFilters.location),
    Boolean(committedFilters.minPrice),
    Boolean(committedFilters.maxPrice),
    Boolean(committedFilters.minBedrooms),
    Boolean(committedFilters.minBathrooms),
    Boolean(committedFilters.minArea),
    Boolean(committedFilters.maxArea),
    committedFilters.sort !== 'newest',
  ].filter(Boolean).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Residences' }]} />

      {/* Editorial Header */}
      <div className="mt-5 flex flex-col gap-4 pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
            Verified Property Directory &middot; INR
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-normal tracking-tight text-[#181A1C] sm:text-5xl">
            Curated <span className="italic">Residences</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#57595D]">
            Search across approved and available residences, villas, and commercial spaces priced in
            Indian Rupees (&#8377;).
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 md:justify-end">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#77746C] tabular-nums">
            {loading
              ? 'Updating...'
              : shortlistOnly
              ? `${displayedProperties.length} saved in shortlist`
              : `${pagination.total} ${pagination.total === 1 ? 'residence' : 'residences'}`}
          </p>

          <button
            type="button"
            onClick={toggleShortlistView}
            aria-pressed={shortlistOnly}
            className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] transition ${
              shortlistOnly
                ? 'border-[#181A1C] bg-[#181A1C] text-[#D1B273]'
                : 'border-[#DED8CA] bg-white text-[#57595D] hover:border-[#181A1C] hover:text-[#181A1C]'
            }`}
          >
            <HeartIcon filled={shortlistOnly} className="h-3.5 w-3.5" />
            Shortlist ({savedCount})
          </button>

          <div
            className="hidden items-center border border-[#DED8CA] bg-white p-0.5 sm:inline-flex"
            role="group"
            aria-label="Layout view"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              aria-label="Grid view"
              className={`rounded-[1px] p-1.5 transition ${
                viewMode === 'grid'
                  ? 'bg-[#181A1C] text-white'
                  : 'text-[#57595D] hover:text-[#181A1C]'
              }`}
            >
              <GridIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              aria-label="List view"
              className={`rounded-[1px] p-1.5 transition ${
                viewMode === 'list'
                  ? 'bg-[#181A1C] text-white'
                  : 'text-[#57595D] hover:text-[#181A1C]'
              }`}
            >
              <ListIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Hairline Discovery & Filter Bar */}
      <div className="border-y border-[#DED8CA] bg-white/75 px-4 py-4 sm:px-5">
        <form onSubmit={handleSearchSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative sm:col-span-2 lg:col-span-4">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77746C]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title, neighborhood, keyword..."
              aria-label="Search by title, location, or keyword"
              className="w-full rounded-[2px] border border-[#DED8CA] bg-white py-2.5 pl-10 pr-4 text-sm text-[#181A1C] placeholder:text-[#77746C] focus:border-[#B38B41] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <input
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              placeholder="City / Locality"
              aria-label="Filter by location"
              className="w-full rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2.5 text-sm text-[#181A1C] placeholder:text-[#77746C] focus:border-[#B38B41] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={committedFilters.listingType}
              onChange={(e) => updateFilter('listingType', e.target.value)}
              aria-label="Filter by listing type"
              className="w-full rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2.5 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
            >
              {LISTING_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type === 'All' ? 'Buy or Lease' : type}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={committedFilters.propertyType}
              onChange={(e) => updateFilter('propertyType', e.target.value)}
              aria-label="Filter by property type"
              className="w-full rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2.5 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
            >
              {PROPERTY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type === 'All' ? 'All Categories' : type}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2 sm:col-span-2 lg:col-span-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
              className="flex-1"
            >
              <SlidersIcon className="h-3.5 w-3.5" />
              More{secondaryCount > 0 ? ` (${secondaryCount})` : ''}
            </Button>
          </div>
        </form>

        {filtersOpen && (
          <div className="mt-4 grid gap-3 border-t border-[#EBE6DC] pt-4 sm:grid-cols-2 lg:grid-cols-7">
            <div>
              <label
                htmlFor="filter-min-price"
                className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]"
              >
                Min Price (&#8377;)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min="0"
                value={minPriceInput}
                onChange={(e) => setMinPriceInput(e.target.value)}
                placeholder="No min"
                className="w-full rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="filter-max-price"
                className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]"
              >
                Max Price (&#8377;)
              </label>
              <input
                id="filter-max-price"
                type="number"
                min="0"
                value={maxPriceInput}
                onChange={(e) => setMaxPriceInput(e.target.value)}
                placeholder="No max"
                className="w-full rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="filter-bedrooms"
                className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]"
              >
                Bedrooms
              </label>
              <select
                id="filter-bedrooms"
                value={committedFilters.minBedrooms}
                onChange={(e) => updateFilter('minBedrooms', e.target.value)}
                className="w-full rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
              >
                <option value="">Any Beds</option>
                <option value="1">1+ Beds</option>
                <option value="2">2+ Beds</option>
                <option value="3">3+ Beds</option>
                <option value="4">4+ Beds</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-bathrooms"
                className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]"
              >
                Bathrooms
              </label>
              <select
                id="filter-bathrooms"
                value={committedFilters.minBathrooms}
                onChange={(e) => updateFilter('minBathrooms', e.target.value)}
                className="w-full rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
              >
                <option value="">Any Baths</option>
                <option value="1">1+ Baths</option>
                <option value="2">2+ Baths</option>
                <option value="3">3+ Baths</option>
                <option value="4">4+ Baths</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-min-area"
                className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]"
              >
                Min Area (sq ft)
              </label>
              <input
                id="filter-min-area"
                type="number"
                min="0"
                value={minAreaInput}
                onChange={(e) => setMinAreaInput(e.target.value)}
                placeholder="e.g. 1000"
                className="w-full rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="filter-max-area"
                className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]"
              >
                Max Area (sq ft)
              </label>
              <input
                id="filter-max-area"
                type="number"
                min="0"
                value={maxAreaInput}
                onChange={(e) => setMaxAreaInput(e.target.value)}
                placeholder="No max"
                className="w-full rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="filter-sort"
                className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]"
              >
                Sort Order
              </label>
              <select
                id="filter-sort"
                value={committedFilters.sort}
                onChange={(e) => updateFilter('sort', e.target.value)}
                className="w-full rounded-[2px] border border-[#DED8CA] bg-white px-3 py-2 text-sm text-[#181A1C] focus:border-[#B38B41] focus:outline-none"
              >
                <option value="newest">Newest First</option>
                <option value="relevance">Relevance</option>
                <option value="oldest">Oldest First</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="area_desc">Largest Area</option>
              </select>
            </div>
          </div>
        )}

        {activeChips.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#EBE6DC] pt-3.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]">
              Active:
            </span>
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => handleRemoveChip(chip)}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E7D6B1] bg-[#F6EFE2] px-2.5 py-1 text-xs font-medium text-[#72541D] transition hover:bg-[#EFE2C6]"
              >
                {chip.label}
                <CloseIcon className="h-3 w-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={handleReset}
              className="ml-1 text-xs font-semibold uppercase tracking-[0.1em] text-[#57595D] underline underline-offset-4 hover:text-[#181A1C]"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Compare Tray Notification Strip */}
      {compareCount > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border border-[#DED8CA] bg-[#181A1C] px-5 py-3 text-white">
          <div className="flex items-center gap-2.5 text-sm">
            <CompareIcon className="h-4 w-4 text-[#D1B273]" />
            <span>
              <strong className="font-semibold text-[#D1B273] tabular-nums">
                {compareCount} of {maxCompare}
              </strong>{' '}
              properties selected for side-by-side comparison.
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={clearCompare}
              className="text-xs font-medium uppercase tracking-[0.12em] text-stone-300 hover:text-white"
            >
              Clear
            </button>
            <Link to="/compare" className={buttonStyles({ variant: 'gold', size: 'sm' })}>
              Compare Now
            </Link>
          </div>
        </div>
      )}

      {/* Directory Grid / List */}
      <div className="mt-10">
        {error && (
          <div className="mb-6">
            <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
          </div>
        )}

        {loading ? (
          <PropertyGridSkeleton count={6} />
        ) : displayedProperties.length === 0 ? (
          <EmptyState
            title={shortlistOnly ? 'Your shortlist is empty' : 'No matching residences'}
            description={
              shortlistOnly
                ? 'Save residences using the heart icon on any listing to manage them in My Shortlist.'
                : 'Try broadening your search keywords, INR price range, area bounds, or category.'
            }
            action={
              shortlistOnly ? (
                <div className="flex flex-wrap justify-center gap-3">
                  <Button variant="primary" size="md" onClick={handleReset}>
                    View All Residences
                  </Button>
                  <Link to="/shortlist" className={buttonStyles({ variant: 'secondary', size: 'md' })}>
                    Go to My Shortlist
                  </Link>
                </div>
              ) : (
                <Button variant="primary" size="md" onClick={handleReset}>
                  Clear All Filters
                </Button>
              )
            }
          />
        ) : (
          <>
            <div
              className={
                viewMode === 'list'
                  ? 'space-y-8'
                  : 'grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3'
              }
            >
              {displayedProperties.map((property) => (
                <PropertyCard key={property._id} property={property} layout={viewMode} />
              ))}
            </div>

            {!shortlistOnly && (
              <div className="mt-12">
                <Pagination
                  page={pagination.page}
                  totalPages={pagination.totalPages}
                  totalItems={pagination.total}
                  itemLabel="residences"
                  onPageChange={(nextPage) => updateFilter('page', nextPage)}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
