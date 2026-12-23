import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import api from '../src/services/api.js';
import { importService } from '../src/services/importService.js';

describe('Module 4 — Frontend importService Suite', () => {
  it('cleans empty and "All" filter parameters when calling /imports/* endpoints', async () => {
    const calls = [];
    const originalGet = api.get.bind(api);
    const originalPatch = api.patch.bind(api);
    const originalPost = api.post.bind(api);

    api.get = async (url, config = {}) => {
      calls.push({ method: 'get', url, config });
      return { data: { success: true } };
    };
    api.patch = async (url, payload) => {
      calls.push({ method: 'patch', url, payload });
      return { data: { success: true } };
    };
    api.post = async (url, payload) => {
      calls.push({ method: 'post', url, payload });
      return { data: { success: true } };
    };

    try {
      const controller = new AbortController();

      await importService.getImportedProperties(
        {
          page: 2,
          limit: 12,
          sourceSlug: 'All',
          propertyType: 'Villa',
          listingType: 'All',
          search: '',
          sortBy: 'price_desc',
        },
        { signal: controller.signal }
      );

      const propCall = calls[0];
      assert.equal(propCall.url, '/imports/properties');
      assert.equal(propCall.config.signal, controller.signal);
      assert.deepEqual(propCall.config.params, {
        page: 2,
        limit: 12,
        propertyType: 'Villa',
        sortBy: 'price_desc',
      });

      await importService.getSyncRuns({ page: 1, statusGroup: 'attention', sourceSlug: 'All' });
      assert.equal(calls[1].url, '/imports/sync/runs');
      assert.deepEqual(calls[1].config.params, { page: 1, statusGroup: 'attention' });

      await importService.confirmImportedPropertyStatus('abc123', {
        sourceStatus: 'available',
        note: 'Verified active',
        confirm: true,
      });
      assert.equal(calls[2].method, 'patch');
      assert.equal(calls[2].url, '/imports/properties/abc123/status');
      assert.equal(calls[2].payload.confirm, true);

      await importService.triggerVitalSpaceDryRun();
      assert.equal(calls[3].method, 'post');
      assert.equal(calls[3].url, '/imports/vital-space/dry-run');
    } finally {
      api.get = originalGet;
      api.patch = originalPatch;
      api.post = originalPost;
    }
  });
});
