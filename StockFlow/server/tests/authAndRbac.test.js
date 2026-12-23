import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { generateTokens } from '../src/utils/token.js';
import { env } from '../src/config/env.js';
import { ROLES } from '../src/constants/roles.js';
import { PERMISSIONS, roleHasPermission } from '../src/config/permissions.js';
import { authorizeRoles, authorizePermissions } from '../src/middleware/role.middleware.js';
import { verifyCsrf } from '../src/middleware/csrf.middleware.js';
import { registerSchema, loginSchema } from '../src/validators/auth.validator.js';

describe('1. Password Hashing Security (bcrypt)', () => {
  it('should securely hash passwords and verify matching passwords', async () => {
    const rawPassword = 'SecretPassword123';
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(rawPassword, salt);

    assert.notEqual(hash, rawPassword);
    assert.equal(typeof hash, 'string');
    assert.match(hash, /^\$2[aby]\$\d+\$/);

    const isMatch = await bcrypt.compare(rawPassword, hash);
    assert.equal(isMatch, true);

    const isMismatch = await bcrypt.compare('WrongPassword999', hash);
    assert.equal(isMismatch, false);
  });
});

describe('2. Dual-Token Architecture & CSRF Generation', () => {
  it('should generate valid access, refresh, and CSRF tokens with tenant claims', () => {
    const mockUser = {
      _id: '65f2a1b9c8d7e6f5a4b3c2d1',
      email: 'owner@stockflow.in',
    };
    const mockMembership = {
      businessId: '65f2b2c8a7d6e5f4b3c2d100',
      role: ROLES.OWNER,
    };

    const tokens = generateTokens(mockUser, mockMembership);

    assert.ok(tokens.accessToken, 'Access token must be generated');
    assert.ok(tokens.refreshToken, 'Refresh token must be generated');
    assert.ok(tokens.csrfToken, 'CSRF token must be generated');
    assert.equal(tokens.csrfToken.length, 64, 'CSRF token should be 32 bytes hex');

    // Verify Access Token Payload
    const accessDecoded = jwt.verify(tokens.accessToken, env.JWT_ACCESS_SECRET);
    assert.equal(accessDecoded.sub, mockUser._id);
    assert.equal(accessDecoded.businessId, mockMembership.businessId);
    assert.equal(accessDecoded.role, ROLES.OWNER);

    // Verify Refresh Token Payload
    const refreshDecoded = jwt.verify(tokens.refreshToken, env.JWT_REFRESH_SECRET);
    assert.equal(refreshDecoded.sub, mockUser._id);
  });
});

describe('3. Zod Input Validation', () => {
  it('should reject invalid registration payloads (short password, invalid email)', () => {
    const invalidPayload = {
      body: {
        name: 'A',
        email: 'not-an-email',
        password: 'short', // under 8 chars, no digit
        business: {
          legalName: 'X',
          stateCode: '27',
          address: { line1: 'Main', city: 'Mumbai', state: 'MH', pincode: '400001' },
          phone: '1234567890',
        },
      },
    };

    const result = registerSchema.safeParse(invalidPayload);
    assert.equal(result.success, false);
    const errors = result.error.issues.map((i) => i.path.join('.'));
    assert.ok(errors.includes('body.name'));
    assert.ok(errors.includes('body.email'));
    assert.ok(errors.includes('body.password'));
  });

  it('should accept well-formed registration payloads', () => {
    const validPayload = {
      body: {
        name: 'Rajesh Gupta',
        email: 'rajesh@retailhub.in',
        password: 'SecurePassword2026',
        phone: '+91 9876543210',
        business: {
          legalName: 'RetailHub Supermarket Private Limited',
          registrationType: 'REGULAR_GST',
          gstin: '27AAAAA0000A1Z5',
          stateCode: '27',
          address: {
            line1: 'Shop 4, Market Yard',
            city: 'Pune',
            state: 'Maharashtra',
            pincode: '411001',
          },
          phone: '02026112233',
        },
      },
    };

    const result = registerSchema.safeParse(validPayload);
    assert.equal(result.success, true);
  });
});

describe('4. Centralized Permissions Matrix', () => {
  it('should grant full permissions to OWNER and ADMIN', () => {
    assert.equal(roleHasPermission(ROLES.OWNER, PERMISSIONS.PRODUCTS_DELETE), true);
    assert.equal(roleHasPermission(ROLES.OWNER, PERMISSIONS.FINANCIALS_VIEW), true);
    assert.equal(roleHasPermission(ROLES.ADMIN, PERMISSIONS.PRODUCTS_DELETE), true);
  });

  it('should strictly limit CASHIER permissions to sales, products read, and customers', () => {
    assert.equal(roleHasPermission(ROLES.CASHIER, PERMISSIONS.BILLING_CREATE), true);
    assert.equal(roleHasPermission(ROLES.CASHIER, PERMISSIONS.PRODUCTS_READ), true);
    assert.equal(roleHasPermission(ROLES.CASHIER, PERMISSIONS.CUSTOMERS_WRITE), true);

    // Cashier must NOT have destructive or financial analytics permissions
    assert.equal(roleHasPermission(ROLES.CASHIER, PERMISSIONS.PRODUCTS_DELETE), false);
    assert.equal(roleHasPermission(ROLES.CASHIER, PERMISSIONS.FINANCIALS_VIEW), false);
    assert.equal(roleHasPermission(ROLES.CASHIER, PERMISSIONS.BUSINESS_MANAGE), false);
  });
});

describe('5. RBAC Middleware Guards', () => {
  it('should allow ADMIN into admin-only routes and reject CASHIER with 403', (t, done) => {
    const adminReq = { user: { role: ROLES.ADMIN } };
    const cashierReq = { user: { role: ROLES.CASHIER } };
    const res = {};

    const guard = authorizeRoles(ROLES.OWNER, ROLES.ADMIN);

    // Test Admin Access -> should call next() without error
    guard(adminReq, res, (err) => {
      assert.equal(err, undefined);

      // Test Cashier Access -> should call next(err) with 403
      guard(cashierReq, res, (forbiddenErr) => {
        assert.ok(forbiddenErr);
        assert.equal(forbiddenErr.statusCode, 403);
        assert.match(forbiddenErr.message, /lacks permission/);
        done();
      });
    });
  });

  it('should evaluate granular permissions correctly via middleware', (t, done) => {
    const managerReq = { user: { role: ROLES.MANAGER } };
    const cashierReq = { user: { role: ROLES.CASHIER } };
    const res = {};

    const inventoryGuard = authorizePermissions(PERMISSIONS.INVENTORY_ADJUST);

    // Manager can adjust inventory
    inventoryGuard(managerReq, res, (err) => {
      assert.equal(err, undefined);

      // Cashier cannot adjust inventory
      inventoryGuard(cashierReq, res, (forbiddenErr) => {
        assert.ok(forbiddenErr);
        assert.equal(forbiddenErr.statusCode, 403);
        done();
      });
    });
  });
});

describe('6. CSRF Double-Submit Protection', () => {
  it('should allow GET requests without CSRF verification', (t, done) => {
    const getReq = { method: 'GET', cookies: {}, headers: {} };
    verifyCsrf(getReq, {}, (err) => {
      assert.equal(err, undefined);
      done();
    });
  });

  it('should reject mutating POST request when tokens do not match with HTTP 403', (t, done) => {
    const postReq = {
      method: 'POST',
      cookies: { 'XSRF-TOKEN': 'server-token-123' },
      headers: { 'x-xsrf-token': 'attacker-forged-token-456' },
    };

    verifyCsrf(postReq, {}, (err) => {
      assert.ok(err);
      assert.equal(err.statusCode, 403);
      assert.match(err.message, /CSRF verification failed/);
      done();
    });
  });

  it('should permit mutating POST request when cookie and header tokens match', (t, done) => {
    const validPostReq = {
      method: 'POST',
      cookies: { 'XSRF-TOKEN': 'valid-sync-token-789' },
      headers: { 'x-xsrf-token': 'valid-sync-token-789' },
    };

    verifyCsrf(validPostReq, {}, (err) => {
      assert.equal(err, undefined);
      done();
    });
  });
});
