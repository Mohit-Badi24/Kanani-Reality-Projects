export const SQ_FT_CONVERSION_FACTORS = {
  'sq ft': { factor: 1, label: 'Square Feet' },
  'sq yd': { factor: 9, label: 'Square Yards' },
  'sq m': { factor: 10.7639104, label: 'Square Metres' },
  acre: { factor: 43560, label: 'Acres' },
  hectare: { factor: 107639.104, label: 'Hectares' },
};

const MAX_REASONABLE_SQFT = 50000000; // ~1,147 acres max sanity guard

const cleanText = (val) => {
  if (val === null || val === undefined) return null;
  const cleaned = String(val).replace(/\s+/g, ' ').trim();
  return cleaned || null;
};

export const canonicalizeAreaUnit = (rawUnit) => {
  const unit = cleanText(rawUnit);
  if (!unit) return null;
  const norm = unit.toLowerCase().replace(/\./g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();

  if (/^(sq\s*ft|sqft|sft|ft2|square\s*feet|square\s*foot)$/.test(norm) || norm.includes('sq ft') || norm.includes('sqft')) {
    return 'sq ft';
  }
  if (/^(sq\s*yd|sqyd|sq\s*yrd|sqyrd|yd2|gaj|var|vaars?|square\s*yards?)$/.test(norm) || norm.includes('sq yd') || norm.includes('sq yrd')) {
    return 'sq yd';
  }
  if (/^(sq\s*m|sqm|sq\s*mtr|sqmtr|m2|square\s*met(?:re|er)s?)$/.test(norm) || norm.includes('sq m') || norm.includes('sq mtr')) {
    return 'sq m';
  }
  if (/^(acre|acres|ac)$/.test(norm)) {
    return 'acre';
  }
  if (/^(hectare|hectares|ha)$/.test(norm)) {
    return 'hectare';
  }

  return null;
};

export const convertAreaValueToSqFt = (value, unit) => {
  if (value === null || value === undefined || value === '') {
    return { sqFt: null, canonicalUnit: canonicalizeAreaUnit(unit), conversionNote: null, valid: true };
  }
  const num = Number(String(value).replace(/,/g, '').trim());
  if (!Number.isFinite(num) || num <= 0) {
    return {
      sqFt: null,
      canonicalUnit: canonicalizeAreaUnit(unit),
      conversionNote: 'Rejected non-positive or non-numeric area value.',
      valid: false,
    };
  }

  const canonicalUnit = canonicalizeAreaUnit(unit);
  if (!canonicalUnit) {
    return {
      sqFt: null,
      canonicalUnit: null,
      conversionNote: unit ? `Unsupported area unit "${unit}".` : 'Area unit not specified.',
      valid: unit ? false : true,
    };
  }

  const spec = SQ_FT_CONVERSION_FACTORS[canonicalUnit];
  const sqFt = Math.round(num * spec.factor);
  if (!Number.isFinite(sqFt) || sqFt <= 0 || sqFt > MAX_REASONABLE_SQFT) {
    return {
      sqFt: null,
      canonicalUnit,
      conversionNote: 'Converted area outside safe numerical bounds.',
      valid: false,
    };
  }

  const conversionNote =
    canonicalUnit === 'sq ft'
      ? `${num} sq ft (native)`
      : `Converted ${num} ${canonicalUnit} -> ${sqFt} sq ft (factor ${spec.factor})`;

  return {
    sqFt,
    canonicalUnit,
    conversionNote,
    valid: true,
  };
};

const parseSinglePositiveArea = (raw) => {
  if (raw === null || raw === undefined || raw === '') return { value: null, invalid: false };
  const num = Number(String(raw).replace(/,/g, '').trim());
  if (!Number.isFinite(num) || num <= 0 || num > MAX_REASONABLE_SQFT) {
    return { value: null, invalid: true };
  }
  return { value: num, invalid: false };
};

/**
 * Normalize area categories cleanly without conflating carpet, built-up, super built-up, and plot areas.
 * Flags incompatible hierarchies (e.g. carpetArea > builtUpArea) and records conversion provenance.
 */
export const normalizePropertyAreas = ({
  areaValueRaw = null,
  areaMinRaw = null,
  areaMaxRaw = null,
  areaUnitRaw = null,
  areaKindRaw = null,
  builtUpAreaRaw = null,
  carpetAreaRaw = null,
  superBuiltUpAreaRaw = null,
  plotAreaRaw = null,
  normalizedAreaSqFtRaw = null,
} = {}) => {
  const warnings = [];
  const invalidFields = [];
  const conflictingFields = [];

  const originalUnit = cleanText(areaUnitRaw);
  const canonicalUnit = canonicalizeAreaUnit(originalUnit);
  if (originalUnit && !canonicalUnit) {
    invalidFields.push('specifications.areaUnit');
    warnings.push(`Unsupported area unit "${originalUnit}"; preserved raw unit without unsafe conversion.`);
  }

  let value = null;
  let minValue = null;
  let maxValue = null;

  const rawStr = areaValueRaw !== null && areaValueRaw !== undefined ? String(areaValueRaw).trim() : '';
  if (rawStr) {
    const rangeParts = rawStr.split(/\s*-\s*/).map((s) => s.replace(/,/g, '').trim());
    if (rangeParts.length === 2) {
      const low = Number(rangeParts[0]);
      const high = Number(rangeParts[1]);
      if (Number.isFinite(low) && Number.isFinite(high) && low > 0 && high >= low) {
        minValue = low;
        maxValue = high;
      } else {
        invalidFields.push('specifications.areaValue');
        warnings.push(`Invalid area range "${rawStr}".`);
      }
    } else {
      const parsed = parseSinglePositiveArea(rawStr);
      if (parsed.invalid) {
        invalidFields.push('specifications.areaValue');
        warnings.push(`Rejected invalid/non-positive areaValue "${rawStr}".`);
      } else {
        value = parsed.value;
        minValue = parsed.value;
        maxValue = parsed.value;
      }
    }
  }

  if (areaMinRaw !== null && areaMinRaw !== undefined && areaMinRaw !== '') {
    const minCheck = parseSinglePositiveArea(areaMinRaw);
    if (minCheck.invalid) {
      invalidFields.push('specifications.areaMin');
      warnings.push('Rejected invalid areaMin.');
    } else if (minValue === null) {
      minValue = minCheck.value;
    }
  }
  if (areaMaxRaw !== null && areaMaxRaw !== undefined && areaMaxRaw !== '') {
    const maxCheck = parseSinglePositiveArea(areaMaxRaw);
    if (maxCheck.invalid) {
      invalidFields.push('specifications.areaMax');
      warnings.push('Rejected invalid areaMax.');
    } else if (maxValue === null) {
      maxValue = maxCheck.value;
    }
  }

  if (minValue !== null && maxValue !== null && minValue > maxValue) {
    conflictingFields.push('specifications.areaRange');
    warnings.push(`Area minimum (${minValue}) exceeds area maximum (${maxValue}).`);
  }

  const kind = cleanText(areaKindRaw);
  const extractCategory = (explicitRaw, kindMatcher, fieldKey) => {
    if (explicitRaw !== null && explicitRaw !== undefined && explicitRaw !== '') {
      const check = parseSinglePositiveArea(explicitRaw);
      if (check.invalid) {
        invalidFields.push(fieldKey);
        warnings.push(`Rejected non-positive or malformed ${fieldKey}.`);
        return null;
      }
      const conv = convertAreaValueToSqFt(check.value, canonicalUnit || 'sq ft');
      return conv.sqFt ?? check.value;
    }
    if (kind && kindMatcher.test(kind)) {
      const base = value ?? minValue;
      if (base === null) return null;
      const conv = convertAreaValueToSqFt(base, canonicalUnit || 'sq ft');
      return conv.sqFt ?? base;
    }
    return null;
  };

  const superBuiltUpArea = extractCategory(
    superBuiltUpAreaRaw,
    /super\s*built/i,
    'specifications.superBuiltUpArea'
  );
  const builtUpArea = extractCategory(
    builtUpAreaRaw,
    /^(?!.*super).*built[\s-]*up/i,
    'specifications.builtUpArea'
  );
  const carpetArea = extractCategory(carpetAreaRaw, /carpet/i, 'specifications.carpetArea');
  const plotArea = extractCategory(plotAreaRaw, /\b(plot|land)\b/i, 'specifications.plotArea');

  // Detect logical measurement conflicts cleanly without rewriting values
  if (carpetArea !== null && builtUpArea !== null && carpetArea > builtUpArea) {
    conflictingFields.push('specifications.carpetArea_gt_builtUpArea');
    warnings.push(`Conflicting measurements: carpetArea (${carpetArea}) exceeds builtUpArea (${builtUpArea}).`);
  }
  if (builtUpArea !== null && superBuiltUpArea !== null && builtUpArea > superBuiltUpArea) {
    conflictingFields.push('specifications.builtUpArea_gt_superBuiltUpArea');
    warnings.push(
      `Conflicting measurements: builtUpArea (${builtUpArea}) exceeds superBuiltUpArea (${superBuiltUpArea}).`
    );
  }
  if (carpetArea !== null && superBuiltUpArea !== null && carpetArea > superBuiltUpArea) {
    conflictingFields.push('specifications.carpetArea_gt_superBuiltUpArea');
    warnings.push(
      `Conflicting measurements: carpetArea (${carpetArea}) exceeds superBuiltUpArea (${superBuiltUpArea}).`
    );
  }

  let normalizedAreaSqFt = null;
  let conversionNote = null;

  if (value !== null && canonicalUnit) {
    const conv = convertAreaValueToSqFt(value, canonicalUnit);
    normalizedAreaSqFt = conv.sqFt;
    conversionNote = conv.conversionNote;
  } else if (normalizedAreaSqFtRaw !== null && normalizedAreaSqFtRaw !== undefined && normalizedAreaSqFtRaw !== '') {
    const directNorm = parseSinglePositiveArea(normalizedAreaSqFtRaw);
    if (directNorm.invalid) {
      invalidFields.push('specifications.normalizedAreaSqFt');
      warnings.push('Rejected invalid normalizedAreaSqFt.');
    } else {
      normalizedAreaSqFt = Math.round(directNorm.value);
      conversionNote = 'Direct pre-normalized sq ft value.';
    }
  } else if (builtUpArea !== null || carpetArea !== null || superBuiltUpArea !== null || plotArea !== null) {
    normalizedAreaSqFt = builtUpArea ?? superBuiltUpArea ?? carpetArea ?? plotArea;
    conversionNote = 'Derived representative normalizedAreaSqFt from distinct category measurement.';
  } else if (value !== null && !originalUnit) {
    warnings.push('Numeric area provided without unit; normalizedAreaSqFt not inferred.');
  }

  let confidence = 'unknown';
  if (invalidFields.length > 0 || conflictingFields.length > 0) {
    confidence = 'low';
  } else if (normalizedAreaSqFt !== null && (canonicalUnit === 'sq ft' || conversionNote)) {
    confidence = canonicalUnit === 'sq ft' ? 'high' : 'medium';
  } else if (minValue !== null && maxValue !== null) {
    confidence = 'medium';
  }

  return {
    value,
    minValue,
    maxValue,
    originalUnit,
    normalizedUnit: canonicalUnit || originalUnit,
    normalizedAreaSqFt,
    builtUpArea,
    carpetArea,
    superBuiltUpArea,
    plotArea,
    conversionNote,
    confidence,
    warnings,
    invalidFields,
    conflictingFields,
  };
};
