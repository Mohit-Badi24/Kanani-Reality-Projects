import { memo } from 'react';
import { Link } from 'react-router-dom';
import { useCompare } from '../context/useCompare';
import { useShortlist } from '../context/useShortlist';
import { useToast } from '../context/useToast';
import { extractErrorMessage } from '../services/api';
import {
  FALLBACK_PROPERTY_IMAGE,
  formatArea,
  formatPrice,
  handlePropertyImageError,
} from '../utils/formatters';
import { ArrowRightIcon, CompareIcon, HeartIcon, StarIcon } from './Icons';
import { StatusBadge } from './StatusBadge';

export const PropertyCard = memo(function PropertyCard({
  property,
  layout = 'grid',
  eager = false,
}) {
  const { isSaved, toggleSaved } = useShortlist();
  const { isCompared, toggleCompare } = useCompare();
  const { notify } = useToast();

  const saved = isSaved(property._id);
  const compared = isCompared(property._id);
  const isList = layout === 'list';

  const handleToggleSave = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const added = await toggleSaved(property);
      notify({
        type: added ? 'success' : 'info',
        title: added ? 'Saved to Shortlist' : 'Removed from Shortlist',
        message: property.title,
        durationMs: 2600,
      });
    } catch (error) {
      notify({
        type: 'error',
        title: 'Shortlist update failed',
        message: extractErrorMessage(error, 'Could not update saved shortlist.'),
      });
    }
  };

  const handleToggleCompare = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const result = toggleCompare(property);
    if (result.status === 'limit_reached') {
      notify({
        type: 'info',
        title: 'Comparison Limit Reached',
        message: `You can compare up to ${result.max} properties side by side.`,
      });
      return;
    }
    notify({
      type: result.status === 'added' ? 'success' : 'info',
      title: result.status === 'added' ? 'Added to Compare' : 'Removed from Compare',
      message: property.title,
      durationMs: 2200,
    });
  };

  if (isList) {
    return (
      <article className="group grid gap-6 border-b border-[#DED8CA] pb-8 md:grid-cols-12 md:items-center">
        <Link
          to={`/properties/${property._id}`}
          className="relative block aspect-[16/10] overflow-hidden rounded-[2px] bg-[#EFEAE0] md:col-span-5"
        >
          <img
            src={property.imageUrl || FALLBACK_PROPERTY_IMAGE}
            alt={property.title}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            onError={handlePropertyImageError}
            className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.03]"
          />
          <span className="absolute left-3.5 top-3.5 rounded-[2px] bg-[#111214]/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F8F6F1] backdrop-blur-xs">
            {property.listingType === 'Rent' ? 'For Lease' : 'For Sale'}
          </span>
          <div className="absolute right-3.5 top-3.5 flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleCompare}
              aria-label={compared ? 'Remove from comparison' : 'Add to comparison'}
              aria-pressed={compared}
              title={compared ? 'Compared' : 'Compare property'}
              className={`flex h-8 w-8 items-center justify-center rounded-full border transition ${
                compared
                  ? 'border-[#D1B273] bg-[#181A1C] text-[#D1B273]'
                  : 'border-white/40 bg-[#111214]/55 text-white hover:bg-[#181A1C]'
              }`}
            >
              <CompareIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleToggleSave}
              aria-label={saved ? 'Remove from shortlist' : 'Save to shortlist'}
              aria-pressed={saved}
              className={`flex h-8 w-8 items-center justify-center rounded-full border transition ${
                saved
                  ? 'border-[#D1B273] bg-[#181A1C] text-[#D1B273]'
                  : 'border-white/40 bg-[#111214]/55 text-white hover:bg-[#181A1C]'
              }`}
            >
              <HeartIcon filled={saved} className="h-4 w-4" />
            </button>
          </div>
        </Link>

        <div className="flex flex-col justify-between md:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#936F2B]">
              {property.location}
            </span>
            <div className="flex items-center gap-3">
              {property.reviewCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#181A1C] tabular-nums">
                  <StarIcon filled className="h-3.5 w-3.5 text-[#B38B41]" />
                  {Number(property.averageRating || 0).toFixed(1)}
                  <span className="text-[#77746C]">({property.reviewCount})</span>
                </span>
              )}
              <StatusBadge value={property.availabilityStatus} minimal />
            </div>
          </div>

          <Link to={`/properties/${property._id}`} className="mt-2 block">
            <h3 className="font-serif text-2xl font-medium leading-snug text-[#181A1C] transition group-hover:text-[#936F2B]">
              {property.title}
            </h3>
          </Link>

          <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[#57595D]">
            {property.description}
          </p>

          <div className="mt-5 flex flex-wrap items-baseline justify-between gap-4 border-t border-[#EBE6DC] pt-4">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77746C]">
                {property.propertyType}
              </span>
              <p className="font-serif text-xl font-medium text-[#181A1C] tabular-nums">
                {formatPrice(property.price, property.listingType)}
              </p>
            </div>

            <div className="flex items-center gap-6">
              <p className="text-xs font-medium text-[#57595D] tabular-nums">
                {property.bedrooms} {property.bedrooms === 1 ? 'Bed' : 'Beds'} &middot;{' '}
                {property.bathrooms} {property.bathrooms === 1 ? 'Bath' : 'Baths'} &middot;{' '}
                {formatArea(property.areaSqFt)}
              </p>
              <Link
                to={`/properties/${property._id}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#181A1C] transition group-hover:text-[#936F2B]"
              >
                Inspect
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col border-b border-[#DED8CA] pb-5">
      <Link
        to={`/properties/${property._id}`}
        className="relative block aspect-[4/3] w-full overflow-hidden rounded-[2px] bg-[#EFEAE0]"
      >
        <img
          src={property.imageUrl || FALLBACK_PROPERTY_IMAGE}
          alt={property.title}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={handlePropertyImageError}
          className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#111214]/35 to-transparent" />
        <span className="absolute left-3.5 top-3.5 rounded-[2px] bg-[#111214]/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F8F6F1] backdrop-blur-xs">
          {property.listingType === 'Rent' ? 'For Lease' : 'For Sale'}
        </span>
        <div className="absolute right-3.5 top-3.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleCompare}
            aria-label={compared ? 'Remove from comparison' : 'Add to comparison'}
            aria-pressed={compared}
            title={compared ? 'In comparison tray' : 'Compare'}
            className={`flex h-8 w-8 items-center justify-center rounded-full border transition ${
              compared
                ? 'border-[#D1B273] bg-[#181A1C] text-[#D1B273]'
                : 'border-white/40 bg-[#111214]/55 text-white hover:bg-[#181A1C]'
            }`}
          >
            <CompareIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleSave}
            aria-label={saved ? 'Remove from shortlist' : 'Save to shortlist'}
            aria-pressed={saved}
            className={`flex h-8 w-8 items-center justify-center rounded-full border transition ${
              saved
                ? 'border-[#D1B273] bg-[#181A1C] text-[#D1B273]'
                : 'border-white/40 bg-[#111214]/55 text-white hover:bg-[#181A1C]'
            }`}
          >
            <HeartIcon filled={saved} className="h-4 w-4" />
          </button>
        </div>
      </Link>

      <div className="mt-4 flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[10px] font-semibold uppercase tracking-[0.2em] text-[#936F2B]">
            {property.location}
          </span>
          <div className="flex items-center gap-2.5 shrink-0">
            {property.reviewCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#181A1C] tabular-nums">
                <StarIcon filled className="h-3 w-3 text-[#B38B41]" />
                {Number(property.averageRating || 0).toFixed(1)}
              </span>
            )}
            <StatusBadge value={property.availabilityStatus} minimal />
          </div>
        </div>

        <Link to={`/properties/${property._id}`} className="mt-1.5 block">
          <h3 className="line-clamp-1 font-serif text-xl font-medium text-[#181A1C] transition group-hover:text-[#936F2B]">
            {property.title}
          </h3>
        </Link>

        <div className="mt-auto flex flex-wrap items-baseline justify-between gap-2 pt-3">
          <span className="text-base font-semibold text-[#181A1C] tabular-nums">
            {formatPrice(property.price, property.listingType)}
          </span>
          <span className="text-xs text-[#57595D] tabular-nums">
            {property.bedrooms} {property.bedrooms === 1 ? 'Bd' : 'Bds'} &middot;{' '}
            {property.bathrooms} {property.bathrooms === 1 ? 'Ba' : 'Bas'} &middot;{' '}
            {formatArea(property.areaSqFt)}
          </span>
        </div>
      </div>
    </article>
  );
});
