export const CITY_ALIASES = {
  amdavad: 'Ahmedabad',
  ahmedabad: 'Ahmedabad',
  ahmd: 'Ahmedabad',
  ahmadabad: 'Ahmedabad',
  baroda: 'Vadodara',
  vadodara: 'Vadodara',
  surat: 'Surat',
  gandhinagar: 'Gandhinagar',
  bengaluru: 'Bengaluru',
  bangalore: 'Bengaluru',
  mumbai: 'Mumbai',
  bombay: 'Mumbai',
  pune: 'Pune',
  gurugram: 'Gurugram',
  gurgaon: 'Gurugram',
  noida: 'Noida',
  'new delhi': 'New Delhi',
  delhi: 'Delhi',
  hyderabad: 'Hyderabad',
  chennai: 'Chennai',
  madras: 'Chennai',
  kolkata: 'Kolkata',
  calcutta: 'Kolkata',
};

export const STATE_ALIASES = {
  gj: 'Gujarat',
  guj: 'Gujarat',
  gujarat: 'Gujarat',
  mh: 'Maharashtra',
  mah: 'Maharashtra',
  maharashtra: 'Maharashtra',
  ka: 'Karnataka',
  kar: 'Karnataka',
  karnataka: 'Karnataka',
  dl: 'Delhi',
  delhi: 'Delhi',
  hr: 'Haryana',
  haryana: 'Haryana',
  up: 'Uttar Pradesh',
  'uttar pradesh': 'Uttar Pradesh',
  ts: 'Telangana',
  telangana: 'Telangana',
  tn: 'Tamil Nadu',
  'tamil nadu': 'Tamil Nadu',
  wb: 'West Bengal',
  'west bengal': 'West Bengal',
};

export const COUNTRY_ALIASES = {
  in: 'India',
  ind: 'India',
  india: 'India',
};

// Scoped per-city locality aliases: strictly requires matching normalized city so distinct localities are never merged across cities
export const LOCALITY_ALIASES_BY_CITY = {
  ahmedabad: {
    sbr: 'Sindhu Bhavan Road',
    'sindhu bhavan': 'Sindhu Bhavan Road',
    'sindhu bhavan rd': 'Sindhu Bhavan Road',
    'sg highway': 'SG Highway',
    's g highway': 'SG Highway',
    's.g. highway': 'SG Highway',
    's.g highway': 'SG Highway',
    'sarkhej gandhinagar highway': 'SG Highway',
    'cg road': 'CG Road',
    'c g road': 'CG Road',
    'c.g. road': 'CG Road',
    'south bopal': 'South Bopal',
    sobo: 'South Bopal',
    'prahlad nagar': 'Prahlad Nagar',
    prahladnagar: 'Prahlad Nagar',
    'science city': 'Science City',
    'science city road': 'Science City',
    'vaishnodevi circle': 'Vaishnodevi Circle',
    'vaishno devi circle': 'Vaishnodevi Circle',
  },
};

const cleanText = (val) => {
  if (val === null || val === undefined) return null;
  const cleaned = String(val)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || null;
};

const toCleanTitleCase = (text) => {
  if (!text) return null;
  return text
    .split(' ')
    .map((word) => {
      if (/^(?:s\.?g\.?|c\.?g\.?|sbr|nh|bhk|mg|it)$/i.test(word)) {
        return word.toUpperCase().replace(/\./g, '');
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
};

/**
 * Standardize Indian location components without inventing coordinates or merging distinct localities.
 */
export const normalizePropertyLocation = (
  rawLocation = {},
  { extraCityAliases = {}, extraLocalityAliasesByCity = {} } = {}
) => {
  const warnings = [];
  const invalidFields = [];
  const appliedAliases = [];

  const rawCountry = cleanText(rawLocation.country);
  const rawState = cleanText(rawLocation.state);
  const rawCity = cleanText(rawLocation.city);
  const rawLocality = cleanText(rawLocation.locality);
  const rawSubLocality = cleanText(rawLocation.subLocality);
  const rawProject = cleanText(rawLocation.projectOrSocietyName);
  const rawAddress = cleanText(rawLocation.address);
  const rawPostal = cleanText(rawLocation.postalCode ?? rawLocation.pincode);

  // Country
  let country = null;
  if (rawCountry) {
    const key = rawCountry.toLowerCase();
    country = COUNTRY_ALIASES[key] || toCleanTitleCase(rawCountry);
  }

  // State
  let state = null;
  if (rawState) {
    const key = rawState.toLowerCase();
    if (STATE_ALIASES[key]) {
      state = STATE_ALIASES[key];
      if (state.toLowerCase() !== rawState.toLowerCase()) {
        appliedAliases.push(`state:${rawState}->${state}`);
      }
    } else {
      state = toCleanTitleCase(rawState);
    }
  }

  // City
  let city = null;
  if (rawCity) {
    const key = rawCity.toLowerCase().replace(/\./g, '');
    const mergedCities = { ...CITY_ALIASES, ...extraCityAliases };
    if (mergedCities[key]) {
      city = mergedCities[key];
      if (city.toLowerCase() !== rawCity.toLowerCase()) {
        appliedAliases.push(`city:${rawCity}->${city}`);
      }
    } else {
      city = toCleanTitleCase(rawCity);
    }
  }

  // Locality (aliases strictly scoped to resolved city; distinct unknown localities stay separate)
  let locality = null;
  if (rawLocality) {
    const cityKey = city ? city.toLowerCase() : '';
    const cityAliasMap = {
      ...(LOCALITY_ALIASES_BY_CITY[cityKey] || {}),
      ...(extraLocalityAliasesByCity[cityKey] || {}),
    };
    const normKey = rawLocality.toLowerCase().replace(/[.,]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (cityAliasMap[normKey]) {
      locality = cityAliasMap[normKey];
      if (locality.toLowerCase() !== rawLocality.toLowerCase()) {
        appliedAliases.push(`locality:${rawLocality}->${locality}`);
      }
    } else {
      locality = toCleanTitleCase(rawLocality);
    }
  }

  const subLocality = rawSubLocality ? toCleanTitleCase(rawSubLocality) : null;

  // Validate 6-digit Indian PIN / postal code cleanly
  let postalCode = null;
  if (rawPostal) {
    const digitsOnly = rawPostal.replace(/\s+/g, '');
    if (/^[1-9]\d{5}$/.test(digitsOnly)) {
      postalCode = digitsOnly;
    } else {
      invalidFields.push('location.postalCode');
      warnings.push(`Ignored invalid Indian postal code "${rawPostal}".`);
    }
  }

  // Optional latitude / longitude bounds check (only accept legitimate provided coordinates)
  let latitude = null;
  let longitude = null;
  if (rawLocation.latitude !== null && rawLocation.latitude !== undefined && rawLocation.latitude !== '') {
    const lat = Number(rawLocation.latitude);
    if (Number.isFinite(lat) && lat >= -90 && lat <= 90) {
      latitude = +lat.toFixed(6);
    } else {
      invalidFields.push('location.latitude');
      warnings.push(`Ignored invalid latitude "${rawLocation.latitude}".`);
    }
  }
  if (rawLocation.longitude !== null && rawLocation.longitude !== undefined && rawLocation.longitude !== '') {
    const lng = Number(rawLocation.longitude);
    if (Number.isFinite(lng) && lng >= -180 && lng <= 180) {
      longitude = +lng.toFixed(6);
    } else {
      invalidFields.push('location.longitude');
      warnings.push(`Ignored invalid longitude "${rawLocation.longitude}".`);
    }
  }

  let confidence = 'unknown';
  if (invalidFields.length > 0) {
    confidence = 'low';
  } else if (city && locality) {
    confidence = 'high';
  } else if (city || locality) {
    confidence = 'medium';
  }

  return {
    normalizedLocation: {
      country,
      state,
      city,
      locality,
      subLocality,
      projectOrSocietyName: rawProject,
      address: rawAddress,
      pincode: postalCode,
      postalCode,
      latitude,
      longitude,
    },
    originalLocationValues: {
      country: rawCountry,
      state: rawState,
      city: rawCity,
      locality: rawLocality,
      subLocality: rawSubLocality,
      postalCode: rawPostal,
    },
    appliedAliases,
    confidence,
    warnings,
    invalidFields,
  };
};
