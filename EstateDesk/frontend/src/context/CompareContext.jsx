import { useCallback, useMemo, useState } from 'react';
import { CompareContext } from './compareContextValue';

const COMPARE_STORAGE_KEY = 'estatedesk_compare';
export const MAX_COMPARE_PROPERTIES = 4;

const pickCompareSnapshot = (property) => ({
  _id: property._id,
  title: property.title,
  location: property.location,
  price: property.price,
  propertyType: property.propertyType,
  listingType: property.listingType,
  bedrooms: property.bedrooms,
  bathrooms: property.bathrooms,
  areaSqFt: property.areaSqFt,
  amenities: Array.isArray(property.amenities) ? property.amenities : [],
  availabilityStatus: property.availabilityStatus,
  imageUrl: property.imageUrl,
  averageRating: property.averageRating || 0,
  reviewCount: property.reviewCount || 0,
});

const readInitialCompare = () => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMPARE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item._id === 'string')
      .slice(0, MAX_COMPARE_PROPERTIES);
  } catch {
    return [];
  }
};

const writeCompare = (items) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage limits
  }
};

export function CompareProvider({ children }) {
  const [comparedProperties, setComparedProperties] = useState(readInitialCompare);

  const toggleCompare = useCallback((property) => {
    if (!property?._id) return { status: 'invalid' };

    const exists = comparedProperties.some((item) => item._id === property._id);
    if (exists) {
      const next = comparedProperties.filter((item) => item._id !== property._id);
      setComparedProperties(next);
      writeCompare(next);
      return { status: 'removed' };
    }

    if (comparedProperties.length >= MAX_COMPARE_PROPERTIES) {
      return { status: 'limit_reached', max: MAX_COMPARE_PROPERTIES };
    }

    const next = [...comparedProperties, pickCompareSnapshot(property)];
    setComparedProperties(next);
    writeCompare(next);
    return { status: 'added' };
  }, [comparedProperties]);

  const removeFromCompare = useCallback((propertyId) => {
    setComparedProperties((prev) => {
      const next = prev.filter((item) => item._id !== propertyId);
      writeCompare(next);
      return next;
    });
  }, []);

  const clearCompare = useCallback(() => {
    setComparedProperties([]);
    writeCompare([]);
  }, []);

  const isCompared = useCallback(
    (propertyId) => comparedProperties.some((item) => item._id === propertyId),
    [comparedProperties]
  );

  const value = useMemo(
    () => ({
      comparedProperties,
      compareCount: comparedProperties.length,
      maxCompare: MAX_COMPARE_PROPERTIES,
      isCompared,
      toggleCompare,
      removeFromCompare,
      clearCompare,
    }),
    [comparedProperties, isCompared, toggleCompare, removeFromCompare, clearCompare]
  );

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}
