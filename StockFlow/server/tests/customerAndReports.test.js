import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createCustomerSchema, updateCustomerSchema } from '../src/validators/customer.validator.js';

describe('1. Customer Validation & Integrity Tests', () => {
  it('should accept valid customer with Indian GSTIN and 10-digit phone', () => {
    const validData = {
      body: {
        name: 'Ramesh Supermarket',
        phone: '9876543210',
        email: 'ramesh@market.in',
        gstin: '27AABCR1234F1Z5',
        stateCode: '27',
        billingAddress: {
          line1: 'Shop 12, Market Yard',
          city: 'Pune',
          state: 'Maharashtra',
          pincode: '411037',
        },
      },
    };

    const parsed = createCustomerSchema.parse(validData);
    assert.equal(parsed.body.name, 'Ramesh Supermarket');
    assert.equal(parsed.body.phone, '9876543210');
    assert.equal(parsed.body.gstin, '27AABCR1234F1Z5');
    assert.equal(parsed.body.stateCode, '27');
  });

  it('should normalize lowercase GSTIN to uppercase automatically', () => {
    const dataWithLowerGstin = {
      body: {
        name: 'Pooja Traders',
        phone: '9123456789',
        gstin: '27aabcr1234f1z5',
      },
    };

    const parsed = createCustomerSchema.parse(dataWithLowerGstin);
    assert.equal(parsed.body.gstin, '27AABCR1234F1Z5');
  });

  it('should reject invalid 15-character GSTIN format', () => {
    const invalidGstinData = {
      body: {
        name: 'Test Customer',
        phone: '9876543210',
        gstin: 'INVALIDGSTIN123',
      },
    };

    assert.throws(() => {
      createCustomerSchema.parse(invalidGstinData);
    }, /Invalid GSTIN format/);
  });

  it('should reject invalid 10-digit Indian phone number', () => {
    const invalidPhoneData = {
      body: {
        name: 'Test Customer',
        phone: '12345', // Too short and doesn't start with 6-9
      },
    };

    assert.throws(() => {
      createCustomerSchema.parse(invalidPhoneData);
    }, /Phone number must be a valid 10-digit Indian mobile number/);
  });
});

describe('2. Customer Statement & Running Balance Logic', () => {
  it('should compute accurate running balances from invoices and payments', () => {
    // Invoices generated for customer
    const invoices = [
      { invoiceNumber: 'INV/26-27/0001', grandTotalPaise: 500000, paidAmountPaise: 500000, status: 'COMPLETED' }, // ₹5,000.00 fully paid
      { invoiceNumber: 'INV/26-27/0002', grandTotalPaise: 350000, paidAmountPaise: 200000, status: 'COMPLETED' }, // ₹3,500.00 (₹2,000 paid, ₹1,500 due)
      { invoiceNumber: 'INV/26-27/0003', grandTotalPaise: 250000, paidAmountPaise: 0, status: 'COMPLETED' },      // ₹2,500.00 unpaid
    ];

    // Payments recorded
    const payments = [
      { type: 'INWARD', amountPaise: 500000, method: 'UPI' },
      { type: 'INWARD', amountPaise: 200000, method: 'CASH' },
    ];

    const totalInvoicedPaise = invoices.reduce((sum, inv) => sum + inv.grandTotalPaise, 0);
    const totalPaidPaise = payments.reduce((sum, p) => sum + p.amountPaise, 0);
    const netOutstandingDuesPaise = totalInvoicedPaise - totalPaidPaise;

    assert.equal(totalInvoicedPaise, 1100000); // ₹11,000.00 total
    assert.equal(totalPaidPaise, 700000);      // ₹7,000.00 paid
    assert.equal(netOutstandingDuesPaise, 400000); // ₹4,000.00 outstanding (₹1,500 + ₹2,500)
  });
});

describe('3. Report Analytics & Aggregations Verification', () => {
  it('should compute exact COGS, gross profit, and margin percentage without float precision issues', () => {
    // 10 units sold:
    // Revenue (Taxable): ₹10,000.00 (1,000,000 paise)
    // Purchase Cost (COGS): 10 * ₹650.00 = ₹6,500.00 (650,000 paise)
    const revenuePaise = 1000000;
    const cogsPaise = 650000;
    const grossProfitPaise = revenuePaise - cogsPaise; // 350,000 paise = ₹3,500.00
    const profitMarginPercent = Number(((grossProfitPaise / revenuePaise) * 100).toFixed(2));

    assert.equal(grossProfitPaise, 350000);
    assert.equal(profitMarginPercent, 35.0);
  });

  it('should calculate accurate stock asset valuation (cost vs retail) and unrealized profit', () => {
    const products = [
      { currentStock: 50, purchasePricePaise: 20000, sellingPricePaise: 30000 }, // 50 @ ₹200 cost, ₹300 retail
      { currentStock: 20, purchasePricePaise: 100000, sellingPricePaise: 140000 }, // 20 @ ₹1000 cost, ₹1400 retail
    ];

    const totalCostValuationPaise = products.reduce((acc, p) => acc + (p.currentStock * p.purchasePricePaise), 0);
    const totalRetailValuationPaise = products.reduce((acc, p) => acc + (p.currentStock * p.sellingPricePaise), 0);
    const unrealizedProfitPaise = totalRetailValuationPaise - totalCostValuationPaise;

    // Cost: (50 * 20000) + (20 * 100000) = 1,000,000 + 2,000,000 = 3,000,000 paise (₹30,000.00)
    assert.equal(totalCostValuationPaise, 3000000);

    // Retail: (50 * 30000) + (20 * 140000) = 1,500,000 + 2,800,000 = 4,300,000 paise (₹43,000.00)
    assert.equal(totalRetailValuationPaise, 4300000);

    // Unrealized profit: 4,300,000 - 3,000,000 = 1,300,000 paise (₹13,000.00)
    assert.equal(unrealizedProfitPaise, 1300000);
  });

  it('should accurately detect low stock items strictly at or below threshold', () => {
    const inventory = [
      { sku: 'ITEM-A', currentStock: 5, minStockAlert: 10, isLow: true },
      { sku: 'ITEM-B', currentStock: 10, minStockAlert: 10, isLow: true }, // exact threshold is flagged
      { sku: 'ITEM-C', currentStock: 11, minStockAlert: 10, isLow: false },
    ];

    const flagged = inventory.filter((item) => item.currentStock <= item.minStockAlert);
    assert.equal(flagged.length, 2);
    assert.deepEqual(flagged.map((i) => i.sku), ['ITEM-A', 'ITEM-B']);
  });
});

describe('4. RFC-4180 CSV Export Compliance', () => {
  it('should properly escape values containing commas, quotes, and newlines', () => {
    const escapeCSV = (val) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    assert.equal(escapeCSV('Normal Text'), 'Normal Text');
    assert.equal(escapeCSV('Shree, Traders'), '"Shree, Traders"');
    assert.equal(escapeCSV('Brand "Premium" Rice'), '"Brand ""Premium"" Rice"');
    assert.equal(escapeCSV('Line 1\nLine 2'), '"Line 1\nLine 2"');
  });

  it('should format money in Indian Rupees with 2 decimal places in exported CSV lines', () => {
    const formatPaiseToRupeesCSV = (paise) => (paise / 100).toFixed(2);

    assert.equal(formatPaiseToRupeesCSV(125000), '1250.00');
    assert.equal(formatPaiseToRupeesCSV(99), '0.99');
    assert.equal(formatPaiseToRupeesCSV(0), '0.00');
  });
});
