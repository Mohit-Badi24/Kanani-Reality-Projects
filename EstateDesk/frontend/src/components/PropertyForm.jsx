import { useState } from 'react';
import {
  FALLBACK_PROPERTY_IMAGE,
  formatArea,
  formatPrice,
  handlePropertyImageError,
} from '../utils/formatters';
import { AlertBanner } from './AlertBanner';
import { PlusIcon, TrashIcon } from './Icons';
import { StatusBadge } from './StatusBadge';
import { Button } from './ui/Button';
import { InputField, SelectField, TextareaField } from './ui/FormField';

const PROPERTY_TYPES = ['Apartment', 'Villa', 'House', 'Commercial'];
const LISTING_TYPES = ['Buy', 'Rent'];
const AVAILABILITY_STATUSES = ['Available', 'Pending', 'Sold', 'Rented'];

const SUGGESTED_AMENITIES = [
  '24x7 Security',
  'Covered Parking',
  'Private Terrace',
  'Swimming Pool',
  'Concierge',
  'Modular Kitchen',
  'Vastu Compliant',
  'Power Backup',
  'Smart Climate Control',
  'High-Speed Fiber',
  'Landscaped Courtyard',
  'Gymnasium',
];

const DEFAULT_VALUES = {
  title: '',
  description: '',
  price: '',
  propertyType: 'Apartment',
  listingType: 'Buy',
  location: '',
  bedrooms: '2',
  bathrooms: '2',
  areaSqFt: '',
  imageUrl: '',
  availabilityStatus: 'Available',
};

const isValidHttpUrl = (value) => {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export function PropertyForm({
  initialValues = {},
  onSubmit,
  submitLabel = 'Save Property',
  submitting = false,
  serverError = '',
  serverFieldErrors = {},
  onCancel,
  allowDraftOption = false,
}) {
  const [form, setForm] = useState({
    ...DEFAULT_VALUES,
    ...initialValues,
    price: initialValues.price !== undefined ? String(initialValues.price) : DEFAULT_VALUES.price,
    bedrooms:
      initialValues.bedrooms !== undefined
        ? String(initialValues.bedrooms)
        : DEFAULT_VALUES.bedrooms,
    bathrooms:
      initialValues.bathrooms !== undefined
        ? String(initialValues.bathrooms)
        : DEFAULT_VALUES.bathrooms,
    areaSqFt:
      initialValues.areaSqFt !== undefined
        ? String(initialValues.areaSqFt)
        : DEFAULT_VALUES.areaSqFt,
  });

  const [galleryImages, setGalleryImages] = useState(() =>
    Array.isArray(initialValues.galleryImages)
      ? initialValues.galleryImages.map((img) => ({
          url: img?.url || '',
          caption: img?.caption || '',
        }))
      : []
  );

  const [floorPlanImages, setFloorPlanImages] = useState(() =>
    Array.isArray(initialValues.floorPlanImages)
      ? initialValues.floorPlanImages.map((img) => ({
          url: img?.url || '',
          caption: img?.caption || '',
        }))
      : []
  );

  const [amenities, setAmenities] = useState(() =>
    Array.isArray(initialValues.amenities) ? initialValues.amenities : []
  );
  const [customAmenity, setCustomAmenity] = useState('');
  const [submissionIntent, setSubmissionIntent] = useState(
    initialValues.approvalStatus === 'Draft' ? 'Draft' : 'Pending Approval'
  );

  const [localErrors, setLocalErrors] = useState({});
  const errors = { ...localErrors, ...serverFieldErrors };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (localErrors[name]) {
      setLocalErrors((prev) => {
        const copy = { ...prev };
        delete copy[name];
        return copy;
      });
    }
  };

  const addMediaRow = (setter, current, maxCount, fieldKey) => {
    if (current.length >= maxCount) return;
    setter((prev) => [...prev, { url: '', caption: '' }]);
    if (localErrors[fieldKey]) {
      setLocalErrors((prev) => {
        const next = { ...prev };
        delete next[fieldKey];
        return next;
      });
    }
  };

  const updateMediaRow = (setter, index, key, value, fieldKey) => {
    setter((prev) => prev.map((item, idx) => (idx === index ? { ...item, [key]: value } : item)));
    if (localErrors[fieldKey]) {
      setLocalErrors((prev) => {
        const next = { ...prev };
        delete next[fieldKey];
        return next;
      });
    }
  };

  const removeMediaRow = (setter, index, fieldKey) => {
    setter((prev) => prev.filter((_, idx) => idx !== index));
    if (localErrors[fieldKey]) {
      setLocalErrors((prev) => {
        const next = { ...prev };
        delete next[fieldKey];
        return next;
      });
    }
  };

  const toggleSuggestedAmenity = (label) => {
    setAmenities((prev) => {
      if (prev.includes(label)) {
        return prev.filter((item) => item !== label);
      }
      if (prev.length >= 20) return prev;
      return [...prev, label];
    });
  };

  const addCustomAmenity = () => {
    const trimmed = customAmenity.trim();
    if (trimmed.length < 2 || trimmed.length > 40) return;
    if (amenities.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      setCustomAmenity('');
      return;
    }
    if (amenities.length >= 20) return;
    setAmenities((prev) => [...prev, trimmed]);
    setCustomAmenity('');
  };

  const validate = () => {
    const nextErrors = {};
    if (form.title.trim().length < 3) {
      nextErrors.title = 'Title must be at least 3 characters.';
    }
    if (form.description.trim().length < 10) {
      nextErrors.description = 'Description must be at least 10 characters.';
    }
    if (form.price === '' || Number(form.price) < 0 || Number.isNaN(Number(form.price))) {
      nextErrors.price = 'Enter a valid non-negative price in INR.';
    }
    if (form.location.trim().length < 2) {
      nextErrors.location = 'Location is required.';
    }
    if (form.bedrooms === '' || Number(form.bedrooms) < 0 || !Number.isInteger(Number(form.bedrooms))) {
      nextErrors.bedrooms = 'Bedrooms must be a whole number (0 or more).';
    }
    if (form.bathrooms === '' || Number(form.bathrooms) < 0 || Number.isNaN(Number(form.bathrooms))) {
      nextErrors.bathrooms = 'Bathrooms must be 0 or more.';
    }
    if (form.areaSqFt === '' || Number(form.areaSqFt) < 50 || Number.isNaN(Number(form.areaSqFt))) {
      nextErrors.areaSqFt = 'Area must be at least 50 sq ft.';
    }
    if (!isValidHttpUrl(form.imageUrl)) {
      nextErrors.imageUrl = 'Cover image URL must begin with http:// or https://.';
    }

    const nonEmptyGallery = galleryImages.filter((item) => item.url.trim().length > 0);
    for (let i = 0; i < nonEmptyGallery.length; i += 1) {
      if (!isValidHttpUrl(nonEmptyGallery[i].url)) {
        nextErrors.galleryImages = `Gallery image ${i + 1} must be a valid http:// or https:// URL.`;
        break;
      }
    }

    const nonEmptyFloorPlans = floorPlanImages.filter((item) => item.url.trim().length > 0);
    for (let i = 0; i < nonEmptyFloorPlans.length; i += 1) {
      if (!isValidHttpUrl(nonEmptyFloorPlans[i].url)) {
        nextErrors.floorPlanImages = `Floor plan ${i + 1} must be a valid http:// or https:// URL.`;
        break;
      }
    }

    setLocalErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      propertyType: form.propertyType,
      listingType: form.listingType,
      location: form.location.trim(),
      bedrooms: Number(form.bedrooms),
      bathrooms: Number(form.bathrooms),
      areaSqFt: Number(form.areaSqFt),
      imageUrl: form.imageUrl.trim(),
      galleryImages: galleryImages
        .filter((item) => item.url.trim().length > 0)
        .map((item) => ({ url: item.url.trim(), caption: item.caption.trim() })),
      floorPlanImages: floorPlanImages
        .filter((item) => item.url.trim().length > 0)
        .map((item) => ({ url: item.url.trim(), caption: item.caption.trim() })),
      amenities,
      availabilityStatus: form.availabilityStatus,
    };

    if (allowDraftOption) {
      payload.approvalStatus = submissionIntent;
    }

    onSubmit(payload);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8" noValidate>
      {serverError && <AlertBanner type="error" message={serverError} />}

      <div className="grid gap-10 lg:grid-cols-12">
        {/* Structured Editorial Form Sections */}
        <div className="space-y-10 lg:col-span-7">
          <section className="space-y-5 border-t border-[#DED8CA] pt-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
                01 &middot; Identity &amp; Narrative
              </p>
              <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
                Core Residence Details
              </h2>
            </div>

            <InputField
              id="title"
              name="title"
              type="text"
              label="Property Title"
              required
              value={form.title}
              onChange={handleChange}
              placeholder="e.g. Malabar Hill Sea-View Penthouse"
              error={errors.title}
            />

            <TextareaField
              id="description"
              name="description"
              label="Architectural Description"
              required
              rows={5}
              value={form.description}
              onChange={handleChange}
              placeholder="Describe architectural highlights, interior finishes, outdoor living, and neighborhood character..."
              hint="Minimum 10 characters; up to 3,000 characters."
              error={errors.description}
            />

            <InputField
              id="location"
              name="location"
              type="text"
              label="Location"
              required
              value={form.location}
              onChange={handleChange}
              placeholder="e.g. Bandra West, Mumbai"
              error={errors.location}
            />
          </section>

          <section className="space-y-5 border-t border-[#DED8CA] pt-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
                02 &middot; Valuation &amp; Category
              </p>
              <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
                Classification &amp; Pricing (INR)
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                id="propertyType"
                name="propertyType"
                label="Property Category"
                required
                value={form.propertyType}
                onChange={handleChange}
                error={errors.propertyType}
              >
                {PROPERTY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </SelectField>

              <SelectField
                id="listingType"
                name="listingType"
                label="Listing Type"
                required
                value={form.listingType}
                onChange={handleChange}
                error={errors.listingType}
              >
                {LISTING_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <InputField
                id="price"
                name="price"
                type="number"
                min="0"
                label={
                  form.listingType === 'Rent'
                    ? 'Monthly Lease Rate (INR ₹)'
                    : 'Asking Price (INR ₹)'
                }
                required
                value={form.price}
                onChange={handleChange}
                placeholder={form.listingType === 'Rent' ? 'e.g. 65000' : 'e.g. 12500000'}
                hint="Enter numeric Indian Rupee value without commas."
                error={errors.price}
              />

              <SelectField
                id="availabilityStatus"
                name="availabilityStatus"
                label="Availability Status"
                required
                value={form.availabilityStatus}
                onChange={handleChange}
                error={errors.availabilityStatus}
              >
                {AVAILABILITY_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </SelectField>
            </div>
          </section>

          <section className="space-y-5 border-t border-[#DED8CA] pt-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
                03 &middot; Dimensions &amp; Amenities
              </p>
              <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
                Architectural Specifications
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <InputField
                id="bedrooms"
                name="bedrooms"
                type="number"
                min="0"
                max="50"
                label="Bedrooms"
                required
                value={form.bedrooms}
                onChange={handleChange}
                error={errors.bedrooms}
              />

              <InputField
                id="bathrooms"
                name="bathrooms"
                type="number"
                min="0"
                max="50"
                step="0.5"
                label="Bathrooms"
                required
                value={form.bathrooms}
                onChange={handleChange}
                error={errors.bathrooms}
              />

              <InputField
                id="areaSqFt"
                name="areaSqFt"
                type="number"
                min="50"
                label="Interior Area (sq ft)"
                required
                value={form.areaSqFt}
                onChange={handleChange}
                placeholder="e.g. 2650"
                error={errors.areaSqFt}
              />
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#181A1C]">
                  Amenities ({amenities.length}/20)
                </span>
                {errors.amenities && (
                  <span className="text-xs text-[#9B2219]">{errors.amenities}</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_AMENITIES.map((label) => {
                  const selected = amenities.includes(label);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleSuggestedAmenity(label)}
                      className={`rounded-[2px] border px-3 py-1 text-xs font-medium transition ${
                        selected
                          ? 'border-[#181A1C] bg-[#181A1C] text-[#D1B273]'
                          : 'border-[#DED8CA] bg-white text-[#57595D] hover:border-[#181A1C] hover:text-[#181A1C]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customAmenity}
                  onChange={(e) => setCustomAmenity(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomAmenity();
                    }
                  }}
                  placeholder="Add custom amenity (e.g. Private Lift)"
                  maxLength={40}
                  className="flex-1 rounded-[2px] border border-[#D4CEC0] bg-white px-3 py-2 text-sm text-[#181A1C] focus:border-[#181A1C] focus:outline-none"
                />
                <Button type="button" variant="secondary" size="sm" onClick={addCustomAmenity}>
                  Add
                </Button>
              </div>
            </div>
          </section>

          <section className="space-y-6 border-t border-[#DED8CA] pt-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
                04 &middot; Gallery &amp; Floor Plans
              </p>
              <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
                Additional Photography &amp; Schematics
              </h2>
            </div>

            {/* Gallery Images */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#181A1C]">
                    Gallery Photos ({galleryImages.length}/10)
                  </h3>
                  <p className="text-xs text-[#77746C]">
                    Add high-resolution interior, exterior, and amenity URLs.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={galleryImages.length >= 10}
                  onClick={() => addMediaRow(setGalleryImages, galleryImages, 10, 'galleryImages')}
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  Add Photo
                </Button>
              </div>
              {errors.galleryImages && (
                <p className="text-xs text-[#9B2219]">{errors.galleryImages}</p>
              )}

              {galleryImages.map((item, idx) => (
                <div
                  key={`gallery-${idx}`}
                  className="grid gap-2 border border-[#EBE6DC] bg-white p-3 sm:grid-cols-12 sm:items-center"
                >
                  <input
                    type="url"
                    value={item.url}
                    onChange={(e) =>
                      updateMediaRow(setGalleryImages, idx, 'url', e.target.value, 'galleryImages')
                    }
                    placeholder="https://images.unsplash.com/..."
                    className="rounded-[2px] border border-[#D4CEC0] px-2.5 py-1.5 text-sm text-[#181A1C] sm:col-span-6"
                  />
                  <input
                    type="text"
                    value={item.caption}
                    onChange={(e) =>
                      updateMediaRow(
                        setGalleryImages,
                        idx,
                        'caption',
                        e.target.value,
                        'galleryImages'
                      )
                    }
                    placeholder="Caption (e.g. Living Salon)"
                    maxLength={120}
                    className="rounded-[2px] border border-[#D4CEC0] px-2.5 py-1.5 text-sm text-[#181A1C] sm:col-span-5"
                  />
                  <button
                    type="button"
                    onClick={() => removeMediaRow(setGalleryImages, idx, 'galleryImages')}
                    aria-label="Remove gallery photo"
                    className="flex h-8 w-8 items-center justify-center rounded-[2px] border border-[#DED8CA] text-[#9B2219] hover:bg-red-50 sm:col-span-1"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Floor Plan Images */}
            <div className="space-y-3 border-t border-[#EBE6DC] pt-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#181A1C]">
                    Floor Plans ({floorPlanImages.length}/5)
                  </h3>
                  <p className="text-xs text-[#77746C]">
                    Optional architectural floor plan or site layout image URLs.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={floorPlanImages.length >= 5}
                  onClick={() =>
                    addMediaRow(setFloorPlanImages, floorPlanImages, 5, 'floorPlanImages')
                  }
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  Add Floor Plan
                </Button>
              </div>
              {errors.floorPlanImages && (
                <p className="text-xs text-[#9B2219]">{errors.floorPlanImages}</p>
              )}

              {floorPlanImages.map((item, idx) => (
                <div
                  key={`floor-${idx}`}
                  className="grid gap-2 border border-[#EBE6DC] bg-white p-3 sm:grid-cols-12 sm:items-center"
                >
                  <input
                    type="url"
                    value={item.url}
                    onChange={(e) =>
                      updateMediaRow(
                        setFloorPlanImages,
                        idx,
                        'url',
                        e.target.value,
                        'floorPlanImages'
                      )
                    }
                    placeholder="https://.../floorplan.jpg"
                    className="rounded-[2px] border border-[#D4CEC0] px-2.5 py-1.5 text-sm text-[#181A1C] sm:col-span-6"
                  />
                  <input
                    type="text"
                    value={item.caption}
                    onChange={(e) =>
                      updateMediaRow(
                        setFloorPlanImages,
                        idx,
                        'caption',
                        e.target.value,
                        'floorPlanImages'
                      )
                    }
                    placeholder="Level / Wing (e.g. Ground Floor Plan)"
                    maxLength={120}
                    className="rounded-[2px] border border-[#D4CEC0] px-2.5 py-1.5 text-sm text-[#181A1C] sm:col-span-5"
                  />
                  <button
                    type="button"
                    onClick={() => removeMediaRow(setFloorPlanImages, idx, 'floorPlanImages')}
                    aria-label="Remove floor plan"
                    className="flex h-8 w-8 items-center justify-center rounded-[2px] border border-[#DED8CA] text-[#9B2219] hover:bg-red-50 sm:col-span-1"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Sticky Cover Media Input + Live Editorial Card Preview */}
        <div className="lg:col-span-5">
          <div className="sticky top-26 space-y-6 border-t-2 border-[#181A1C] bg-white p-6 shadow-[0_8px_28px_-16px_rgba(24,26,28,0.12)] sm:p-7">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
                05 &middot; Cover Photography &amp; Preview
              </p>
              <h2 className="mt-1 font-serif text-2xl font-normal text-[#181A1C]">
                Cover Media
              </h2>
            </div>

            <InputField
              id="imageUrl"
              name="imageUrl"
              type="url"
              label="Cover Image URL"
              required
              value={form.imageUrl}
              onChange={handleChange}
              placeholder="https://images.unsplash.com/..."
              hint="Direct http:// or https:// image link."
              error={errors.imageUrl}
            />

            {allowDraftOption && (
              <SelectField
                id="submissionIntent"
                name="submissionIntent"
                label="Submission Action"
                value={submissionIntent}
                onChange={(e) => setSubmissionIntent(e.target.value)}
                hint="Submitted listings enter moderation before public publication."
              >
                <option value="Pending Approval">Submit for Admin Approval</option>
                <option value="Draft">Save as Draft (Private)</option>
              </SelectField>
            )}

            {/* Editorial Preview */}
            <div className="border-t border-[#EBE6DC] pt-5">
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#77746C]">
                Live Directory Preview (INR)
              </p>
              <div className="relative aspect-[4/3] overflow-hidden rounded-[2px] bg-[#EFEAE0]">
                <img
                  src={form.imageUrl || FALLBACK_PROPERTY_IMAGE}
                  alt="Listing card preview"
                  decoding="async"
                  onError={handlePropertyImageError}
                  className="h-full w-full object-cover"
                />
                <span className="absolute left-3 top-3 rounded-[2px] bg-[#111214]/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F8F6F1]">
                  {form.listingType === 'Rent' ? 'For Lease' : 'For Sale'}
                </span>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[10px] font-semibold uppercase tracking-[0.2em] text-[#936F2B]">
                    {form.location.trim() || 'City, State'}
                  </span>
                  <StatusBadge value={form.availabilityStatus} minimal />
                </div>
                <p className="mt-1.5 truncate font-serif text-xl font-medium text-[#181A1C]">
                  {form.title.trim() || 'Untitled Residence'}
                </p>
                <div className="mt-3 flex items-baseline justify-between gap-2 border-b border-[#DED8CA] pb-4">
                  <span className="text-base font-semibold text-[#181A1C] tabular-nums">
                    {formatPrice(form.price || 0, form.listingType)}
                  </span>
                  <span className="text-xs text-[#57595D] tabular-nums">
                    {form.bedrooms || 0} Bd &middot; {form.bathrooms || 0} Ba &middot;{' '}
                    {formatArea(form.areaSqFt || 0)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              {onCancel && (
                <Button variant="secondary" size="md" onClick={onCancel} disabled={submitting}>
                  Cancel
                </Button>
              )}
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={submitting}
                className="flex-1 sm:flex-initial"
              >
                {submitting ? 'Saving...' : submitLabel}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
