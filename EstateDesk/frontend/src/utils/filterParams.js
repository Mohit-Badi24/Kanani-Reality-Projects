export const DEFAULT_PROPERTY_FILTERS = {
  search: '',
  location: '',
  propertyType: 'All',
  listingType: 'All',
  availabilityStatus: 'All',
  minPrice: '',
  maxPrice: '',
  minBedrooms: '',
  minBathrooms: '',
  minArea: '',
  maxArea: '',
  sort: 'newest',
  page: 1,
};

export const parsePropertiesSearchParams = (searchParams) => {
  const rawPage = Number(searchParams.get('page'));
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  return {
    search: searchParams.get('search') || '',
    location: searchParams.get('location') || '',
    propertyType: searchParams.get('propertyType') || 'All',
    listingType: searchParams.get('listingType') || 'All',
    availabilityStatus: searchParams.get('availabilityStatus') || 'All',
    minPrice: searchParams.get('minPrice') || '',
    maxPrice: searchParams.get('maxPrice') || '',
    minBedrooms: searchParams.get('minBedrooms') || '',
    minBathrooms: searchParams.get('minBathrooms') || '',
    minArea: searchParams.get('minArea') || '',
    maxArea: searchParams.get('maxArea') || '',
    sort: searchParams.get('sort') || 'newest',
    page,
  };
};

export const buildPropertiesSearchParams = (filters) => {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.location) params.set('location', filters.location);
  if (filters.propertyType && filters.propertyType !== 'All') {
    params.set('propertyType', filters.propertyType);
  }
  if (filters.listingType && filters.listingType !== 'All') {
    params.set('listingType', filters.listingType);
  }
  if (filters.availabilityStatus && filters.availabilityStatus !== 'All') {
    params.set('availabilityStatus', filters.availabilityStatus);
  }
  if (filters.minPrice !== '' && filters.minPrice !== undefined) {
    params.set('minPrice', String(filters.minPrice));
  }
  if (filters.maxPrice !== '' && filters.maxPrice !== undefined) {
    params.set('maxPrice', String(filters.maxPrice));
  }
  if (filters.minBedrooms) {
    params.set('minBedrooms', String(filters.minBedrooms));
  }
  if (filters.minBathrooms) {
    params.set('minBathrooms', String(filters.minBathrooms));
  }
  if (filters.minArea !== '' && filters.minArea !== undefined) {
    params.set('minArea', String(filters.minArea));
  }
  if (filters.maxArea !== '' && filters.maxArea !== undefined) {
    params.set('maxArea', String(filters.maxArea));
  }
  if (filters.sort && filters.sort !== 'newest') {
    params.set('sort', filters.sort);
  }
  if (filters.page > 1) {
    params.set('page', String(filters.page));
  }
  return params;
};
