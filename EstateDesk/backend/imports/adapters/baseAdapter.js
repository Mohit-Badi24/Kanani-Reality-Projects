import { resolveIncomingSourceStatus } from '../services/propertyStatusService.js';

/**
 * Defines the standard contract every EstateDesk synchronization adapter must follow.
 * Keeps propertySyncService completely independent of individual source formats.
 */
export const validateAdapterContract = (adapter) => {
  if (!adapter || typeof adapter !== 'object') {
    throw new Error('Sync adapter must be an object.');
  }

  const requiredStringProps = ['sourceName', 'sourceSlug', 'sourceBaseUrl'];
  for (const prop of requiredStringProps) {
    if (typeof adapter[prop] !== 'string' || !adapter[prop].trim()) {
      throw new Error(`Sync adapter is missing required string property: ${prop}`);
    }
  }

  const requiredMethods = [
    'getScanScope',
    'fetchListingPage',
    'fetchPropertyDetails',
    'normalizeObservation',
    'mapSourceStatus',
  ];
  for (const method of requiredMethods) {
    if (typeof adapter[method] !== 'function') {
      throw new Error(`Sync adapter "${adapter.sourceSlug}" must implement ${method}().`);
    }
  }

  return adapter;
};

export const defaultMapSourceStatus = (rawStatus) => {
  return resolveIncomingSourceStatus(rawStatus);
};
