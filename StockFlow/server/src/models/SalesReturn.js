import mongoose from 'mongoose';

const SalesReturnItemSchema = new mongoose.Schema({
  invoiceItemId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },
  returnedQuantity: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  unitPricePaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isInteger,
  },
  unitDiscountPaise: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isInteger,
  },
  taxRate: {
    type: Number,
    required: true,
    min: 0,
  },
  taxRefundAmountPaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isInteger,
  },
  totalCreditPaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isInteger,
  },
});

const SalesReturnSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    creditNoteNumber: {
      type: String,
      required: true,
    },
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      required: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
    },
    items: [SalesReturnItemSchema],
    totalCreditAmountPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    refundStatus: {
      type: String,
      enum: ['PENDING', 'PARTIALLY_REFUNDED', 'FULLY_REFUNDED'],
      default: 'PENDING',
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

SalesReturnSchema.index({ businessId: 1, creditNoteNumber: 1 }, { unique: true });
SalesReturnSchema.index({ businessId: 1, invoiceId: 1 });

export const SalesReturn = mongoose.model('SalesReturn', SalesReturnSchema);
