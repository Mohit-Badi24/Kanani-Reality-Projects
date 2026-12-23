const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export const formatINR = (amount) => {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    return INR_FORMATTER.format(0);
  }
  return INR_FORMATTER.format(Math.round(numericAmount));
};

export const formatPrice = (price, listingType = 'Buy') => {
  const formatted = formatINR(price);
  return listingType === 'Rent' ? `${formatted}/mo` : formatted;
};

export const formatDate = (isoDate) => {
  if (!isoDate) return '—';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
};

export const formatArea = (sqFt) => {
  const num = Number(sqFt) || 0;
  return `${new Intl.NumberFormat('en-IN').format(num)} sq ft`;
};

export const FALLBACK_PROPERTY_IMAGE = '/images/fallback-property.jpg';

export const handlePropertyImageError = (event) => {
  const img = event?.currentTarget;
  if (!img) return;
  if (img.dataset?.fallbackApplied) return;
  if (img.dataset) {
    img.dataset.fallbackApplied = 'true';
  }
  img.onerror = null;
  img.src = FALLBACK_PROPERTY_IMAGE;
};
