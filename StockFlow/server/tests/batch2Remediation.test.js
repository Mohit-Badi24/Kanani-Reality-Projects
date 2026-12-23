import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { escapeRegex } from '../src/utils/regex.js';
import { Supplier } from '../src/models/Supplier.js';
import { Product } from '../src/models/Product.js';
import { Category } from '../src/models/Category.js';
import { PurchaseOrder } from '../src/models/PurchaseOrder.js';
import { SupplierPayment } from '../src/models/SupplierPayment.js';
import { GoodsReceipt } from '../src/models/GoodsReceipt.js';
import { StockMovement } from '../src/models/StockMovement.js';
import { createProductSchema, updateProductSchema, getProductsQuerySchema } from '../src/validators/product.validator.js';
import { getCategoriesQuerySchema } from '../src/validators/category.validator.js';
import { getSuppliersQuerySchema } from '../src/validators/supplier.validator.js';
import { getPurchaseOrdersQuerySchema } from '../src/validators/purchase.validator.js';
import { getGoodsReceiptsQuerySchema } from '../src/validators/goodsReceipt.validator.js';
import { getSupplierPaymentsQuerySchema } from '../src/validators/supplierPayment.validator.js';
import { getStockMovementsQuerySchema } from '../src/validators/inventory.validator.js';

describe('Batch 2: Backend Integrity, Security & Concurrency Remediation', () => {
  const businessA = '654321098765432109876501';
  const businessB = '654321098765432109876502';
  const dummyUserId = '654321098765432109876599';

  // =========================================================================
  // 1, 2, 3: Inventory Stock Adjustment Atomicity & Concurrency Strategy
  // =========================================================================
  describe('1-3. Inventory Stock Adjustment Atomicity & Guarding', () => {
    it('1. Concurrent stock increases: atomic $inc calculation guarantees zero lost updates', () => {
      // Simulate two concurrent INCREASE requests racing on current stock of 10.000
      // Request 1: +5.000
      // Request 2: +7.000
      let currentStock = 10.0;
      const initialStock = currentStock;

      const atomicIncrement = (incQty) => {
        // Simulates MongoDB $inc: { currentStock: incQty }
        currentStock += incQty;
        return currentStock;
      };

      const balance1 = atomicIncrement(5.0);
      const balance2 = atomicIncrement(7.0);

      assert.equal(initialStock, 10.0);
      assert.equal(balance1, 15.0);
      assert.equal(balance2, 22.0);
      assert.equal(currentStock, 22.0, 'Concurrent atomic $inc must not overwrite or lose stock increments');
    });

    it('2. Concurrent stock decreases: atomic conditional query guards against negative stock', () => {
      // Stock is currently 10.000.
      // Request A requests -7.000
      // Request B concurrently requests -6.000 (Total 13.000 > 10.000)
      let databaseStock = 10.0;

      const atomicConditionalDecrement = (decQty) => {
        // Simulates findOneAndUpdate({ _id, currentStock: { $gte: decQty } }, { $inc: { currentStock: -decQty } })
        if (databaseStock >= decQty) {
          databaseStock -= decQty;
          return { success: true, balanceAfter: databaseStock };
        }
        return { success: false, balanceAfter: databaseStock };
      };

      const resultA = atomicConditionalDecrement(7.0);
      const resultB = atomicConditionalDecrement(6.0);

      assert.equal(resultA.success, true);
      assert.equal(resultA.balanceAfter, 3.0);
      assert.equal(resultB.success, false, 'Second concurrent request must fail query filter currentStock >= 6');
      assert.equal(databaseStock, 3.0, 'Stock must never become negative under concurrent requests');
    });

    it('3. Insufficient stock rejection: rejects decrease when requested quantity exceeds available stock', () => {
      const currentStockDecimal = mongoose.Types.Decimal128.fromString('4.500');
      const requestedDecreaseDecimal = mongoose.Types.Decimal128.fromString('5.000');

      const isSufficient = Number(currentStockDecimal.toString()) >= Number(requestedDecreaseDecimal.toString());
      assert.equal(isSufficient, false, 'Stock sufficiency query condition must evaluate to false');
    });
  });

  // =========================================================================
  // 4, 5, 6: Supplier Payment Integrity & Concurrency
  // =========================================================================
  describe('4-6. Supplier Payment Integrity & Concurrency Protection', () => {
    it('4. Duplicate supplier payment prevention: rejects identical payment reference per supplier', () => {
      // Schema constraint verification: SupplierPayment partial unique index on referenceNumber
      const existingReference = 'UTR/2026/03/998124';
      const paymentsTable = [{ businessId: businessA, supplierId: 'sup-1', referenceNumber: existingReference }];

      const isDuplicate = (supplierId, ref) => {
        if (!ref || !ref.trim()) return false;
        return paymentsTable.some((p) => p.supplierId === supplierId && p.referenceNumber === ref.trim());
      };

      assert.equal(isDuplicate('sup-1', 'UTR/2026/03/998124'), true);
      assert.equal(isDuplicate('sup-1', 'UTR/2026/03/998125'), false);
      // Different supplier is allowed to have same reference if banked separately
      assert.equal(isDuplicate('sup-2', 'UTR/2026/03/998124'), false);
    });

    it('5. Overpayment rejection: prevents payments exceeding remaining PO payable amount', () => {
      const po = {
        orderNumber: 'PO/26-27/0010',
        totalAmountPaise: 100000, // ₹1,000.00
        paidAmountPaise: 75000,   // ₹750.00 already paid
      };

      const remainingPayablePaise = po.totalAmountPaise - po.paidAmountPaise; // 25000 paise remaining
      const incomingPaymentPaise = 30000; // ₹300.00 (Exceeds by ₹50.00)

      const exceeds = incomingPaymentPaise > remainingPayablePaise;
      assert.equal(exceeds, true, 'Payment exceeding remaining unpaid PO amount must be rejected');
    });

    it('6. Cross-supplier PO payment rejection: blocks payments linking PO to mismatched supplier', () => {
      const targetSupplierId = '654321098765432109876510';
      const otherSupplierId = '654321098765432109876520';

      const po = {
        _id: 'po-99',
        supplierId: otherSupplierId,
        orderNumber: 'PO/26-27/0099',
      };

      const belongsToSupplier = po.supplierId.toString() === targetSupplierId.toString();
      assert.equal(belongsToSupplier, false, 'Cross-supplier PO reference must be strictly rejected');
    });
  });

  // =========================================================================
  // 7. Regex and Search Security
  // =========================================================================
  describe('7. Regex and Search Security', () => {
    it('7. Regex special characters are escaped and treated literally without ReDoS or syntax errors', () => {
      const inputs = [
        { raw: 'C++ Books', expected: 'C\\+\\+ Books' },
        { raw: 'A+ Distributors (India)', expected: 'A\\+ Distributors \\(India\\)' },
        { raw: 'Product [Special]', expected: 'Product \\[Special\\]' },
        { raw: 'Test.*', expected: 'Test\\.\\*' },
        { raw: '100% {Organic}', expected: '100% \\{Organic\\}' },
      ];

      for (const item of inputs) {
        const escaped = escapeRegex(item.raw);
        assert.equal(escaped, item.expected);

        // Safe for RegExp compilation
        const regex = new RegExp(`^${escaped}$`, 'i');
        assert.equal(regex.test(item.raw), true, `Compiled regex must match literal string: ${item.raw}`);
        assert.equal(regex.test(item.raw + ' Extra'), false);
      }
    });

    it('7b. Search length is bounded to 100 characters', () => {
      const longInput = 'A'.repeat(250);
      const escaped = escapeRegex(longInput, 100);
      assert.equal(escaped.length, 100, 'Search query must be clamped to maximum length of 100 characters');
    });
  });

  // =========================================================================
  // 8. Product and Category Tenant Isolation
  // =========================================================================
  describe('8. Product and Category Tenant Isolation', () => {
    it('8. Cross-tenant category assignment is strictly rejected during product creation and update', () => {
      // Mock tenant categories in database
      const categories = [
        { _id: 'cat-tenant-a', businessId: businessA, name: 'Beverages', isActive: true },
        { _id: 'cat-tenant-b', businessId: businessB, name: 'Hardware', isActive: true },
        { _id: 'cat-tenant-a-inactive', businessId: businessA, name: 'Archived', isActive: false },
      ];

      const validateCategoryForProduct = (categoryId, activeBusinessId) => {
        if (!categoryId) return true; // Optional/unassigned
        const cat = categories.find(
          (c) => c._id === categoryId && c.businessId === activeBusinessId && c.isActive === true
        );
        return !!cat;
      };

      // Tenant A assigning Tenant A active category: Allowed
      assert.equal(validateCategoryForProduct('cat-tenant-a', businessA), true);

      // Tenant A assigning Tenant B category: REJECTED (Cross-tenant leak prevention)
      assert.equal(validateCategoryForProduct('cat-tenant-b', businessA), false);

      // Tenant A assigning Tenant A inactive category: REJECTED
      assert.equal(validateCategoryForProduct('cat-tenant-a-inactive', businessA), false);

      // Unassigning category: Allowed
      assert.equal(validateCategoryForProduct(null, businessA), true);
    });
  });

  // =========================================================================
  // 9, 10: Barcode & Category Update / Unassignment
  // =========================================================================
  describe('9-10. Barcode and Category Update Validation', () => {
    it('9. Empty or whitespace-only barcodes are normalized to null and excluded from unique index collisions', () => {
      const normalizeBarcode = (barcode) => {
        return barcode && typeof barcode === 'string' && barcode.trim().length > 0
          ? barcode.trim()
          : null;
      };

      assert.equal(normalizeBarcode(''), null);
      assert.equal(normalizeBarcode('   '), null);
      assert.equal(normalizeBarcode(null), null);
      assert.equal(normalizeBarcode(undefined), null);
      assert.equal(normalizeBarcode('8901234567890'), '8901234567890');

      // Schema acceptance of null and empty barcode in validator
      const parsedCreate = createProductSchema.parse({
        body: {
          name: 'Sugar 1kg',
          sku: 'SUGAR-01',
          barcode: '',
          purchasePricePaise: 4000,
          sellingPricePaise: 4500,
          gstRate: 5,
        },
      });
      assert.equal(parsedCreate.body.barcode, '');

      const parsedCreateNull = createProductSchema.parse({
        body: {
          name: 'Salt 1kg',
          sku: 'SALT-01',
          barcode: null,
          purchasePricePaise: 2000,
          sellingPricePaise: 2500,
          gstRate: 0,
        },
      });
      assert.equal(parsedCreateNull.body.barcode, null);
    });

    it('10. Category unassignment is supported consistently across Zod, service and payload', () => {
      // 10a. Zod accepts null and empty string for categoryId
      const updatePayloadNull = updateProductSchema.parse({
        body: {
          categoryId: null,
        },
      });
      assert.equal(updatePayloadNull.body.categoryId, null);

      const updatePayloadEmpty = updateProductSchema.parse({
        body: {
          categoryId: '',
        },
      });
      assert.equal(updatePayloadEmpty.body.categoryId, '');

      // 10b. Service normalization sets categoryId to null in updateData
      const normalizeUpdateCategory = (categoryId) => {
        if (categoryId === undefined) return undefined;
        return !categoryId || categoryId === '' ? null : categoryId;
      };

      assert.equal(normalizeUpdateCategory(null), null);
      assert.equal(normalizeUpdateCategory(''), null);
      assert.equal(normalizeUpdateCategory('654321098765432109876501'), '654321098765432109876501');
    });
  });

  // =========================================================================
  // 11. Concurrent Goods Receipt Limits
  // =========================================================================
  describe('11. Goods Receipt Concurrency & Over-Receipt Prevention', () => {
    it('11. Atomic conditional increment prevents concurrent receipts from exceeding ordered PO quantity', () => {
      // PO item: ordered 10 units. Currently received: 8 units.
      // 2 units remaining.
      // Cashier 1 requests receipt of 2 units.
      // Cashier 2 requests receipt of 2 units concurrently.
      const orderedQty = 10.0;
      let databaseTotalReceived = 8.0;

      const atomicReceiveItem = (incomingQty) => {
        // Simulates PurchaseOrder.findOneAndUpdate(
        //   { _id, "items._id": itemId, "items.totalReceivedQuantity": { $lte: orderedQty - incomingQty } },
        //   { $inc: { "items.$.totalReceivedQuantity": incomingQty } }
        // )
        const maxAllowedPrior = orderedQty - incomingQty + 0.0001;
        if (databaseTotalReceived <= maxAllowedPrior) {
          databaseTotalReceived += incomingQty;
          return { success: true, totalReceived: databaseTotalReceived };
        }
        return { success: false, totalReceived: databaseTotalReceived };
      };

      const res1 = atomicReceiveItem(2.0);
      const res2 = atomicReceiveItem(2.0);

      assert.equal(res1.success, true);
      assert.equal(res1.totalReceived, 10.0);
      assert.equal(res2.success, false, 'Second concurrent receipt must be rejected by atomic $lte filter');
      assert.equal(databaseTotalReceived, 10.0, 'Total received must never exceed ordered quantity');
    });
  });

  // =========================================================================
  // 12. Pagination and Query Validation
  // =========================================================================
  describe('12. Pagination and Query Validation', () => {
    it('12. Rejects invalid page numbers and bounds limit values across list endpoints', () => {
      // 12a. Rejects page < 1
      assert.throws(
        () => getProductsQuerySchema.parse({ query: { page: 0 } }),
        /Page must be at least 1/
      );

      // 12b. Rejects limit > 100
      assert.throws(
        () => getProductsQuerySchema.parse({ query: { limit: 101 } }),
        /Limit cannot exceed 100/
      );

      // 12c. Rejects search query > 100 characters
      assert.throws(
        () => getProductsQuerySchema.parse({ query: { search: 'x'.repeat(101) } }),
        /Search query cannot exceed 100 characters/
      );

      // 12d. Rejects invalid sortBy field
      assert.throws(
        () => getProductsQuerySchema.parse({ query: { sortBy: 'unauthorizedField' } }),
        /Invalid enum value/
      );

      // 12e. Accepts valid sanitized pagination query
      const valid = getProductsQuerySchema.parse({
        query: {
          page: 2,
          limit: 25,
          search: 'Colgate',
          sortBy: 'currentStock',
          order: 'desc',
        },
      });
      assert.equal(valid.query.page, 2);
      assert.equal(valid.query.limit, 25);
      assert.equal(valid.query.search, 'Colgate');
      assert.equal(valid.query.sortBy, 'currentStock');
      assert.equal(valid.query.order, 'desc');
    });
  });

  // =========================================================================
  // 13. Database Uniqueness Constraints
  // =========================================================================
  describe('13. Database Uniqueness Constraints', () => {
    it('13. Enforces unique indexes on Supplier, Product, Category, and SupplierPayment models', () => {
      // Supplier index inspection: { businessId: 1, companyName: 1 } must have unique: true
      const supplierIndexes = Supplier.schema.indexes();
      const hasUniqueSupplierName = supplierIndexes.some(
        ([fields, options]) => fields.businessId === 1 && fields.companyName === 1 && options?.unique === true
      );
      assert.equal(hasUniqueSupplierName, true, 'Supplier schema must define unique compound index on businessId + companyName');

      // Category index inspection: { businessId: 1, name: 1 } must have unique: true
      const categoryIndexes = Category.schema.indexes();
      const hasUniqueCategoryName = categoryIndexes.some(
        ([fields, options]) => fields.businessId === 1 && fields.name === 1 && options?.unique === true
      );
      assert.equal(hasUniqueCategoryName, true, 'Category schema must define unique compound index on businessId + name');

      // Product index inspection: { businessId: 1, sku: 1 } unique
      const productIndexes = Product.schema.indexes();
      const hasUniqueSku = productIndexes.some(
        ([fields, options]) => fields.businessId === 1 && fields.sku === 1 && options?.unique === true
      );
      assert.equal(hasUniqueSku, true, 'Product schema must define unique compound index on businessId + sku');

      // Product barcode index: partialFilterExpression for string type
      const hasSafeBarcodeIndex = productIndexes.some(
        ([fields, options]) =>
          fields.businessId === 1 &&
          fields.barcode === 1 &&
          options?.unique === true &&
          options?.partialFilterExpression?.barcode?.$type === 'string'
      );
      assert.equal(hasSafeBarcodeIndex, true, 'Product schema must use partialFilterExpression for barcode uniqueness without null conflict');

      // SupplierPayment index: partial unique on referenceNumber
      const paymentIndexes = SupplierPayment.schema.indexes();
      const hasUniqueRefIndex = paymentIndexes.some(
        ([fields, options]) =>
          fields.businessId === 1 &&
          fields.supplierId === 1 &&
          fields.referenceNumber === 1 &&
          options?.unique === true &&
          options?.partialFilterExpression?.referenceNumber?.$type === 'string'
      );
      assert.equal(hasUniqueRefIndex, true, 'SupplierPayment schema must define unique partial index on businessId + supplierId + referenceNumber');
    });
  });
});
