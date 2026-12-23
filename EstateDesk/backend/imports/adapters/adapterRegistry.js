import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { ApiError } from '../../utils/ApiError.js';
import { normalizeSourceName } from '../utils/sourceRecordKey.js';
import { resolveIncomingSourceStatus } from '../services/propertyStatusService.js';
import { validateAdapterContract } from './baseAdapter.js';
import { authorizedPartnerAdapter } from './authorizedPartnerAdapter.js';
import { syntheticSourceAdapter } from './syntheticSourceAdapter.js';
import { mapVitalSpacePocRecordToImportCandidate } from './vitalSpaceAdapter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_VITAL_SPACE_POC_PATH = path.resolve(
  __dirname,
  '../../scrapers/output/vitalspace_ahmedabad_poc.json'
);

/**
 * Dry-run-only wrapper around existing Vital Space PoC dataset.
 * Never permitted to write persistent listings or run scheduled background syncs.
 */
const vitalSpaceDryRunAdapter = validateAdapterContract({
  sourceName: 'Vital Space',
  sourceSlug: 'vital_space',
  sourceBaseUrl: 'https://vitalspace.in',
  allowPersistentImport: false,

  getScanScope() {
    return {
      scope: 'vitalspace:ahmedabad:poc_dry_run',
      expectedPages: 1,
      pageSize: 25,
    };
  },

  async fetchListingPage({ page = 1, options = {} }) {
    if (page > 1) {
      return {
        items: [],
        pageNumber: page,
        hasNextPage: false,
        totalExpectedCount: 0,
      };
    }

    const rawText = await fs.readFile(options.jsonPath || DEFAULT_VITAL_SPACE_POC_PATH, 'utf-8');
    const parsed = JSON.parse(rawText);
    const items = Array.isArray(parsed.records) ? parsed.records : [];
    return {
      items: items.map((rec) => ({
        id: rec.sourceListingId || rec.sourceUrl,
        url: rec.sourceUrl,
        raw: rec,
      })),
      pageNumber: 1,
      hasNextPage: false,
      totalExpectedCount: items.length,
    };
  },

  async fetchPropertyDetails({ summaryRecord }) {
    return {
      ok: true,
      detailRecord: summaryRecord.raw,
    };
  },

  normalizeObservation({ rawRecord }) {
    return mapVitalSpacePocRecordToImportCandidate(rawRecord);
  },

  mapSourceStatus(rawStatus) {
    const normalized = String(rawStatus || '').trim().toLowerCase();
    if (/\bsold\b/.test(normalized)) return 'sold';
    if (/\brented\b|\bleased\b/.test(normalized)) return 'rented';
    if (/\bavailable\b|\bactive\b/.test(normalized)) return 'available';
    return resolveIncomingSourceStatus({ preparedStatus: normalized || 'pending_verification' });
  },
});

const ADAPTER_REGISTRY = new Map([
  ['synthetic_test', syntheticSourceAdapter],
  ['authorized_partner_feed', authorizedPartnerAdapter],
  ['vital_space', vitalSpaceDryRunAdapter],
]);

export const registerSyncAdapter = (adapter) => {
  const validated = validateAdapterContract(adapter);
  const slug = normalizeSourceName(validated.sourceSlug);
  ADAPTER_REGISTRY.set(slug, validated);
  return validated;
};

export const getRegisteredAdapter = (sourceSlug) => {
  const slug = normalizeSourceName(sourceSlug);
  const adapter = ADAPTER_REGISTRY.get(slug);
  if (!adapter) {
    throw new ApiError(
      400,
      `Unknown or unauthorized source adapter "${slug}". Registered adapters: ${[
        ...ADAPTER_REGISTRY.keys(),
      ].join(', ')}`
    );
  }
  return adapter;
};

export const listRegisteredAdapters = () => {
  return [...ADAPTER_REGISTRY.values()].map((adapter) => ({
    sourceName: adapter.sourceName,
    sourceSlug: adapter.sourceSlug,
    sourceBaseUrl: adapter.sourceBaseUrl,
    allowPersistentImport: Boolean(adapter.allowPersistentImport),
    integrationType: adapter.integrationType || (adapter.sourceSlug === 'vital_space' ? 'dry_run_poc' : 'synthetic'),
    isConfigured: adapter.isConfigured !== undefined ? Boolean(adapter.isConfigured) : true,
    liveEnabled: adapter.liveEnabled !== undefined ? Boolean(adapter.liveEnabled) : false,
    configurationIssues: Array.isArray(adapter.configurationIssues) ? adapter.configurationIssues : [],
    authorization: adapter.authorization || null,
  }));
};
