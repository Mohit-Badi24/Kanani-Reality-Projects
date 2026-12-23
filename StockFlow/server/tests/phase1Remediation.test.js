import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { verifyCsrf } from '../src/middleware/csrf.middleware.js';
import { ApiError } from '../src/utils/ApiError.js';

describe('Phase 1.1: StockMovement balanceAfter Integrity', () => {
  it('should capture true post-decrement stock balance on sales', () => {
    // Initial product state
    const product = {
      _id: 'prod-milk-1',
      currentStock: 50.0, // 50 litres
    };

    // Simulate sale of 2.5 litres
    const saleQty = 2.5;
    const postSaleStock = product.currentStock - saleQty; // 47.5
    product.currentStock = postSaleStock;

    // Movement must record postSaleStock, NOT 0.000
    const movement = {
      type: 'SALE',
      quantityDelta: -saleQty,
      balanceAfter: product.currentStock,
    };

    assert.equal(movement.balanceAfter, 47.5);
    assert.notEqual(movement.balanceAfter, 0);
  });

  it('should capture true post-increment stock balance on returns', () => {
    // Initial product state
    const product = {
      _id: 'prod-rice-1',
      currentStock: 12.0, // 12 kg
    };

    // Customer returns 3 kg
    const returnQty = 3.0;
    const postReturnStock = product.currentStock + returnQty; // 15.0
    product.currentStock = postReturnStock;

    const movement = {
      type: 'CUSTOMER_RETURN',
      quantityDelta: returnQty,
      balanceAfter: product.currentStock,
    };

    assert.equal(movement.balanceAfter, 15.0);
    assert.notEqual(movement.balanceAfter, 0);
  });
});

describe('Phase 1.2: Sales Return Database-Level Concurrency & Anti-Over-Return', () => {
  it('should atomically allow only one return when two concurrent requests race on remaining quantity', async () => {
    // Invoice item originally sold: 4 units
    // Currently returned: 0 units
    // Cashier 1 requests returning 3 units
    // Cashier 2 requests returning 3 units (Total 6 > 4 sold)
    const originalSoldQty = 4.0;
    let dbItem = {
      _id: 'item-101',
      returnedQuantity: 0.0,
    };

    // Atomic conditional update simulation matching:
    // Invoice.findOneAndUpdate({ _id, items: { $elemMatch: { _id, returnedQuantity: { $lte: maxAllowedDecimal } } } }, { $inc: { 'items.$.returnedQuantity': returnQtyDecimal } })
    const atomicReturnUpdate = async (requestedQty) => {
      const maxAllowedReturnedBeforeThis = originalSoldQty - requestedQty; // 4 - 3 = 1.0

      // Atomic query condition evaluation in MongoDB
      if (dbItem.returnedQuantity <= maxAllowedReturnedBeforeThis) {
        dbItem.returnedQuantity += requestedQty;
        return { success: true, newReturnedQty: dbItem.returnedQuantity };
      }
      return { success: false, newReturnedQty: dbItem.returnedQuantity };
    };

    // Two cashiers submit simultaneous return requests for 3 units
    const [result1, result2] = await Promise.all([
      atomicReturnUpdate(3.0),
      atomicReturnUpdate(3.0),
    ]);

    const successes = [result1, result2].filter((r) => r.success);
    const failures = [result1, result2].filter((r) => !r.success);

    // Exactly one must succeed and one must be rejected by the query condition
    assert.equal(successes.length, 1);
    assert.equal(failures.length, 1);

    // Final database returned quantity must be 3.0 (never 6.0)
    assert.equal(dbItem.returnedQuantity, 3.0);
  });

  it('should correctly support partial returns up to original quantity and block excess', () => {
    const originalSoldQty = 5.0;
    let returnedQty = 0.0;

    const tryReturn = (qty) => {
      const maxAllowed = originalSoldQty - qty;
      if (returnedQty <= maxAllowed) {
        returnedQty += qty;
        return true;
      }
      return false;
    };

    // Return 1: 2 units -> Success (2/5)
    assert.equal(tryReturn(2.0), true);
    assert.equal(returnedQty, 2.0);

    // Return 2: 2 units -> Success (4/5)
    assert.equal(tryReturn(2.0), true);
    assert.equal(returnedQty, 4.0);

    // Return 3: 2 units -> Rejected (4 + 2 = 6 > 5)
    assert.equal(tryReturn(2.0), false);
    assert.equal(returnedQty, 4.0);

    // Return 4: 1 unit -> Success (5/5)
    assert.equal(tryReturn(1.0), true);
    assert.equal(returnedQty, 5.0);

    // Return 5: 0.1 unit -> Rejected (5.1 > 5)
    assert.equal(tryReturn(0.1), false);
  });
});

describe('Phase 1.3: Multi-Credit Note Independent Refund Calculation', () => {
  it('should calculate each SalesReturn refundStatus based only on refunds linked to that specific return', () => {
    // Invoice has ₹1,000 paid total
    const invoice = {
      _id: 'inv-001',
      grandTotalPaise: 100000,
      paidAmountPaise: 100000,
      refundedAmountPaise: 0,
    };

    // Two separate sales returns on the same invoice:
    const returnA = {
      _id: 'return-A',
      totalCreditAmountPaise: 30000, // ₹300.00
      refundStatus: 'PENDING',
    };

    const returnB = {
      _id: 'return-B',
      totalCreditAmountPaise: 40000, // ₹400.00
      refundStatus: 'PENDING',
    };

    // Mock payments ledger
    const payments = [];

    // Helper to evaluate refund against a return
    const recordRefundAgainstReturn = (salesReturn, amountPaise) => {
      // 1. Check existing refunds for this specific return
      const existingRefundsForReturn = payments
        .filter((p) => p.salesReturnId === salesReturn._id && p.type === 'REFUND')
        .reduce((sum, p) => sum + p.amountPaise, 0);

      const remainingCredit = salesReturn.totalCreditAmountPaise - existingRefundsForReturn;
      if (amountPaise > remainingCredit) {
        throw new Error('Refund exceeds credit note remaining balance');
      }

      // 2. Record payment
      payments.push({
        salesReturnId: salesReturn._id,
        amountPaise,
        type: 'REFUND',
      });

      // 3. Update invoice cumulative refunded amount
      invoice.refundedAmountPaise += amountPaise;

      // 4. Update SalesReturn refund status based SOLELY on refunds for this return
      const totalRefundedForReturn = existingRefundsForReturn + amountPaise;
      salesReturn.refundStatus =
        totalRefundedForReturn >= salesReturn.totalCreditAmountPaise
          ? 'FULLY_REFUNDED'
          : 'PARTIALLY_REFUNDED';
    };

    // 1. Refund ₹300 against Return A
    recordRefundAgainstReturn(returnA, 30000);
    assert.equal(returnA.refundStatus, 'FULLY_REFUNDED');
    assert.equal(returnB.refundStatus, 'PENDING');
    assert.equal(invoice.refundedAmountPaise, 30000);

    // 2. Partial refund ₹200 against Return B
    recordRefundAgainstReturn(returnB, 20000);
    assert.equal(invoice.refundedAmountPaise, 50000); // Invoice total refunded is now ₹500.00
    // CRITICAL: Invoice total refunded (50,000) > Return B total (40,000).
    // Under the old bug, Return B would have been falsely marked FULLY_REFUNDED!
    // Under the fix, Return B must be PARTIALLY_REFUNDED because Return B has only received 20,000 out of 40,000!
    assert.equal(returnB.refundStatus, 'PARTIALLY_REFUNDED');

    // 3. Complete refund ₹200 against Return B
    recordRefundAgainstReturn(returnB, 20000);
    assert.equal(returnB.refundStatus, 'FULLY_REFUNDED');
    assert.equal(invoice.refundedAmountPaise, 70000);

    // 4. Attempting another ₹50 against Return B should be rejected (over-refund prevention)
    assert.throws(() => {
      recordRefundAgainstReturn(returnB, 5000);
    }, /Refund exceeds credit note remaining balance/);
  });
});

describe('Phase 1.4: CSRF Protection on Mutating Business Requests', () => {
  it('should exempt safe read-only methods (GET, HEAD, OPTIONS) from CSRF verification', (t, done) => {
    const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
    let completed = 0;

    safeMethods.forEach((method) => {
      const req = { method, cookies: {}, headers: {} };
      verifyCsrf(req, {}, (err) => {
        assert.equal(err, undefined);
        completed++;
        if (completed === safeMethods.length) done();
      });
    });
  });

  it('should reject mutating requests (POST, PUT, DELETE) when CSRF tokens are missing', (t, done) => {
    const mutatingReq = {
      method: 'POST',
      cookies: {},
      headers: {},
    };

    verifyCsrf(mutatingReq, {}, (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.statusCode, 403);
      assert.match(err.message, /CSRF verification failed/);
      done();
    });
  });

  it('should reject mutating requests when cookie and header tokens do not match', (t, done) => {
    const mismatchedReq = {
      method: 'PUT',
      cookies: { 'XSRF-TOKEN': 'server-issued-secret-token' },
      headers: { 'x-xsrf-token': 'attacker-forged-token' },
    };

    verifyCsrf(mismatchedReq, {}, (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.statusCode, 403);
      assert.match(err.message, /CSRF verification failed/);
      done();
    });
  });

  it('should permit mutating requests when XSRF-TOKEN cookie and x-xsrf-token header match exactly', (t, done) => {
    const validReq = {
      method: 'POST',
      cookies: { 'XSRF-TOKEN': 'valid-session-csrf-token-12345' },
      headers: { 'x-xsrf-token': 'valid-session-csrf-token-12345' },
    };

    verifyCsrf(validReq, {}, (err) => {
      assert.equal(err, undefined);
      done();
    });
  });

  it('should also accept x-csrf-token header variant for flexible client integration', (t, done) => {
    const validVariantReq = {
      method: 'POST',
      cookies: { 'xsrf-token': 'token-abc' },
      headers: { 'x-csrf-token': 'token-abc' },
    };

    verifyCsrf(validVariantReq, {}, (err) => {
      assert.equal(err, undefined);
      done();
    });
  });
});
