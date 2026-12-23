import {
  decodeHtmlEntities,
  decodeNextImageUrl,
  extractJsonLdBlocks,
  extractVitalSpaceMediaUrls,
  stripTags,
} from '../../utils/htmlParser.js';

const LISTING_CARD_REGEX =
  /<a[^>]+href=["'](\/property\/[^"']*-pid-([a-z0-9]+))["'][^>]*>([\s\S]*?)<\/a>/gi;

const extractOverviewMap = (html) => {
  const overviewIdx = html.indexOf('>Overview<');
  if (overviewIdx === -1) return {};

  const afterOverview = html.slice(overviewIdx);
  const stopIdx = [
    afterOverview.indexOf('>About the property<'),
    afterOverview.indexOf('>Amenities<'),
    afterOverview.indexOf('>Property Location<'),
    afterOverview.indexOf('>Choose Similar<'),
  ]
    .filter((idx) => idx > 0)
    .sort((a, b) => a - b)[0];

  const sectionHtml = afterOverview.slice(0, stopIdx || 6000);
  const text = stripTags(sectionHtml);

  const labelMatchers = [
    { key: '_start', regex: /\bOverview\b/i },
    { key: 'property type', regex: /\bProperty Type\b/i },
    { key: 'property status', regex: /\bProperty Status\b/i },
    { key: 'furnishing type', regex: /\bFurnishing Type\b/i },
    { key: 'ownership status', regex: /\bOwnership Status\b/i },
    { key: 'price negotiable', regex: /\bPrice Negotiable\b/i },
    { key: 'society maintenance', regex: /\bSociety Maint(?:ai|e)nance\b/i },
    { key: 'age of construction', regex: /\bAge Of Construction\b/i },
    { key: 'over looking', regex: /\bOver Looking\b/i },
  ];

  // Vital Space renders <value> followed immediately by <label> inside flex-col overview cards.
  // Locate every present label in order and slice strictly between consecutive labels.
  const hits = [];
  for (const spec of labelMatchers) {
    const match = spec.regex.exec(text);
    if (match) {
      hits.push({
        key: spec.key,
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  }
  hits.sort((a, b) => a.start - b.start);

  const result = {};
  for (let i = 1; i < hits.length; i += 1) {
    const prev = hits[i - 1];
    const curr = hits[i];
    if (curr.key === '_start') continue;
    const rawVal = text.slice(prev.end, curr.start).trim();
    if (rawVal) {
      result[curr.key] = rawVal;
    }
  }

  return result;
};

export const parseListingCardsFromHtml = (html, baseUrl = 'https://vitalspace.in') => {
  if (typeof html !== 'string' || !html) return [];

  // Skip header navigation mega-menus and start from the listing body heading
  const h1Idx = html.search(/<h1\b/i);
  const bodyStart = h1Idx > 0 ? h1Idx : 0;
  const bodyHtml = html.slice(bodyStart);

  // Stop before bottom SEO locality/search sections so only directory listing cards are captured
  const stopMarkers = [
    bodyHtml.indexOf('Explore New Project by Localities'),
    bodyHtml.indexOf('Popular Resale BHK Searches'),
  ].filter((idx) => idx > 0);
  const primarySection =
    stopMarkers.length > 0 ? bodyHtml.slice(0, Math.min(...stopMarkers)) : bodyHtml;

  const cards = [];
  const seenUrls = new Set();
  let match;
  LISTING_CARD_REGEX.lastIndex = 0;

  while ((match = LISTING_CARD_REGEX.exec(primarySection)) !== null) {
    const relPath = match[1].trim();
    const sourceListingId = match[2].trim();
    const anchorHtml = match[3] || '';
    const fullUrl = new URL(relPath, baseUrl).toString();
    if (seenUrls.has(fullUrl)) continue;
    seenUrls.add(fullUrl);

    // Grab surrounding card HTML cleanly around the anchor for metadata hints
    const startWindow = Math.max(0, match.index - 1200);
    const endWindow = Math.min(primarySection.length, match.index + match[0].length + 1200);
    const cardContextHtml = primarySection.slice(startWindow, endWindow);
    const contextText = stripTags(cardContextHtml);

    const titleAttrMatch = /title=["']([^"']+)["']/i.exec(match[0]);
    const anchorText = stripTags(anchorHtml);
    const priceMatch = /(₹\s*[\d.,]+\s*(?:Lac|Lakh|Cr|Crore|K)?|Price on Request)/i.exec(
      anchorText || contextText
    );
    const bhkMatch = /(\d+(?:\.\d+)?)\s*BHK/i.exec(contextText);
    const areaMatch = /([\d,.]+)\s*(Sq-ft|Sq-yrd|Sq-mtr|Sq\.?\s*ft)/i.exec(contextText);
    const furnishingMatch = /(Fully Furnished|Semi Furnished|Unfurnished)/i.exec(contextText);
    const availabilityMatch = /(Ready to Move|Under Construction|Sold Out)/i.exec(contextText);

    const mediaUrls = extractVitalSpaceMediaUrls(cardContextHtml);

    cards.push({
      sourceUrl: fullUrl,
      sourceListingId,
      listingCategoryHint: 'Resale',
      cardTitleHint: titleAttrMatch ? decodeHtmlEntities(titleAttrMatch[1].trim()) : null,
      cardPriceText: priceMatch ? priceMatch[1].replace(/\s+/g, ' ').trim() : null,
      cardBhkText: bhkMatch ? `${bhkMatch[1]} BHK` : null,
      cardAreaText: areaMatch ? `${areaMatch[1]} ${areaMatch[2]}` : null,
      cardFurnishingHint: furnishingMatch ? furnishingMatch[1] : null,
      cardAvailabilityHint: availabilityMatch ? availabilityMatch[1] : null,
      cardImageUrl: mediaUrls[0] || null,
    });
  }

  return cards;
};

export const parseResaleDetailHtml = (html, cardMeta = {}) => {
  const ldBlocks = extractJsonLdBlocks(html);
  const complexLd = ldBlocks.find((b) =>
    ['ApartmentComplex', 'Residence', 'House', 'SingleFamilyResidence', 'Product'].includes(
      b['@type']
    )
  );
  const webPageLd = ldBlocks.find((b) => b['@type'] === 'WebPage');

  // Slice header & primary gallery block strictly BEFORE >Overview< so Recommended cards never leak images/sold flags
  const overviewIdx = html.indexOf('>Overview<');
  const navEndIdx = html.indexOf('Ask AI') > 0 ? html.indexOf('Ask AI') : 0;
  const heroGalleryHtml = html.slice(
    navEndIdx,
    overviewIdx > navEndIdx ? overviewIdx : Math.min(html.length, navEndIdx + 65000)
  );
  const heroText = stripTags(heroGalleryHtml);

  const overviewMap = extractOverviewMap(html);

  // Extract About section strictly before Tower Detail / Amenities / Choose Similar
  const aboutIdx = html.indexOf('>About the property<');
  const towerIdx = html.indexOf('>Tower Detail<');
  const amenitiesIdx = html.indexOf('>Amenities<');
  const aboutStopCandidates = [towerIdx, amenitiesIdx, html.indexOf('>Choose Similar<')].filter(
    (idx) => idx > aboutIdx && aboutIdx > -1
  );
  const aboutHtml =
    aboutIdx > -1
      ? html.slice(
          aboutIdx,
          aboutStopCandidates.length > 0 ? Math.min(...aboutStopCandidates) : aboutIdx + 4000
        )
      : '';
  const aboutText = stripTags(aboutHtml);

  // Exclude footer/nav logos; collect gallery URLs from primary hero/gallery block
  const mediaUrls = extractVitalSpaceMediaUrls(heroGalleryHtml, {
    excludePatterns: [/\/images\/logo/i, /\/favicon/i],
  });

  // Floor plans (check inside primary section before Recommended/Choose Similar)
  const simIdx = html.indexOf('>Choose Similar<');
  const primaryDetailHtml = simIdx > 0 ? html.slice(navEndIdx, simIdx) : heroGalleryHtml;
  const floorPlanMatches = [
    ...primaryDetailHtml.matchAll(
      /<(?:div|section)[^>]*floor[-_ ]?plan[^>]*>([\s\S]{0,4000}?)<\/(?:div|section)>/gi
    ),
  ];
  const floorPlanUrls = [];
  for (const fpMatch of floorPlanMatches) {
    for (const url of extractVitalSpaceMediaUrls(fpMatch[1])) {
      if (!floorPlanUrls.includes(url)) floorPlanUrls.push(url);
    }
  }

  // Extract image alt/captions from hero img tags
  const captions = [];
  const imgTagRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  let imgMatch;
  while ((imgMatch = imgTagRegex.exec(heroGalleryHtml)) !== null) {
    const decodedUrl = decodeNextImageUrl(imgMatch[1]);
    if (!decodedUrl || !decodedUrl.includes('vital-space-media')) continue;
    const altMatch = /alt=["']([^"']+)["']/i.exec(imgMatch[0]);
    if (altMatch && altMatch[1].trim()) {
      captions.push({ url: decodedUrl, caption: decodeHtmlEntities(altMatch[1].trim()) });
    }
  }

  const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(heroGalleryHtml);
  const titleTagMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const rawTitle =
    stripTags(h1Match?.[1] || '') ||
    webPageLd?.name?.replace(/\s*\|\s*Vital Space.*$/i, '').trim() ||
    stripTags(titleTagMatch?.[1] || '').replace(/\s*\|\s*Vital Space.*$/i, '').trim() ||
    complexLd?.name ||
    cardMeta.cardTitleHint ||
    null;

  const projectOrSocietyName = complexLd?.name?.trim() || cardMeta.cardTitleHint || null;

  const spanAddressMatch =
    /Address:(?:&nbsp;|\s)*<\/span>\s*<span[^>]*>([\s\S]*?)<\/span>/i.exec(heroGalleryHtml);
  const textAddressMatch =
    /Address:\s*([^]{5,400}?)(?=\s*Overview|\s*Contact|\s*Owner|$)/i.exec(heroText);
  const rawAddress = spanAddressMatch
    ? stripTags(spanAddressMatch[1])
    : textAddressMatch
    ? textAddressMatch[1].trim()
    : null;
  const pincodeMatch = /\b([1-9]\d{5})\b/.exec(
    `${complexLd?.address?.postalCode || ''} ${rawAddress || ''}`
  );

  const bhkMatch = /(\d+(?:\.\d+)?)\s*BHK/i.exec(`${rawTitle || ''} ${heroText} ${aboutText}`);
  const bathsMatch = /(\d+)\s*Bathrooms?/i.exec(`${aboutText} ${heroText}`);
  const balconyMatch = /(\d+)\s*Balcon(?:y|ies)/i.exec(`${aboutText} ${heroText}`);
  const parkingMatch = /(\d+)\s*Parking/i.exec(`${aboutText} ${heroText}`);

  const priceTextMatch =
    /(Price on Request|₹\s*[\d.,]+\s*(?:Lac|Lakh|Cr|Crore|K)?(?:\s*-\s*₹\s*[\d.,]+\s*(?:Lac|Lakh|Cr|Crore|K)?)?)/i.exec(
      heroText
    );
  const originalPriceText =
    priceTextMatch?.[1]?.replace(/\s+/g, ' ').trim() || cardMeta.cardPriceText || null;

  const areaTypeMatch = /(Super Builtup Area|Super Built-up Area|Builtup Area|Built-up Area|Carpet Area)/i.exec(
    heroText
  );
  const areaValMatch = /([\d,.]+)\s*(Sq-ft|Sq-yrd|Sq-mtr|Sq\.?\s*ft)/i.exec(heroText);

  const soldInHero = /\bSold Out\b/i.test(heroText);
  const ldUnavailable =
    typeof complexLd?.offers?.availability === 'string' &&
    /OutOfStock|SoldOut|Discontinued/i.test(complexLd.offers.availability);

  const isRental =
    /\b(?:for rent|on rent|rental|\/monthly rent)\b/i.test(`${rawTitle || ''} ${cardMeta.sourceUrl || ''}`);

  const pidMatch = /-pid-([a-z0-9]+)/i.exec(cardMeta.sourceUrl || complexLd?.url || '');

  return {
    structureType: 'resale_pid',
    sourceListingId: pidMatch ? pidMatch[1] : cardMeta.sourceListingId || null,
    sourceUrl: cardMeta.sourceUrl || complexLd?.url,
    title: rawTitle,
    description: complexLd?.description?.trim() || null,
    listingTypeRaw: isRental ? 'Rental' : 'Resale',
    propertyTypeRaw:
      overviewMap['property type'] || complexLd?.propertyType || null,
    city: complexLd?.address?.addressLocality || 'Ahmedabad',
    locality: complexLd?.address?.streetAddress || null,
    projectOrSocietyName,
    address: rawAddress,
    pincode: complexLd?.address?.postalCode || pincodeMatch?.[1] || null,
    bhkRaw: complexLd?.numberOfBedrooms || bhkMatch?.[1] || cardMeta.cardBhkText || null,
    bathroomsRaw: bathsMatch ? Number(bathsMatch[1]) : null,
    balconiesRaw: balconyMatch ? Number(balconyMatch[1]) : null,
    parkingRaw: parkingMatch ? Number(parkingMatch[1]) : null,
    areaValueRaw: complexLd?.areaSize?.value ?? (areaValMatch ? areaValMatch[1] : null),
    areaUnitRaw: complexLd?.areaSize?.unitCode || areaValMatch?.[2] || null,
    areaKindRaw: areaTypeMatch ? areaTypeMatch[1] : null,
    furnishingRaw:
      overviewMap['furnishing type'] || cardMeta.cardFurnishingHint || null,
    possessionRaw:
      overviewMap['property status'] || cardMeta.cardAvailabilityHint || null,
    soldIndicator: soldInHero || ldUnavailable,
    maintenanceRaw: overviewMap['society maintenance'] || null,
    amenities: Array.isArray(complexLd?.amenities) ? complexLd.amenities : [],
    originalPriceText,
    jsonLdPrice: complexLd?.offers?.price ?? null,
    mainImageUrl: mediaUrls[0] || cardMeta.cardImageUrl || null,
    galleryImageUrls: mediaUrls,
    floorPlanImageUrls: floorPlanUrls,
    imageCaptions: captions,
  };
};

export const parseProjectDetailHtml = (html, cardMeta = {}) => {
  const ldBlocks = extractJsonLdBlocks(html);
  const complexLd = ldBlocks.find((b) => b['@type'] === 'ApartmentComplex');
  const faqLd = ldBlocks.find((b) => b['@type'] === 'FAQPage');

  const configIdx = html.indexOf('Project Configuration Details');
  const navEndIdx = html.indexOf('Ask AI') > 0 ? html.indexOf('Ask AI') : 0;
  const headerHtml = html.slice(
    navEndIdx,
    configIdx > navEndIdx ? configIdx : Math.min(html.length, navEndIdx + 80000)
  );
  const headerText = stripTags(headerHtml);

  const mediaUrls = [
    ...(Array.isArray(complexLd?.image) ? complexLd.image : []),
    ...extractVitalSpaceMediaUrls(headerHtml, { excludePatterns: [/\/images\/logo/i] }),
  ].filter((url, idx, arr) => url && arr.indexOf(url) === idx);

  const floorPlanSection =
    configIdx > 0 ? html.slice(configIdx, Math.min(html.length, configIdx + 25000)) : '';
  const floorPlanUrls = extractVitalSpaceMediaUrls(floorPlanSection, {
    excludePatterns: [/\/images\/logo/i],
  }).filter((u) => !mediaUrls.includes(u));

  const priceRangeMatch =
    /Price\s+(Price on Request|₹\s*[\d.,]+\s*(?:Lac|Lakh|Cr|Crore)(?:\s*-\s*₹\s*[\d.,]+\s*(?:Lac|Lakh|Cr|Crore))?)/i.exec(
      headerText
    );
  const bhkMatch = /Configuration\s+([\d.,\s/-]+\s*BHK)/i.exec(headerText);
  const carpetRangeMatch = /Usable Carpet Area\s+([\d.,\s-]+)\s*(Sq-ft|Sq-yrd)/i.exec(headerText);
  const superBuiltMatch = /Super Builtup Area\s+([\d.,\s-]+)\s*(Sq-ft|Sq-yrd)/i.exec(headerText);
  const statusMatch = /Status\s+(Ready to Move|Under Construction|New Launch)/i.exec(headerText);
  const propTypeMatch = /Property Type\s+(Flat|Apartment|Villa|Bungalow|Penthouse|Duplex|Commercial)/i.exec(
    headerText
  );

  // Extract amenities from FAQPage answer if available
  let amenities = [];
  const amenitiesFaq = faqLd?.mainEntity?.find((q) => /amenities/i.test(q.name || ''));
  if (amenitiesFaq?.acceptedAnswer?.text) {
    const aMatch = /such as\s+([^.]+)/i.exec(amenitiesFaq.acceptedAnswer.text);
    if (aMatch) {
      amenities = aMatch[1]
        .split(/,| and /i)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s.length <= 45);
    }
  }

  const addrFaq = faqLd?.mainEntity?.find((q) => /located/i.test(q.name || ''));
  const pincodeMatch = /\b([1-9]\d{5})\b/.exec(addrFaq?.acceptedAnswer?.text || '');

  return {
    structureType: 'new_project',
    sourceListingId: null,
    sourceUrl: complexLd?.url || cardMeta.sourceUrl,
    title: complexLd?.name || cardMeta.cardTitleHint || null,
    description: complexLd?.description?.replace(/\s+/g, ' ').trim() || null,
    listingTypeRaw: 'New Project',
    propertyTypeRaw: propTypeMatch?.[1] || 'Apartment',
    city: 'Ahmedabad',
    locality: null,
    projectOrSocietyName: complexLd?.name || null,
    address: addrFaq?.acceptedAnswer?.text || null,
    pincode: pincodeMatch?.[1] || null,
    bhkRaw: bhkMatch?.[1] || null,
    bathroomsRaw: null,
    balconiesRaw: null,
    parkingRaw: null,
    areaValueRaw: carpetRangeMatch?.[1]?.trim() || superBuiltMatch?.[1]?.trim() || null,
    areaUnitRaw: carpetRangeMatch?.[2] || superBuiltMatch?.[2] || null,
    areaKindRaw: carpetRangeMatch ? 'Carpet Area' : superBuiltMatch ? 'Super Builtup Area' : null,
    furnishingRaw: null,
    possessionRaw: statusMatch?.[1] || 'New Booking',
    soldIndicator: /\bSold Out\b/i.test(headerText),
    maintenanceRaw: null,
    amenities,
    originalPriceText: priceRangeMatch?.[1] || null,
    jsonLdPrice: null,
    mainImageUrl: mediaUrls[0] || null,
    galleryImageUrls: mediaUrls,
    floorPlanImageUrls: floorPlanUrls,
    imageCaptions: [],
  };
};

export const parseVitalSpaceDetail = (html, cardMeta = {}) => {
  const isResale =
    /-pid-[a-z0-9]+/i.test(cardMeta.sourceUrl || '') || html.includes('>Overview<');
  return isResale
    ? parseResaleDetailHtml(html, cardMeta)
    : parseProjectDetailHtml(html, cardMeta);
};
