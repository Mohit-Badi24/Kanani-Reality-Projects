import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  AreaIcon,
  ArrowRightIcon,
  BathIcon,
  BedIcon,
  BlueprintIcon,
  CalculatorIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CompareIcon,
  EditIcon,
  ExpandIcon,
  HeartIcon,
  MapPinIcon,
  ShareIcon,
  StarIcon,
  TrashIcon,
} from '../components/Icons';
import { PropertyCard } from '../components/PropertyCard';
import { PropertyEnquiryForm } from '../components/PropertyEnquiryForm';
import { PropertyReviewsSection } from '../components/PropertyReviewsSection';
import { StatusBadge } from '../components/StatusBadge';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { Button } from '../components/ui/Button';
import { PropertyDetailsSkeleton } from '../components/ui/Skeletons';
import { buttonStyles } from '../components/ui/buttonStyles';
import { useAuth } from '../context/useAuth';
import { useCompare } from '../context/useCompare';
import { useShortlist } from '../context/useShortlist';
import { useToast } from '../context/useToast';
import { extractErrorMessage, isCanceledError } from '../services/api';
import { propertyService } from '../services/propertyService';
import { calculateHomeLoanEmi } from '../utils/emiCalculator';
import {
  FALLBACK_PROPERTY_IMAGE,
  formatArea,
  formatDate,
  formatINR,
  formatPrice,
  handlePropertyImageError,
} from '../utils/formatters';

export function PropertyDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { isSaved, toggleSaved } = useShortlist();
  const { isCompared, toggleCompare } = useCompare();
  const { notify } = useToast();

  const [property, setProperty] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [mediaTab, setMediaTab] = useState('photos'); // 'photos' | 'floorPlans'
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const fetchDetails = async () => {
      setLoading(true);
      setError('');
      setRelated([]);
      setMediaTab('photos');
      setActiveIndex(0);

      try {
        const res = await propertyService.getPropertyById(id, { signal: controller.signal });
        if (!active) return;
        const loaded = res.property;
        setProperty(loaded);

        if (loaded?.propertyType && loaded.approvalStatus === 'Approved') {
          try {
            const relatedRes = await propertyService.getProperties(
              { propertyType: loaded.propertyType, limit: 4, sort: 'newest' },
              { signal: controller.signal }
            );
            if (!active) return;
            const filtered = (relatedRes.properties || [])
              .filter((item) => item._id !== loaded._id)
              .slice(0, 3);
            setRelated(filtered);
          } catch (relatedErr) {
            if (!isCanceledError(relatedErr)) {
              setRelated([]);
            }
          }
        }
      } catch (err) {
        if (!active || isCanceledError(err)) return;
        setError(extractErrorMessage(err, 'Property not found.'));
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchDetails();
    return () => {
      active = false;
      controller.abort();
    };
  }, [id]);

  const photoItems = useMemo(() => {
    if (!property) return [];
    const items = [
      {
        url: property.imageUrl || FALLBACK_PROPERTY_IMAGE,
        caption: `${property.title} — Primary Photograph`,
      },
    ];
    for (const extra of property.galleryImages || []) {
      if (extra?.url && extra.url !== property.imageUrl) {
        items.push({ url: extra.url, caption: extra.caption || '' });
      }
    }
    return items;
  }, [property]);

  const floorPlanItems = useMemo(() => {
    if (!property || !Array.isArray(property.floorPlanImages)) return [];
    return property.floorPlanImages.filter((item) => item?.url);
  }, [property]);

  const activeMediaList = mediaTab === 'floorPlans' && floorPlanItems.length > 0
    ? floorPlanItems
    : photoItems;

  const safeIndex = activeMediaList.length > 0 ? Math.min(activeIndex, activeMediaList.length - 1) : 0;
  const activeMedia = activeMediaList[safeIndex] || {
    url: FALLBACK_PROPERTY_IMAGE,
    caption: '',
  };

  const handlePrevImage = useCallback(() => {
    if (activeMediaList.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + activeMediaList.length) % activeMediaList.length);
  }, [activeMediaList.length]);

  const handleNextImage = useCallback(() => {
    if (activeMediaList.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % activeMediaList.length);
  }, [activeMediaList.length]);

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowLeft') handlePrevImage();
      if (e.key === 'ArrowRight') handleNextImage();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, handlePrevImage, handleNextImage]);

  const handleSummaryChange = useCallback((nextSummary) => {
    setProperty((prev) =>
      prev
        ? {
            ...prev,
            averageRating: nextSummary.averageRating,
            reviewCount: nextSummary.reviewCount,
          }
        : prev
    );
  }, []);

  const saved = property ? isSaved(property._id) : false;
  const compared = property ? isCompared(property._id) : false;
  const canManage = Boolean(property && (isAdmin || property.isOwner));

  const handleToggleShortlist = async () => {
    if (!property) return;
    try {
      const added = await toggleSaved(property);
      notify({
        type: added ? 'success' : 'info',
        title: added ? 'Saved to Shortlist' : 'Removed from Shortlist',
        message: property.title,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Shortlist update failed',
        message: extractErrorMessage(err, 'Unable to update shortlist.'),
      });
    }
  };

  const handleToggleCompare = () => {
    if (!property) return;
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
    });
  };

  const handleShareLink = async () => {
    const url = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        notify({
          type: 'success',
          title: 'Link copied',
          message: 'Residence URL copied to your clipboard.',
        });
      } else {
        notify({ type: 'info', title: 'Share URL', message: url });
      }
    } catch {
      notify({ type: 'info', title: 'Property URL', message: url });
    }
  };

  const handleDelete = async () => {
    try {
      setDeleting(true);
      await propertyService.deleteProperty(id);
      notify({
        type: 'success',
        title: 'Listing removed',
        message: `"${property?.title}" has been permanently deleted.`,
      });
      navigate(isAdmin ? '/admin' : '/dashboard', {
        state: { notice: `"${property?.title}" was deleted.` },
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to delete property.'));
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const illustrativeEmi = useMemo(() => {
    if (!property || property.listingType !== 'Buy' || !property.price) return null;
    return calculateHomeLoanEmi({
      propertyPrice: property.price,
      downPayment: 20,
      downPaymentType: 'percent',
      annualInterestRate: 8.5,
      tenureYears: 20,
    });
  }, [property]);

  if (loading) {
    return <PropertyDetailsSkeleton />;
  }

  if (error || !property) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <AlertBanner type="error" message={error || 'Property could not be located.'} />
        <div className="mt-6">
          <Link to="/properties" className={buttonStyles({ variant: 'primary', size: 'md' })}>
            &larr; Back to Residences
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Top Utility Row */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Breadcrumbs
          items={[
            { label: 'Home', to: '/' },
            { label: 'Residences', to: '/properties' },
            { label: property.title },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" size="xs" onClick={handleToggleCompare}>
            <CompareIcon className={`h-3.5 w-3.5 ${compared ? 'text-[#B38B41]' : ''}`} />
            {compared ? 'Compared' : 'Compare'}
          </Button>
          <Button variant="secondary" size="xs" onClick={handleToggleShortlist}>
            <HeartIcon filled={saved} className={`h-3.5 w-3.5 ${saved ? 'text-[#B38B41]' : ''}`} />
            {saved ? 'Saved' : 'Save'}
          </Button>
          <Button variant="secondary" size="xs" onClick={handleShareLink}>
            <ShareIcon className="h-3.5 w-3.5" />
            Share
          </Button>

          {canManage && (
            <>
              <Link
                to={
                  isAdmin
                    ? `/admin/properties/${property._id}/edit`
                    : `/properties/${property._id}/edit`
                }
                className={buttonStyles({ variant: 'secondary', size: 'xs' })}
              >
                <EditIcon className="h-3.5 w-3.5" />
                Edit
              </Link>
              <Button variant="dangerSoft" size="xs" onClick={() => setDeleteOpen(true)}>
                <TrashIcon className="h-3.5 w-3.5" />
                Delete
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Approval Status Notice (visible only to owner or admin on unapproved listings) */}
      {property.approvalStatus && property.approvalStatus !== 'Approved' && (
        <div className="mb-6">
          <AlertBanner
            type={property.approvalStatus === 'Rejected' ? 'error' : 'info'}
            message={
              property.approvalStatus === 'Rejected'
                ? `Listing Rejected: ${property.rejectionReason || 'Review feedback and update listing details to resubmit.'}`
                : `Listing Moderation Status: "${property.approvalStatus}" — Visible only to you and administrators until approved.`
            }
          />
        </div>
      )}

      {/* Gallery & Floor Plan Tab Switcher */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex border border-[#DED8CA] bg-white p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mediaTab === 'photos'}
            onClick={() => {
              setMediaTab('photos');
              setActiveIndex(0);
            }}
            className={`px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] transition ${
              mediaTab === 'photos'
                ? 'bg-[#181A1C] text-[#D1B273]'
                : 'text-[#57595D] hover:text-[#181A1C]'
            }`}
          >
            Photographs ({photoItems.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mediaTab === 'floorPlans'}
            disabled={floorPlanItems.length === 0}
            onClick={() => {
              setMediaTab('floorPlans');
              setActiveIndex(0);
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] transition disabled:cursor-not-allowed disabled:opacity-45 ${
              mediaTab === 'floorPlans'
                ? 'bg-[#181A1C] text-[#D1B273]'
                : 'text-[#57595D] hover:text-[#181A1C]'
            }`}
          >
            <BlueprintIcon className="h-3.5 w-3.5" />
            Floor Plans ({floorPlanItems.length})
          </button>
        </div>

        <p className="text-xs text-[#77746C] tabular-nums">
          {mediaTab === 'floorPlans' ? 'Architectural Schematic' : 'Property Photograph'} &middot;{' '}
          {safeIndex + 1} of {activeMediaList.length}
        </p>
      </div>

      {/* Main Media Frame */}
      <div className="group relative aspect-[16/9] max-h-[560px] w-full overflow-hidden rounded-[2px] bg-[#EFEAE0]">
        <img
          src={activeMedia.url}
          alt={activeMedia.caption || property.title}
          decoding="async"
          onError={handlePropertyImageError}
          className={`h-full w-full transition duration-700 ease-out ${
            mediaTab === 'floorPlans'
              ? 'bg-white object-contain p-4'
              : 'object-cover group-hover:scale-[1.01]'
          }`}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#111214]/65 to-transparent" />
        <div className="absolute left-4 top-4 flex flex-wrap gap-2">
          <StatusBadge value={property.listingType} />
          <StatusBadge value={property.availabilityStatus} />
          {mediaTab === 'floorPlans' && (
            <span className="rounded-[2px] bg-[#181A1C] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D1B273]">
              Floor Plan
            </span>
          )}
        </div>

        {activeMediaList.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrevImage}
              aria-label="Previous image"
              className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full border border-white/25 bg-[#111214]/70 p-2 text-white backdrop-blur-xs transition hover:bg-[#111214]"
            >
              <ChevronLeftIcon className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={handleNextImage}
              aria-label="Next image"
              className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full border border-white/25 bg-[#111214]/70 p-2 text-white backdrop-blur-xs transition hover:bg-[#111214]"
            >
              <ChevronRightIcon className="h-5 w-5" />
            </button>
          </>
        )}

        {activeMedia.caption && (
          <p className="absolute bottom-4 left-4 max-w-xl text-xs font-medium text-white/95">
            {activeMedia.caption}
          </p>
        )}

        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label="Inspect full property image"
          className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded-[2px] border border-white/25 bg-[#111214]/80 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white backdrop-blur-xs transition hover:bg-[#111214]"
        >
          <ExpandIcon className="h-3.5 w-3.5" />
          Lightbox
        </button>
      </div>

      {/* Thumbnail Strip */}
      {activeMediaList.length > 1 && (
        <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
          {activeMediaList.map((item, idx) => (
            <button
              key={`${mediaTab}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`relative h-18 w-28 shrink-0 overflow-hidden rounded-[2px] border-2 transition ${
                idx === safeIndex
                  ? 'border-[#B38B41] opacity-100'
                  : 'border-transparent opacity-70 hover:opacity-100'
              }`}
            >
              <img
                src={item.url}
                alt={item.caption || `${property.title} view ${idx + 1}`}
                loading="lazy"
                decoding="async"
                onError={handlePropertyImageError}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {/* Editorial Two-Column Dossier */}
      <div className="mt-12 grid gap-12 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          <header className="border-b border-[#DED8CA] pb-7">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
                {property.propertyType}
              </span>
              <span className="text-[#CCC3B2]">&middot;</span>
              <span className="flex items-center gap-1.5 text-xs font-medium text-[#57595D]">
                <MapPinIcon className="h-3.5 w-3.5 text-[#B38B41]" />
                {property.location}
              </span>
              {property.reviewCount > 0 && (
                <>
                  <span className="text-[#CCC3B2]">&middot;</span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#181A1C] tabular-nums">
                    <StarIcon filled className="h-3.5 w-3.5 text-[#B38B41]" />
                    {Number(property.averageRating).toFixed(1)} ({property.reviewCount})
                  </span>
                </>
              )}
            </div>

            <h1 className="mt-3 font-serif text-3xl font-normal leading-tight text-[#181A1C] sm:text-5xl">
              {property.title}
            </h1>
          </header>

          <section>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
              Architectural Narrative
            </p>
            <p className="mt-4 whitespace-pre-line text-[15px] leading-8 text-[#57595D]">
              {property.description}
            </p>
          </section>

          {Array.isArray(property.amenities) && property.amenities.length > 0 && (
            <section className="border-t border-[#DED8CA] pt-8">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
                Features &amp; Lifestyle
              </p>
              <h2 className="mt-1.5 font-serif text-2xl font-normal text-[#181A1C]">
                Property Amenities
              </h2>
              <div className="mt-5 flex flex-wrap gap-2.5">
                {property.amenities.map((amenity) => (
                  <span
                    key={amenity}
                    className="rounded-[2px] border border-[#DED8CA] bg-white px-3.5 py-1.5 text-xs font-medium text-[#181A1C]"
                  >
                    {amenity}
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="border-t border-[#DED8CA] pt-8">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
              Property Ledger
            </p>
            <h2 className="mt-1.5 font-serif text-2xl font-normal text-[#181A1C]">
              Verified Specifications
            </h2>

            <dl className="mt-6 divide-y divide-[#DED8CA] border-y border-[#DED8CA]">
              <div className="flex items-center justify-between py-3.5 text-sm">
                <dt className="text-[#77746C]">Property Category</dt>
                <dd className="font-medium text-[#181A1C]">{property.propertyType}</dd>
              </div>
              <div className="flex items-center justify-between py-3.5 text-sm">
                <dt className="text-[#77746C]">Transaction Type</dt>
                <dd className="font-medium text-[#181A1C]">
                  {property.listingType === 'Rent' ? 'For Lease (Rent)' : 'Private Sale (Buy)'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3.5 text-sm">
                <dt className="text-[#77746C]">Interior Area</dt>
                <dd className="font-medium text-[#181A1C] tabular-nums">
                  {formatArea(property.areaSqFt)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3.5 text-sm">
                <dt className="text-[#77746C]">Availability Status</dt>
                <dd>
                  <StatusBadge value={property.availabilityStatus} minimal />
                </dd>
              </div>
              <div className="flex items-center justify-between py-3.5 text-sm">
                <dt className="text-[#77746C]">Published Date</dt>
                <dd className="font-medium text-[#181A1C]">{formatDate(property.createdAt)}</dd>
              </div>
              {property.createdBy?.name && (
                <div className="flex items-center justify-between py-3.5 text-sm">
                  <dt className="text-[#77746C]">Listed By</dt>
                  <dd className="font-medium text-[#181A1C]">{property.createdBy.name}</dd>
                </div>
              )}
            </dl>
          </section>

          {/* Reviews & Ratings */}
          {property.approvalStatus === 'Approved' && (
            <PropertyReviewsSection
              propertyId={property._id}
              initialAverage={property.averageRating || 0}
              initialCount={property.reviewCount || 0}
              onSummaryChange={handleSummaryChange}
            />
          )}
        </div>

        {/* Sticky Valuation, EMI Shortcut & Enquiry Desk */}
        <aside className="space-y-6 lg:col-span-5">
          <div className="border-t-2 border-[#181A1C] bg-white p-7 shadow-[0_8px_28px_-16px_rgba(24,26,28,0.12)] sm:p-8">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#77746C]">
              {property.listingType === 'Rent' ? 'Monthly Lease Rate (INR)' : 'Asking Valuation (INR)'}
            </p>
            <p className="mt-2 font-serif text-4xl font-normal tracking-tight text-[#181A1C] tabular-nums">
              {formatPrice(property.price, property.listingType)}
            </p>

            {illustrativeEmi?.isValid && (
              <div className="mt-4 flex items-center justify-between gap-2 border border-[#EBE6DC] bg-[#FAF8F4] px-3.5 py-2.5 text-xs">
                <span className="text-[#57595D]">
                  Est. EMI (20% down, 8.5%, 20 yrs):{' '}
                  <strong className="font-semibold text-[#181A1C] tabular-nums">
                    {formatINR(illustrativeEmi.monthlyEmi)}/mo
                  </strong>
                </span>
                <Link
                  to={`/emi-calculator?price=${property.price}`}
                  className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#936F2B] hover:text-[#181A1C]"
                >
                  <CalculatorIcon className="h-3.5 w-3.5" />
                  Plan
                </Link>
              </div>
            )}

            <div className="mt-6 grid grid-cols-3 divide-x divide-[#DED8CA] border-y border-[#DED8CA] py-5">
              <div className="pr-3 text-center">
                <BedIcon className="mx-auto h-4 w-4 text-[#936F2B]" />
                <p className="mt-2 font-serif text-xl font-medium text-[#181A1C] tabular-nums">
                  {property.bedrooms}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#77746C]">
                  Beds
                </p>
              </div>
              <div className="px-3 text-center">
                <BathIcon className="mx-auto h-4 w-4 text-[#936F2B]" />
                <p className="mt-2 font-serif text-xl font-medium text-[#181A1C] tabular-nums">
                  {property.bathrooms}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#77746C]">
                  Baths
                </p>
              </div>
              <div className="pl-3 text-center">
                <AreaIcon className="mx-auto h-4 w-4 text-[#936F2B]" />
                <p className="mt-2 font-serif text-xl font-medium text-[#181A1C] tabular-nums">
                  {new Intl.NumberFormat('en-IN').format(property.areaSqFt)}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#77746C]">
                  Sq Ft
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              <Link
                to={`/emi-calculator?price=${property.price}`}
                className={`${buttonStyles({ variant: 'gold', size: 'md' })} w-full`}
              >
                <CalculatorIcon className="h-4 w-4" />
                Open Home Loan EMI Calculator
              </Link>
              <Link
                to={`/properties?location=${encodeURIComponent(property.location)}`}
                className={`${buttonStyles({ variant: 'secondary', size: 'md' })} w-full`}
              >
                More Listings Near {property.location}
              </Link>
            </div>
          </div>

          {property.approvalStatus === 'Approved' && (
            <PropertyEnquiryForm propertyId={property._id} propertyTitle={property.title} />
          )}
        </aside>
      </div>

      {/* Related Properties */}
      {related.length > 0 && (
        <section className="mt-20 border-t border-[#DED8CA] pt-14">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
                Continue Exploring
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C]">
                Related {property.propertyType} Listings
              </h2>
            </div>
            <Link
              to={`/properties?propertyType=${encodeURIComponent(property.propertyType)}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#181A1C] hover:text-[#936F2B]"
            >
              View all {property.propertyType}s
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-9 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <PropertyCard key={item._id} property={item} eager />
            ))}
          </div>
        </section>
      )}

      {/* Multi-Image Lightbox */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#111214]/94 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Property media lightbox"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close image preview"
            className="absolute right-5 top-5 rounded-[2px] border border-white/25 bg-[#181A1C] p-2.5 text-white transition hover:bg-white hover:text-[#181A1C]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>

          {activeMediaList.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePrevImage();
                }}
                aria-label="Previous image"
                className="absolute left-5 top-1/2 -translate-y-1/2 rounded-full border border-white/25 bg-[#181A1C] p-3 text-white transition hover:bg-white hover:text-[#181A1C]"
              >
                <ChevronLeftIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleNextImage();
                }}
                aria-label="Next image"
                className="absolute right-5 top-1/2 -translate-y-1/2 rounded-full border border-white/25 bg-[#181A1C] p-3 text-white transition hover:bg-white hover:text-[#181A1C]"
              >
                <ChevronRightIcon className="h-5 w-5" />
              </button>
            </>
          )}

          <img
            src={activeMedia.url}
            alt={activeMedia.caption || property.title}
            onError={handlePropertyImageError}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-6xl rounded-[2px] object-contain shadow-2xl"
          />

          <p className="mt-4 text-center text-xs text-stone-300">
            {activeMedia.caption || property.title} ({safeIndex + 1} / {activeMediaList.length})
          </p>
        </div>
      )}

      <ConfirmModal
        isOpen={deleteOpen}
        title="Delete Property Listing"
        message={`Are you sure you want to permanently remove "${property.title}"? This action cannot be undone.`}
        confirmLabel="Delete Property"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
