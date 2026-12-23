import mongoose from 'mongoose';

const GoodsReceiptItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    sku: {
      type: String,
      required: true,
      trim: true,
    },
    unit: {
      type: String,
      default: 'PCS',
    },
    receivedQuantity: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
    },
    unitCostPaise: {
      type: Number,
      required: true,
    },
    totalCostPaise: {
      type: Number,
      required: true,
    },
  },
  { _id: true }
);

const GoodsReceiptSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    receiptNumber: {
      type: String,
      required: true,
      trim: true,
    },
    purchaseOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PurchaseOrder',
      required: true,
      index: true,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
      index: true,
    },
    vendorChallanOrInvoiceNumber: {
      type: String,
      trim: true,
    },
    itemsReceived: [GoodsReceiptItemSchema],
    totalReceivedCostPaise: {
      type: Number,
      required: true,
    },
    receivedDate: {
      type: Date,
      default: Date.now,
    },
    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    notes: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

GoodsReceiptSchema.index({ businessId: 1, receiptNumber: 1 }, { unique: true });
GoodsReceiptSchema.index({ businessId: 1, createdAt: -1 });

export const GoodsReceipt = mongoose.model('GoodsReceipt', GoodsReceiptSchema);
