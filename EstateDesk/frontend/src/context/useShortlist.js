import { useContext } from 'react';
import { ShortlistContext } from './shortlistContextValue';

export function useShortlist() {
  const ctx = useContext(ShortlistContext);
  if (!ctx) {
    throw new Error('useShortlist must be used within a ShortlistProvider');
  }
  return ctx;
}
