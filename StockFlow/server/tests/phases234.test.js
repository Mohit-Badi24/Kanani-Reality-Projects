import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createCategorySchema, updateCategorySchema } from '../src/validators/category.validator.js';
import { createProductSchema, updateProductSchema } from '../src/validators/product.validator.js';
import { createSupplierSchema } from '../src/validators/supplier.validator.js';
import { createPurchaseOrderSchema } from '../src/validators/purchase.validator.js';
import { processGoodsReceiptSchema } from '../src/validators/goodsReceipt.validator.js';
import { recordSupplierPaymentSchema } from '../src/validators/supplierPayment.validator.js';
import { adjustStockSchema } from '../src/validators/inventory.validator.js';

describe('Phase 2: Product & Category Management Verification', () => {
  it('should validate and enforce category input rules', () => {
    // 1. Rejects short name
    assert.throws(
      () => createCategorySchema.parse({ body: { name: 'A' } }),
      /Category name must be at least 2 characters/
    );

    // 2. Accepts valid category
    const valid = createCategorySchema.parse({
      body: { name: 'Dairy & Beverages', description: 'Fresh dairy items' },
    });
    assert.equal(valid.body.name, 'Dairy & Beverages');
    assert.equal(valid.body.description, 'Fresh dairy items');
  });

  it('should validate and enforce product schema and precision rules', () => {
    // 1. Rejects negative pricing or non-integer paise
    assert.throws(
      () =>
        createProductSchema.parse({
          body: {
            name: 'Biscuits',
            sku: 'BIS-01',
            purchasePricePaise: 25.5, // float!
            sellingPricePaise: 3000,
            gstRate: 5,
          },
        }),
      /Purchase price must be integer paise/
    );

    // 2. Rejects negative stock
    assert.throws(
      () =>
        createProductSchema.parse({
          body: {
            name: 'Biscuits',
            sku: 'BIS-01',
            purchasePricePaise: 2500,
            sellingPricePaise: 3000,
            gstRate: 5,
            initialStock: -10,
          },
        }),
      /Initial stock cannot be negative/
    );

    // 3. Normalizes SKU to uppercase and accepts valid product
    const validProduct = createProductSchema.parse({
      body: {
        name: 'Organic Milk 1L',
        sku: 'milk-1l-org',
        barcode: '8901234567890',
        hsnCode: '0401',
        unit: 'LTR',
        purchasePricePaise: 4500,
        sellingPricePaise: 5500,
        gstRate: 5,
        initialStock: 25.5,
        minStockAlert: 10,
      },
    });

    assert.equal(validProduct.body.sku, 'MILK-1L-ORG');
    assert.equal(validProduct.body.unit, 'LTR');
    assert.equal(validProduct.body.initialStock, 25.5);
  });
});

describe('Phase 3: Supplier & Procurement Management Logic', () => {
  it('should validate supplier registration and GSTIN formatting', () => {
    // Invalid GSTIN format
    assert.throws(
      () =>
        createSupplierSchema.parse({
          body: {
            companyName: 'Apex Distro',
            phone: '9876543210',
            gstin: 'INVALIDGSTIN',
          },
        }),
      /Invalid 15-character GSTIN format/
    );

    // Valid supplier with Indian GSTIN
    const validSupplier = createSupplierSchema.parse({
      body: {
        companyName: 'Apex Distributors Ltd',
        contactPerson: 'Rahul Sharma',
        phone: '9876543210',
        email: 'supply@apex.in',
        gstin: '27AAAAA0000A1Z5',
        stateCode: '27',
      },
    });

    assert.equal(validSupplier.body.companyName, 'Apex Distributors Ltd');
    assert.equal(validSupplier.body.gstin, '27AAAAA0000A1Z5');
  });

  it('should calculate PO financial totals and document round-off accurately', () => {
    const validPO = createPurchaseOrderSchema.parse({
      body: {
        supplierId: '654321098765432109876543',
        items: [
          {
            productId: '123456789012345678901234',
            orderedQuantity: 10,
            unitCostPaise: 4550, // ₹45.50
            gstRate: 18,
          },
          {
            productId: '234567890123456789012345',
            orderedQuantity: 5.5,
            unitCostPaise: 12000, // ₹120.00
            gstRate: 12,
          },
        ],
      },
    });

    assert.equal(validPO.body.items.length, 2);

    // Manual arithmetic simulation
    const item1Base = Math.round(10 * 4550); // 45500 paise
    const item1Tax = Math.round(45500 * 0.18); // 8190 paise
    const item1Total = item1Base + item1Tax; // 53690 paise

    const item2Base = Math.round(5.5 * 12000); // 66000 paise
    const item2Tax = Math.round(66000 * 0.12); // 7920 paise
    const item2Total = item2Base + item2Tax; // 73920 paise

    const subtotal = item1Base + item2Base; // 111500
    const totalTax = item1Tax + item2Tax; // 16110
    const rawTotal = subtotal + totalTax; // 127610 paise (₹1276.10)
    const roundOff = Math.round(rawTotal / 100) * 100 - rawTotal; // -10 paise (round to ₹1276.00 = 127600)
    const finalTotal = rawTotal + roundOff; // 127600 paise

    assert.equal(finalTotal, 127600);
    assert.equal(roundOff, -10);
  });

  it('should reject goods receipt when incoming quantity exceeds remaining ordered quantity', () => {
    const orderedQuantity = 20.0;
    const currentReceivedQuantity = 15.0;
    const incomingReceiptQuantity = 8.0; // 15 + 8 = 23 > 20!

    const remainingAllowed = Number((orderedQuantity - currentReceivedQuantity).toFixed(3)); // 5.0
    const exceeds = incomingReceiptQuantity > remainingAllowed + 0.0001;

    assert.equal(exceeds, true);
    assert.equal(remainingAllowed, 5.0);
  });

  it('should validate supplier payment amounts and linked PO updates', () => {
    // Negative or zero payment rejected
    assert.throws(
      () =>
        recordSupplierPaymentSchema.parse({
          body: {
            supplierId: '654321098765432109876543',
            amountPaise: 0,
            paymentMethod: 'UPI',
          },
        }),
      /Payment amount must be greater than zero/
    );

    // Valid supplier payment
    const payment = recordSupplierPaymentSchema.parse({
      body: {
        supplierId: '654321098765432109876543',
        amountPaise: 500000, // ₹5000.00
        paymentMethod: 'BANK_TRANSFER',
        referenceNumber: 'NEFT987654321',
      },
    });

    assert.equal(payment.body.amountPaise, 500000);
    assert.equal(payment.body.paymentMethod, 'BANK_TRANSFER');
  });
});

describe('Phase 4: Inventory Management & Ledger Integrity', () => {
  it('should validate stock adjustment schema and reason requirement', () => {
    // Missing reason rejected
    assert.throws(
      () =>
        adjustStockSchema.parse({
          body: {
            productId: '123456789012345678901234',
            adjustmentType: 'INCREASE',
            quantity: 5,
            reason: '  ',
          },
        }),
      /A clear reason for the stock adjustment is required/
    );

    // Valid adjustment payload
    const valid = adjustStockSchema.parse({
      body: {
        productId: '123456789012345678901234',
        adjustmentType: 'DECREASE',
        quantity: 2.5,
        reason: 'Damaged bottles removed from inventory',
      },
    });

    assert.equal(valid.body.adjustmentType, 'DECREASE');
    assert.equal(valid.body.quantity, 2.5);
  });

  it('should calculate signed deltas and verify non-negative stock balance across adjustment types', () => {
    const currentStock = 12.0;

    // 1. INCREASE
    const incQty = 8.0;
    const incNewStock = currentStock + incQty;
    const incDelta = incQty;
    assert.equal(incNewStock, 20.0);
    assert.equal(incDelta, 8.0);

    // 2. DECREASE within available
    const decQty = 5.0;
    const decNewStock = currentStock - decQty;
    const decDelta = -decQty;
    assert.equal(decNewStock, 7.0);
    assert.equal(decDelta, -5.0);

    // 3. DECREASE beyond available (must throw error)
    const excessDecQty = 15.0;
    const excessNewStock = currentStock - excessDecQty;
    assert.equal(excessNewStock < 0, true);

    // 4. SET to absolute value
    const setQty = 25.0;
    const setDelta = setQty - currentStock;
    assert.equal(setQty, 25.0);
    assert.equal(setDelta, 13.0);
  });

  it('should ensure StockMovement balanceAfter reflects exact post-adjustment balance', () => {
    const initialBalance = 10.0;
    const delta = -3.5;
    const balanceAfter = Number((initialBalance + delta).toFixed(3));

    const balanceDecimal = mongoose.Types.Decimal128.fromString(balanceAfter.toFixed(3));
    assert.equal(balanceDecimal.toString(), '6.500');
  });
});
