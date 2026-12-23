import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runVitalSpacePoC } from '../scrapers/scripts/testVitalSpaceExtraction.js';
import { normalizeVitalSpaceRecord, parseSingleIndianPriceToInr } from '../scrapers/sources/vitalSpace/vitalSpace.normalizer.js';
import {
  parseListingCardsFromHtml,
  parseProjectDetailHtml,
  parseResaleDetailHtml,
} from '../scrapers/sources/vitalSpace/vitalSpace.parser.js';
import {
  deduplicateRecords,
  validateNormalizedRecord,
} from '../scrapers/sources/vitalSpace/vitalSpace.validator.js';
import { PoliteHttpClient, isPathAllowedByRobots } from '../scrapers/utils/httpClient.js';

const MOCK_LISTING_HTML = `
<html><body>
  <div>
    <a title="Skyline Heights" href="/property/3-bhk-flat-for-sale-in-skyline-heights-bopal-ahmedabad-pid-abc123">
      ₹85.00 Lac (Semi Furnished)
    </a>
    <dl><dd>3 BHK</dd><dd>1650 Sq-ft</dd><dd>Ready to Move</dd></dl>
    <img src="/_next/image?url=https%3A%2F%2Fvital-space-media.s3.ap-south-1.amazonaws.com%2Fproperty_image%2Fsample1.webp&w=640&q=75" />
  </div>
  <div>
    <a title="Skyline Heights Duplicate" href="/property/3-bhk-flat-for-sale-in-skyline-heights-bopal-ahmedabad-pid-abc123">₹85.00 Lac</a>
  </div>
  <div>
    <a title="Palm Court" href="/property/2-bhk-flat-for-sale-in-palm-court-gota-ahmedabad-pid-def456">
      Price on Request (Unfurnished)
    </a>
    <dl><dd>2 BHK</dd><dd>125 Sq-yrd</dd><dd>Under Construction</dd></dl>
  </div>
  <h2>Explore New Project by Localities</h2>
  <a href="/property/ignored-footer-item-pid-zzz999">Ignored</a>
</body></html>
`;

const MOCK_RESALE_DETAIL_HTML = `
<html>
<head>
  <title>3 BHK Flat in Skyline Heights, Bopal, Ahmedabad for Sale | Vital Space</title>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "ApartmentComplex",
    "name": "Skyline Heights",
    "description": "Spacious 3 BHK corner flat. Call +91 98765 43210 or email owner@example.com for visit.",
    "url": "https://vitalspace.in/property/3-bhk-flat-for-sale-in-skyline-heights-bopal-ahmedabad-pid-abc123",
    "address": { "@type": "PostalAddress", "streetAddress": "Bopal", "addressLocality": "Ahmedabad", "postalCode": "380058" },
    "offers": { "@type": "Offer", "priceCurrency": "INR", "price": 8500000 },
    "areaSize": { "@type": "QuantitativeValue", "value": 1650, "unitCode": "Sq-ft" },
    "numberOfBedrooms": "3",
    "amenities": ["Security", "Power Back Up"],
    "propertyType": "Flat"
  }
  </script>
</head>
<body>
  <nav>Ask AI</nav>
  <main>
    <h1>3 BHK Flat for sale in Skyline Heights, Bopal, Ahmedabad</h1>
    <img src="/_next/image?url=https%3A%2F%2Fvital-space-media.s3.ap-south-1.amazonaws.com%2Fproperty_image%2Fhero1.webp&w=1080&q=75" alt="Living Room View" />
    <img src="/_next/image?url=https%3A%2F%2Fvital-space-media.s3.ap-south-1.amazonaws.com%2Fproperty_image%2Fhero2.webp&w=1080&q=75" alt="Kitchen Interior" />
    <div>₹85.00 Lac 1650 Sq-ft (Super Builtup Area)</div>
    <div>Address: Skyline Heights, South Bopal Main Road, Bopal, Ahmedabad, 380058</div>
    <h2>Overview</h2>
    <div>Flat Property Type Ready to Move Property Status Semi Furnished Furnishing Type Freehold Ownership Status Yes Price Negotiable ₹1/ Monthly Society Maintainance 5 to 10 years Age Of Construction</div>
    <h2>About the property</h2>
    <div>3 BHK 2 Balcony 3 Bathroom 1 Parking</div>
    <h2>Choose Similar</h2>
    <div>Recommended Property Shagun 108 Sold Out ₹36.00 Lac</div>
    <img src="/_next/image?url=https%3A%2F%2Fvital-space-media.s3.ap-south-1.amazonaws.com%2Fproperty_image%2Frecommended_other.webp&w=640&q=75" />
  </main>
</body>
</html>
`;

const MOCK_PROJECT_DETAIL_HTML = `
<html>
<head>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "ApartmentComplex",
    "name": "Aurum Crest",
    "image": ["https://vital-space-media.s3.ap-south-1.amazonaws.com/project_gallery/aurum1.webp"],
    "description": "New residential tower in Ambli, Ahmedabad."
  }
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      { "@type": "Question", "name": "Where is Aurum Crest located?", "acceptedAnswer": { "@type": "Answer", "text": "Ambli Road, Ahmedabad, 380058." } },
      { "@type": "Question", "name": "What amenities are available?", "acceptedAnswer": { "@type": "Answer", "text": "Aurum Crest offers amenities such as Clubhouse, Gymnasium and Swimming Pool." } }
    ]
  }
  </script>
</head>
<body>
  <nav>Ask AI</nav>
  <div>Price ₹3.21 Cr - ₹3.59 Cr Configuration 4 BHK Property Type Flat Status Ready to Move Usable Carpet Area 2376 - 2400 Sq-ft</div>
  <div>Project Configuration Details</div>
  <img src="/_next/image?url=https%3A%2F%2Fvital-space-media.s3.ap-south-1.amazonaws.com%2Ffloor_plan%2Faurum_fp.webp&w=1080&q=75" />
</body>
</html>
`;

describe('Vital Space Scraper Proof of Concept Suite', () => {
  it('enforces robots.txt disallowed prefixes without issuing disallowed requests', async () => {
    assert.equal(isPathAllowedByRobots('https://vitalspace.in/property/ahmedabad'), true);
    assert.equal(isPathAllowedByRobots('https://vitalspace.in/api/properties'), false);
    assert.equal(isPathAllowedByRobots('https://vitalspace.in/private/data'), false);
    assert.equal(isPathAllowedByRobots('https://vitalspace.in/dashboard/admin'), false);

    let fetchCalls = 0;
    const client = new PoliteHttpClient({
      delayMs: 0,
      fetchImpl: async () => {
        fetchCalls += 1;
        return new Response('ok', { status: 200 });
      },
    });

    const blocked = await client.getText('https://vitalspace.in/api/internal-list');
    assert.equal(blocked.ok, false);
    assert.equal(blocked.blockedByPolicy, true);
    assert.equal(fetchCalls, 0);
  });

  it('extracts unique listing cards while excluding duplicates and footer/trending sections', () => {
    const cards = parseListingCardsFromHtml(MOCK_LISTING_HTML, 'https://vitalspace.in');
    assert.equal(cards.length, 2);
    assert.equal(cards[0].sourceListingId, 'abc123');
    assert.equal(cards[1].sourceListingId, 'def456');
  });

  it('parses resale details accurately without leaking Recommended images, Recommended Sold Out, or contact PII', () => {
    const parsed = parseResaleDetailHtml(MOCK_RESALE_DETAIL_HTML, {
      sourceUrl: 'https://vitalspace.in/property/3-bhk-flat-for-sale-in-skyline-heights-bopal-ahmedabad-pid-abc123',
      sourceListingId: 'abc123',
    });
    const normalized = normalizeVitalSpaceRecord(parsed);
    const validation = validateNormalizedRecord(normalized);

    assert.equal(normalized.pricing.numericPriceInr, 8500000);
    assert.equal(normalized.specifications.bhk, 3);
    assert.equal(normalized.specifications.bathrooms, 3);
    assert.equal(normalized.specifications.balconies, 2);
    assert.equal(normalized.specifications.availabilityIndicator, 'Available');
    assert.equal(normalized.media.galleryImageUrls.length, 2);
    assert.ok(!normalized.media.galleryImageUrls.some((u) => u.includes('recommended_other')));
    assert.ok(!normalized.description.includes('98765'));
    assert.ok(!normalized.description.includes('owner@example.com'));
    assert.ok(validation.suspiciousFields.some((s) => s.includes('₹1/ Monthly')));
    assert.equal(validation.readyForEstateDeskMapping, true);
  });

  it('parses new project ranges, floor plans, malformed prices, Sq-yrd units, and missing images safely', () => {
    assert.equal(parseSingleIndianPriceToInr('₹52.00 Lac'), 5200000);
    assert.equal(parseSingleIndianPriceToInr('₹3.21 Cr'), 32100000);
    assert.equal(parseSingleIndianPriceToInr('Call Agent'), null);

    const projectParsed = parseProjectDetailHtml(MOCK_PROJECT_DETAIL_HTML, {
      sourceUrl: 'https://vitalspace.in/ahmedabad/ambli/aurum-crest',
    });
    const projectNorm = normalizeVitalSpaceRecord(projectParsed);
    assert.equal(projectNorm.listingType, 'new_project');
    assert.equal(projectNorm.pricing.minPriceInr, 32100000);
    assert.equal(projectNorm.pricing.maxPriceInr, 35900000);
    assert.equal(projectNorm.pricing.numericPriceInr, null);
    assert.equal(projectNorm.media.floorPlanImageUrls.length, 1);

    const sqYrdMissingMedia = normalizeVitalSpaceRecord({
      sourceUrl: 'https://vitalspace.in/property/missing-pid-999',
      sourceListingId: '999',
      title: 'Missing Price Flat',
      originalPriceText: 'Price on Request',
      areaValueRaw: 105,
      areaUnitRaw: 'Sq-yrd',
      listingTypeRaw: 'Resale',
      propertyTypeRaw: 'Flat',
      mainImageUrl: null,
      galleryImageUrls: [],
      floorPlanImageUrls: [],
    });
    const val = validateNormalizedRecord(sqYrdMissingMedia);
    assert.equal(sqYrdMissingMedia.pricing.priceOnRequest, true);
    assert.equal(sqYrdMissingMedia.pricing.numericPriceInr, null);
    assert.equal(sqYrdMissingMedia.specifications.areaUnit, 'Sq-yrd');
    assert.equal(sqYrdMissingMedia.specifications.normalizedAreaSqFt, 945);
    assert.ok(val.warnings.includes('Missing main property image URL'));
    assert.equal(val.readyForEstateDeskMapping, false);
  });

  it('caps extraction at maxRecords, survives timeouts/404s, and deduplicates records', async () => {
    // Build a mock page with 30 unique cards and confirm hard cap at 25 works and failures do not crash
    const cardLinks = Array.from({ length: 30 }, (_, idx) => {
      const id = `id${String(idx + 1).padStart(3, '0')}`;
      return `<div><a title="Flat ${idx + 1}" href="/property/2-bhk-flat-in-test-${idx + 1}-ahmedabad-pid-${id}">₹50.00 Lac</a></div>`;
    }).join('\n');

    const mockClient = new PoliteHttpClient({
      delayMs: 0,
      timeoutMs: 25,
      fetchImpl: async (url) => {
        if (url.endsWith('robots.txt')) {
          return new Response('User-agent: *\nAllow: /\nDisallow: /api/\n', { status: 200 });
        }
        if (url.includes('/property/ahmedabad')) {
          return new Response(`<html><body>${cardLinks}</body></html>`, { status: 200 });
        }
        if (url.includes('pid-id002')) {
          return new Response('Not Found', { status: 404 });
        }
        if (url.includes('pid-id003')) {
          // Trigger timeout abort
          return new Promise((_resolve, reject) => {
            setTimeout(() => {
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            }, 40);
          });
        }
        return new Response(
          MOCK_RESALE_DETAIL_HTML.replaceAll('pid-abc123', `pid-${url.split('-pid-')[1] || 'x'}`),
          { status: 200 }
        );
      },
    });

    const payload = await runVitalSpacePoC({
      maxRecords: 40, // Should clamp hard to 25
      requestDelayMs: 0,
      writeOutputs: false,
      clientOverride: mockClient,
    });

    assert.equal(payload.metadata.maxRecordLimit, 25);
    assert.equal(payload.metadata.discoverySummary.uniqueListingCardsDiscovered, 25);
    assert.equal(payload.metadata.detailFetchSummary.failed, 2);
    assert.equal(payload.metadata.detailFetchSummary.succeeded, 23);
    assert.equal(payload.records.length, 23);

    const dupAudit = deduplicateRecords([
      payload.records[0],
      payload.records[0],
      payload.records[1],
    ]);
    assert.equal(dupAudit.duplicateCount, 1);
    assert.equal(dupAudit.uniqueRecords.length, 2);
  });
});
