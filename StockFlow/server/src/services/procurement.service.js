import mongoose from 'mongoose';
import { PurchaseOrder } from '../models/PurchaseOrder.js';
import { GoodsReceipt } from '../models/GoodsReceipt.js';
import { Supplier } from '../models/Supplier.js';
import { SupplierPayment } from '../models/SupplierPayment.js';
import { Product } from '../models/Product.js';
import { StockMovement } from '../models/StockMovement.js';
import { ApiError } from '../utils/ApiError.js';
import { runInTransaction } from '../utils/transaction.js';
import { getNextSequenceNumber } from './sequence.service.js';
import { escapeRegex } from '../utils/regex.js';

// ==========================================
// 1. PURCHASE ORDERS
// ==========================================

export const createPurchaseOrder = async ({
  businessId,
  userId,
  supplierId,
  items,
  expectedDeliveryDate,
  notes,
}) => {
  const supplier = await Supplier.findOne({ _id: supplierId, businessId, isActive: true });
  if (!supplier) {
    throw ApiError.notFound('Supplier not found or inactive');
  }

  // Validate products and compute totals
  const productIds = items.map((i) => i.productId);
  const products = await Product.find({ _id: { $in: productIds }, businessId, isActive: true });
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  let subtotalPaise = 0;
  let taxAmountPaise = 0;

  const poItems = items.map((item) => {
    const product = productMap.get(item.productId.toString());
    if (!product) {
      throw ApiError.badRequest(`Product with ID ${item.productId} not found or inactive in this store`);
    }

    const qty = Number(item.orderedQuantity);
    if (qty <= 0) {
      throw ApiError.badRequest(`Ordered quantity must be greater than zero for product ${product.name}`);
    }

    const unitCost = parseInt(item.unitCostPaise, 10);
    const gstRate = Number(item.gstRate ?? product.gstRate ?? 0);

    const lineBase = Math.round(qty * unitCost);
    const lineTax = Math.round(lineBase * (gstRate / 100));
    const lineTotal = lineBase + lineTax;

    subtotalPaise += lineBase;
    taxAmountPaise += lineTax;

    return {
      productId: product._id,
      productName: product.name,
      sku: product.sku,
      unit: product.unit || 'PCS',
      orderedQuantity: mongoose.Types.Decimal128.fromString(qty.toFixed(3)),
      totalReceivedQuantity: mongoose.Types.Decimal128.fromString('0.000'),
      unitCostPaise: unitCost,
      gstRate,
      taxAmountPaise: lineTax,
      lineTotalPaise: lineTotal,
    };
  });

  const rawTotalPaise = subtotalPaise + taxAmountPaise;
  const roundOffPaise = Math.round(rawTotalPaise / 100) * 100 - rawTotalPaise;
  const totalAmountPaise = rawTotalPaise + roundOffPaise;

  const orderNumber = await getNextSequenceNumber(businessId, 'PO');

  const purchaseOrder = new PurchaseOrder({
    businessId,
    supplierId,
    orderNumber,
    items: poItems,
    subtotalPaise,
    taxAmountPaise,
    roundOffPaise,
    totalAmountPaise,
    status: 'ORDERED',
    paymentStatus: 'UNPAID',
    paidAmountPaise: 0,
    expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate) : undefined,
    notes: notes ? notes.trim() : '',
    orderedBy: userId,
  });

  return await purchaseOrder.save();
};

export const getPurchaseOrders = async (businessId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = { businessId };
  if (query.supplierId) {
    filter.supplierId = query.supplierId;
  }
  if (query.status) {
    filter.status = query.status;
  }
  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus;
  }
  if (query.search) {
    filter.orderNumber = { $regex: escapeRegex(query.search), $options: 'i' };
  }

  const [orders, totalCount] = await Promise.all([
    PurchaseOrder.find(filter)
      .populate('supplierId', 'companyName phone email gstin')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PurchaseOrder.countDocuments(filter),
  ]);

  return {
    orders,
    meta: {
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    },
  };
};

export const getPurchaseOrderById = async (businessId, orderId) => {
  const order = await PurchaseOrder.findOne({ _id: orderId, businessId })
    .populate('supplierId', 'companyName contactPerson phone email gstin address')
    .populate('orderedBy', 'name email')
    .lean();

  if (!order) {
    throw ApiError.notFound('Purchase Order not found');
  }

  return order;
};

// ==========================================
// 2. GOODS RECEIPTS (GRN)
// ==========================================

export const processGoodsReceipt = async ({
  businessId,
  userId,
  purchaseOrderId,
  vendorChallanOrInvoiceNumber,
  notes,
  itemsReceived,
}) => {
  return await runInTransaction(async (session) => {
    // 1. Find PO
    const po = await PurchaseOrder.findOne({ _id: purchaseOrderId, businessId }).session(session);
    if (!po) {
      throw ApiError.notFound('Purchase Order not found');
    }

    if (po.status === 'CANCELLED') {
      throw ApiError.badRequest('Cannot receive goods against a cancelled Purchase Order');
    }
    if (po.status === 'RECEIVED') {
      throw ApiError.badRequest('Purchase Order is already fully received');
    }

    const supplier = await Supplier.findOne({ _id: po.supplierId, businessId }).session(session);
    if (!supplier) {
      throw ApiError.notFound('Supplier associated with this Purchase Order was not found');
    }

    // Pre-determine if this incoming receipt completes all remaining items on the PO
    const incomingMap = new Map();
    for (const inc of itemsReceived) {
      const pid = inc.productId.toString();
      incomingMap.set(pid, (incomingMap.get(pid) || 0) + Number(inc.receivedQuantity));
    }

    const allItemsCompleted = po.items.every((item) => {
      const incomingQty = incomingMap.get(item.productId.toString()) || 0;
      const currentReceived = Number(item.totalReceivedQuantity.toString());
      const ordered = Number(item.orderedQuantity.toString());
      return currentReceived + incomingQty >= ordered - 0.0001;
    });

    // Pre-generate GoodsReceipt ID for immediate direct referencing in StockMovement
    const goodsReceiptId = new mongoose.Types.ObjectId();

    // 2. Validate receipt items against PO items and perform cumulative tax/cost allocation
    const receiptItemsToSave = [];
    let totalReceivedCostPaise = 0;

    for (const incoming of itemsReceived) {
      const incomingQty = Number(incoming.receivedQuantity);
      if (incomingQty <= 0) {
        throw ApiError.badRequest('Received quantity must be greater than zero');
      }

      const poItem = po.items.find((i) => i.productId.toString() === incoming.productId.toString());
      if (!poItem) {
        throw ApiError.badRequest(
          `Product ID ${incoming.productId} does not exist in Purchase Order ${po.orderNumber}`
        );
      }

      const currentReceived = Number(poItem.totalReceivedQuantity.toString());
      const ordered = Number(poItem.orderedQuantity.toString());
      const remainingAllowed = Number((ordered - currentReceived).toFixed(3));

      if (incomingQty > remainingAllowed + 0.0001) {
        throw ApiError.badRequest(
          `Cannot receive ${incomingQty} units of '${poItem.productName}'. Only ${remainingAllowed} units remaining to receive on PO.`
        );
      }

      // Concurrency-safe atomic conditional increment on PO item
      // Ensures no race condition can push totalReceivedQuantity above orderedQuantity
      const maxAllowedPrevious = mongoose.Types.Decimal128.fromString(
        (ordered - incomingQty + 0.0001).toFixed(3)
      );
      const incomingQtyDecimal = mongoose.Types.Decimal128.fromString(incomingQty.toFixed(3));

      const updatedPo = await PurchaseOrder.findOneAndUpdate(
        {
          _id: po._id,
          businessId,
          items: {
            $elemMatch: {
              _id: poItem._id,
              totalReceivedQuantity: { $lte: maxAllowedPrevious },
            },
          },
        },
        {
          $inc: { 'items.$.totalReceivedQuantity': incomingQtyDecimal },
        },
        { new: true, session }
      );

      if (!updatedPo) {
        throw ApiError.conflict(
          `Concurrent receipt detected for product '${poItem.productName}'. Exceeds ordered balance.`
        );
      }

      // Cumulative Allocation calculation:
      // Guarantees zero tax rounding drift across any number of partial receipts
      const cumReceived = currentReceived + incomingQty;
      const isLineComplete = cumReceived >= ordered - 0.0001;

      const orderedBase = Math.round(ordered * poItem.unitCostPaise);
      const orderedTax = poItem.taxAmountPaise;

      let prevBase = 0;
      let prevTax = 0;
      if (currentReceived > 0) {
        prevBase = Math.round(currentReceived * poItem.unitCostPaise);
        prevTax = Math.round(prevBase * (poItem.gstRate / 100));
      }

      let cumBase = 0;
      let cumTax = 0;
      if (isLineComplete) {
        cumBase = orderedBase;
        cumTax = orderedTax;
      } else {
        cumBase = Math.round(cumReceived * poItem.unitCostPaise);
        cumTax = Math.round(cumBase * (poItem.gstRate / 100));
      }

      const incBase = cumBase - prevBase;
      const incTax = cumTax - prevTax;
      const incLineTotal = incBase + incTax;

      totalReceivedCostPaise += incLineTotal;

      // Update Product currentStock atomically
      const updatedProduct = await Product.findOneAndUpdate(
        { _id: poItem.productId, businessId },
        { $inc: { currentStock: incomingQtyDecimal } },
        { new: true, session }
      );

      if (!updatedProduct) {
        throw ApiError.notFound(`Product '${poItem.productName}' not found`);
      }

      // Record StockMovement ledger with direct referenceId
      await StockMovement.create(
        [
          {
            businessId,
            productId: poItem.productId,
            type: 'GOODS_RECEIPT',
            quantityDelta: incomingQtyDecimal,
            balanceAfter: updatedProduct.currentStock,
            referenceModel: 'GoodsReceipt',
            referenceId: goodsReceiptId,
            reason: `GRN received against PO ${po.orderNumber}`,
            performedBy: userId,
          },
        ],
        { session }
      );

      receiptItemsToSave.push({
        productId: poItem.productId,
        productName: poItem.productName,
        sku: poItem.sku,
        unit: poItem.unit,
        receivedQuantity: incomingQtyDecimal,
        unitCostPaise: poItem.unitCostPaise,
        totalCostPaise: incLineTotal,
      });
    }

    // 3. If this receipt completes all items in the PO, allocate the document-level round-off adjustment exactly once
    if (allItemsCompleted && po.roundOffPaise) {
      totalReceivedCostPaise += po.roundOffPaise;
    }

    // 4. Generate GRN sequence
    const receiptNumber = await getNextSequenceNumber(businessId, 'GRN', session);

    // 5. Create GoodsReceipt
    const goodsReceipt = new GoodsReceipt({
      _id: goodsReceiptId,
      businessId,
      receiptNumber,
      purchaseOrderId: po._id,
      supplierId: po.supplierId,
      vendorChallanOrInvoiceNumber: vendorChallanOrInvoiceNumber ? vendorChallanOrInvoiceNumber.trim() : '',
      itemsReceived: receiptItemsToSave,
      totalReceivedCostPaise,
      receivedDate: new Date(),
      receivedBy: userId,
      notes: notes ? notes.trim() : '',
    });

    await goodsReceipt.save({ session });

    // 6. Update PO overall status (PARTIALLY_RECEIVED vs RECEIVED) atomically
    await PurchaseOrder.updateOne(
      { _id: po._id, businessId },
      { $set: { status: allItemsCompleted ? 'RECEIVED' : 'PARTIALLY_RECEIVED' } },
      { session }
    );

    // 7. Update Supplier outstanding balance (positive balance represents recognized payable liability)
    supplier.outstandingBalancePaise += totalReceivedCostPaise;
    await supplier.save({ session });

    return goodsReceipt;
  });
};

export const getGoodsReceipts = async (businessId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = { businessId };
  if (query.purchaseOrderId) {
    filter.purchaseOrderId = query.purchaseOrderId;
  }
  if (query.supplierId) {
    filter.supplierId = query.supplierId;
  }
  if (query.search) {
    filter.receiptNumber = { $regex: escapeRegex(query.search), $options: 'i' };
  }

  const [receipts, totalCount] = await Promise.all([
    GoodsReceipt.find(filter)
      .populate('purchaseOrderId', 'orderNumber status')
      .populate('supplierId', 'companyName phone')
      .populate('receivedBy', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    GoodsReceipt.countDocuments(filter),
  ]);

  return {
    receipts,
    meta: {
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
    },
  };
};

export const getGoodsReceiptById = async (businessId, receiptId) => {
  const receipt = await GoodsReceipt.findOne({ _id: receiptId, businessId })
    .populate('purchaseOrderId', 'orderNumber totalAmountPaise status')
    .populate('supplierId', 'companyName contactPerson phone email gstin address')
    .populate('receivedBy', 'name email')
    .lean();

  if (!receipt) {
    throw ApiError.notFound('Goods Receipt Note not found');
  }

  return receipt;
};

// ==========================================
// 3. SUPPLIER PAYMENTS
// ==========================================

export const recordSupplierPayment = async ({
  businessId,
  userId,
  supplierId,
  purchaseOrderId,
  amountPaise,
  paymentMethod,
  referenceNumber,
  notes,
  paymentDate,
}) => {
  return await runInTransaction(async (session) => {
    // 1. Validate payment method
    const validMethods = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE'];
    if (!validMethods.includes(paymentMethod)) {
      throw ApiError.badRequest(`Invalid payment method: ${paymentMethod}`);
    }

    // 2. Verify supplier exists and belongs to this business
    const supplier = await Supplier.findOne({ _id: supplierId, businessId }).session(session);
    if (!supplier) {
      throw ApiError.notFound('Supplier not found');
    }

    // 3. If linked to PO, verify ownership, status, and remaining payable balance
    let po = null;
    if (purchaseOrderId) {
      po = await PurchaseOrder.findOne({ _id: purchaseOrderId, businessId }).session(session);
      if (!po) {
        throw ApiError.notFound('Specified Purchase Order not found');
      }

      // Ensure the PO actually belongs to the selected supplier
      if (po.supplierId.toString() !== supplierId.toString()) {
        throw ApiError.badRequest('The specified Purchase Order does not belong to this supplier');
      }

      if (po.status === 'CANCELLED') {
        throw ApiError.badRequest('Cannot record payment against a cancelled Purchase Order');
      }

      if (po.paymentStatus === 'PAID') {
        throw ApiError.badRequest('Purchase Order is already fully paid');
      }

      const remainingPayablePaise = po.totalAmountPaise - po.paidAmountPaise;
      if (amountPaise > remainingPayablePaise) {
        throw ApiError.badRequest(
          `Payment amount (${amountPaise} paise) exceeds remaining payable balance (${remainingPayablePaise} paise) for Purchase Order ${po.orderNumber}`
        );
      }
    }

    // 4. Prevent duplicate payment submission if referenceNumber is provided
    if (referenceNumber && referenceNumber.trim()) {
      const ref = referenceNumber.trim();
      const existingPayment = await SupplierPayment.findOne({
        businessId,
        supplierId,
        referenceNumber: ref,
      }).session(session);

      if (existingPayment) {
        throw ApiError.conflict(
          `A supplier payment with reference number '${ref}' has already been recorded for this supplier`
        );
      }
    }

    const paymentNumber = await getNextSequenceNumber(businessId, 'SPAY', session);

    const payment = new SupplierPayment({
      businessId,
      paymentNumber,
      supplierId,
      purchaseOrderId: po ? po._id : null,
      amountPaise,
      paymentMethod,
      referenceNumber: referenceNumber ? referenceNumber.trim() : undefined,
      notes: notes ? notes.trim() : '',
      paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
      recordedBy: userId,
    });

    await payment.save({ session });

    // 5. Deduct from supplier outstanding balance atomically
    await Supplier.updateOne(
      { _id: supplierId, businessId },
      { $inc: { outstandingBalancePaise: -amountPaise } },
      { session }
    );

    // 6. Concurrency-safe atomic conditional update on PO paid amount
    if (po) {
      const newPaidAmount = po.paidAmountPaise + amountPaise;
      const newPaymentStatus = newPaidAmount >= po.totalAmountPaise ? 'PAID' : 'PARTIALLY_PAID';

      const updatedPo = await PurchaseOrder.findOneAndUpdate(
        {
          _id: po._id,
          businessId,
          status: { $ne: 'CANCELLED' },
          paymentStatus: { $ne: 'PAID' },
          paidAmountPaise: { $lte: po.totalAmountPaise - amountPaise },
        },
        {
          $inc: { paidAmountPaise: amountPaise },
          $set: { paymentStatus: newPaymentStatus },
        },
        { new: true, session }
      );

      if (!updatedPo) {
        throw ApiError.conflict(
          `Unable to record payment: Purchase Order status was modified concurrently or payment amount (${amountPaise} paise) exceeds remaining unpaid amount.`
        );
      }
    }

    return payment;
  });
};

export const getSupplierPayments = async (businessId, query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = { businessId };
  if (query.supplierId) {
    filter.supplierId = query.supplierId;
  }
  if (query.purchaseOrderId) {
    filter.purchaseOrderId = query.purchaseOrderId;
  }
  if (query.search) {
    filter.paymentNumber = { $regex: escapeRegex(query.search), $options: 'i' };
  }

  const [payments, totalCount] = await Promise.all([
    SupplierPayment.find(filter)
      .populate('supplierId', 'companyName phone')
      .populate('purchaseOrderId', 'orderNumber totalAmountPaise')
      .populate('recordedBy', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    SupplierPayment.countDocuments(filter),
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
