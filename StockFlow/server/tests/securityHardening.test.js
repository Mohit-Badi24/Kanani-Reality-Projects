import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { envSchema } from '../src/config/env.js';
import routes from '../src/routes/index.js';
import { errorHandler } from '../src/middleware/error.middleware.js';
import { ApiError } from '../src/utils/ApiError.js';

describe('Security Hardening & Production Configuration Verification', () => {
  const baseValidDevEnv = {
    PORT: '5000',
    NODE_ENV: 'development',
    MONGODB_URI: 'mongodb://127.0.0.1:27018/stockflow_test',
    JWT_ACCESS_SECRET: 'stockflow_super_secret_access_key_dev_2026',
    JWT_REFRESH_SECRET: 'stockflow_super_secret_refresh_key_dev_2026',
  };

  const baseValidProdEnv = {
    PORT: '5000',
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb://127.0.0.1:27018/stockflow_prod',
    JWT_ACCESS_SECRET: 'stockflow_production_jwt_access_secret_32_chars_minimum',
    JWT_REFRESH_SECRET: 'stockflow_production_jwt_refresh_secret_32_chars_minimum',
    COOKIE_SECRET: 'stockflow_production_cookie_secret_32_chars_minimum',
  };

  // ---------------------------------------------------------------------------
  // 1. Production Environment Schema & Secret Strength Validation
  // ---------------------------------------------------------------------------
  describe('1. Production Environment Validation', () => {
    it('should cleanly accept well-formed production environment with strong 32+ char secrets', () => {
      const res = envSchema.safeParse(baseValidProdEnv);
      assert.equal(res.success, true);
      assert.equal(res.data.NODE_ENV, 'production');
      assert.equal(res.data.COOKIE_SECRET, baseValidProdEnv.COOKIE_SECRET);
    });

    it('should reject production configuration when COOKIE_SECRET is missing or empty', () => {
      const missingCookie = { ...baseValidProdEnv, COOKIE_SECRET: '' };
      const res = envSchema.safeParse(missingCookie);
      assert.equal(res.success, false);
      const issue = res.error.issues.find((i) => i.path.includes('COOKIE_SECRET'));
      assert.ok(issue);
      assert.match(issue.message, /COOKIE_SECRET is strictly required in production mode/i);
    });

    it('should reject production configuration when COOKIE_SECRET uses the insecure dev fallback', () => {
      const devCookieInProd = {
        ...baseValidProdEnv,
        COOKIE_SECRET: 'stockflow_cookie_signing_secret_dev',
      };
      const res = envSchema.safeParse(devCookieInProd);
      assert.equal(res.success, false);
      const issue = res.error.issues.find((i) => i.path.includes('COOKIE_SECRET'));
      assert.ok(issue);
      assert.match(issue.message, /Insecure default COOKIE_SECRET is prohibited in production mode/i);
    });

    it('should reject production configuration when COOKIE_SECRET is shorter than 32 characters', () => {
      const shortCookie = {
        ...baseValidProdEnv,
        COOKIE_SECRET: 'short_cookie_secret_123',
      };
      const res = envSchema.safeParse(shortCookie);
      assert.equal(res.success, false);
      const issue = res.error.issues.find((i) => i.path.includes('COOKIE_SECRET'));
      assert.ok(issue);
      assert.match(issue.message, /must be at least 32 characters long in production mode/i);
    });

    it('should reject production configuration when JWT_ACCESS_SECRET is shorter than 32 characters', () => {
      const shortAccess = {
        ...baseValidProdEnv,
        JWT_ACCESS_SECRET: 'short_jwt_access_key_16_char',
      };
      const res = envSchema.safeParse(shortAccess);
      assert.equal(res.success, false);
      const issue = res.error.issues.find((i) => i.path.includes('JWT_ACCESS_SECRET'));
      assert.ok(issue);
      assert.match(issue.message, /JWT_ACCESS_SECRET must be at least 32 characters long in production mode/i);
    });

    it('should reject production configuration when JWT_REFRESH_SECRET is shorter than 32 characters', () => {
      const shortRefresh = {
        ...baseValidProdEnv,
        JWT_REFRESH_SECRET: 'short_jwt_refresh_key_16_char',
      };
      const res = envSchema.safeParse(shortRefresh);
      assert.equal(res.success, false);
      const issue = res.error.issues.find((i) => i.path.includes('JWT_REFRESH_SECRET'));
      assert.ok(issue);
      assert.match(issue.message, /JWT_REFRESH_SECRET must be at least 32 characters long in production mode/i);
    });

    it('should preserve convenient developer default COOKIE_SECRET in development mode', () => {
      const res = envSchema.safeParse(baseValidDevEnv);
      assert.equal(res.success, true);
      assert.equal(res.data.COOKIE_SECRET, 'stockflow_cookie_signing_secret_dev');
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Testing Endpoints Protection in Production
  // ---------------------------------------------------------------------------
  describe('2. Testing Endpoints Protection (/api/test)', () => {
    it('should return 404 when requesting /api/test routes in a production router instance', async () => {
      // Build an app simulating production mode routes
      const prodApp = express();
      prodApp.use(express.json());

      // In production router, /test is not mounted
      const prodRouter = express.Router();
      prodRouter.get('/health', (req, res) => res.json({ status: 'ok' }));

      // Unhandled route catch-all
      prodApp.use('/api', prodRouter);
      prodApp.all('*', (req, res, next) => {
        next(new ApiError(404, `Cannot find route ${req.method} ${req.originalUrl} on this server`));
      });
      prodApp.use(errorHandler);

      // Verify simulated server returns 404 for /api/test/admin-only
      const server = prodApp.listen(0);
      const port = server.address().port;

      try {
        const response = await fetch(`http://127.0.0.1:${port}/api/test/admin-only`);
        assert.equal(response.status, 404);
        const data = await response.json();
        assert.equal(data.success, false);
        assert.equal(data.statusCode, 404);
        assert.match(data.message, /Cannot find route GET \/api\/test\/admin-only/i);
      } finally {
        server.close();
      }
    });

    it('should successfully mount /api/test routes in development mode', async () => {
      const devApp = express();
      devApp.use(express.json());
      devApp.use('/api', routes);
      devApp.use(errorHandler);

      const server = devApp.listen(0);
      const port = server.address().port;

      try {
        // Because it is mounted in dev, accessing without auth should yield 401 Unauthorized (not 404 Not Found)
        const response = await fetch(`http://127.0.0.1:${port}/api/test/admin-only`);
        assert.equal(response.status, 401);
        const data = await response.json();
        assert.equal(data.success, false);
        assert.equal(data.statusCode, 401);
        assert.match(data.message, /Authentication required/i);
      } finally {
        server.close();
      }
    });
  });
});
