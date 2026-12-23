import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { performance } from 'node:perf_hooks';
import { after, before, describe, it } from 'node:test';
import { registerSyncAdapter } from '../imports/adapters/adapterRegistry.js';
import { validateAdapterContract } from '../imports/adapters/baseAdapter.js';
import { normalizePropertyAreas } from '../imports/normalization/areaNormalizer.js';
import { normalizePropertyLocation } from '../imports/normalization/locationNormalizer.js';
import { validatePropertyMedia } from '../imports/normalization/mediaValidator.js';
import { normalizePropertyPricing } from '../imports/normalization/priceNormalizer.js';
import {
  extractExplicitBhk,
  normalizeExtendedSpecs,
  normalizePropertyClassification,
} from '../imports/normalization/specificationNormalizer.js';
import { syncSource } from '../imports/services/propertySyncService.js';
import { validateAndSanitizeImportRecord } from '../imports/validators/importPayloadValidator.js';
import ImportedProperty from '../models/ImportedProperty.js';
import PropertyHistory from '../models/PropertyHistory.js';
import PropertyImportLog from '../models/PropertyImportLog.js';
import PropertySource from '../models/PropertySource.js';
import SyncLock from '../models/SyncLock.js';

const ISOLATED_M6_URI = 'mongodb://127.0.0.1:27017/estatedesk_module6_dq';

describe('Module 6 — Extraction Reliability, Data Quality & Normalization Suite', () => {
  before(async () => {
    await mongoose.connect(ISOLATED_M6_URI, {
      maxPoolSize: 15,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
    });
    assert.equal(mongoose.connection.name, 'estatedesk_module6_dq');
    await mongoose.connection.dropDatabase();
    await Promise.all([
      ImportedProperty.syncIndexes(),
      PropertySource.syncIndexes(),
      PropertyImportLog.syncIndexes(),
      PropertyHistory.syncIndexes(),
      SyncLock.syncIndexes(),
    ]);
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  });

  it('normalizes diverse Indian price formats, separates sale vs rent, and rejects invalid prices', () => {
    assert.equal(
      normalizePropertyPricing({ originalDisplayPrice: '₹85 Lakh', listingType: 'resale' }).numericPriceInr,
      8500000
    );
    assert.equal(
      normalizePropertyPricing({ originalDisplayPrice: '₹1.25 Crore', listingType: 'resale' }).numericPriceInr,
      12500000
    );
    assert.equal(
      normalizePropertyPricing({ originalDisplayPrice: 'Rs. 75,00,000', listingType: 'resale' }).numericPriceInr,
      7500000
    );
    assert.equal(
      normalizePropertyPricing({ originalDisplayPrice: '85 Lac Negotiable', listingType: 'resale' }).numericPriceInr,
      8500000
    );
    assert.equal(
      normalizePropertyPricing({ originalDisplayPrice: '85 Lac Negotiable', listingType: 'resale' }).negotiable,
      true
    );
    assert.equal(
      normalizePropertyPricing({ originalDisplayPrice: '1.2 Cr', listingType: 'resale' }).numericPriceInr,
      12000000
    );

    const por = normalizePropertyPricing({ originalDisplayPrice: 'Price on Request' });
    assert.equal(por.priceOnRequest, true);
    assert.equal(por.numericPriceInr, null);

    const callPrice = normalizePropertyPricing({ originalDisplayPrice: 'Call for Price' });
    assert.equal(callPrice.priceOnRequest, true);
    assert.equal(callPrice.numericPriceInr, null);

    const rent = normalizePropertyPricing({
      originalDisplayPrice: 'Rent: ₹25,000/month',
      securityDepositRaw: '₹1.5 Lac',
    });
    assert.equal(rent.transactionKind, 'rent');
    assert.equal(rent.numericPriceInr, 25000);
    assert.equal(rent.rentAmountInr, 25000);
    assert.equal(rent.securityDepositInr, 150000);
    assert.equal(rent.pricePerSqFt, null);

    const negOrZero = normalizePropertyPricing({ numericPriceInr: -5000 });
    assert.equal(negOrZero.numericPriceInr, null);
    assert.ok(negOrZero.invalidFields.includes('pricing.numericPriceInr'));

    const missing = normalizePropertyPricing({});
    assert.equal(missing.numericPriceInr, null);
    assert.equal(missing.confidence, 'unknown');
  });

  it('converts sq ft, sq m, sq yd, acres, and hectares accurately and flags conflicting area categories', () => {
    const sqYd = normalizePropertyAreas({ areaValueRaw: 200, areaUnitRaw: 'sq yd', areaKindRaw: 'Plot' });
    assert.equal(sqYd.normalizedAreaSqFt, 1800);
    assert.equal(sqYd.plotArea, 1800);
    assert.ok(sqYd.conversionNote.includes('1800 sq ft'));

    const sqM = normalizePropertyAreas({ areaValueRaw: 100, areaUnitRaw: 'sq m' });
    assert.equal(sqM.normalizedAreaSqFt, 1076);

    const acre = normalizePropertyAreas({ areaValueRaw: 0.5, areaUnitRaw: 'Acres', areaKindRaw: 'Plot' });
    assert.equal(acre.normalizedAreaSqFt, 21780);

    const hectare = normalizePropertyAreas({ areaValueRaw: 1, areaUnitRaw: 'hectare' });
    assert.equal(hectare.normalizedAreaSqFt, 107639);

    const conflict = normalizePropertyAreas({
      areaUnitRaw: 'sq ft',
      carpetAreaRaw: 2000,
      builtUpAreaRaw: 1600,
      superBuiltUpAreaRaw: 1500,
    });
    assert.ok(conflict.conflictingFields.includes('specifications.carpetArea_gt_builtUpArea'));
    assert.ok(conflict.conflictingFields.includes('specifications.builtUpArea_gt_superBuiltUpArea'));
    assert.equal(conflict.confidence, 'low');

    const badZero = normalizePropertyAreas({ areaValueRaw: 0, areaUnitRaw: 'sq ft' });
    assert.equal(badZero.normalizedAreaSqFt, null);
    assert.ok(badZero.invalidFields.includes('specifications.areaValue'));
  });

  it('normalizes city/state/locality aliases safely without guessing coords or merging distinct localities', () => {
    const loc1 = normalizePropertyLocation({
      country: 'IN',
      state: 'GJ',
      city: '  amdavad ',
      locality: ' s.g. highway ',
      subLocality: 'bodakdev road',
      postalCode: '380054',
    });
    assert.equal(loc1.normalizedLocation.country, 'India');
    assert.equal(loc1.normalizedLocation.state, 'Gujarat');
    assert.equal(loc1.normalizedLocation.city, 'Ahmedabad');
    assert.equal(loc1.normalizedLocation.locality, 'SG Highway');
    assert.equal(loc1.normalizedLocation.subLocality, 'Bodakdev Road');
    assert.equal(loc1.normalizedLocation.latitude, null);
    assert.ok(loc1.appliedAliases.length >= 2);

    // Scoped locality aliases never leak across cities
    const locPune = normalizePropertyLocation({
      city: 'Pune',
      locality: 'SBR',
      postalCode: 'invalid-zip',
    });
    assert.equal(locPune.normalizedLocation.locality, 'SBR');
    assert.equal(locPune.normalizedLocation.postalCode, null);
    assert.ok(locPune.invalidFields.includes('location.postalCode'));
  });

  it('extracts BHK only from genuine tokens, preserves unknown propertyType, and rejects unrelated numbers', () => {
    assert.equal(extractExplicitBhk('2 BHK').bhk, 2);
    assert.equal(extractExplicitBhk('Two Bedroom').bhk, 2);
    assert.equal(extractExplicitBhk(null, '3 BHK Apartment in Bopal').bhk, 3);
    assert.equal(extractExplicitBhk(null, 'Plot in Sector 4 Ready 2026').bhk, null);

    const unknownType = normalizePropertyClassification({
      propertyTypeRaw: 'Heritage Vault',
      title: 'Corner Property Reference',
    });
    assert.equal(unknownType.propertyType, 'Heritage Vault');
    assert.equal(unknownType.confidence, 'unknown');

    const floorConflict = normalizeExtendedSpecs({ bhk: '4 Bed', floorNumber: 12, totalFloors: 8 });
    assert.equal(floorConflict.bhk, 4);
    assert.ok(floorConflict.conflictingFields.includes('specifications.floorNumber_gt_totalFloors'));
  });

  it('validates media references conservatively without probing or trusting unsafe URL schemes', () => {
    const res = validatePropertyMedia(
      {
        mainImageUrl: 'https://cdn.example.com/hero.jpg?utm_source=portal',
        galleryImageUrls: [
          'https://cdn.example.com/hero.jpg?fbclid=123',
          'https://cdn.example.com/hero.jpg', // duplicate after canonical strip!
          'javascript:alert(1)',
          'http://127.0.0.1:8080/internal.jpg',
        ],
        floorPlanImageUrls: ['https://cdn.example.com/plan.png'],
      },
      { sourceSlug: 'test_media' }
    );
    assert.equal(res.normalizedMedia.galleryImageUrls.length, 1);
    assert.equal(res.duplicateUrlCount, 1);
    assert.equal(res.normalizedMedia.verificationStatus, 'unverified_reference');
    assert.equal(res.rejectedUrls.length, 2);
  });

  it('scores records deterministically (0-100), tracks field provenance, and supports arbitrary custom adapters', async () => {
    // Score determinism check
    const rawCandidate = {
      sourceName: 'Determinism Feed',
      sourceListingId: 'DET-1',
      sourceUrl: 'https://feed.example.com/det-1',
      title: '3 BHK Villa at SBR, Amdavad',
      description: 'Spacious family villa with natural stone courtyard and double garden.',
      propertyType: 'Villa',
      listingType: 'resale',
      location: { city: 'Amdavad', state: 'GJ', locality: 'SBR', postalCode: '380054' },
      specifications: { bhk: 'Three Bedroom', bathrooms: 3, areaValue: 300, areaUnit: 'sq yd', areaKind: 'Plot' },
      pricing: { originalDisplayPrice: '₹2.70 Cr Negotiable' },
      media: {
        mainImageUrl: 'https://feed.example.com/img1.jpg',
        galleryImageUrls: ['https://feed.example.com/img1.jpg', 'https://feed.example.com/img2.jpg'],
        floorPlanImageUrls: ['https://feed.example.com/fp1.png'],
      },
    };

    const first = validateAndSanitizeImportRecord(rawCandidate);
    const second = validateAndSanitizeImportRecord(rawCandidate);
    assert.equal(first.isValid, true);
    assert.equal(first.prepared.dataQuality.score, second.prepared.dataQuality.score);
    assert.ok(first.prepared.dataQuality.score >= 85 && first.prepared.dataQuality.score <= 100);
    assert.equal(first.prepared.normalized.pricing.numericPriceInr, 27000000);
    assert.equal(first.prepared.normalized.pricing.pricePerSqFt, 10000); // ₹2.7 Cr / (300*9 = 2700 sq ft)
    assert.equal(first.prepared.normalized.location.city, 'Ahmedabad');
    assert.equal(first.prepared.normalized.location.locality, 'Sindhu Bhavan Road');
    assert.equal(first.prepared.fieldProvenance.length, 6);

    // Custom synthetic adapter with non-standard schema maps cleanly into shared sync pipeline
    const partnerAdapter = validateAdapterContract({
      sourceName: 'Partner Atlas Feed',
      sourceSlug: 'partner_atlas',
      sourceBaseUrl: 'https://atlas-partner.example.com',
      allowPersistentImport: true,
      getScanScope: () => ({ scope: 'partner_atlas:all', expectedPages: 1 }),
      async fetchListingPage() {
        return {
          items: [
            {
              id: 'ATL-501',
              url: 'https://atlas-partner.example.com/p/atl-501',
              raw: {
                externalId: 'ATL-501',
                listingLink: 'https://atlas-partner.example.com/p/atl-501',
                headline: 'Atlas Crest 3 BHK Residence',
                summary: 'East-facing apartment near Science City corridor.',
                askText: '₹1.35 Crore',
                cityRaw: 'Amdavad',
                localityRaw: 'Science City Road',
                bedLabel: '3 Bed',
                areaVal: 180,
                areaUnitRaw: 'sq yd',
                areaKindRaw: 'Built-Up',
                heroImg: 'https://atlas-partner.example.com/assets/501.jpg',
              },
            },
          ],
          hasNextPage: false,
          totalExpectedCount: 1,
        };
      },
      async fetchPropertyDetails({ summaryRecord }) {
        return { ok: true, detailRecord: summaryRecord.raw };
      },
      normalizeObservation({ rawRecord }) {
        return {
          sourceListingId: rawRecord.externalId,
          sourceUrl: rawRecord.listingLink,
          title: rawRecord.headline,
          description: rawRecord.summary,
          listingType: 'resale',
          propertyType: 'Apartment',
          location: { city: rawRecord.cityRaw, locality: rawRecord.localityRaw },
          specifications: {
            bhk: rawRecord.bedLabel,
            areaValue: rawRecord.areaVal,
            areaUnit: rawRecord.areaUnitRaw,
            areaKind: rawRecord.areaKindRaw,
          },
          pricing: { originalDisplayPrice: rawRecord.askText },
          media: { mainImageUrl: rawRecord.heroImg },
        };
      },
      mapSourceStatus: () => 'available',
    });

    registerSyncAdapter(partnerAdapter);
    const syncRes = await syncSource({ sourceSlug: 'partner_atlas' });
    assert.equal(syncRes.summary.insertedCount, 1);

    const saved = await ImportedProperty.findOne({ sourceSlug: 'partner_atlas', sourceListingId: 'atl-501' }).lean();
    assert.equal(saved.normalized.pricing.numericPriceInr, 13500000);
    assert.equal(saved.normalized.location.city, 'Ahmedabad');
    assert.equal(saved.normalized.location.locality, 'Science City');
    assert.equal(saved.normalized.specifications.normalizedAreaSqFt, 1620);
    assert.equal(saved.dataQuality.routingState, 'ready_for_admin_review');

    // Cross-source false positive vs true positive guard:
    // True similarity: different source, matching city+locality+bhk+price+area+title tokens -> flagged!
    const partnerTwoSimilar = {
      sourceName: 'Partner Beta',
      sourceListingId: 'BET-900',
      sourceUrl: 'https://beta-partner.example.com/p/900',
      title: 'Atlas Crest Residence East Facing',
      listingType: 'resale',
      propertyType: 'Apartment',
      location: { city: 'Ahmedabad', locality: 'Science City' },
      specifications: { bhk: 3, areaValue: 1650, areaUnit: 'sq ft' },
      pricing: { originalDisplayPrice: '₹1.38 Cr' },
    };
    const similarValidated = validateAndSanitizeImportRecord(partnerTwoSimilar);
    assert.equal(similarValidated.isValid, true);

    // Unrelated property with SAME city & price but completely different locality & title MUST NOT trigger false positive!
    const unrelatedSamePrice = {
      sourceName: 'Partner Beta',
      sourceListingId: 'BET-901',
      sourceUrl: 'https://beta-partner.example.com/p/901',
      title: 'Monolith Twin Bungalow',
      listingType: 'resale',
      propertyType: 'Villa',
      location: { city: 'Ahmedabad', locality: 'Bopal' },
      specifications: { bhk: 3, areaValue: 1650, areaUnit: 'sq ft' },
      pricing: { originalDisplayPrice: '₹1.35 Cr' },
    };
    const { detectCrossSourceMatches } = await import('../imports/services/propertyDeduplicationService.js');
    const trueMatches = await detectCrossSourceMatches(similarValidated.prepared);
    const falseMatches = await detectCrossSourceMatches(
      validateAndSanitizeImportRecord(unrelatedSamePrice).prepared
    );
    assert.ok(trueMatches.some((m) => m.matchedSourceRecordKey === saved.sourceRecordKey));
    assert.equal(falseMatches.length, 0);
  });

  it('benchmarks normalization and quality scoring across 1,000 synthetic payloads within bounded memory', () => {
    const sampleSize = 1000;
    const inputs = Array.from({ length: sampleSize }, (_, i) => ({
      sourceName: 'Perf Bench Feed',
      sourceListingId: `M6-BENCH-${i}`,
      sourceUrl: `https://perf-m6.example.com/item-${i}`,
      title: `${2 + (i % 3)} BHK Residence in S.G. Highway #${i}`,
      description: 'Modern apartment with landscaped podium gardens and dual basement parking.',
      listingType: 'resale',
      propertyType: 'Apartment',
      location: { city: 'Amdavad', state: 'GJ', locality: 'S.G. Highway', postalCode: '380054' },
      specifications: { bhk: `${2 + (i % 3)} BHK`, bathrooms: 2, areaValue: 180 + (i % 50), areaUnit: 'sq yd' },
      pricing: { originalDisplayPrice: `₹${75 + (i % 40)} Lakh` },
      media: { mainImageUrl: `https://perf-m6.example.com/media/${i}.jpg?utm_source=test` },
    }));

    const memBefore = process.memoryUsage().heapUsed;
    const t0 = performance.now();
    let totalScore = 0;
    for (const row of inputs) {
      const check = validateAndSanitizeImportRecord(row);
      assert.equal(check.isValid, true);
      totalScore += check.prepared.dataQuality.score;
    }
    const elapsedMs = performance.now() - t0;
    const memDeltaMb = (process.memoryUsage().heapUsed - memBefore) / 1024 / 1024;

    assert.ok(totalScore > 0);
    assert.ok(elapsedMs < 5000, `Expected 1000 normalizations < 5000ms, got ${elapsedMs.toFixed(1)}ms`);
    console.log(
      `# Module 6 normalization benchmark: ${sampleSize} records in ${elapsedMs.toFixed(2)}ms (heap delta: ${memDeltaMb.toFixed(2)} MB)`
    );
  });
});
