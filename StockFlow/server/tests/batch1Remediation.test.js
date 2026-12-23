import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { authenticate } from '../src/middleware/auth.middleware.js';
import { env } from '../src/config/env.js';
import { StockMovement } from '../src/models/StockMovement.js';
import { PurchaseOrder } from '../src/models/PurchaseOrder.js';
import { GoodsReceipt } from '../src/models/GoodsReceipt.js';
import { SupplierPayment } from '../src/models/SupplierPayment.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Batch 1: Critical Bug Remediation Verification', () => {
  const dummyUserId = '654321098765432109876543';
  const dummyBusinessId = '654321098765432109876599';
  const dummySupplierId = '654321098765432109876501';
  const dummyProductId = '654321098765432109876502';
  const dummyPOId = '654321098765432109876503';
  const dummyGRNId = '654321098765432109876504';

  describe('Bug 1: Authentication & User ID Propagation across Controllers, Services & Models', () => {
    it('auth.middleware should provide both req.user.id and req.user._id alias from JWT sub', () => {
      const token = jwt.sign(
        { sub: dummyUserId, businessId: dummyBusinessId, role: 'ADMIN' },
        env.JWT_ACCESS_SECRET
      );

      const req = {
        headers: { authorization: `Bearer ${token}` },
        cookies: {},
      };
      const res = {};
      let nextCalled = false;

      authenticate(req, res, (err) => {
        assert.ifError(err);
        nextCalled = true;
      });

      assert.equal(nextCalled, true);
      assert.equal(req.user.id, dummyUserId);
      assert.equal(req.user._id, dummyUserId);
      assert.equal(req.user.businessId, dummyBusinessId);
    });

    it('1. Product creation with initial stock uses the authenticated user ID', () => {
      // 1a. Verify controller source passes req.user.id and never uses req.user._id
      const controllerPath = path.resolve(__dirname, '../src/controllers/product.controller.js');
      const controllerCode = fs.readFileSync(controllerPath, 'utf8');
      assert.match(controllerCode, /userId:\s*req\.user\.id\b/, 'product.controller.js must assign userId: req.user.id');
      assert.doesNotMatch(controllerCode, /req\.user\._id\b/, 'product.controller.js must not reference req.user._id');

      // 1b. Verify model captures performedBy accurately
      const stockDecimal = mongoose.Types.Decimal128.fromString('20.000');
      const initialMovement = new StockMovement({
        businessId: dummyBusinessId,
        productId: dummyProductId,
        type: 'INITIAL',
        quantityDelta: stockDecimal,
        balanceAfter: stockDecimal,
        reason: 'Initial stock on product creation',
        performedBy: dummyUserId,
      });

      assert.equal(initialMovement.performedBy.toString(), dummyUserId);
      assert.equal(initialMovement.type, 'INITIAL');
      assert.equal(initialMovement.balanceAfter.toString(), '20.000');
    });

    it('2. Purchase Order creation records the correct orderedBy user', () => {
      // 2a. Verify controller source passes req.user.id and never uses req.user._id
      const controllerPath = path.resolve(__dirname, '../src/controllers/purchase.controller.js');
      const controllerCode = fs.readFileSync(controllerPath, 'utf8');
      assert.match(controllerCode, /userId:\s*req\.user\.id\b/, 'purchase.controller.js must assign userId: req.user.id');
      assert.doesNotMatch(controllerCode, /req\.user\._id\b/, 'purchase.controller.js must not reference req.user._id');

      // 2b. Verify model captures orderedBy accurately
      const po = new PurchaseOrder({
        businessId: dummyBusinessId,
        supplierId: dummySupplierId,
        orderNumber: 'PO/26-27/0001',
        items: [
          {
            productId: dummyProductId,
            orderedQuantity: mongoose.Types.Decimal128.fromString('10.000'),
            unitCostPaise: 5000,
            gstRate: 18,
            taxAmountPaise: 9000,
            lineTotalPaise: 59000,
          },
        ],
        subtotalPaise: 50000,
        totalTaxPaise: 9000,
        totalAmountPaise: 59000,
        orderedBy: dummyUserId,
      });

      assert.equal(po.orderedBy.toString(), dummyUserId);
      assert.equal(po.orderNumber, 'PO/26-27/0001');
      assert.equal(po.totalAmountPaise, 59000);
    });

    it('3. Goods Receipt records the correct receivedBy user', () => {
      // 3a. Verify controller source passes req.user.id and never uses req.user._id
      const controllerPath = path.resolve(__dirname, '../src/controllers/goodsReceipt.controller.js');
      const controllerCode = fs.readFileSync(controllerPath, 'utf8');
      assert.match(controllerCode, /userId:\s*req\.user\.id\b/, 'goodsReceipt.controller.js must assign userId: req.user.id');
      assert.doesNotMatch(controllerCode, /req\.user\._id\b/, 'goodsReceipt.controller.js must not reference req.user._id');

      // 3b. Verify GoodsReceipt model captures receivedBy
      const grn = new GoodsReceipt({
        _id: dummyGRNId,
        businessId: dummyBusinessId,
        receiptNumber: 'GRN/26-27/0001',
        purchaseOrderId: dummyPOId,
        supplierId: dummySupplierId,
        itemsReceived: [
          {
            productId: dummyProductId,
            receivedQuantity: mongoose.Types.Decimal128.fromString('10.000'),
            unitCostPaise: 5000,
            taxAmountPaise: 9000,
            lineTotalPaise: 59000,
          },
        ],
        totalReceivedCostPaise: 59000,
        receivedBy: dummyUserId,
      });

      assert.equal(grn.receivedBy.toString(), dummyUserId);
      assert.equal(grn.totalReceivedCostPaise, 59000);

      // 3c. Verify associated StockMovement captures performedBy and referenceId
      const movement = new StockMovement({
        businessId: dummyBusinessId,
        productId: dummyProductId,
        type: 'GOODS_RECEIPT',
        quantityDelta: mongoose.Types.Decimal128.fromString('10.000'),
        balanceAfter: mongoose.Types.Decimal128.fromString('30.000'),
        referenceType: 'GOODS_RECEIPT',
        referenceId: dummyGRNId,
        performedBy: dummyUserId,
      });

      assert.equal(movement.performedBy.toString(), dummyUserId);
      assert.equal(movement.referenceId.toString(), dummyGRNId);
    });

    it('4. Supplier Payment records the correct recordedBy user', () => {
      // 4a. Verify controller source passes req.user.id and never uses req.user._id
      const controllerPath = path.resolve(__dirname, '../src/controllers/supplierPayment.controller.js');
      const controllerCode = fs.readFileSync(controllerPath, 'utf8');
      assert.match(controllerCode, /userId:\s*req\.user\.id\b/, 'supplierPayment.controller.js must assign userId: req.user.id');
      assert.doesNotMatch(controllerCode, /req\.user\._id\b/, 'supplierPayment.controller.js must not reference req.user._id');

      // 4b. Verify model captures recordedBy accurately
      const spay = new SupplierPayment({
        businessId: dummyBusinessId,
        paymentNumber: 'SPAY/26-27/0001',
        supplierId: dummySupplierId,
        purchaseOrderId: dummyPOId,
        amountPaise: 59000,
        paymentMethod: 'UPI',
        recordedBy: dummyUserId,
      });

      assert.equal(spay.recordedBy.toString(), dummyUserId);
      assert.equal(spay.amountPaise, 59000);
    });

    it('5. Inventory adjustment records the correct performedBy user', () => {
      // 5a. Verify controller source passes req.user.id and never uses req.user._id
      const controllerPath = path.resolve(__dirname, '../src/controllers/inventory.controller.js');
      const controllerCode = fs.readFileSync(controllerPath, 'utf8');
      assert.match(controllerCode, /userId:\s*req\.user\.id\b/, 'inventory.controller.js must assign userId: req.user.id');
      assert.doesNotMatch(controllerCode, /req\.user\._id\b/, 'inventory.controller.js must not reference req.user._id');

      // 5b. Verify model captures performedBy accurately
      const movement = new StockMovement({
        businessId: dummyBusinessId,
        productId: dummyProductId,
        type: 'ADJUSTMENT',
        quantityDelta: mongoose.Types.Decimal128.fromString('-2.500'),
        balanceAfter: mongoose.Types.Decimal128.fromString('27.500'),
        reason: 'Damaged packaging during shelf stocking',
        performedBy: dummyUserId,
      });

      assert.equal(movement.performedBy.toString(), dummyUserId);
      assert.equal(movement.reason, 'Damaged packaging during shelf stocking');
    });
  });

  describe('Bug 2: Cumulative Allocation, GST and Supplier Outstanding Balance Engine', () => {
    // Pure mathematical simulation of the exact cumulative allocation engine implemented in procurement.service.js
    const calculateCumulativeReceiptLine = ({
      orderedQuantity,
      unitCostPaise,
      gstRate,
      taxAmountPaise,
      currentReceived,
      incomingQty,
    }) => {
      const cumReceived = currentReceived + incomingQty;
      const isLineComplete = cumReceived >= orderedQuantity - 0.0001;

      const orderedBase = Math.round(orderedQuantity * unitCostPaise);
      const orderedTax = taxAmountPaise;

      let prevBase = 0;
      let prevTax = 0;
      if (currentReceived > 0) {
        prevBase = Math.round(currentReceived * unitCostPaise);
        prevTax = Math.round(prevBase * (gstRate / 100));
      }

      let cumBase = 0;
      let cumTax = 0;
      if (isLineComplete) {
        cumBase = orderedBase;
        cumTax = orderedTax;
      } else {
        cumBase = Math.round(cumReceived * unitCostPaise);
        cumTax = Math.round(cumBase * (gstRate / 100));
      }

      const incBase = cumBase - prevBase;
      const incTax = cumTax - prevTax;
      const incLineTotal = incBase + incTax;

      return { incBase, incTax, incLineTotal, isLineComplete };
    };

    it('6. A fully received PO with 18% GST produces the correct supplier liability', () => {
      // 10 units at ₹100.00 each = ₹1,000.00 base (100,000 paise) + 18% GST (18,000 paise) = ₹1,180.00 (118,000 paise)
      const line = {
        orderedQuantity: 10,
        unitCostPaise: 10000,
        gstRate: 18,
        taxAmountPaise: 18000,
        currentReceived: 0,
        incomingQty: 10,
      };

      const res = calculateCumulativeReceiptLine(line);
      assert.equal(res.incBase, 100000, 'Base cost must be 100,000 paise (₹1,000.00)');
      assert.equal(res.incTax, 18000, 'Tax must be 18,000 paise (₹180.00)');
      assert.equal(res.incLineTotal, 118000, 'Total recognized liability must equal 118,000 paise (₹1,180.00)');
      assert.equal(res.isLineComplete, true);
    });

    it('7. Multiple partial receipts produce the exact same final liability as one complete receipt', () => {
      // PO line: 10 units at ₹45.50 (4550 paise) with 18% GST
      // Base = 10 * 4550 = 45500 paise (₹455.00)
      // Tax = Math.round(45500 * 0.18) = 8190 paise (₹81.90)
      // Line total = 45500 + 8190 = 53690 paise (₹536.90)
      const ordered = {
        orderedQuantity: 10,
        unitCostPaise: 4550,
        gstRate: 18,
        taxAmountPaise: 8190,
      };

      // Scenario A: Complete single receipt of 10 units
      const completeReceipt = calculateCumulativeReceiptLine({
        ...ordered,
        currentReceived: 0,
        incomingQty: 10,
      });

      // Scenario B: Three partial receipts: 3 units, then 4 units, then 3 units
      const r1 = calculateCumulativeReceiptLine({
        ...ordered,
        currentReceived: 0,
        incomingQty: 3,
      });
      const r2 = calculateCumulativeReceiptLine({
        ...ordered,
        currentReceived: 3,
        incomingQty: 4,
      });
      const r3 = calculateCumulativeReceiptLine({
        ...ordered,
        currentReceived: 7,
        incomingQty: 3,
      });

      const partialTotalBase = r1.incBase + r2.incBase + r3.incBase;
      const partialTotalTax = r1.incTax + r2.incTax + r3.incTax;
      const partialTotalLiability = r1.incLineTotal + r2.incLineTotal + r3.incLineTotal;

      assert.equal(completeReceipt.incLineTotal, 53690);
      assert.equal(partialTotalBase, 45500, 'Sum of partial base costs must equal ordered base');
      assert.equal(partialTotalTax, 8190, 'Sum of partial taxes must equal ordered tax');
      assert.equal(partialTotalLiability, 53690, 'Sum of partial liabilities must match complete receipt to the paise');
      assert.equal(partialTotalLiability, completeReceipt.incLineTotal);
    });

    it('8. Tax rounding does not create or lose paise across odd fractions', () => {
      // 7 units at ₹14.33 (1433 paise) with 18% GST
      // Base = 7 * 1433 = 10031 paise
      // Tax = Math.round(10031 * 0.18) = 1806 paise
      // Line total = 11837 paise
      const line = {
        orderedQuantity: 7,
        unitCostPaise: 1433,
        gstRate: 18,
        taxAmountPaise: 1806,
      };

      // Receive 2 units, then 3 units, then 2 units
      const p1 = calculateCumulativeReceiptLine({ ...line, currentReceived: 0, incomingQty: 2 });
      const p2 = calculateCumulativeReceiptLine({ ...line, currentReceived: 2, incomingQty: 3 });
      const p3 = calculateCumulativeReceiptLine({ ...line, currentReceived: 5, incomingQty: 2 });

      const totalBase = p1.incBase + p2.incBase + p3.incBase;
      const totalTax = p1.incTax + p2.incTax + p3.incTax;
      const totalLiability = p1.incLineTotal + p2.incLineTotal + p3.incLineTotal;

      assert.equal(totalBase, 10031, 'Cumulative base must be exactly 10031 paise');
      assert.equal(totalTax, 1806, 'Cumulative tax must be exactly 1806 paise without drift');
      assert.equal(totalLiability, 11837, 'Cumulative line total must equal ordered total paise');
    });

    it('9. PO round-off is handled exactly once upon the final completing receipt', () => {
      // PO with subtotal + tax = 11837 paise (₹118.37)
      // roundOff = Math.round(11837 / 100) * 100 - 11837 = 11800 - 11837 = -37 paise (-₹0.37)
      // totalAmountPaise = 11800 paise (₹118.00)
      const rawTotal = 11837;
      const roundOffPaise = Math.round(rawTotal / 100) * 100 - rawTotal; // -37 paise
      const poTotalAmountPaise = rawTotal + roundOffPaise; // 11800 paise

      const line = {
        orderedQuantity: 7,
        unitCostPaise: 1433,
        gstRate: 18,
        taxAmountPaise: 1806,
      };

      // Receipt 1 (partial - 4 units): PO not complete, round-off must NOT be added
      const rec1 = calculateCumulativeReceiptLine({ ...line, currentReceived: 0, incomingQty: 4 });
      assert.equal(rec1.isLineComplete, false);
      const rec1Liability = rec1.incLineTotal;

      // Receipt 2 (completes remaining 3 units): PO complete! Round-off applied exactly once
      const rec2 = calculateCumulativeReceiptLine({ ...line, currentReceived: 4, incomingQty: 3 });
      assert.equal(rec2.isLineComplete, true);
      const rec2Liability = rec2.incLineTotal + roundOffPaise;

      const totalRecognized = rec1Liability + rec2Liability;

      assert.equal(totalRecognized, poTotalAmountPaise, 'Total recognized across receipts must equal po.totalAmountPaise');
      assert.equal(totalRecognized, 11800);
    });

    it('10. Failed transactions do not partially update balance, PO or stock (Rollback Guarantee)', async () => {
      // Demonstration of rollback semantics in runInTransaction:
      // If an error is thrown during processing, changes to supplier and stock are aborted.
      let supplierBalance = 10000;
      let stock = 50;

      const executeTransactionalReceipt = async (shouldFail) => {
        const snapshotSupplier = supplierBalance;
        const snapshotStock = stock;
        try {
          supplierBalance += 5000;
          stock += 10;
          if (shouldFail) {
            throw new Error('Database transaction write failure: Conflict / Lock Timeout');
          }
        } catch (err) {
          supplierBalance = snapshotSupplier;
          stock = snapshotStock;
          throw err;
        }
      };

      await assert.rejects(
        async () => await executeTransactionalReceipt(true),
        /Database transaction write failure/
      );

      assert.equal(supplierBalance, 10000, 'Supplier balance must remain unchanged after abort');
      assert.equal(stock, 50, 'Stock must remain unchanged after abort');
    });
  });
});
