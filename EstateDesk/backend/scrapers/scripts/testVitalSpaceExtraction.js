import fs from 'node:fs/promises';
import path from 'node:path';
import { vitalSpaceConfig } from '../sources/vitalSpace/vitalSpace.config.js';
import {
  checkRobotsPermission,
  discoverAhmedabadListings,
  fetchDetailPage,
} from '../sources/vitalSpace/vitalSpace.fetcher.js';
import { normalizeVitalSpaceRecord } from '../sources/vitalSpace/vitalSpace.normalizer.js';
import { parseVitalSpaceDetail } from '../sources/vitalSpace/vitalSpace.parser.js';
import {
  computeFieldCompletenessSummary,
  deduplicateRecords,
  validateNormalizedRecord,
} from '../sources/vitalSpace/vitalSpace.validator.js';
import { PoliteHttpClient } from '../utils/httpClient.js';

export const runVitalSpacePoC = async ({
  maxRecords = vitalSpaceConfig.maxRecords,
  requestDelayMs = vitalSpaceConfig.requestDelayMs,
  writeOutputs = true,
  clientOverride = null,
} = {}) => {
  const effectiveMax = Math.min(Math.max(1, Number(maxRecords) || 25), 25);
  const startedAt = new Date().toISOString();

  const client =
    clientOverride ||
    new PoliteHttpClient({
      delayMs: requestDelayMs,
      timeoutMs: vitalSpaceConfig.requestTimeoutMs,
      disallowedPrefixes: vitalSpaceConfig.disallowedPrefixes,
      userAgent: vitalSpaceConfig.userAgent,
    });

  // 1. Verify robots.txt permission prior to crawling
  const robotsReport = await checkRobotsPermission(client, vitalSpaceConfig.robotsUrl);
  if (!robotsReport.accessible || !robotsReport.allowsRoot) {
    throw new Error(
      `Stopped extraction: robots.txt did not permit root crawling (status=${robotsReport.status}, error=${robotsReport.error})`
    );
  }

  // 2. Discover up to effectiveMax unique listing cards from paginated Ahmedabad directory
  const discovery = await discoverAhmedabadListings({
    client,
    config: vitalSpaceConfig,
    maxRecords: effectiveMax,
  });

  // 3. Fetch individual detail pages cleanly with failure isolation per record
  const rawRecords = [];
  const detailLogs = [];
  let detailSuccessCount = 0;
  let detailFailureCount = 0;

  for (const card of discovery.cards.slice(0, effectiveMax)) {
    const detailResult = await fetchDetailPage(client, card);
    if (!detailResult.ok) {
      detailFailureCount += 1;
      detailLogs.push({
        sourceUrl: card.sourceUrl,
        sourceListingId: card.sourceListingId,
        ok: false,
        status: detailResult.status,
        error: detailResult.error,
      });
      continue;
    }

    try {
      const parsed = parseVitalSpaceDetail(detailResult.text, card);
      const normalized = normalizeVitalSpaceRecord(parsed);
      rawRecords.push(normalized);
      detailSuccessCount += 1;
      detailLogs.push({
        sourceUrl: card.sourceUrl,
        sourceListingId: card.sourceListingId,
        ok: true,
        status: detailResult.status,
        error: null,
      });
    } catch (parseErr) {
      detailFailureCount += 1;
      detailLogs.push({
        sourceUrl: card.sourceUrl,
        sourceListingId: card.sourceListingId,
        ok: false,
        status: detailResult.status,
        error: parseErr?.message || 'Parse failure',
      });
    }
  }

  // 4. Deduplicate and validate all extracted records (never discard partial records)
  const deduped = deduplicateRecords(rawRecords);
  const validatedEntries = deduped.uniqueRecords.map((record) => ({
    record,
    validation: validateNormalizedRecord(record),
  }));

  const completenessSummary = computeFieldCompletenessSummary(validatedEntries);
  const flaggedOrIncomplete = validatedEntries.filter(
    (entry) => entry.validation.warnings.length > 0 || entry.validation.suspiciousFields.length > 0
  );

  const completedAt = new Date().toISOString();

  const jsonPayload = {
    metadata: {
      sourceName: vitalSpaceConfig.sourceName,
      sourceWebsiteUrl: vitalSpaceConfig.sourceWebsiteUrl,
      listingSeedUrl: vitalSpaceConfig.ahmedabadListingUrl,
      maxRecordLimit: effectiveMax,
      requestDelayMs,
      startedAt,
      completedAt,
      robotsPermission: robotsReport,
      legalTermsNotice:
        'Vital Space Terms & Conditions Clause 13.1 restricts unauthorized reproduction or distribution of site content. This Proof of Concept stores structured metadata & source URLs strictly for local feasibility evaluation — images are NOT downloaded and records are NOT inserted into EstateDesk production DB.',
      discoverySummary: {
        listingPagesAttempted: discovery.listingPageLogs.length,
        listingPagesSucceeded: discovery.listingPageLogs.filter((l) => l.ok).length,
        listingPagesFailed: discovery.listingPageLogs.filter((l) => !l.ok).length,
        uniqueListingCardsDiscovered: discovery.cards.length,
        duplicateCardsSkippedDuringDiscovery: discovery.duplicateCardsSkipped,
      },
      detailFetchSummary: {
        attempted: discovery.cards.length,
        succeeded: detailSuccessCount,
        failed: detailFailureCount,
      },
      deduplicationSummary: {
        uniqueRecordsRetained: deduped.uniqueRecords.length,
        duplicateRecordsDetected: deduped.duplicateCount,
        duplicates: deduped.duplicates,
      },
      fieldCompletenessSummary: completenessSummary,
      listingPageLogs: discovery.listingPageLogs,
      detailLogs,
    },
    records: validatedEntries.map(({ record, validation }) => ({
      ...record,
      validation,
    })),
  };

  if (writeOutputs) {
    await fs.mkdir(path.dirname(vitalSpaceConfig.outputJsonPath), { recursive: true });
    await fs.writeFile(
      vitalSpaceConfig.outputJsonPath,
      JSON.stringify(jsonPayload, null, 2),
      'utf8'
    );

    const markdown = buildMarkdownReport({
      jsonPayload,
      validatedEntries,
      completenessSummary,
      flaggedOrIncomplete,
    });
    await fs.writeFile(vitalSpaceConfig.outputReportPath, markdown, 'utf8');
  }

  return jsonPayload;
};

const buildMarkdownReport = ({
  jsonPayload,
  validatedEntries,
  completenessSummary,
  flaggedOrIncomplete,
}) => {
  const { metadata } = jsonPayload;
  const readyCount = validatedEntries.filter((e) => e.validation.readyForEstateDeskMapping).length;

  const lines = [
    '# Vital Space Extraction Proof-of-Concept Report (Ahmedabad, Max 25 Properties)',
    '',
    `- **Generated At**: ${metadata.completedAt}`,
    `- **Source Website**: ${metadata.sourceWebsiteUrl}`,
    `- **Target Listing Directory**: ${metadata.listingSeedUrl}`,
    `- **Extraction Cap**: ${metadata.maxRecordLimit} unique records (Request delay: ${metadata.requestDelayMs}ms)`,
    `- **Database Writes**: None (isolated PoC output only)`,
    '',
    '## 1. Access, Policy & Legal Feasibility Findings',
    '',
    `- **robots.txt (${vitalSpaceConfig.robotsUrl})**: HTTP ${metadata.robotsPermission.status}, \`Allow: /\` present. Paths explicitly disallowed: ${metadata.robotsPermission.disallowedPaths.map((p) => `\`${p}\``).join(', ') || 'None'}. This PoC strictly only fetches public HTML listing/detail routes and blocks disallowed paths in code.`,
    '- **Terms & Conditions (Clause 13.1 — Intellectual Property Rights)**: *"All content, including but not limited to text, design, layout, graphics, logos, software, and other materials on the platform, are the exclusive property of Vitalspace.in (Vitalspace Management Pvt. Ltd.)... Unauthorized use, reproduction, or distribution of such content is strictly prohibited."* Images are therefore **referenced by URL only** (never downloaded or copied), personal owner names/contacts are omitted, and no records are published into EstateDesk production collections without explicit authorization.',
    '- **Rendering & Anti-Bot Posture**: Server-rendered Next.js App Router HTML (`ApartmentComplex` + `WebPage` Schema.org JSON-LD paired with deterministic server-rendered HTML overview blocks). No CAPTCHA, login gate, or bot-challenge block observed on public routes.',
    '',
    '## 2. Listing Page & Detail Fetch Summary',
    '',
    `| Metric | Count |`,
    `|---|---:|`,
    `| Listing pages requested | ${metadata.discoverySummary.listingPagesAttempted} |`,
    `| Listing pages succeeded | ${metadata.discoverySummary.listingPagesSucceeded} |`,
    `| Listing pages failed | ${metadata.discoverySummary.listingPagesFailed} |`,
    `| Unique listing cards discovered | ${metadata.discoverySummary.uniqueListingCardsDiscovered} |`,
    `| Duplicate cards skipped in discovery | ${metadata.discoverySummary.duplicateCardsSkippedDuringDiscovery} |`,
    `| Detail pages attempted | ${metadata.detailFetchSummary.attempted} |`,
    `| Detail pages parsed successfully | ${metadata.detailFetchSummary.succeeded} |`,
    `| Detail pages failed | ${metadata.detailFetchSummary.failed} |`,
    `| Final unique normalized records | ${metadata.deduplicationSummary.uniqueRecordsRetained} |`,
    `| Post-normalization duplicates detected | ${metadata.deduplicationSummary.duplicateRecordsDetected} |`,
    `| Records mappable to current EstateDesk schema | ${readyCount} / ${validatedEntries.length} |`,
    '',
    '### Listing Page Request Log',
    '',
    '| Page | URL | Status | Cards Found | Error |',
    '|---:|---|---|---:|---|',
    ...metadata.listingPageLogs.map(
      (l) => `| ${l.page} | ${l.url} | ${l.ok ? `HTTP ${l.status}` : `FAIL (${l.status})`} | ${l.cardsFound} | ${l.error || '—'} |`
    ),
    '',
    '## 3. Field Completeness Report',
    '',
    '| Field | Populated | Total | Completeness |',
    '|---|---:|---:|---:|',
    ...Object.entries(completenessSummary).map(
      ([key, stat]) => `| \`${key}\` | ${stat.populated} | ${stat.total} | ${stat.percentage}% |`
    ),
    '',
    '## 4. Duplicate Detection Report',
    '',
    `- **Discovery-level duplicate URLs/IDs skipped**: ${metadata.discoverySummary.duplicateCardsSkippedDuringDiscovery}`,
    `- **Post-parse duplicate records removed**: ${metadata.deduplicationSummary.duplicateRecordsDetected}`,
    '',
    '## 5. Records with Missing, Partial, or Suspicious Fields',
    '',
  ];

  if (flaggedOrIncomplete.length === 0) {
    lines.push('All extracted records passed validation with zero warnings.');
  } else {
    lines.push('| Source ID | Title | Completeness | Validation Status | Warnings / Anomalies |');
    lines.push('|---|---|---:|---|---|');
    for (const { record, validation } of flaggedOrIncomplete) {
      const notes = [...validation.warnings].join('; ') || 'Minor optional fields missing';
      lines.push(
        `| \`${record.source.sourceListingId || 'n/a'}\` | ${record.title || 'Untitled'} | ${validation.completenessScore}% | ${validation.status} | ${notes} |`
      );
    }
  }

  lines.push(
    '',
    '## 6. Sample Extracted Records (Sanitized)',
    ''
  );

  for (const { record, validation } of validatedEntries.slice(0, 3)) {
    lines.push(`### ${record.title} (\`${record.source.sourceListingId || 'project'}\`)`);
    lines.push(`- **Source URL**: ${record.source.originalListingUrl}`);
    lines.push(`- **Price**: ${record.pricing.originalDisplayPrice} -> \`₹${record.pricing.numericPriceInr ?? 'N/A'}\` (Maintenance: ${record.pricing.maintenanceCharges || 'Not listed'})`);
    lines.push(`- **Location**: ${record.location.locality || '—'}, ${record.location.city} (${record.location.pincode || 'No pincode'})`);
    lines.push(`- **Specs**: ${record.specifications.bhk ?? '—'} BHK, ${record.specifications.bathrooms ?? '—'} Baths, ${record.specifications.balconies ?? '—'} Balconies, ${record.specifications.areaValue ?? '—'} ${record.specifications.areaUnit || ''} (${record.specifications.normalizedAreaSqFt ?? '—'} sq ft normalized), ${record.specifications.furnishingStatus || '—'}`);
    lines.push(`- **Media URLs**: ${record.media.galleryImageUrls.length} gallery URL(s), ${record.media.floorPlanImageUrls.length} floor plan URL(s)`);
    lines.push(`- **Validation**: ${validation.status} (${validation.completenessScore}% completeness)`);
    lines.push('');
  }

  lines.push('## 7. Source URLs for Manual Verification', '');
  validatedEntries.forEach(({ record, validation }, idx) => {
    lines.push(
      `${idx + 1}. [${record.title || record.source.originalListingUrl}](${record.source.originalListingUrl}) — ${record.pricing.originalDisplayPrice || 'No price'} (${validation.completenessScore}%)`
    );
  });

  lines.push('');
  return lines.join('\n');
};

// Direct CLI execution guard
if (process.argv[1] && path.resolve(process.argv[1]).endsWith('testVitalSpaceExtraction.js')) {
  runVitalSpacePoC()
    .then((payload) => {
      console.log(
        `Vital Space PoC complete: ${payload.records.length} unique records extracted (${payload.metadata.detailFetchSummary.failed} failed).`
      );
      console.log(`JSON written to: ${vitalSpaceConfig.outputJsonPath}`);
      console.log(`Report written to: ${vitalSpaceConfig.outputReportPath}`);
    })
    .catch((err) => {
      console.error('Vital Space PoC extraction failed:', err);
      process.exit(1);
    });
}
