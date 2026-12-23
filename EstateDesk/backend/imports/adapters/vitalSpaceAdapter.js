import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vitalSpaceConfig } from '../../scrapers/sources/vitalSpace/vitalSpace.config.js';
import { importPropertyBatch } from '../services/propertyImportService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ALLOWED_SCRAPER_OUTPUT_DIR = path.resolve(__dirname, '..', '..', 'scrapers', 'output');

export const mapVitalSpacePocRecordToImportCandidate = (pocRecord) => {
  if (!pocRecord || typeof pocRecord !== 'object') return null;

  return {
    title: pocRecord.title,
    description: pocRecord.description,
    listingType: pocRecord.listingType,
    propertyType: pocRecord.propertyType,
    location: pocRecord.location,
    specifications: pocRecord.specifications,
    pricing: pocRecord.pricing,
    media: pocRecord.media,
    source: {
      sourceName: 'Vital Space',
      sourceWebsiteUrl: 'https://vitalspace.in',
      originalListingUrl: pocRecord.source?.originalListingUrl,
      sourceListingId: pocRecord.source?.sourceListingId,
    },
    sourceStatus:
      pocRecord.specifications?.availabilityIndicator?.toLowerCase() === 'sold out'
        ? 'sold'
        : 'available',
    validationWarnings: pocRecord.validation?.warnings || [],
    originalSourceValues: pocRecord.originalSourceValues || {},
  };
};

export const runVitalSpaceDryRunImport = async ({
  jsonPath = vitalSpaceConfig.outputJsonPath,
  triggeredBy = null,
  dryRun = true,
} = {}) => {
  // Prevent arbitrary filesystem reads outside the designated scraper output directory
  const resolved = path.resolve(jsonPath);
  if (!resolved.startsWith(ALLOWED_SCRAPER_OUTPUT_DIR)) {
    throw new Error('Invalid Vital Space artifact path outside scraper output directory.');
  }

  const rawText = await fs.readFile(resolved, 'utf8');
  const parsed = JSON.parse(rawText);
  const pocRecords = Array.isArray(parsed?.records) ? parsed.records : [];
  const candidates = pocRecords.map(mapVitalSpacePocRecordToImportCandidate).filter(Boolean);

  // Vital Space adapter strictly runs in dry-run mode unless explicitly cleared at PropertySource policy level
  return importPropertyBatch({
    sourceName: 'Vital Space',
    sourceBaseUrl: 'https://vitalspace.in',
    records: candidates,
    dryRun: dryRun !== false,
    triggeredBy,
    scanSucceeded: false,
  });
};
