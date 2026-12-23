/**
 * Computes Indian Home-Loan EMI breakdown.
 * Handles zero-interest edge case safely: when annualRate === 0, EMI = P / n.
 */
export const calculateHomeLoanEmi = ({
  propertyPrice,
  downPayment,
  downPaymentType = 'amount',
  annualInterestRate,
  tenureYears,
}) => {
  const price = Number(propertyPrice);
  const rawDown = Number(downPayment);
  const rate = Number(annualInterestRate);
  const years = Number(tenureYears);

  const errors = {};

  if (!Number.isFinite(price) || price <= 0) {
    errors.propertyPrice = 'Enter a valid property price in INR greater than 0.';
  }

  let downPaymentAmount = 0;
  if (downPaymentType === 'percent') {
    if (!Number.isFinite(rawDown) || rawDown < 0 || rawDown >= 100) {
      errors.downPayment = 'Down payment percentage must be between 0% and 99%.';
    } else if (Number.isFinite(price) && price > 0) {
      downPaymentAmount = Math.round((price * rawDown) / 100);
    }
  } else {
    if (!Number.isFinite(rawDown) || rawDown < 0) {
      errors.downPayment = 'Down payment cannot be negative.';
    } else if (Number.isFinite(price) && price > 0 && rawDown >= price) {
      errors.downPayment = 'Down payment must be less than the property price.';
    } else {
      downPaymentAmount = Math.round(rawDown);
    }
  }

  if (!Number.isFinite(rate) || rate < 0 || rate > 30) {
    errors.annualInterestRate = 'Annual interest rate must be between 0% and 30%.';
  }

  if (!Number.isFinite(years) || years < 1 || years > 40) {
    errors.tenureYears = 'Loan tenure must be between 1 and 40 years.';
  }

  if (Object.keys(errors).length > 0) {
    return {
      isValid: false,
      errors,
      principal: 0,
      downPaymentAmount: 0,
      downPaymentPercent: 0,
      monthlyEmi: 0,
      totalPayment: 0,
      totalInterest: 0,
      months: 0,
      principalSharePercent: 0,
      interestSharePercent: 0,
    };
  }

  const principal = Math.max(0, Math.round(price - downPaymentAmount));
  const months = Math.round(years * 12);
  const monthlyRate = rate / 12 / 100;

  let exactMonthlyEmi = 0;
  if (monthlyRate === 0) {
    exactMonthlyEmi = principal / months;
  } else {
    const compoundFactor = Math.pow(1 + monthlyRate, months);
    exactMonthlyEmi = (principal * monthlyRate * compoundFactor) / (compoundFactor - 1);
  }

  const totalPayment = Math.round(exactMonthlyEmi * months);
  const totalInterest = Math.max(0, totalPayment - principal);
  const monthlyEmi = Math.round(exactMonthlyEmi);
  const downPaymentPercent = price > 0 ? Number(((downPaymentAmount / price) * 100).toFixed(1)) : 0;

  const principalSharePercent =
    totalPayment > 0 ? Number(((principal / totalPayment) * 100).toFixed(1)) : 100;
  const interestSharePercent =
    totalPayment > 0 ? Number((100 - principalSharePercent).toFixed(1)) : 0;

  return {
    isValid: true,
    errors: {},
    principal,
    downPaymentAmount,
    downPaymentPercent,
    monthlyEmi,
    totalPayment,
    totalInterest,
    months,
    principalSharePercent,
    interestSharePercent,
  };
};
