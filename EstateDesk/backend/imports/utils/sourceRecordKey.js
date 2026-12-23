import crypto from 'node:crypto';

export const normalizeSourceName = (sourceName) => {
  if (typeof sourceName !== 'string') return '';
  return sourceName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
};

export const normalizeSourceListingId = (sourceListingId) => {
  if (sourceListingId === null || sourceListingId === undefined) return null;
  const trimmed = String(sourceListingId).trim();
  if (!trimmed) return null;
  return trimmed.toLowerCase();
};

export const generateSourceRecordKey = ({
  sourceName,
  sourceListingId = null,
  canonicalUrl = null,
} = {}) => {
  const normalizedSource = normalizeSourceName(sourceName);
  if (!normalizedSource) {
    throw new Error('Cannot generate sourceRecordKey without a valid sourceName.');
  }

  const normalizedId = normalizeSourceListingId(sourceListingId);
  if (normalizedId) {
    return `${normalizedSource}:id:${normalizedId}`;
  }

  if (canonicalUrl && typeof canonicalUrl === 'string') {
    const hash = crypto.createHash('sha256').update(canonicalUrl).digest('hex').slice(0, 32);
    return `${normalizedSource}:url:${hash}`;
  }

  throw new Error(
    'Cannot generate sourceRecordKey without either sourceListingId or canonicalUrl.'
  );
};
