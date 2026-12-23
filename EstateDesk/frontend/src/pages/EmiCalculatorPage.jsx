import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalculatorIcon } from '../components/Icons';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { InputField } from '../components/ui/FormField';
import { buttonStyles } from '../components/ui/buttonStyles';
import { calculateHomeLoanEmi } from '../utils/emiCalculator';
import { formatINR } from '../utils/formatters';

export function EmiCalculatorPage() {
  const [searchParams] = useSearchParams();
  const initialPrice = Number(searchParams.get('price'));
  const startPrice = Number.isFinite(initialPrice) && initialPrice > 0 ? initialPrice : 12500000;

  const [propertyPrice, setPropertyPrice] = useState(String(startPrice));
  const [downPaymentType, setDownPaymentType] = useState('percent'); // 'percent' | 'amount'
  const [downPayment, setDownPayment] = useState('20');
  const [annualInterestRate, setAnnualInterestRate] = useState('8.5');
  const [tenureYears, setTenureYears] = useState('20');

  const handleDownPaymentModeChange = (nextMode) => {
    if (nextMode === downPaymentType) return;
    const price = Number(propertyPrice);
    const val = Number(downPayment);
    if (Number.isFinite(price) && price > 0 && Number.isFinite(val)) {
      if (nextMode === 'amount') {
        setDownPayment(String(Math.round((price * val) / 100)));
      } else {
        setDownPayment(String(Number(((val / price) * 100).toFixed(1))));
      }
    }
    setDownPaymentType(nextMode);
  };

  const result = useMemo(
    () =>
      calculateHomeLoanEmi({
        propertyPrice,
        downPayment,
        downPaymentType,
        annualInterestRate,
        tenureYears,
      }),
    [propertyPrice, downPayment, downPaymentType, annualInterestRate, tenureYears]
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Home Loan EMI Calculator' }]} />

      <div className="mt-5 border-b border-[#DED8CA] pb-8">
        <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
          Indian Rupee Financial Planning
        </p>
        <h1 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] sm:text-5xl">
          Home Loan <span className="italic">EMI Calculator</span>
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#57595D]">
          Estimate monthly instalments, total interest outgo, and principal-to-interest ratio in
          Indian Rupees (&#8377; INR).
        </p>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-12">
        {/* Inputs */}
        <section className="space-y-6 border border-[#DED8CA] bg-white p-6 sm:p-8 lg:col-span-6">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#936F2B]">
            <CalculatorIcon className="h-4 w-4" />
            Loan Parameters
          </div>

          <InputField
            id="emi-price"
            type="number"
            min="1"
            label="Property Price (INR ₹)"
            value={propertyPrice}
            onChange={(e) => setPropertyPrice(e.target.value)}
            error={result.errors.propertyPrice}
            hint={
              Number(propertyPrice) > 0
                ? `Formatted: ${formatINR(propertyPrice)}`
                : 'Enter property valuation in INR.'
            }
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="emi-down-payment"
                className="text-xs font-semibold uppercase tracking-[0.12em] text-[#181A1C]"
              >
                Down Payment ({downPaymentType === 'percent' ? '%' : 'INR ₹'})
              </label>
              <div className="inline-flex border border-[#DED8CA] bg-[#FAF8F4] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleDownPaymentModeChange('percent')}
                  className={`px-2.5 py-1 font-medium transition ${
                    downPaymentType === 'percent'
                      ? 'bg-[#181A1C] text-[#D1B273]'
                      : 'text-[#57595D]'
                  }`}
                >
                  %
                </button>
                <button
                  type="button"
                  onClick={() => handleDownPaymentModeChange('amount')}
                  className={`px-2.5 py-1 font-medium transition ${
                    downPaymentType === 'amount'
                      ? 'bg-[#181A1C] text-[#D1B273]'
                      : 'text-[#57595D]'
                  }`}
                >
                  &#8377; INR
                </button>
              </div>
            </div>
            <input
              id="emi-down-payment"
              type="number"
              min="0"
              step={downPaymentType === 'percent' ? '0.5' : '50000'}
              value={downPayment}
              onChange={(e) => setDownPayment(e.target.value)}
              className="w-full rounded-[2px] border border-[#D4CEC0] bg-white px-3.5 py-2.5 text-sm text-[#181A1C] focus:border-[#181A1C] focus:outline-none"
            />
            {result.errors.downPayment ? (
              <p className="text-xs text-[#9B2219]">{result.errors.downPayment}</p>
            ) : (
              <p className="text-xs text-[#77746C]">
                Down Payment: {formatINR(result.downPaymentAmount)} ({result.downPaymentPercent}%)
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              id="emi-rate"
              type="number"
              min="0"
              max="30"
              step="0.1"
              label="Annual Interest Rate (%)"
              value={annualInterestRate}
              onChange={(e) => setAnnualInterestRate(e.target.value)}
              error={result.errors.annualInterestRate}
              hint="Supports 0% for interest-free schedules."
            />

            <InputField
              id="emi-tenure"
              type="number"
              min="1"
              max="40"
              step="1"
              label="Loan Tenure (Years)"
              value={tenureYears}
              onChange={(e) => setTenureYears(e.target.value)}
              error={result.errors.tenureYears}
              hint={result.isValid ? `${result.months} monthly instalments` : ''}
            />
          </div>

          <div className="border-t border-[#EBE6DC] pt-4 text-xs leading-relaxed text-[#77746C]">
            <strong className="font-semibold text-[#181A1C]">Disclaimer:</strong> Calculations are
            indicative estimates based on standard reducing-balance EMI formulas. Actual home loan
            eligibility, processing charges, and interest rates depend on the lending bank or
            housing finance institution.
          </div>
        </section>

        {/* Results & Principal vs Interest Chart */}
        <section className="space-y-6 border-t-2 border-[#181A1C] bg-white p-6 shadow-[0_8px_28px_-16px_rgba(24,26,28,0.12)] sm:p-8 lg:col-span-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#77746C]">
              Estimated Monthly Instalment
            </p>
            <p className="mt-2 font-serif text-4xl font-normal text-[#181A1C] tabular-nums sm:text-5xl">
              {result.isValid ? formatINR(result.monthlyEmi) : '—'}
              <span className="ml-1.5 text-base font-normal text-[#77746C]">/ month</span>
            </p>
          </div>

          {/* Visual Principal vs Interest Bar */}
          <div className="space-y-2 border-y border-[#EBE6DC] py-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#57595D]">
              <span>Principal ({result.principalSharePercent}%)</span>
              <span>Total Interest ({result.interestSharePercent}%)</span>
            </div>
            <div className="flex h-4 w-full overflow-hidden rounded-[2px] bg-[#EFEAE0]">
              <div
                style={{ width: `${result.isValid ? result.principalSharePercent : 50}%` }}
                className="bg-[#181A1C] transition-all duration-300"
                title="Principal Loan Amount"
              />
              <div
                style={{ width: `${result.isValid ? result.interestSharePercent : 50}%` }}
                className="bg-[#B38B41] transition-all duration-300"
                title="Total Interest Payable"
              />
            </div>
            <div className="flex items-center justify-between pt-1 text-[11px] text-[#77746C]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 bg-[#181A1C]" />
                Principal
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 bg-[#B38B41]" />
                Interest
              </span>
            </div>
          </div>

          <dl className="divide-y divide-[#EBE6DC] text-sm">
            <div className="flex items-center justify-between py-3">
              <dt className="text-[#77746C]">Loan Principal (P)</dt>
              <dd className="font-semibold text-[#181A1C] tabular-nums">
                {result.isValid ? formatINR(result.principal) : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-[#77746C]">Down Payment</dt>
              <dd className="font-medium text-[#181A1C] tabular-nums">
                {result.isValid ? formatINR(result.downPaymentAmount) : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-[#77746C]">Total Interest Payable</dt>
              <dd className="font-medium text-[#936F2B] tabular-nums">
                {result.isValid ? formatINR(result.totalInterest) : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="font-semibold text-[#181A1C]">Total Repayment (Principal + Interest)</dt>
              <dd className="font-serif text-xl font-medium text-[#181A1C] tabular-nums">
                {result.isValid ? formatINR(result.totalPayment) : '—'}
              </dd>
            </div>
          </dl>

          <div className="pt-2">
            <Link
              to="/properties?listingType=Buy"
              className={`${buttonStyles({ variant: 'primary', size: 'md' })} w-full`}
            >
              Browse Properties for Sale
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
