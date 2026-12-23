import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import axios from 'axios';
import api, { isCanceledError } from '../src/services/api.js';
import { propertyService } from '../src/services/propertyService.js';
import { userService } from '../src/services/userService.js';
import {
  DEFAULT_PROPERTY_FILTERS,
  buildPropertiesSearchParams,
  parsePropertiesSearchParams,
} from '../src/utils/filterParams.js';
import {
  FALLBACK_PROPERTY_IMAGE,
  handlePropertyImageError,
} from '../src/utils/formatters.js';

describe('Phase 4B: Frontend Performance & API Optimization Tests', () => {
  describe('1. URL Search Params Synchronization & Pagination Helpers', () => {
    it('parses URLSearchParams with safe defaults and clamps invalid page numbers', () => {
      const parsed = parsePropertiesSearchParams(
        new URLSearchParams('search=Austin&listingType=Buy&minPrice=500000&sort=relevance&page=3')
      );
      assert.deepEqual(parsed, {
        search: 'Austin',
        location: '',
        propertyType: 'All',
        listingType: 'Buy',
        availabilityStatus: 'All',
        minPrice: '500000',
        maxPrice: '',
        minBedrooms: '',
        minBathrooms: '',
        minArea: '',
        maxArea: '',
        sort: 'relevance',
        page: 3,
      });

      const invalidPage = parsePropertiesSearchParams(new URLSearchParams('page=-4'));
      assert.equal(invalidPage.page, 1);
    });

    it('builds clean URLSearchParams omitting defaults and syncs round-trips', () => {
      const defaultParams = buildPropertiesSearchParams(DEFAULT_PROPERTY_FILTERS);
      assert.equal(defaultParams.toString(), '');

      const custom = buildPropertiesSearchParams({
        ...DEFAULT_PROPERTY_FILTERS,
        search: 'Villa',
        propertyType: 'Villa',
        minPrice: '1000000',
        sort: 'price_asc',
        page: 2,
      });
      assert.equal(
        custom.toString(),
        'search=Villa&propertyType=Villa&minPrice=1000000&sort=price_asc&page=2'
      );
    });
  });

  describe('2. Service Parameter Cleaning, AbortSignal Forwarding & Cancellation', () => {
    it('strips empty params and forwards AbortSignal on propertyService and userService', async () => {
      const origAdapter = api.defaults.adapter;
      const recordedConfigs = [];

      api.defaults.adapter = async (config) => {
        recordedConfigs.push(config);
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          data: { success: true, properties: [], users: [], stats: {} },
          config,
        };
      };

      const controller = new AbortController();
      try {
        await propertyService.getProperties(
          { search: 'Austin', propertyType: '', minPrice: undefined, page: 1 },
          { signal: controller.signal }
        );
        await userService.getAllUsers(
          { page: 2, limit: 10, role: '' },
          { signal: controller.signal }
        );

        assert.equal(recordedConfigs.length, 2);
        assert.deepEqual(recordedConfigs[0].params, { search: 'Austin', page: 1 });
        assert.equal(recordedConfigs[0].signal, controller.signal);
        assert.deepEqual(recordedConfigs[1].params, { page: 2, limit: 10 });
        assert.equal(recordedConfigs[1].signal, controller.signal);
      } finally {
        api.defaults.adapter = origAdapter;
      }
    });

    it('detects aborted requests via isCanceledError and prevents stale updates', async () => {
      const origAdapter = api.defaults.adapter;
      const controller = new AbortController();

      api.defaults.adapter = (config) =>
        new Promise((_resolve, reject) => {
          config.signal.addEventListener('abort', () => {
            reject(new axios.CanceledError('Request aborted'));
          });
        });

      try {
        const reqPromise = propertyService.getProperties(
          { search: 'Aust' },
          { signal: controller.signal }
        );
        controller.abort();

        let caughtError = null;
        try {
          await reqPromise;
        } catch (err) {
          caughtError = err;
        }

        assert.ok(caughtError, 'Aborted request must reject');
        assert.equal(isCanceledError(caughtError), true);
        assert.equal(isCanceledError(new Error('Network error')), false);
      } finally {
        api.defaults.adapter = origAdapter;
      }
    });
  });

  describe('3. Image Error Fallback Guard', () => {
    it('clears onerror handler and sets fallback image URL to prevent error loops', () => {
      const fakeImg = {
        src: 'https://broken.example/missing.jpg',
        onerror: () => {},
      };
      handlePropertyImageError({ currentTarget: fakeImg });
      assert.equal(fakeImg.onerror, null);
      assert.equal(fakeImg.src, FALLBACK_PROPERTY_IMAGE);
    });
  });
});
