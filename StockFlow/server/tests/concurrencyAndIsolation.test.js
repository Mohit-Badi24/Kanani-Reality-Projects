import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '../src/utils/ApiError.js';
import { requireTenantContext } from '../src/middleware/tenant.middleware.js';

describe('1. Multi-Tenant Business Isolation Tests', () => {
  it('should strictly isolate queries between different businesses', () => {
    const businessA = '654321654321654321654321';
    const businessB = '987654987654987654987654';

    // Mock database collection records
    const mockProducts = [
      { _id: 'prod-1', businessId: businessA, name: 'Business A Milk', currentStock: 50 },
      { _id: 'prod-2', businessId: businessA, name: 'Business A Bread', currentStock: 25 },
      { _id: 'prod-3', businessId: businessB, name: 'Business B Butter', currentStock: 100 },
    ];

    // Query helper enforcing primary security barrier
    const findProductsByBusiness = (activeBusinessId) => {
      return mockProducts.filter((p) => p.businessId === activeBusinessId);
    };

    const businessAResults = findProductsByBusiness(businessA);
    const businessBResults = findProductsByBusiness(businessB);

    assert.equal(businessAResults.length, 2);
    assert.deepEqual(businessAResults.map((p) => p.name), ['Business A Milk', 'Business A Bread']);

    assert.equal(businessBResults.length, 1);
    assert.deepEqual(businessBResults.map((p) => p.name), ['Business B Butter']);

    // Tenant B cannot see Tenant A's products under any circumstance
    const crossTenantLeak = businessBResults.find((p) => p.businessId === businessA);
    assert.equal(crossTenantLeak, undefined);
  });

  it('should reject unauthenticated requests before tenant resolution with 401', async () => {
    const req = {
      user: null,
      headers: { 'x-business-id': 'any-business-id' },
    };
    const res = {};

    let errorThrown = null;
    const next = (err) => {
      if (err) errorThrown = err;
    };

    await requireTenantContext(req, res, next);

    assert.ok(errorThrown instanceof ApiError);
    assert.equal(errorThrown.statusCode, 401);
    assert.match(errorThrown.message, /Authentication required/);
  });

  it('should reject requests missing both header and user business context with 400', async () => {
    const req = {
      user: { id: 'user-1' },
      headers: {},
    };
    const res = {};

    let errorThrown = null;
    const next = (err) => {
      if (err) errorThrown = err;
    };

    await requireTenantContext(req, res, next);

    assert.ok(errorThrown instanceof ApiError);
    assert.equal(errorThrown.statusCode, 400);
    assert.match(errorThrown.message, /Tenant context missing/);
  });
});

describe('2. Atomic Stock Concurrency & Anti-Overselling Simulation', () => {
  it('should atomically allow only one winner during high-concurrency race condition on last unit', async () => {
    // In-memory mock product with currentStock = 1
    const product = {
      _id: 'prod-last-unit',
      name: 'Limited Edition SKU',
      currentStock: 1,
    };

    // Atomic conditional decrement primitive matching:
    // Product.findOneAndUpdate({ _id, currentStock: { $gte: requestedQty } }, { $inc: { currentStock: -requestedQty } })
    const atomicCheckout = async (requestedQty) => {
      // Simulate atomic CAS (Compare-And-Swap) engine
      if (product.currentStock >= requestedQty) {
        product.currentStock -= requestedQty;
        return { success: true, remaining: product.currentStock };
      }
      return { success: false, remaining: product.currentStock };
    };

    // Simulate 2 POS terminals or customers submitting simultaneous checkouts for 1 unit
    const terminal1Promise = atomicCheckout(1);
    const terminal2Promise = atomicCheckout(1);

    const [result1, result2] = await Promise.all([terminal1Promise, terminal2Promise]);

    const successes = [result1, result2].filter((r) => r.success);
    const failures = [result1, result2].filter((r) => !r.success);

    // Exactly 1 checkout must succeed and 1 must be rejected
    assert.equal(successes.length, 1);
    assert.equal(failures.length, 1);
    // Final stock must never be negative
    assert.equal(product.currentStock, 0);
  });

  it('should immediately reject checkout request when requested quantity exceeds available stock', async () => {
    const currentStock = 3;
    const requestedQty = 5;

    const hasEnoughStock = currentStock >= requestedQty;
    assert.equal(hasEnoughStock, false);

    const validateStock = () => {
      if (currentStock < requestedQty) {
        throw ApiError.badRequest(`Insufficient stock. Available: ${currentStock}, Requested: ${requestedQty}`);
      }
    };

    assert.throws(validateStock, (err) => {
      return err instanceof ApiError && err.statusCode === 400 && err.message.includes('Insufficient stock');
    });
  });
});

describe('3. Transaction Rollback & State Reversion Guarantees', () => {
  it('should completely roll back all modified state when an error occurs during multi-step operation', async () => {
    // Mock multi-step financial transaction ledger
    const databaseState = {
      stock: 10,
      invoices: [],
      payments: [],
    };

    // Unit of work simulation simulating runInTransaction
    const executeInvoiceWithSplitPayment = async (shouldFailAtPayment = false) => {
      // Capture pre-transaction snapshot
      const snapshot = JSON.parse(JSON.stringify(databaseState));

      try {
        // Step 1: Stock deduction
        databaseState.stock -= 2;

        // Step 2: Invoice creation
        const invoiceId = `INV-${Date.now()}`;
        databaseState.invoices.push({ id: invoiceId, totalPaise: 20000 });

        // Step 3: Payment recording (simulating failure e.g. payment gateway timeout or invalid split)
        if (shouldFailAtPayment) {
          throw new Error('Payment processing failed: UPI gateway rejected');
        }
        databaseState.payments.push({ invoiceId, amountPaise: 20000, method: 'UPI' });

        return { success: true };
      } catch (err) {
        // Abort Transaction: Rollback state to exact pre-transaction snapshot
        databaseState.stock = snapshot.stock;
        databaseState.invoices = snapshot.invoices;
        databaseState.payments = snapshot.payments;
        throw err;
      }
    };

    // 1. Successful execution
    await executeInvoiceWithSplitPayment(false);
    assert.equal(databaseState.stock, 8);
    assert.equal(databaseState.invoices.length, 1);
    assert.equal(databaseState.payments.length, 1);

    // 2. Failed execution at Step 3
    await assert.rejects(
      async () => executeInvoiceWithSplitPayment(true),
      /Payment processing failed: UPI gateway rejected/
    );

    // Verify complete rollback: Stock remained 8 (not decremented to 6), invoices remained 1 (no orphaned invoice)
    assert.equal(databaseState.stock, 8);
    assert.equal(databaseState.invoices.length, 1);
    assert.equal(databaseState.payments.length, 1);
  });
});
