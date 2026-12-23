import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { Membership } from '../src/models/Membership.js';
import { Category } from '../src/models/Category.js';

describe('HTTP API Integration Tests (Express App Stack)', () => {
  let server;
  let activeTestRole = 'ADMIN';

  const pipePath =
    process.platform === 'win32'
      ? `\\\\.\\pipe\\stockflow-test-${Date.now()}-${Math.floor(Math.random() * 10000)}`
      : path.join(os.tmpdir(), `stockflow-test-${Date.now()}.sock`);

  const dummyUserId = '654321098765432109876543';
  const dummyBusinessId = '654321098765432109876599';
  const dummyCsrfToken = 'csrf-integration-test-secret-token-12345';

  // Stub Membership.findOne for fast, reliable tenant context verification without database buffering
  Membership.findOne = function (query) {
    return {
      populate: async function () {
        return {
          _id: '654321098765432109876588',
          userId: query?.userId,
          businessId: {
            _id: query?.businessId || dummyBusinessId,
            legalName: 'Test Corp Ltd',
            tradeName: 'Test Corp',
            gstin: '29ABCDE1234F1Z5',
            isActive: true,
          },
          role: activeTestRole,
          isActive: true,
        };
      },
    };
  };

  // Stub Category read queries to avoid 10s connection buffering when DB is offline
  Category.find = () => ({
    sort: () => ({
      skip: () => ({
        limit: () => ({
          lean: async () => [],
        }),
      }),
    }),
  });
  Category.countDocuments = async () => 0;

  // Helper to generate auth tokens
  const createToken = (role = 'ADMIN', businessId = dummyBusinessId) => {
    return jwt.sign(
      { sub: dummyUserId, businessId, role },
      env.JWT_ACCESS_SECRET,
      { expiresIn: '1h' }
    );
  };

  // Generic request dispatcher using Node.js native http module
  const makeRequest = (requestPath, options = {}) => {
    return new Promise((resolve, reject) => {
      const headers = { ...(options.headers || {}) };
      let bodyData = null;

      if (options.body) {
        bodyData = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
        if (!headers['content-type'] && !headers['Content-Type']) {
          headers['content-type'] = 'application/json';
        }
        headers['content-length'] = Buffer.byteLength(bodyData);
      }

      const req = http.request(
        {
          socketPath: pipePath,
          path: requestPath,
          method: options.method || 'GET',
          headers,
        },
        (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            const rawBody = Buffer.concat(chunks).toString('utf8');
            let parsed = null;
            try {
              parsed = JSON.parse(rawBody);
            } catch (_) {}
            resolve({
              status: res.statusCode,
              headers: res.headers,
              json: async () => parsed,
              text: async () => rawBody,
            });
          });
        }
      );

      req.on('error', reject);
      if (bodyData) {
        req.write(bodyData);
      }
      req.end();
    });
  };

  before(async () => {
    await new Promise((resolve, reject) => {
      server = http.createServer(app);
      server.listen(pipePath, () => resolve());
      server.on('error', reject);
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  describe('1. Health Check & Baseline HTTP Stack', () => {
    it('GET /api/health should respond with valid JSON and API metadata', async () => {
      const res = await makeRequest('/api/health');
      // Status is 200 (healthy) or 503 (degraded if standalone mongo is offline)
      assert.ok([200, 503].includes(res.status), `Expected 200 or 503, got ${res.status}`);
      const data = await res.json();
      assert.ok(data);
      assert.equal(data.data?.service, 'StockFlow Backend API');
      assert.equal(data.data?.version, '1.0.0');
    });

    it('GET /api/nonexistent-route should return 404 with structured error', async () => {
      const res = await makeRequest('/api/nonexistent-route');
      assert.equal(res.status, 404);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.ok(data.message.includes('Cannot find route'));
    });
  });

  describe('2. Authentication & JWT Middleware Enforcement', () => {
    it('should reject unauthenticated requests to protected endpoints with 401', async () => {
      const res = await makeRequest('/api/products');
      assert.equal(res.status, 401);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.ok(data.message.toLowerCase().includes('token'));
    });

    it('should reject requests with invalid or forged JWT tokens with 401', async () => {
      const res = await makeRequest('/api/products', {
        headers: {
          authorization: 'Bearer invalid.forged.jwt-token',
        },
      });
      assert.equal(res.status, 401);
      const data = await res.json();
      assert.equal(data.success, false);
    });

    it('should reject tokens lacking businessId with 400 Bad Request', async () => {
      const tokenNoBiz = jwt.sign(
        { sub: dummyUserId, role: 'ADMIN' }, // No businessId claim
        env.JWT_ACCESS_SECRET
      );

      const res = await makeRequest('/api/products', {
        headers: {
          authorization: `Bearer ${tokenNoBiz}`,
        },
      });
      assert.equal(res.status, 400);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.ok(
        data.message.toLowerCase().includes('tenant context') ||
          data.message.toLowerCase().includes('business')
      );
    });
  });

  describe('3. CSRF Double-Submit Protection Middleware', () => {
    it('should allow safe GET requests without CSRF token header or cookie', async () => {
      const token = createToken('ADMIN');
      const res = await makeRequest('/api/categories', {
        headers: {
          authorization: `Bearer ${token}`,
        },
      });
      // Should not be 403 (CSRF blocked)
      assert.notEqual(res.status, 403);
    });

    it('should block mutating POST requests when CSRF token is missing with 403', async () => {
      const token = createToken('ADMIN');
      const res = await makeRequest('/api/categories', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
        },
        body: { name: 'Valid Category Name' },
      });
      assert.equal(res.status, 403);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.ok(data.message.includes('CSRF'));
    });

    it('should block mutating POST requests when CSRF header does not match cookie with 403', async () => {
      const token = createToken('ADMIN');
      const res = await makeRequest('/api/categories', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          cookie: 'XSRF-TOKEN=token-alpha',
          'x-xsrf-token': 'token-beta',
        },
        body: { name: 'Valid Category Name' },
      });
      assert.equal(res.status, 403);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.ok(data.message.includes('CSRF'));
    });

    it('should permit mutating POST request when cookie and header match exactly', async () => {
      const token = createToken('ADMIN');
      const res = await makeRequest('/api/categories', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          cookie: `XSRF-TOKEN=${dummyCsrfToken}`,
          'x-xsrf-token': dummyCsrfToken,
        },
        // Empty payload -> passes CSRF and triggers Zod validator (422)
        body: {},
      });
      // Passed CSRF, so not 403
      assert.notEqual(res.status, 403);
      // Validated by Zod -> 422
      assert.equal(res.status, 422);
    });
  });

  describe('4. Role-Based Access Control (RBAC) Permissions', () => {
    beforeEach(() => {
      activeTestRole = 'CASHIER';
    });

    afterEach(() => {
      activeTestRole = 'ADMIN';
    });

    it('CASHIER should be blocked from creating Purchase Orders with 403', async () => {
      const cashierToken = createToken('CASHIER');
      const res = await makeRequest('/api/purchases', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${cashierToken}`,
          cookie: `XSRF-TOKEN=${dummyCsrfToken}`,
          'x-xsrf-token': dummyCsrfToken,
        },
        body: {},
      });
      assert.equal(res.status, 403);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.ok(data.message.toLowerCase().includes('permission'));
    });

    it('CASHIER should be blocked from recording Supplier Payments with 403', async () => {
      const cashierToken = createToken('CASHIER');
      const res = await makeRequest('/api/supplier-payments', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${cashierToken}`,
          cookie: `XSRF-TOKEN=${dummyCsrfToken}`,
          'x-xsrf-token': dummyCsrfToken,
        },
        body: {},
      });
      assert.equal(res.status, 403);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.ok(data.message.toLowerCase().includes('permission'));
    });

    it('CASHIER should be blocked from adjusting Inventory stock with 403', async () => {
      const cashierToken = createToken('CASHIER');
      const res = await makeRequest('/api/inventory/adjust', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${cashierToken}`,
          cookie: `XSRF-TOKEN=${dummyCsrfToken}`,
          'x-xsrf-token': dummyCsrfToken,
        },
        body: {},
      });
      assert.equal(res.status, 403);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.ok(data.message.toLowerCase().includes('permission'));
    });
  });

  describe('5. Zod Schema Validation & Rejections (422 Unprocessable Entity)', () => {
    const adminToken = createToken('ADMIN');
    const authHeaders = {
      authorization: `Bearer ${adminToken}`,
      cookie: `XSRF-TOKEN=${dummyCsrfToken}`,
      'x-xsrf-token': dummyCsrfToken,
    };

    it('Category Creation: rejects empty name with 422', async () => {
      const res = await makeRequest('/api/categories', {
        method: 'POST',
        headers: authHeaders,
        body: { name: '' },
      });
      assert.equal(res.status, 422);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.ok(data.errors || data.message);
    });

    it('Product Creation: rejects missing SKU and negative price with 422', async () => {
      const res = await makeRequest('/api/products', {
        method: 'POST',
        headers: authHeaders,
        body: {
          name: 'Invalid Product',
          // missing sku
          purchasePricePaise: -500,
          sellingPricePaise: -1000,
        },
      });
      assert.equal(res.status, 422);
      const data = await res.json();
      assert.equal(data.success, false);
      assert.ok(data.errors || data.message);
    });

    it('Supplier Creation: rejects missing companyName and invalid GSTIN with 422', async () => {
      const res = await makeRequest('/api/suppliers', {
        method: 'POST',
        headers: authHeaders,
        body: {
          companyName: '',
          gstin: 'NOT-A-VALID-GSTIN',
        },
      });
      assert.equal(res.status, 422);
      const data = await res.json();
      assert.equal(data.success, false);
    });

    it('Purchase Order Creation: rejects empty line items with 422', async () => {
      const res = await makeRequest('/api/purchases', {
        method: 'POST',
        headers: authHeaders,
        body: {
          supplierId: '654321098765432109876501',
          items: [], // At least 1 item required
        },
      });
      assert.equal(res.status, 422);
      const data = await res.json();
      assert.equal(data.success, false);
    });

    it('Goods Receipt: rejects missing purchaseOrderId with 422', async () => {
      const res = await makeRequest('/api/goods-receipts', {
        method: 'POST',
        headers: authHeaders,
        body: {
          itemsReceived: [{ productId: '654321098765432109876502', receivedQuantity: 10 }],
        },
      });
      assert.equal(res.status, 422);
      const data = await res.json();
      assert.equal(data.success, false);
    });

    it('Supplier Payment: rejects non-positive payment amount with 422', async () => {
      const res = await makeRequest('/api/supplier-payments', {
        method: 'POST',
        headers: authHeaders,
        body: {
          supplierId: '654321098765432109876501',
          amountPaise: 0, // Must be positive integer
          paymentMode: 'BANK_TRANSFER',
        },
      });
      assert.equal(res.status, 422);
      const data = await res.json();
      assert.equal(data.success, false);
    });

    it('Inventory Adjustment: rejects invalid adjustmentType and missing reason with 422', async () => {
      const res = await makeRequest('/api/inventory/adjust', {
        method: 'POST',
        headers: authHeaders,
        body: {
          productId: '654321098765432109876502',
          adjustmentType: 'INVALID_TYPE',
          quantity: 10,
          reason: '', // Missing reason
        },
      });
      assert.equal(res.status, 422);
      const data = await res.json();
      assert.equal(data.success, false);
    });

    it('Query Parameters: rejects invalid query values with 422', async () => {
      const res = await makeRequest('/api/purchases?status=NON_EXISTENT_STATUS', {
        headers: {
          authorization: `Bearer ${adminToken}`,
        },
      });
      assert.equal(res.status, 422);
      const data = await res.json();
      assert.equal(data.success, false);
    });
  });
});
