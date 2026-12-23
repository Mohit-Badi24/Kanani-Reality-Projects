import mongoose from 'mongoose';
import { Invoice } from '../models/Invoice.js';
import { Product } from '../models/Product.js';
import { Customer } from '../models/Customer.js';
import { Business } from '../models/Business.js';
import { StockMovement } from '../models/StockMovement.js';
import { Payment } from '../models/Payment.js';
import { ApiError } from '../utils/ApiError.js';
import { calculateLineGST } from './gst.service.js';
import { calculateRoundOff } from '../utils/money.js';
import { getNextSequenceNumber } from './sequence.service.js';
import { runInTransaction } from '../utils/transaction.js';

/**
 * Creates an invoice, atomically decrements stock, calculates GST, and records payments.
 */
export const createInvoice = async ({
  businessId,
  userId,
  customerId = null,
  customerSnapshot: inputCustomerSnapshot = null,
  items: inputItems,
  payments: inputPayments = [],
}) => {
  return runInTransaction(async (session) => {
    // 1. Fetch Business Entity & Validate
    const business = await Business.findById(businessId).session(session);
    if (!business || !business.isActive) {
      throw ApiError.badRequest('Business profile is invalid or inactive');
    }

    // 2. Resolve Customer Snapshot & Place of Supply (POS)
    let customer = null;
    let placeOfSupplyStateCode = business.stateCode; // Default to store location (Intra-state OTC)
    let resolvedCustomerSnapshot = {
      name: 'Walk-in Customer',
      phone: '',
      gstin: '',
      placeOfSupplyStateCode: business.stateCode,
      billingAddress: null,
    };

    if (customerId) {
      customer = await Customer.findOne({ _id: customerId, businessId }).session(session);
      if (!customer) {
        throw ApiError.notFound('Customer not found');
      }
      placeOfSupplyStateCode = customer.stateCode || business.stateCode;
      resolvedCustomerSnapshot = {
        name: customer.name,
        phone: customer.phone || '',
        gstin: customer.gstin || '',
        placeOfSupplyStateCode,
        billingAddress: customer.billingAddress || null,
      };
    } else if (inputCustomerSnapshot) {
      placeOfSupplyStateCode = inputCustomerSnapshot.placeOfSupplyStateCode || business.stateCode;
      resolvedCustomerSnapshot = {
        name: inputCustomerSnapshot.name || 'Walk-in Customer',
        phone: inputCustomerSnapshot.phone || '',
        gstin: inputCustomerSnapshot.gstin || '',
        placeOfSupplyStateCode,
        billingAddress: null,
      };
    }

    // 3. Process & Recalculate Each Line Item (Never trust frontend totals)
    const processedItems = [];
    const stockMovementsToCreate = [];
    let totalTaxableValuePaise = 0;
    let totalCgstAmountPaise = 0;
    let totalSgstAmountPaise = 0;
    let totalIgstAmountPaise = 0;
    let totalTaxPaise = 0;
    let isInterStateInvoice = false;

    for (const inputItem of inputItems) {
      const product = await Product.findOne({ _id: inputItem.productId, businessId }).session(session);
      if (!product || !product.isActive) {
        throw ApiError.notFound(`Product with ID ${inputItem.productId} is invalid or inactive`);
      }

      const quantity = Number(inputItem.quantity);
      const discountPaise = Math.max(0, Math.round(inputItem.discountPaise || 0));

      // Calculate GST using authoritative backend pricing
      const lineGst = calculateLineGST({
        unitPricePaise: product.sellingPricePaise,
        quantity,
        discountPaise,
        gstRate: product.gstRate,
        isTaxInclusive: product.isTaxInclusive,
        businessRegistrationType: business.registrationType,
        businessStateCode: business.stateCode,
        placeOfSupplyStateCode,
      });

      if (lineGst.isInterState) {
        isInterStateInvoice = true;
      }

      // Convert quantity to Decimal128 for Mongoose & stock operations
      const qtyDecimal = mongoose.Types.Decimal128.fromString(quantity.toFixed(3));

      // 4. Atomic Conditional Stock Update (Prevent Overselling)
      const updatedProduct = await Product.findOneAndUpdate(
        {
          _id: product._id,
          businessId,
          currentStock: { $gte: qtyDecimal },
        },
        {
          $inc: { currentStock: mongoose.Types.Decimal128.fromString((-quantity).toFixed(3)) },
        },
        { session, new: true }
      );

      if (!updatedProduct) {
        const availableStock = parseFloat(product.currentStock.toString());
        throw ApiError.conflict(
          `Insufficient stock for '${product.name}' (SKU: ${product.sku}). Requested: ${quantity}, Available: ${availableStock}`
        );
      }

      // Stage signed stock movement with real post-update stock balance
      stockMovementsToCreate.push({
        businessId,
        productId: product._id,
        type: 'SALE',
        quantityDelta: mongoose.Types.Decimal128.fromString((-quantity).toFixed(3)),
        balanceAfter: updatedProduct.currentStock,
        performedBy: userId,
      });

      // 5. Build Immutable Line Snapshot
      processedItems.push({
        productId: product._id,
        nameSnapshot: product.name,
        skuSnapshot: product.sku,
        hsnCodeSnapshot: product.hsnCode || '',
        unitSnapshot: product.unit,
        quantity: qtyDecimal,
        returnedQuantity: mongoose.Types.Decimal128.fromString('0.000'),
        unitPricePaise: product.sellingPricePaise,
        purchaseCostPaise: product.purchasePricePaise,
        discountPaise,
        taxableValuePaise: lineGst.taxableValuePaise,
        gstRate: lineGst.gstRate,
        cgstRate: lineGst.cgstRate,
        cgstAmountPaise: lineGst.cgstAmountPaise,
        sgstRate: lineGst.sgstRate,
        sgstAmountPaise: lineGst.sgstAmountPaise,
        igstRate: lineGst.igstRate,
        igstAmountPaise: lineGst.igstAmountPaise,
        totalTaxPaise: lineGst.totalTaxPaise,
        lineTotalPaise: lineGst.lineTotalPaise,
      });

      // Accumulate totals
      totalTaxableValuePaise += lineGst.taxableValuePaise;
      totalCgstAmountPaise += lineGst.cgstAmountPaise;
      totalSgstAmountPaise += lineGst.sgstAmountPaise;
      totalIgstAmountPaise += lineGst.igstAmountPaise;
      totalTaxPaise += lineGst.totalTaxPaise;
    }

    // 6. Calculate Whole Rupee Round-Off
    const unroundedTotalPaise = totalTaxableValuePaise + totalTaxPaise;
    const { roundOffPaise, grandTotalPaise } = calculateRoundOff(unroundedTotalPaise);

    // 7. Generate Sequence Invoice Number
    const invoiceNumber = await getNextSequenceNumber(businessId, business.invoicePrefix || 'INV', session);

    // 8. Construct & Save Invoice Document
    const invoice = new Invoice({
      businessId,
      invoiceNumber,
      customerId: customer ? customer._id : null,
      customerSnapshot: resolvedCustomerSnapshot,
      businessSnapshot: {
        legalName: business.legalName,
        tradeName: business.tradeName,
        registrationType: business.registrationType,
        gstin: business.gstin || '',
        stateCode: business.stateCode,
        address: business.address,
        phone: business.phone,
      },
      isInterState: isInterStateInvoice,
      items: processedItems,
      totalTaxableValuePaise,
      totalCgstAmountPaise,
      totalSgstAmountPaise,
      totalIgstAmountPaise,
      totalTaxPaise,
      roundOffPaise,
      grandTotalPaise,
      paidAmountPaise: 0,
      refundedAmountPaise: 0,
      paymentStatus: 'UNPAID',
      status: 'COMPLETED',
      issuedBy: userId,
    });

    await invoice.save({ session });

    // 9. Record Stock Movements (Linked to Invoice)
    for (const mov of stockMovementsToCreate) {
      await StockMovement.create(
        [
          {
            ...mov,
            referenceModel: 'Invoice',
            referenceId: invoice._id,
            reason: `Sale on Invoice ${invoiceNumber}`,
          },
        ],
        { session }
      );
    }

    // 10. Process Immediate Split/Single Payments
    let totalPaidPaise = 0;
    const createdPayments = [];

    if (inputPayments.length > 0) {
      for (const p of inputPayments) {
        const paymentAmount = Math.round(p.amountPaise);
        totalPaidPaise += paymentAmount;

        const payment = new Payment({
          businessId,
          invoiceId: invoice._id,
          customerId: customer ? customer._id : null,
          type: 'PAYMENT',
          method: p.method,
          amountPaise: paymentAmount,
          referenceNumber: p.referenceNumber || '',
          note: p.note || '',
          processedBy: userId,
        });

        await payment.save({ session });
        createdPayments.push(payment);
      }

      invoice.paidAmountPaise = totalPaidPaise;
      if (totalPaidPaise >= grandTotalPaise) {
        invoice.paymentStatus = 'PAID';
      } else if (totalPaidPaise > 0) {
        invoice.paymentStatus = 'PARTIALLY_PAID';
      }
      await invoice.save({ session });
    }

    // 11. Update Customer Receivables & Total Purchases
    if (customer) {
      const unpaidBalance = Math.max(0, grandTotalPaise - totalPaidPaise);
      await Customer.updateOne(
        { _id: customer._id, businessId },
        {
          $inc: {
            totalPurchasesPaise: grandTotalPaise,
            outstandingBalancePaise: unpaidBalance,
          },
        },
        { session }
      );
    }

    return {
      invoice,
      payments: createdPayments,
    };
  });
};

/**
 * Get Paginated List of Invoices with Filters
 */
export const getInvoices = async (businessId, query = {}) => {
  const page = parseInt(query.page) || 1;
  const limit = parseInt(query.limit) || 20;
  const skip = (page - 1) * limit;

  const filter = { businessId };

  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus;
  }
  if (query.status) {
    filter.status = query.status;
  }
  if (query.customerId) {
    filter.customerId = query.customerId;
  }
  if (query.search) {
    filter.$or = [
      { invoiceNumber: { $regex: query.search, $options: 'i' } },
      { 'customerSnapshot.name': { $regex: query.search, $options: 'i' } },
      { 'customerSnapshot.phone': { $regex: query.search, $options: 'i' } },
    ];
  }

  const [invoices, totalCount] = await Promise.all([
    Invoice.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Invoice.countDocuments(filter),
  ]);

  return {
    invoices,
    meta: {
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    },
  };
};

/**
 * Get Single Invoice with Full Details & Payments
 */
export const getInvoiceById = async (businessId, invoiceId) => {
  const invoice = await Invoice.findOne({ _id: invoiceId, businessId }).lean();
  if (!invoice) {
    throw ApiError.notFound('Invoice not found');
  }

  const payments = await Payment.find({ invoiceId: invoice._id, businessId }).sort({ createdAt: 1 }).lean();

  return {
    ...invoice,
    payments,
  };
};
