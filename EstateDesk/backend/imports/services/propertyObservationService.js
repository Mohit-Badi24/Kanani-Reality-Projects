import { validateAdapterContract } from '../adapters/baseAdapter.js';
import { normalizeSourceUrl } from '../utils/normalizeSourceUrl.js';
import { generateSourceRecordKey, normalizeSourceListingId } from '../utils/sourceRecordKey.js';
import { validateAndSanitizeImportRecord } from '../validators/importPayloadValidator.js';

/**
 * Evaluate scan completeness so partial outages or suspicious empty feeds
 * NEVER trigger false not_seen or removed status transitions.
 */
export const evaluateScanCompleteness = ({
  scope = '',
  expectedPages = null,
  processedPages = 0,
  failedPages = 0,
  discoveredCount = 0,
  validObservationsCount = 0,
  failedObservationsCount = 0,
  totalExpectedCount = null,
  confirmedEmptyBySource = false,
  truncated = false,
  existingActiveCount = 0,
  forceEmptySuspicious = false,
  incrementalOnly = false,
}) => {
  if (failedPages > 0 && processedPages === 0) {
    return {
      status: 'failed',
      isComplete: false,
      expectedPages,
      processedPages,
      failedPages,
      validationPassed: false,
      suspiciousEmpty: false,
      incrementalOnly,
      scope,
      reason: 'Source discovery failed before processing any listing page.',
    };
  }

  if (
    !incrementalOnly &&
    discoveredCount === 0 &&
    !confirmedEmptyBySource &&
    (existingActiveCount > 0 || forceEmptySuspicious)
  ) {
    return {
      status: 'empty_suspicious',
      isComplete: false,
      expectedPages,
      processedPages,
      failedPages,
      validationPassed: false,
      suspiciousEmpty: true,
      incrementalOnly: false,
      scope,
      reason:
        'Source returned zero listings despite active catalog records without explicit empty confirmation.',
    };
  }

  if (
    failedPages > 0 ||
    truncated ||
    (expectedPages !== null && processedPages < expectedPages) ||
    (totalExpectedCount !== null && discoveredCount < totalExpectedCount) ||
    (discoveredCount > 0 && validObservationsCount === 0 && failedObservationsCount > 0)
  ) {
    return {
      status: 'partial',
      isComplete: false,
      expectedPages,
      processedPages,
      failedPages,
      validationPassed: failedObservationsCount === 0,
      suspiciousEmpty: false,
      incrementalOnly,
      scope,
      reason:
        failedPages > 0
          ? `Incomplete scan: ${failedPages} listing page(s) failed during pagination.`
          : 'Scan did not cover all expected pages or reported records.',
    };
  }

  return {
    status: 'complete',
    isComplete: true,
    expectedPages,
    processedPages,
    failedPages,
    validationPassed: true,
    suspiciousEmpty: false,
    incrementalOnly,
    scope,
    reason: incrementalOnly
      ? 'Incremental update window processed cleanly; full missing-listing reconciliation skipped.'
      : 'All expected listing pages and structure checks completed cleanly.',
  };
};

/**
 * Drive an adapter to discover listings, fetch detail records, normalize & validate
 * observations, and produce an authoritative scanCompleteness assessment.
 */
export const collectAdapterObservations = async ({
  adapter,
  options = {},
  existingActiveCount = 0,
}) => {
  validateAdapterContract(adapter);

  const scanScope = adapter.getScanScope(options) || {};
  const maxPages = Math.max(1, Math.min(200, Number(options.maxPages) || 50));
  const rawSummaries = [];
  const seenSummaryKeys = new Set();
  const pageErrors = [];

  let page = 1;
  let processedPages = 0;
  let failedPages = 0;
  let totalExpectedCount = null;
  let confirmedEmptyBySource = false;
  let incrementalOnly = Boolean(scanScope.incrementalOnly);
  let truncated = false;
  let hasNextPage = true;

  while (hasNextPage && page <= maxPages) {
    try {
      const pageResult = await adapter.fetchListingPage({ page, options });
      processedPages += 1;

      if (typeof pageResult?.totalExpectedCount === 'number') {
        totalExpectedCount = pageResult.totalExpectedCount;
      }
      if (pageResult?.confirmedEmptyBySource) {
        confirmedEmptyBySource = true;
      }
      if (pageResult?.isIncremental) {
        incrementalOnly = true;
      }
      if (pageResult?.truncated) {
        truncated = true;
      }

      const items = Array.isArray(pageResult?.items) ? pageResult.items : [];
      for (const item of items) {
        const keyHint = item?.id || item?.url || item?.raw?.id || item?.raw?.url;
        if (keyHint && seenSummaryKeys.has(String(keyHint))) {
          continue;
        }
        if (keyHint) seenSummaryKeys.add(String(keyHint));
        rawSummaries.push(item);
      }

      hasNextPage = Boolean(pageResult?.hasNextPage);
      page += 1;
    } catch (error) {
      failedPages += 1;
      pageErrors.push({
        sourceUrl: null,
        sourceRecordKey: null,
        message: `Page ${page} fetch failed: ${error.message || 'Unknown error'}`.slice(0, 400),
      });
      break;
    }
  }

  const validObservations = [];
  const failedObservations = [];
  const discoveredRecordKeys = [];
  const fetchedAt = new Date();

  for (const summaryRecord of rawSummaries) {
    const rawFallbackId = normalizeSourceListingId(
      summaryRecord?.id ?? summaryRecord?.raw?.id ?? summaryRecord?.sourceListingId
    );
    const rawFallbackUrl =
      summaryRecord?.url ?? summaryRecord?.raw?.url ?? summaryRecord?.sourceUrl ?? null;
    const urlCheck = rawFallbackUrl ? normalizeSourceUrl(rawFallbackUrl) : { valid: false };
    const fallbackRecordKey = urlCheck.valid
      ? generateSourceRecordKey({
          sourceName: adapter.sourceName,
          sourceListingId: rawFallbackId,
          canonicalUrl: urlCheck.canonicalUrl,
        })
      : null;

    if (fallbackRecordKey) {
      discoveredRecordKeys.push(fallbackRecordKey);
    }

    try {
      const detailResponse = await adapter.fetchPropertyDetails({ summaryRecord, options });
      if (!detailResponse || detailResponse.ok === false || !detailResponse.detailRecord) {
        failedObservations.push({
          sourceListingId: rawFallbackId,
          sourceUrl: urlCheck.canonicalUrl || rawFallbackUrl,
          sourceRecordKey: fallbackRecordKey,
          error: detailResponse?.error || 'Detail page fetch failed.',
        });
        continue;
      }

      const normalizedInput = adapter.normalizeObservation({
        rawRecord: detailResponse.detailRecord,
        fetchedAt,
      });
      const mappedStatus = adapter.mapSourceStatus(
        normalizedInput.sourceStatus ?? detailResponse.detailRecord.rawStatus
      );
      normalizedInput.sourceStatus = mappedStatus;

      const validation = validateAndSanitizeImportRecord(normalizedInput, adapter.sourceName);
      if (!validation.isValid || !validation.prepared) {
        failedObservations.push({
          sourceListingId: rawFallbackId,
          sourceUrl: urlCheck.canonicalUrl || rawFallbackUrl,
          sourceRecordKey: fallbackRecordKey,
          error: validation.errors.join('; ') || 'Observation failed payload validation.',
        });
        continue;
      }

      if (!discoveredRecordKeys.includes(validation.prepared.sourceRecordKey)) {
        discoveredRecordKeys.push(validation.prepared.sourceRecordKey);
      }
      validation.prepared.sourceSlug = adapter.sourceSlug;

      validObservations.push({
        prepared: validation.prepared,
        warnings: validation.warnings,
      });
    } catch (error) {
      if (error?.statusCode === 401 || error?.statusCode === 403) {
        throw error;
      }
      failedObservations.push({
        sourceListingId: rawFallbackId,
        sourceUrl: urlCheck.canonicalUrl || rawFallbackUrl,
        sourceRecordKey: fallbackRecordKey,
        error: (error?.message || 'Unexpected observation processing error').slice(0, 400),
      });
    }
  }

  const scanCompleteness = evaluateScanCompleteness({
    scope: scanScope.scope || `${adapter.sourceSlug}:default`,
    expectedPages: scanScope.expectedPages ?? null,
    processedPages,
    failedPages,
    discoveredCount: rawSummaries.length,
    validObservationsCount: validObservations.length,
    failedObservationsCount: failedObservations.length,
    totalExpectedCount,
    confirmedEmptyBySource,
    truncated,
    existingActiveCount,
    forceEmptySuspicious: options.scenario === 'empty_suspicious',
    incrementalOnly,
  });

  return {
    discoveredCount: rawSummaries.length,
    discoveredRecordKeys,
    validObservations,
    failedObservations,
    pageErrors,
    scanCompleteness,
  };
};
