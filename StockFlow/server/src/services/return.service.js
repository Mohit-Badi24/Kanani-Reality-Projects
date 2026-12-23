import mongoose from 'mongoose';
import { SalesReturn } from '../models/SalesReturn.js';
import { Invoice } from '../models/Invoice.js';
import { Product } from '../models/Product.js';
import { StockMovement } from '../models/StockMovement.js';
import { Payment } from '../models/Payment.js';
import { ApiError } from '../utils/ApiError.js';
import { getNextSequenceNumber } from './sequence.service.js';
import { runInTransaction } from '../utils/transaction.js';

/**
 * Process a physical product return, validate cumulative limits, replenish stock, and generate Credit Note.
 */
export const processSalesReturn = async ({
  businessId,
  userId,
  invoiceId,
  reason,
  items: returnItems,
  refundImmediate = false,
  refundMethod = 'CASH',
}) => {
  return runInTransaction(async (session) => {
    // 1. Fetch & Verify Invoice
    const invoice = await Invoice.findOne({ _id: invoiceId, businessId }).session(session);
    if (!invoice) {
      throw ApiError.notFound('Invoice not found');
    }

    if (invoice.status === 'CANCELLED') {
      throw ApiError.badRequest('Cannot process return against a cancelled invoice');
    }

    const processedReturnItems = [];
    let totalCreditAmountPaise = 0;

    // 2. Validate Items & Return Limits
    for (const retItem of returnItems) {
      const invoiceItem = invoice.items.id(retItem.invoiceItemId);
      if (!invoiceItem) {
        throw ApiError.notFound(`Invoice line item with ID ${retItem.invoiceItemId} does not exist on this invoice`);
      }

      const requestedQty = Number(retItem.quantity);
      const currentReturnedQty = parseFloat(invoiceItem.returnedQuantity.toString());
      const originalSoldQty = parseFloat(invoiceItem.quantity.toString());
      const maxReturnableQty = originalSoldQty - currentReturnedQty;

      if (requestedQty <= 0) {
        throw ApiError.badRequest('Return quantity must be greater than zero');
      }

      if (requestedQty > maxReturnableQty) {
        throw ApiError.badRequest(
          `Cannot return ${requestedQty} units for '${invoiceItem.nameSnapshot}'. Only ${maxReturnableQty} units remaining returnable.`
        );
      }

      // Proportional refund calculation based on original invoice item snapshot
      const itemUnitPrice = invoiceItem.unitPricePaise;
      const itemUnitDiscount = Math.round(invoiceItem.discountPaise / originalSoldQty);
      const effectiveNetPrice = Math.max(0, itemUnitPrice - itemUnitDiscount);
      const effectiveTaxPerUnit = Math.round((effectiveNetPrice * invoiceItem.gstRate) / 100);
      const lineRefundTotalPaise = Math.round((effectiveNetPrice + effectiveTaxPerUnit) * requestedQty);

      totalCreditAmountPaise += lineRefundTotalPaise;

      const returnQtyDecimal = mongoose.Types.Decimal128.fromString(requestedQty.toFixed(3));
      const maxAllowedReturnedBeforeThis = originalSoldQty - requestedQty;
      const maxAllowedDecimal = mongoose.Types.Decimal128.fromString(
        Math.max(0, maxAllowedReturnedBeforeThis).toFixed(3)
      );

      // 3. Atomically Update Invoice Item Returned Quantity with Concurrency-Safe Condition
      // Prevents concurrent return requests from exceeding original sold quantity
      const updatedInvoice = await Invoice.findOneAndUpdate(
        {
          _id: invoiceId,
          businessId,
          status: 'COMPLETED',
          items: {
            $elemMatch: {
              _id: invoiceItem._id,
              returnedQuantity: { $lte: maxAllowedDecimal },
            },
          },
        },
        {
          $inc: { 'items.$.returnedQuantity': returnQtyDecimal },
        },
        { session, new: true }
      );

      if (!updatedInvoice) {
        throw ApiError.conflict(
          `Cannot return ${requestedQty} units for '${invoiceItem.nameSnapshot}'. The return exceeds the remaining returnable quantity or was modified concurrently.`
        );
      }

      // 4. Replenish Product Stock and Capture Actual Post-Update Balance
      const updatedProduct = await Product.findOneAndUpdate(
        { _id: invoiceItem.productId, businessId },
        { $inc: { currentStock: returnQtyDecimal } },
        { session, new: true }
      );

      if (!updatedProduct) {
        throw ApiError.notFound(`Product with ID ${invoiceItem.productId} not found for stock replenishment`);
      }

      processedReturnItems.push({
        invoiceItemId: invoiceItem._id,
        productId: invoiceItem.productId,
        returnedQuantity: returnQtyDecimal,
        unitPricePaise: invoiceItem.unitPricePaise,
        unitDiscountPaise: itemUnitDiscount,
        taxRate: invoiceItem.gstRate,
        taxRefundAmountPaise: effectiveTaxPerUnit * requestedQty,
        totalCreditPaise: lineRefundTotalPaise,
        balanceAfter: updatedProduct.currentStock,
      });
    }

    // 5. Update Invoice Return Status
    const refreshedInvoice = await Invoice.findOne({ _id: invoiceId, businessId }).session(session);
    const allItemsFullyReturned = refreshedInvoice.items.every(
      (item) => parseFloat(item.returnedQuantity.toString()) >= parseFloat(item.quantity.toString())
    );

    const returnStatus = allItemsFullyReturned ? 'FULLY_RETURNED' : 'PARTIALLY_RETURNED';
    await Invoice.updateOne({ _id: invoiceId, businessId }, { $set: { returnStatus } }, { session });

    // 6. Generate Atomic Credit Note Sequence
    const creditNoteNumber = await getNextSequenceNumber(businessId, 'CN', session);

    // 7. Create SalesReturn (Credit Note) Document
    const salesReturn = new SalesReturn({
      businessId,
      creditNoteNumber,
      invoiceId: invoice._id,
      customerId: invoice.customerId,
      items: processedReturnItems,
      totalCreditAmountPaise,
      refundStatus: refundImmediate ? 'FULLY_REFUNDED' : 'PENDING',
      reason,
      processedBy: userId,
    });
    await salesReturn.save({ session });

    // 8. Record Signed Stock Movements (CUSTOMER_RETURN) with True Stock Balance
    for (const retItem of processedReturnItems) {
      await StockMovement.create(
        [
          {
            businessId,
            productId: retItem.productId,
            type: 'CUSTOMER_RETURN',
            quantityDelta: retItem.returnedQuantity, // Positive delta for stock intake
            balanceAfter: retItem.balanceAfter,
            referenceModel: 'SalesReturn',
            referenceId: salesReturn._id,
            reason: `Return on Credit Note ${creditNoteNumber}: ${reason}`,
            performedBy: userId,
          },
        ],
        { session }
      );
    }

    // 9. Optional Immediate Monetary Refund
    let refundPayment = null;
    let finalRefundedAmountPaise = refreshedInvoice.refundedAmountPaise;
    let finalRefundStatus = refreshedInvoice.refundStatus;

    if (refundImmediate) {
      refundPayment = new Payment({
        businessId,
        invoiceId: invoice._id,
        salesReturnId: salesReturn._id,
        customerId: invoice.customerId,
        type: 'REFUND',
        method: refundMethod,
        amountPaise: totalCreditAmountPaise,
        referenceNumber: `Auto-refund for ${creditNoteNumber}`,
        note: `Immediate refund on return: ${reason}`,
        processedBy: userId,
      });
      await refundPayment.save({ session });

      finalRefundedAmountPaise = refreshedInvoice.refundedAmountPaise + totalCreditAmountPaise;
      finalRefundStatus =
        finalRefundedAmountPaise >= refreshedInvoice.paidAmountPaise ? 'FULLY_REFUNDED' : 'PARTIALLY_REFUNDED';

      await Invoice.updateOne(
        { _id: invoiceId, businessId },
        {
          $set: {
            refundedAmountPaise: finalRefundedAmountPaise,
            refundStatus: finalRefundStatus,
          },
        },
        { session }
      );
    }

    return {
      salesReturn,
      invoice: {
        _id: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        returnStatus,
        refundStatus: finalRefundStatus,
        refundedAmountPaise: finalRefundedAmountPaise,
      },
      refund: refundPayment,
    };
  });
};

/**
 * Get Paginated List of Sales Returns (Credit Notes)
 */
export const getSalesReturns = async (businessId, query = {}) => {
  const page = parseInt(query.page) || 1;
  const limit = parseInt(query.limit) || 20;
  const skip = (page - 1) * limit;

  const filter = { businessId };
  if (query.invoiceId) filter.invoiceId = query.invoiceId;
  if (query.refundStatus) filter.refundStatus = query.refundStatus;

  const [returns, totalCount] = await Promise.all([
    SalesReturn.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    SalesReturn.countDocuments(filter),
  ]);

  return {
    returns,
    meta: {
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    },
  };
};

/**
 * Get Credit Note Detail by ID
 */
export const getSalesReturnById = async (businessId, returnId) => {
  const salesReturn = await SalesReturn.findOne({ _id: returnId, businessId }).lean();
  if (!salesReturn) {
    throw ApiError.notFound('Sales return record not found');
  }
  return salesReturn;
};
