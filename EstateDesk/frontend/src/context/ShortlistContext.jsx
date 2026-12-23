import { useCallback, useEffect, useMemo, useState } from 'react';
import { isCanceledError } from '../services/api';
import { favoriteService } from '../services/favoriteService';
import { ShortlistContext } from './shortlistContextValue';
import { useAuth } from './useAuth';

const STORAGE_KEY = 'estatedesk_shortlist';

const readInitialIds = () => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
};

const writeLocalIds = (nextIds) => {
  if (typeof window === 'undefined') return;
  try {
    if (nextIds.length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextIds));
    }
  } catch {
    // Ignore storage quota errors
  }
};

export function ShortlistProvider({ children }) {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const [savedIds, setSavedIds] = useState(readInitialIds);
  const [savedProperties, setSavedProperties] = useState([]);
  const [loading, setLoading] = useState(false);

  const userId = user?._id || null;

  const refreshShortlist = useCallback(async ({ signal } = {}) => {
    if (!isAuthenticated || !userId) {
      return;
    }

    setLoading(true);
    try {
      const localGuestIds = readInitialIds();
      const data =
        localGuestIds.length > 0
          ? await favoriteService.syncFavorites(localGuestIds)
          : await favoriteService.getFavorites({ signal });

      setSavedIds(Array.isArray(data?.propertyIds) ? data.propertyIds : []);
      setSavedProperties(Array.isArray(data?.properties) ? data.properties : []);

      // Reconciled guest picks into account; clear local copy so logout stays clean
      if (localGuestIds.length > 0) {
        writeLocalIds([]);
      }
    } catch (error) {
      if (!isCanceledError(error)) {
        // Keep current state cleanly if transient error occurs
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, userId]);

  useEffect(() => {
    if (authLoading) return undefined;

    if (!isAuthenticated || !userId) {
      Promise.resolve().then(() => {
        setSavedProperties([]);
        setSavedIds(readInitialIds());
      });
      return undefined;
    }

    const controller = new AbortController();
    let active = true;
    const localGuestIds = readInitialIds();

    const syncCall =
      localGuestIds.length > 0
        ? favoriteService.syncFavorites(localGuestIds)
        : favoriteService.getFavorites({ signal: controller.signal });

    syncCall
      .then((data) => {
        if (!active) return;
        setSavedIds(Array.isArray(data?.propertyIds) ? data.propertyIds : []);
        setSavedProperties(Array.isArray(data?.properties) ? data.properties : []);
        if (localGuestIds.length > 0) {
          writeLocalIds([]);
        }
      })
      .catch((error) => {
        if (!isCanceledError(error)) {
          // Ignore transient error
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [authLoading, isAuthenticated, userId]);

  const toggleSaved = useCallback(
    async (propertyOrId) => {
      const propertyId =
        typeof propertyOrId === 'string' ? propertyOrId : propertyOrId?._id;
      if (!propertyId) return false;

      const currentlySaved = savedIds.includes(propertyId);
      const nextAdded = !currentlySaved;

      if (!isAuthenticated) {
        const nextIds = currentlySaved
          ? savedIds.filter((id) => id !== propertyId)
          : [propertyId, ...savedIds];
        setSavedIds(nextIds);
        writeLocalIds(nextIds);
        return nextAdded;
      }

      // Optimistic account update synced against MongoDB /api/favorites
      const previousIds = savedIds;
      const previousProperties = savedProperties;
      setSavedIds(
        currentlySaved
          ? savedIds.filter((id) => id !== propertyId)
          : [propertyId, ...savedIds]
      );

      try {
        const data = currentlySaved
          ? await favoriteService.removeFavorite(propertyId)
          : await favoriteService.addFavorite(propertyId);
        setSavedIds(Array.isArray(data?.propertyIds) ? data.propertyIds : []);
        setSavedProperties(Array.isArray(data?.properties) ? data.properties : []);
        return nextAdded;
      } catch (err) {
        setSavedIds(previousIds);
        setSavedProperties(previousProperties);
        throw err;
      }
    },
    [isAuthenticated, savedIds, savedProperties]
  );

  const clearSaved = useCallback(async () => {
    if (!isAuthenticated) {
      setSavedIds([]);
      setSavedProperties([]);
      writeLocalIds([]);
      return;
    }

    const idsToRemove = [...savedIds];
    setSavedIds([]);
    setSavedProperties([]);
    await Promise.allSettled(
      idsToRemove.map((id) => favoriteService.removeFavorite(id))
    );
  }, [isAuthenticated, savedIds]);

  const isSaved = useCallback((propertyId) => savedIds.includes(propertyId), [savedIds]);

  const value = useMemo(
    () => ({
      savedIds,
      savedProperties,
      savedCount: savedIds.length,
      loading,
      isAuthenticatedShortlist: isAuthenticated,
      isSaved,
      toggleSaved,
      clearSaved,
      refreshShortlist,
    }),
    [
      savedIds,
      savedProperties,
      loading,
      isAuthenticated,
      isSaved,
      toggleSaved,
      clearSaved,
      refreshShortlist,
    ]
  );

  return <ShortlistContext.Provider value={value}>{children}</ShortlistContext.Provider>;
}
