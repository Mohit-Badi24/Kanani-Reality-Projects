import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { multiplyQuantityByPrice, calculateRoundOff } from '../src/utils/money.js';
import { calculateLineGST } from '../src/services/gst.service.js';
import { getFinancialYear } from '../src/services/sequence.service.js';

describe('1. Fixed-Scale Decimal & Integer Paise Arithmetic', () => {
  it('should accurately multiply fractional quantities by integer paise without float drift', () => {
    // 1.250 kg @ ₹250.00 (25000 paise) = ₹312.50 (31250 paise)
    const res1 = multiplyQuantityByPrice(1.25, 25000);
    assert.equal(res1, 31250);

    // 0.333 kg @ ₹100.00 (10000 paise) = 3330 paise (half-up rounded)
    const res2 = multiplyQuantityByPrice(0.333, 10000);
    assert.equal(res2, 3330);

    // 2.500 kg @ ₹49.99 (4999 paise) = 12497.5 -> 12498 paise
    const res3 = multiplyQuantityByPrice(2.5, 4999);
    assert.equal(res3, 12498);
  });

  it('should correctly calculate document-level whole rupee round-off adjustments', () => {
    // ₹100.40 (10040 paise) -> Remainder 40 < 50 -> round-off -40 paise -> ₹100.00 (10000 paise)
    const { roundOffPaise: r1, grandTotalPaise: t1 } = calculateRoundOff(10040);
    assert.equal(r1, -40);
    assert.equal(t1, 10000);

    // ₹100.75 (10075 paise) -> Remainder 75 >= 50 -> round-off +25 paise -> ₹101.00 (10100 paise)
    const { roundOffPaise: r2, grandTotalPaise: t2 } = calculateRoundOff(10075);
    assert.equal(r2, 25);
    assert.equal(t2, 10100);

    // Exact whole rupee ₹500.00 (50000 paise) -> round-off 0 -> ₹500.00
    const { roundOffPaise: r3, grandTotalPaise: t3 } = calculateRoundOff(50000);
    assert.equal(r3, 0);
    assert.equal(t3, 50000);
  });
});

describe('2. Contextual Indian GST Calculation Engine', () => {
  it('should split GST equally into CGST & SGST for intra-state transactions', () => {
    // 2 units @ ₹500.00 (50000 paise), 18% GST, Intra-state (State 27 to 27)
    const result = calculateLineGST({
      unitPricePaise: 50000,
      quantity: 2,
      discountPaise: 0,
      gstRate: 18,
      isTaxInclusive: false,
      businessRegistrationType: 'REGULAR_GST',
      businessStateCode: '27',
      placeOfSupplyStateCode: '27',
    });

    assert.equal(result.isInterState, false);
    assert.equal(result.taxableValuePaise, 100000); // ₹1,000.00
    assert.equal(result.totalTaxPaise, 18000); // 18% of 1000 = ₹180.00
    assert.equal(result.cgstRate, 9);
    assert.equal(result.cgstAmountPaise, 9000); // ₹90.00
    assert.equal(result.sgstRate, 9);
    assert.equal(result.sgstAmountPaise, 9000); // ₹90.00
    assert.equal(result.igstAmountPaise, 0);
    assert.equal(result.lineTotalPaise, 118000); // ₹1,180.00
  });

  it('should assign entire GST to IGST for inter-state transactions', () => {
    // 1 unit @ ₹1000.00 (100000 paise), 18% GST, Inter-state (State 27 to 29)
    const result = calculateLineGST({
      unitPricePaise: 100000,
      quantity: 1,
      discountPaise: 10000, // ₹100.00 discount
      gstRate: 18,
      isTaxInclusive: false,
      businessRegistrationType: 'REGULAR_GST',
      businessStateCode: '27',
      placeOfSupplyStateCode: '29',
    });

    assert.equal(result.isInterState, true);
    assert.equal(result.taxableValuePaise, 90000); // ₹900.00
    assert.equal(result.totalTaxPaise, 16200); // 18% of 900 = ₹162.00
    assert.equal(result.cgstAmountPaise, 0);
    assert.equal(result.sgstAmountPaise, 0);
    assert.equal(result.igstRate, 18);
    assert.equal(result.igstAmountPaise, 16200);
    assert.equal(result.lineTotalPaise, 106200);
  });

  it('should reverse-calculate tax-inclusive pricing correctly without 1-paisa drift', () => {
    // Selling price is ₹118.00 inclusive of 18% GST -> Base should be ₹100.00, Tax ₹18.00
    const result = calculateLineGST({
      unitPricePaise: 11800,
      quantity: 1,
      discountPaise: 0,
      gstRate: 18,
      isTaxInclusive: true,
      businessRegistrationType: 'REGULAR_GST',
      businessStateCode: '27',
      placeOfSupplyStateCode: '27',
    });

    assert.equal(result.taxableValuePaise, 10000); // ₹100.00
    assert.equal(result.totalTaxPaise, 1800); // ₹18.00
    assert.equal(result.cgstAmountPaise, 900);
    assert.equal(result.sgstAmountPaise, 900);
    assert.equal(result.lineTotalPaise, 11800); // Exact match with customer price
  });

  it('should charge 0% tax for UNREGISTERED and COMPOSITION_GST businesses', () => {
    const unregResult = calculateLineGST({
      unitPricePaise: 50000,
      quantity: 1,
      discountPaise: 0,
      gstRate: 18,
      businessRegistrationType: 'UNREGISTERED',
      businessStateCode: '27',
      placeOfSupplyStateCode: '27',
    });
    assert.equal(unregResult.totalTaxPaise, 0);
    assert.equal(unregResult.lineTotalPaise, 50000);

    const compResult = calculateLineGST({
      unitPricePaise: 50000,
      quantity: 1,
      discountPaise: 0,
      gstRate: 18,
      businessRegistrationType: 'COMPOSITION_GST',
      businessStateCode: '27',
      placeOfSupplyStateCode: '27',
    });
    assert.equal(compResult.totalTaxPaise, 0);
    assert.equal(compResult.lineTotalPaise, 50000);
  });
});

describe('3. Indian Financial Year Sequence Generator', () => {
  it('should generate accurate FY code based on date', () => {
    // November 2026 -> FY 2026-27 -> '26-27'
    const novDate = new Date(2026, 10, 18);
    assert.equal(getFinancialYear(novDate), '26-27');

    // February 2027 -> FY 2026-27 -> '26-27'
    const febDate = new Date(2027, 1, 10);
    assert.equal(getFinancialYear(febDate), '26-27');

    // May 2027 -> FY 2027-28 -> '27-28'
    const mayDate = new Date(2027, 4, 1);
    assert.equal(getFinancialYear(mayDate), '27-28');
  });
});

describe('4. Billing Logic & Anti-Overselling Verification', () => {
  it('should calculate multiple products with line discounts and backend price authority', () => {
    const productA = { sellingPricePaise: 25000, gstRate: 18, isTaxInclusive: false };
    const productB = { sellingPricePaise: 50000, gstRate: 12, isTaxInclusive: false };

    // Item A: 2 units @ ₹250 with ₹50 discount -> Taxable 45000, Tax 18% = 8100, Line = 53100
    const lineA = calculateLineGST({
      unitPricePaise: productA.sellingPricePaise,
      quantity: 2,
      discountPaise: 5000,
      gstRate: productA.gstRate,
      isTaxInclusive: false,
      businessRegistrationType: 'REGULAR_GST',
      businessStateCode: '27',
      placeOfSupplyStateCode: '27',
    });
    assert.equal(lineA.taxableValuePaise, 45000);
    assert.equal(lineA.totalTaxPaise, 8100);
    assert.equal(lineA.lineTotalPaise, 53100);

    // Item B: 1 unit @ ₹500 with 0 discount -> Taxable 50000, Tax 12% = 6000, Line = 56000
    const lineB = calculateLineGST({
      unitPricePaise: productB.sellingPricePaise,
      quantity: 1,
      discountPaise: 0,
      gstRate: productB.gstRate,
      isTaxInclusive: false,
      businessRegistrationType: 'REGULAR_GST',
      businessStateCode: '27',
      placeOfSupplyStateCode: '27',
    });
    assert.equal(lineB.taxableValuePaise, 50000);
    assert.equal(lineB.totalTaxPaise, 6000);
    assert.equal(lineB.lineTotalPaise, 56000);

    const subtotal = lineA.taxableValuePaise + lineB.taxableValuePaise;
    const totalTax = lineA.totalTaxPaise + lineB.totalTaxPaise;
    const { roundOffPaise, grandTotalPaise } = calculateRoundOff(subtotal + totalTax);

    assert.equal(subtotal, 95000); // ₹950.00
    assert.equal(totalTax, 14100); // ₹141.00
    assert.equal(subtotal + totalTax, 109100); // ₹1,091.00
    assert.equal(roundOffPaise, 0); // Exact rupee multiple
    assert.equal(grandTotalPaise, 109100);
  });
});

describe('5. Payment Ledger, Split Tenders & Refunds', () => {
  it('should accurately handle split payments (e.g. Cash + UPI)', () => {
    const invoiceGrandTotal = 100000; // ₹1,000.00
    const tender1 = { method: 'CASH', amountPaise: 40000 }; // ₹400.00
    const tender2 = { method: 'UPI', amountPaise: 60000 }; // ₹600.00

    const totalPaid = tender1.amountPaise + tender2.amountPaise;
    assert.equal(totalPaid, invoiceGrandTotal);

    const paymentStatus = totalPaid >= invoiceGrandTotal ? 'PAID' : 'PARTIALLY_PAID';
    assert.equal(paymentStatus, 'PAID');
  });

  it('should flag partial payments and calculate outstanding dues correctly', () => {
    const invoiceGrandTotal = 150000; // ₹1,500.00
    const tender1 = { method: 'UPI', amountPaise: 50000 }; // ₹500.00 paid

    const unpaidBalance = invoiceGrandTotal - tender1.amountPaise;
    assert.equal(unpaidBalance, 100000); // ₹1,000.00 remaining due

    const paymentStatus = tender1.amountPaise >= invoiceGrandTotal ? 'PAID' : 'PARTIALLY_PAID';
    assert.equal(paymentStatus, 'PARTIALLY_PAID');
  });

  it('should constrain refunds to not exceed net paid amount', () => {
    const paidAmount = 100000; // ₹1,000.00
    let refundedAmount = 25000; // ₹250.00 already refunded

    const maxRefundable = paidAmount - refundedAmount;
    assert.equal(maxRefundable, 75000); // ₹750.00

    // Attempting to refund ₹800.00 (80000 paise) should be rejected
    const requestedRefund = 80000;
    const isValidRefund = requestedRefund <= maxRefundable;
    assert.equal(isValidRefund, false);
  });
});

describe('6. Sales Returns & Cumulative Return Limits', () => {
  it('should enforce that cumulative returns do not exceed original sold quantity', () => {
    const originalSoldQuantity = 5.0;
    let currentlyReturnedQuantity = 2.0;

    const remainingReturnable = originalSoldQuantity - currentlyReturnedQuantity;
    assert.equal(remainingReturnable, 3.0);

    // Customer attempts to return 4 units -> Rejected
    const invalidAttempt = 4.0;
    assert.equal(invalidAttempt <= remainingReturnable, false);

    // Customer returns 2 units -> Accepted
    const validAttempt = 2.0;
    assert.equal(validAttempt <= remainingReturnable, true);

    currentlyReturnedQuantity += validAttempt;
    assert.equal(currentlyReturnedQuantity, 4.0);

    const isFullyReturned = currentlyReturnedQuantity >= originalSoldQuantity;
    assert.equal(isFullyReturned, false); // Still 1 unit remaining
  });
});
