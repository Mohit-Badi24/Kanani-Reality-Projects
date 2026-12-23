import { useContext } from 'react';
import { CompareContext } from './compareContextValue';

export const useCompare = () => {
  const ctx = useContext(CompareContext);
  if (!ctx) {
    throw new Error('useCompare must be used inside a CompareProvider');
  }
  return ctx;
};
