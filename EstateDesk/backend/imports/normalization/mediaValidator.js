import { normalizeSourceUrl } from '../utils/normalizeSourceUrl.js';

const cleanText = (val) => {
  if (val === null || val === undefined) return null;
  const cleaned = String(val).replace(/\s+/g, ' ').trim();
  return cleaned || null;
};

/**
 * Validate property image, floor-plan, and video URLs without fetching or copying remote files.
 * Strictly marks validated external URLs as `unverified_reference` (syntax/SSRF valid, reachability not probed).
 */
export const validatePropertyMedia = (mediaInput = {}, { sourceSlug = '' } = {}) => {
  const warnings = [];
  const invalidFields = [];
  const rejectedUrls = [];
  let duplicateUrlCount = 0;

  const validateSingleUrl = (rawUrl, fieldLabel) => {
    if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
    const trimmed = rawUrl.trim();
    if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
      invalidFields.push(fieldLabel);
      rejectedUrls.push({ url: trimmed.slice(0, 120), reason: 'Unsupported/unsafe URL scheme.' });
      warnings.push(`Rejected unsupported URL scheme in ${fieldLabel}.`);
      return null;
    }

    const check = normalizeSourceUrl(trimmed);
    if (!check.valid) {
      invalidFields.push(fieldLabel);
      rejectedUrls.push({ url: trimmed.slice(0, 120), reason: check.error });
      warnings.push(`Rejected invalid URL in ${fieldLabel}: ${check.error}`);
      return null;
    }
    return check.canonicalUrl;
  };

  const mainImageUrl = validateSingleUrl(mediaInput.mainImageUrl, 'media.mainImageUrl');

  const cleanList = (list, maxItems, fieldLabel) => {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const valid = [];
    for (const item of list.slice(0, maxItems)) {
      const canonical = validateSingleUrl(item, fieldLabel);
      if (!canonical) continue;
      if (seen.has(canonical)) {
        duplicateUrlCount += 1;
        continue;
      }
      seen.add(canonical);
      valid.push(canonical);
    }
    return valid;
  };

  const galleryImageUrls = cleanList(mediaInput.galleryImageUrls, 15, 'media.galleryImageUrls');
  const floorPlanImageUrls = cleanList(mediaInput.floorPlanImageUrls, 8, 'media.floorPlanImageUrls');
  const videoUrls = cleanList(mediaInput.videoUrls, 5, 'media.videoUrls');

  if (duplicateUrlCount > 0) {
    warnings.push(`Deduplicated ${duplicateUrlCount} duplicate media URL(s).`);
  }

  const imageCaptions = Array.isArray(mediaInput.imageCaptions)
    ? mediaInput.imageCaptions
        .slice(0, 20)
        .map((c) => {
          const canonical = validateSingleUrl(c?.url, 'media.imageCaptions');
          if (!canonical) return null;
          return {
            url: canonical,
            caption: cleanText(c?.caption)?.slice(0, 160) || '',
          };
        })
        .filter(Boolean)
    : [];

  if (mainImageUrl && imageCaptions.length === 0 && galleryImageUrls.length > 0) {
    warnings.push('Image metadata captions missing for gallery items.');
  }

  const captionMap = new Map(imageCaptions.map((c) => [c.url, c.caption]));
  const buildMetadataEntry = (url, mediaType) => ({
    url,
    mediaType,
    caption: captionMap.get(url) || '',
    sourceSlug: sourceSlug || null,
    verificationStatus: 'unverified_reference',
  });

  const mediaMetadata = [
    ...galleryImageUrls.map((u) => buildMetadataEntry(u, 'image')),
    ...floorPlanImageUrls.map((u) => buildMetadataEntry(u, 'floor_plan')),
    ...videoUrls.map((u) => buildMetadataEntry(u, 'video')),
  ];

  const hasAnyValidMedia = Boolean(mainImageUrl || galleryImageUrls.length > 0 || floorPlanImageUrls.length > 0);
  if (!mainImageUrl) {
    warnings.push('Missing main property image URL.');
  }

  return {
    normalizedMedia: {
      mainImageUrl,
      galleryImageUrls,
      floorPlanImageUrls,
      videoUrls,
      imageCaptions,
      mediaMetadata,
      verificationStatus: hasAnyValidMedia ? 'unverified_reference' : 'missing',
    },
    rejectedUrls,
    duplicateUrlCount,
    confidence: hasAnyValidMedia ? (invalidFields.length > 0 ? 'low' : 'medium') : 'unknown',
    warnings,
    invalidFields,
  };
};
