import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateHomeLoanEmi } from '../src/utils/emiCalculator.js';
import {
  DEFAULT_PROPERTY_FILTERS,
  buildPropertiesSearchParams,
  parsePropertiesSearchParams,
} from '../src/utils/filterParams.js';
import { formatArea, formatINR, formatPrice } from '../src/utils/formatters.js';

describe('Phase 6 Frontend Utilities Suite', () => {
  describe('1. INR Currency Formatting', () => {
    it('formats Indian Rupee amounts with Indian numbering system grouping and Rent suffix', () => {
      assert.equal(formatINR(8500000), '₹85,00,000');
      assert.equal(formatINR(12500000), '₹1,25,00,000');
      assert.equal(formatPrice(42500000, 'Buy'), '₹4,25,00,000');
      assert.equal(formatPrice(65000, 'Rent'), '₹65,000/mo');
      assert.equal(formatArea(2650), '2,650 sq ft');
    });
  });

  describe('2. Indian Home-Loan EMI Calculator', () => {
    it('computes accurate monthly EMI, principal, and total interest in INR', () => {
      const result = calculateHomeLoanEmi({
        propertyPrice: 10000000, // ₹1,00,00,000
        downPayment: 2000000, // ₹20,00,000
        downPaymentType: 'amount',
        annualInterestRate: 8.5,
        tenureYears: 20,
      });

      assert.equal(result.isValid, true);
      assert.equal(result.principal, 8000000);
      assert.equal(result.months, 240);
      assert.equal(result.monthlyEmi, 69426);
      assert.equal(result.totalPayment, result.principal + result.totalInterest);
    });

    it('supports zero-interest loans cleanly without division-by-zero', () => {
      const result = calculateHomeLoanEmi({
        propertyPrice: 6000000,
        downPayment: 20,
        downPaymentType: 'percent',
        annualInterestRate: 0,
        tenureYears: 10,
      });

      assert.equal(result.isValid, true);
      assert.equal(result.downPaymentAmount, 1200000);
      assert.equal(result.principal, 4800000);
      assert.equal(result.monthlyEmi, 40000);
      assert.equal(result.totalInterest, 0);
      assert.equal(result.totalPayment, 4800000);
    });

    it('rejects invalid down payments and negative interest rates', () => {
      const tooMuchDown = calculateHomeLoanEmi({
        propertyPrice: 5000000,
        downPayment: 5500000,
        downPaymentType: 'amount',
        annualInterestRate: 8.5,
        tenureYears: 15,
      });
      assert.equal(tooMuchDown.isValid, false);
      assert.ok(tooMuchDown.errors.downPayment);

      const badRate = calculateHomeLoanEmi({
        propertyPrice: 5000000,
        downPayment: 1000000,
        downPaymentType: 'amount',
        annualInterestRate: -2,
        tenureYears: 15,
      });
      assert.equal(badRate.isValid, false);
      assert.ok(badRate.errors.annualInterestRate);
    });
  });

  describe('3. Advanced Search Filter Params', () => {
    it('round-trips location, minBathrooms, minArea, and maxArea filters', () => {
      const built = buildPropertiesSearchParams({
        ...DEFAULT_PROPERTY_FILTERS,
        location: 'Mumbai',
        minBathrooms: '3',
        minArea: '1800',
        maxArea: '4000',
      });
      assert.equal(
        built.toString(),
        'location=Mumbai&minBathrooms=3&minArea=1800&maxArea=4000'
      );

      const reparsed = parsePropertiesSearchParams(built);
      assert.equal(reparsed.location, 'Mumbai');
      assert.equal(reparsed.minBathrooms, '3');
      assert.equal(reparsed.minArea, '1800');
      assert.equal(reparsed.maxArea, '4000');
    });
  });
});
