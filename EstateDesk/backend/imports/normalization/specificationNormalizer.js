const WORD_TO_NUMBER = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  studio: 1,
  '1rk': 1,
};

const cleanText = (val) => {
  if (val === null || val === undefined) return null;
  const cleaned = String(val).replace(/\s+/g, ' ').trim();
  return cleaned || null;
};

/**
 * Extract BHK ONLY from explicit bedroom tokens ("2 BHK", "2 Bed", "Two Bedroom", "3BHK Flat").
 * Never infers bedroom count from unrelated numbers like "Sector 4", "2026", or "Road 2".
 */
export const extractExplicitBhk = (rawBhk, title = '') => {
  const warnings = [];
  const invalidFields = [];

  if (rawBhk !== null && rawBhk !== undefined && rawBhk !== '') {
    if (typeof rawBhk === 'number') {
      if (Number.isFinite(rawBhk) && rawBhk >= 0 && rawBhk <= 25) {
        return { bhk: rawBhk, method: 'explicit_numeric', confidence: 'high', warnings, invalidFields };
      }
      invalidFields.push('specifications.bhk');
      warnings.push(`Rejected out-of-range numeric BHK "${rawBhk}".`);
      return { bhk: null, method: 'invalid_numeric', confidence: 'low', warnings, invalidFields };
    }

    const str = String(rawBhk).trim();
    if (/^\d+(?:\.\d+)?$/.test(str)) {
      const parsed = Number(str);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 25) {
        return { bhk: parsed, method: 'explicit_numeric_string', confidence: 'high', warnings, invalidFields };
      }
      invalidFields.push('specifications.bhk');
      warnings.push(`Rejected out-of-range BHK "${str}".`);
      return { bhk: null, method: 'invalid_numeric', confidence: 'low', warnings, invalidFields };
    }

    const wordNumMatch = /\b(one|two|three|four|five|six|seven|eight)\s*(?:bhk|bed(?:room)?s?)\b/i.exec(str);
    if (wordNumMatch) {
      return {
        bhk: WORD_TO_NUMBER[wordNumMatch[1].toLowerCase()],
        method: 'explicit_word_bhk',
        confidence: 'high',
        warnings,
        invalidFields,
      };
    }

    const explicitMatch = /\b(\d+(?:\.\d+)?)\s*(?:bhk|bed(?:room)?s?|br)\b/i.exec(str);
    if (explicitMatch) {
      const parsed = Number(explicitMatch[1]);
      if (parsed >= 0 && parsed <= 25) {
        return { bhk: parsed, method: 'explicit_bhk_token', confidence: 'high', warnings, invalidFields };
      }
    }

    if (/\b(?:studio|1\s*rk)\b/i.test(str)) {
      return { bhk: 1, method: 'studio_rk_token', confidence: 'medium', warnings, invalidFields };
    }
  }

  // Fallback safely ONLY from explicit bedroom tokens in title (never unrelated numbers)
  const titleText = cleanText(title);
  if (titleText) {
    const wordMatch = /\b(one|two|three|four|five|six|seven|eight)\s*(?:bhk|bed(?:room)?s?)\b/i.exec(titleText);
    if (wordMatch) {
      return {
        bhk: WORD_TO_NUMBER[wordMatch[1].toLowerCase()],
        method: 'title_word_bhk',
        confidence: 'medium',
        warnings,
        invalidFields,
      };
    }

    const numMatch = /\b(\d+(?:\.\d+)?)\s*(?:bhk|bed(?:room)?s?)\b/i.exec(titleText);
    if (numMatch) {
      const parsed = Number(numMatch[1]);
      if (parsed >= 0 && parsed <= 25) {
        return { bhk: parsed, method: 'title_bhk_token', confidence: 'medium', warnings, invalidFields };
      }
    }
  }

  return { bhk: null, method: 'none', confidence: 'unknown', warnings, invalidFields };
};

/**
 * Normalize property type & category cleanly without guessing when evidence is missing.
 */
export const normalizePropertyClassification = ({
  propertyTypeRaw = null,
  propertyCategoryRaw = null,
  listingTypeRaw = null,
  title = '',
  sourceUrl = '',
} = {}) => {
  const warnings = [];
  const sourcePropertyType = cleanText(propertyTypeRaw);
  const combined = `${sourcePropertyType || ''} ${cleanText(title) || ''}`.toLowerCase();

  let canonicalPropertyType = null;
  let propertyCategory = cleanText(propertyCategoryRaw);
  let estateDeskPropertyType = null;

  if (/\boffice(?:\s*space)?\b|\bit\s*park\b|\bco-?working\b/.test(combined)) {
    canonicalPropertyType = 'Office Space';
    propertyCategory = propertyCategory || 'Commercial';
    estateDeskPropertyType = 'Commercial';
  } else if (/\bshowroom\b|\bshop\b|\bretail\b/.test(combined)) {
    canonicalPropertyType = 'Shop';
    propertyCategory = propertyCategory || 'Commercial';
    estateDeskPropertyType = 'Commercial';
  } else if (/\bcommercial\b|\bwarehouse\b|\bindustrial\b/.test(combined)) {
    canonicalPropertyType = 'Commercial';
    propertyCategory = propertyCategory || 'Commercial';
    estateDeskPropertyType = 'Commercial';
  } else if (/\bplot\b|\bland\b|\bagricultural\b/.test(combined)) {
    canonicalPropertyType = 'Plot';
    propertyCategory = propertyCategory || 'Land';
    estateDeskPropertyType = 'House';
  } else if (/\bvilla\b|\bbungalow\b|\bweekend home\b|\bfarmhouse\b/.test(combined)) {
    canonicalPropertyType = 'Villa';
    propertyCategory = propertyCategory || 'Residential';
    estateDeskPropertyType = 'Villa';
  } else if (/\bindependent house\b|\brow house\b|\btenement\b|\bhouse\b|\bcottage\b/.test(combined)) {
    canonicalPropertyType = 'House';
    propertyCategory = propertyCategory || 'Residential';
    estateDeskPropertyType = 'House';
  } else if (/\bapartment\b|\bflat\b|\bpenthouse\b|\bduplex\b|\bcondo\b|\bskyhouse\b|\bresidence\b|\bsuite\b/.test(combined)) {
    canonicalPropertyType = 'Apartment';
    propertyCategory = propertyCategory || 'Residential';
    estateDeskPropertyType = 'Apartment';
  } else {
    warnings.push('Ambiguous or missing propertyType; kept canonical propertyType uninferred until verified.');
    estateDeskPropertyType = 'Apartment';
  }

  // Flag contradictory classification (e.g. title says "Office" while raw propertyType says "Villa")
  if (
    sourcePropertyType &&
    /\bvilla\b|\bapartment\b|\bflat\b/i.test(sourcePropertyType) &&
    /\boffice\b|\bshop\b|\bcommercial\b/i.test(title || '')
  ) {
    warnings.push(`Conflicting property type hints between "${sourcePropertyType}" and title.`);
  }

  const rawList = (cleanText(listingTypeRaw) || '').toLowerCase();
  const listCombined = `${rawList} ${sourceUrl || ''}`.toLowerCase();
  let listingType = 'other';
  let transactionType = 'Sale';
  let estateDeskListingType = 'Buy';

  if (/\brent(?:al)?\b|\blease\b/.test(listCombined)) {
    listingType = 'rental';
    transactionType = 'Rent';
    estateDeskListingType = 'Rent';
  } else if (/\bnew\s*project\b|\bnew\s*booking\b|\bunder\s*construction\b/.test(rawList)) {
    listingType = 'new_project';
    transactionType = 'New Booking';
    estateDeskListingType = 'Buy';
  } else if (/\bresale\b|\bbuy\b|\bsale\b|-pid-/.test(listCombined)) {
    listingType = 'resale';
    transactionType = 'Sale';
    estateDeskListingType = 'Buy';
  }

  return {
    propertyType: canonicalPropertyType || sourcePropertyType,
    propertyCategory,
    estateDeskPropertyType,
    listingType,
    transactionType,
    estateDeskListingType,
    confidence: canonicalPropertyType ? (warnings.length > 0 ? 'low' : 'high') : 'unknown',
    warnings,
  };
};

/**
 * Cleanly validate floor, total floors, bathrooms, balconies, parking, facing, age, furnishing.
 */
export const normalizeExtendedSpecs = (specsInput = {}, title = '') => {
  const warnings = [];
  const invalidFields = [];
  const conflictingFields = [];

  const bhkResult = extractExplicitBhk(specsInput.bhk, title);
  warnings.push(...bhkResult.warnings);
  invalidFields.push(...bhkResult.invalidFields);

  const parseBoundedNum = (val, { min = 0, max = 200, integer = false, field }) => {
    if (val === null || val === undefined || val === '') return null;
    const num = Number(val);
    if (!Number.isFinite(num) || num < min || num > max || (integer && !Number.isInteger(num))) {
      invalidFields.push(field);
      warnings.push(`Ignored invalid ${field} value "${val}".`);
      return null;
    }
    return num;
  };

  const bathrooms = parseBoundedNum(specsInput.bathrooms, { min: 0, max: 50, field: 'specifications.bathrooms' });
  const balconies = parseBoundedNum(specsInput.balconies, { min: 0, max: 30, integer: true, field: 'specifications.balconies' });
  const parking = parseBoundedNum(specsInput.parking, { min: 0, max: 50, integer: true, field: 'specifications.parking' });
  const floorNumber = parseBoundedNum(specsInput.floorNumber, { min: -3, max: 200, integer: true, field: 'specifications.floorNumber' });
  const totalFloors = parseBoundedNum(specsInput.totalFloors, { min: 1, max: 200, integer: true, field: 'specifications.totalFloors' });

  if (floorNumber !== null && totalFloors !== null && floorNumber > totalFloors) {
    conflictingFields.push('specifications.floorNumber_gt_totalFloors');
    warnings.push(`Conflicting floor numbers: floor ${floorNumber} exceeds totalFloors (${totalFloors}).`);
  }

  let facing = cleanText(specsInput.facing);
  if (facing) {
    const fMap = {
      e: 'East',
      east: 'East',
      w: 'West',
      west: 'West',
      n: 'North',
      north: 'North',
      s: 'South',
      south: 'South',
      ne: 'North-East',
      'north east': 'North-East',
      'north-east': 'North-East',
      nw: 'North-West',
      'north west': 'North-West',
      'north-west': 'North-West',
      se: 'South-East',
      'south east': 'South-East',
      'south-east': 'South-East',
      sw: 'South-West',
      'south west': 'South-West',
      'south-west': 'South-West',
    };
    facing = fMap[facing.toLowerCase()] || facing;
  }

  const furnishingRaw = cleanText(specsInput.furnishingStatus);
  let furnishingStatus = furnishingRaw;
  if (furnishingRaw) {
    if (/un-?furnish/i.test(furnishingRaw)) furnishingStatus = 'Unfurnished';
    else if (/semi-?furnish/i.test(furnishingRaw)) furnishingStatus = 'Semi-Furnished';
    else if (/fully?\s*furnish|^furnish/i.test(furnishingRaw)) furnishingStatus = 'Furnished';
  }

  const ageOfProperty = cleanText(specsInput.ageOfProperty);
  const possessionOrAvailability = cleanText(specsInput.possessionOrAvailability);

  return {
    bhk: bhkResult.bhk,
    bhkMethod: bhkResult.method,
    bhkConfidence: bhkResult.confidence,
    bathrooms,
    balconies,
    parking,
    floorNumber,
    totalFloors,
    facing,
    ageOfProperty,
    furnishingStatus,
    possessionOrAvailability,
    warnings,
    invalidFields,
    conflictingFields,
  };
};
