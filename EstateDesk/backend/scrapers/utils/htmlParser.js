const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  middot: '·',
  ndash: '–',
  mdash: '—',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
};

export const decodeHtmlEntities = (input) => {
  if (typeof input !== 'string' || !input) return '';
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-z]+);/gi, (full, name) => NAMED_ENTITIES[name.toLowerCase()] ?? full);
};

export const stripTags = (html) => {
  if (typeof html !== 'string' || !html) return '';
  return decodeHtmlEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
};

export const extractJsonLdBlocks = (html) => {
  if (typeof html !== 'string' || !html) return [];
  const blocks = [];
  const regex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const rawJson = decodeHtmlEntities(match[1].trim());
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        blocks.push(...parsed);
      } else if (parsed && typeof parsed === 'object') {
        blocks.push(parsed);
      }
    } catch {
      // Skip malformed JSON-LD blocks cleanly without failing extraction
    }
  }
  return blocks;
};

export const decodeNextImageUrl = (rawSrc) => {
  if (typeof rawSrc !== 'string' || !rawSrc) return null;
  const unescaped = decodeHtmlEntities(rawSrc.trim());
  const nextImgMatch = /\/_next\/image\?url=([^&]+)/i.exec(unescaped);
  if (nextImgMatch) {
    try {
      return decodeURIComponent(nextImgMatch[1]);
    } catch {
      return nextImgMatch[1];
    }
  }
  if (/^https?:\/\//i.test(unescaped)) {
    return unescaped;
  }
  return null;
};

export const extractVitalSpaceMediaUrls = (htmlSegment, { excludePatterns = [] } = {}) => {
  if (typeof htmlSegment !== 'string' || !htmlSegment) return [];
  const urls = [];
  const seen = new Set();

  // Extract decoded /_next/image?url=... first, then direct image URLs
  const attrRegex = /(?:src|srcSet|href)=["']([^"']+)["']/gi;
  let match;
  while ((match = attrRegex.exec(htmlSegment)) !== null) {
    const candidates = match[1].split(',').map((part) => part.trim().split(/\s+/)[0]);
    for (const candidate of candidates) {
      const decoded = decodeNextImageUrl(candidate);
      if (!decoded) continue;
      if (!/^https:\/\/vital-space-media\.s3[^/]*\//i.test(decoded)) continue;
      if (excludePatterns.some((pattern) => pattern.test(decoded))) continue;
      if (!seen.has(decoded)) {
        seen.add(decoded);
        urls.push(decoded);
      }
    }
  }
  return urls;
};

export const extractHrefPaths = (html) => {
  if (typeof html !== 'string' || !html) return [];
  const hrefs = [];
  const seen = new Set();
  const regex = /href=["']([^"']+)["']/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const href = decodeHtmlEntities(match[1].trim());
    if (href && !seen.has(href)) {
      seen.add(href);
      hrefs.push(href);
    }
  }
  return hrefs;
};
