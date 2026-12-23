import { Payment } from '../models/Payment.js';
import { Invoice } from '../models/Invoice.js';
import { Customer } from '../models/Customer.js';
import { SalesReturn } from '../models/SalesReturn.js';
import { ApiError } from '../utils/ApiError.js';
import { runInTransaction } from '../utils/transaction.js';

/**
 * Record a payment against an unpaid or partially paid invoice
 */
export const recordPayment = async ({
  businessId,
  invoiceId,
  method,
  amountPaise,
  referenceNumber = '',
  note = '',
  userId,
}) => {
  return runInTransaction(async (session) => {
    // 1. Fetch & Lock Invoice
    const invoice = await Invoice.findOne({ _id: invoiceId, businessId }).session(session);
    if (!invoice) {
      throw ApiError.notFound('Invoice not found');
    }

    if (invoice.status === 'CANCELLED') {
      throw ApiError.badRequest('Cannot record payment against a cancelled invoice');
    }

    if (invoice.paymentStatus === 'PAID') {
      throw ApiError.badRequest('Invoice is already fully paid');
    }

    // 2. Prevent Overpayment beyond remaining balance
    const remainingBalance = invoice.grandTotalPaise - invoice.paidAmountPaise;
    if (amountPaise > remainingBalance) {
      throw ApiError.badRequest(
        `Payment amount of ₹${(amountPaise / 100).toFixed(2)} exceeds remaining due balance of ₹${(
          remainingBalance / 100
        ).toFixed(2)}`
      );
    }

    // 3. Create Payment Ledger Entry
    const payment = new Payment({
      businessId,
      invoiceId: invoice._id,
      customerId: invoice.customerId,
      type: 'PAYMENT',
      method,
      amountPaise,
      referenceNumber,
      note,
      processedBy: userId,
    });
    await payment.save({ session });

    // 4. Update Invoice Status & Paid Amount
    invoice.paidAmountPaise += amountPaise;
    if (invoice.paidAmountPaise >= invoice.grandTotalPaise) {
      invoice.paymentStatus = 'PAID';
    } else {
      invoice.paymentStatus = 'PARTIALLY_PAID';
    }
    await invoice.save({ session });

    // 5. Update Customer Outstanding Balance
    if (invoice.customerId) {
      await Customer.updateOne(
        { _id: invoice.customerId, businessId },
        { $inc: { outstandingBalancePaise: -amountPaise } },
        { session }
      );
    }

    return {
      payment,
      invoice: {
        _id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        grandTotalPaise: invoice.grandTotalPaise,
        paidAmountPaise: invoice.paidAmountPaise,
        paymentStatus: invoice.paymentStatus,
      },
    };
  });
};

/**
 * Record an outward monetary refund against an invoice or sales return
 */
export const recordRefund = async ({
  businessId,
  invoiceId,
  salesReturnId = null,
  method,
  amountPaise,
  referenceNumber = '',
  note = '',
  userId,
}) => {
  return runInTransaction(async (session) => {
    const invoice = await Invoice.findOne({ _id: invoiceId, businessId }).session(session);
    if (!invoice) {
      throw ApiError.notFound('Invoice not found');
    }

    // Validate that refund amount does not exceed net paid amount
    const maxRefundable = invoice.paidAmountPaise - invoice.refundedAmountPaise;
    if (amountPaise > maxRefundable) {
      throw ApiError.badRequest(
        `Refund amount of ₹${(amountPaise / 100).toFixed(2)} exceeds maximum refundable amount of ₹${(
          maxRefundable / 100
        ).toFixed(2)}`
      );
    }

    // If linked to SalesReturn, validate against remaining credit note balance
    let salesReturn = null;
    if (salesReturnId) {
      salesReturn = await SalesReturn.findOne({ _id: salesReturnId, businessId }).session(session);
      if (!salesReturn) {
        throw ApiError.notFound('Sales return (credit note) not found');
      }

      // Calculate existing refunds specifically linked to this salesReturnId
      const existingRefunds = await Payment.find({
        businessId,
        salesReturnId: salesReturn._id,
        type: 'REFUND',
      }).session(session);

      const alreadyRefundedPaise = existingRefunds.reduce((sum, p) => sum + p.amountPaise, 0);
      const remainingCreditPaise = salesReturn.totalCreditAmountPaise - alreadyRefundedPaise;

      if (amountPaise > remainingCreditPaise) {
        throw ApiError.badRequest(
          `Refund amount of ₹${(amountPaise / 100).toFixed(2)} exceeds remaining credit note balance of ₹${(
            remainingCreditPaise / 100
          ).toFixed(2)}`
        );
      }
    }

    // Create Refund Payment Ledger Entry
    const refundPayment = new Payment({
      businessId,
      invoiceId: invoice._id,
      salesReturnId: salesReturn ? salesReturn._id : null,
      customerId: invoice.customerId,
      type: 'REFUND',
      method,
      amountPaise,
      referenceNumber,
      note,
      processedBy: userId,
    });
    await refundPayment.save({ session });

    // Update Invoice Refund State
    invoice.refundedAmountPaise += amountPaise;
    if (invoice.refundedAmountPaise >= invoice.paidAmountPaise) {
      invoice.refundStatus = 'FULLY_REFUNDED';
    } else {
      invoice.refundStatus = 'PARTIALLY_REFUNDED';
    }
    await invoice.save({ session });

    // Update SalesReturn refund status based strictly on refunds for this specific return
    if (salesReturn) {
      const allRefundsForReturn = await Payment.find({
        businessId,
        salesReturnId: salesReturn._id,
        type: 'REFUND',
      }).session(session);

      const totalRefundedForThisReturn = allRefundsForReturn.reduce((sum, p) => sum + p.amountPaise, 0);

      salesReturn.refundStatus =
        totalRefundedForThisReturn >= salesReturn.totalCreditAmountPaise
          ? 'FULLY_REFUNDED'
          : totalRefundedForThisReturn > 0
          ? 'PARTIALLY_REFUNDED'
          : 'PENDING';

      await salesReturn.save({ session });
    }

    return {
      refund: refundPayment,
      invoice: {
        _id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        refundedAmountPaise: invoice.refundedAmountPaise,
        refundStatus: invoice.refundStatus,
      },
    };
  });
};

/**
 * Get Payment History for a Business / Invoice
 */
export const getPayments = async (businessId, query = {}) => {
  const page = parseInt(query.page) || 1;
  const limit = parseInt(query.limit) || 20;
  const skip = (page - 1) * limit;

  const filter = { businessId };
  if (query.invoiceId) filter.invoiceId = query.invoiceId;
  if (query.type) filter.type = query.type;
  if (query.method) filter.method = query.method;

  const [payments, totalCount] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Payment.countDocuments(filter),
  ]);

  return {
    payments,
    meta: {
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    },
  };
};
