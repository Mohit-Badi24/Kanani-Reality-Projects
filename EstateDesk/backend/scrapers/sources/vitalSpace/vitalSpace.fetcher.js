import { PoliteHttpClient } from '../../utils/httpClient.js';
import { vitalSpaceConfig } from './vitalSpace.config.js';
import { parseListingCardsFromHtml } from './vitalSpace.parser.js';

export const checkRobotsPermission = async (
  client,
  robotsUrl = vitalSpaceConfig.robotsUrl
) => {
  const res = await client.getText(robotsUrl, { allowRepeat: true });
  if (!res.ok) {
    return {
      accessible: false,
      status: res.status,
      error: res.error,
      allowsRoot: false,
      disallowedPaths: [],
      rawSnippet: '',
    };
  }

  const lines = res.text.split(/\r?\n/).map((line) => line.trim());
  const disallowedPaths = [];
  let inGlobalAgent = false;
  let allowsRoot = false;

  for (const line of lines) {
    if (!line || line.startsWith('#')) continue;
    const [rawKey, ...rest] = line.split(':');
    if (!rawKey) continue;
    const key = rawKey.trim().toLowerCase();
    const val = rest.join(':').trim();

    if (key === 'user-agent') {
      inGlobalAgent = val === '*';
    } else if (inGlobalAgent && key === 'allow' && val === '/') {
      allowsRoot = true;
    } else if (inGlobalAgent && key === 'disallow' && val) {
      disallowedPaths.push(val);
    }
  }

  return {
    accessible: true,
    status: res.status,
    allowsRoot,
    disallowedPaths,
    rawSnippet: res.text.slice(0, 600),
  };
};

export const buildListingPageUrl = (baseListingUrl, pageNumber) => {
  if (pageNumber <= 1) return baseListingUrl;
  return `${baseListingUrl}-page-${pageNumber}`;
};

export const discoverAhmedabadListings = async ({
  client,
  config = vitalSpaceConfig,
  maxRecords = config.maxRecords,
  maxListingPages = config.maxListingPages,
} = {}) => {
  const activeClient =
    client ||
    new PoliteHttpClient({
      delayMs: config.requestDelayMs,
      timeoutMs: config.requestTimeoutMs,
      disallowedPrefixes: config.disallowedPrefixes,
      userAgent: config.userAgent,
    });

  const effectiveLimit = Math.min(Number(maxRecords) || config.maxRecords, 25);
  const discoveredCards = [];
  const seenUrls = new Set();
  const seenSourceIds = new Set();
  const listingPageLogs = [];
  let duplicateCardsSkipped = 0;

  for (let page = 1; page <= maxListingPages; page += 1) {
    if (discoveredCards.length >= effectiveLimit) break;

    const pageUrl = buildListingPageUrl(config.ahmedabadListingUrl, page);
    const response = await activeClient.getText(pageUrl);

    if (!response.ok) {
      listingPageLogs.push({
        page,
        url: pageUrl,
        ok: false,
        status: response.status,
        error: response.error,
        cardsFound: 0,
      });
      continue;
    }

    const cards = parseListingCardsFromHtml(response.text, config.sourceWebsiteUrl);
    listingPageLogs.push({
      page,
      url: pageUrl,
      ok: true,
      status: response.status,
      error: null,
      cardsFound: cards.length,
    });

    if (cards.length === 0) break;

    for (const card of cards) {
      if (discoveredCards.length >= effectiveLimit) break;

      const isDuplicateUrl = seenUrls.has(card.sourceUrl);
      const isDuplicateId = card.sourceListingId && seenSourceIds.has(card.sourceListingId);
      if (isDuplicateUrl || isDuplicateId) {
        duplicateCardsSkipped += 1;
        continue;
      }

      seenUrls.add(card.sourceUrl);
      if (card.sourceListingId) {
        seenSourceIds.add(card.sourceListingId);
      }

      discoveredCards.push({
        ...card,
        discoveredOnPage: page,
      });
    }
  }

  return {
    cards: discoveredCards,
    listingPageLogs,
    duplicateCardsSkipped,
  };
};

export const fetchDetailPage = async (client, card) => {
  const response = await client.getText(card.sourceUrl);
  return {
    card,
    ...response,
  };
};
