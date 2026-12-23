import {
  validateAndSanitizeImportRecord,
  validateBatchEnvelope,
} from '../validators/importPayloadValidator.js';

export const validateImportBatch = ({ sourceName, sourceBaseUrl, records } = {}) => {
  const envelope = validateBatchEnvelope({ sourceName, sourceBaseUrl, records });
  if (!envelope.isValid) {
    return {
      envelopeValid: false,
      envelopeErrors: envelope.errors,
      sourceSlug: envelope.sourceSlug,
      validRecords: [],
      invalidRecords: [],
    };
  }

  const validRecords = [];
  const invalidRecords = [];

  for (let i = 0; i < records.length; i += 1) {
    const raw = records[i];
    const check = validateAndSanitizeImportRecord(raw, sourceName);
    if (!check.isValid) {
      invalidRecords.push({
        index: i,
        sourceUrl: raw?.source?.originalListingUrl || raw?.sourceUrl || null,
        sourceListingId: raw?.source?.sourceListingId || raw?.sourceListingId || null,
        errors: check.errors,
      });
    } else {
      validRecords.push({
        index: i,
        ...check.prepared,
      });
    }
  }

  return {
    envelopeValid: true,
    envelopeErrors: [],
    sourceSlug: envelope.sourceSlug,
    validRecords,
    invalidRecords,
  };
};
