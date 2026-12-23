import mongoose from 'mongoose';

const PaymentSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      required: true,
      index: true,
    },
    salesReturnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalesReturn',
      default: null,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
    },
    type: {
      type: String,
      enum: ['PAYMENT', 'REFUND'],
      default: 'PAYMENT',
      required: true,
    },
    method: {
      type: String,
      enum: ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER'],
      required: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isInteger,
    },
    referenceNumber: {
      type: String,
      trim: true,
    },
    note: {
      type: String,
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

PaymentSchema.index({ businessId: 1, invoiceId: 1 });
PaymentSchema.index({ businessId: 1, createdAt: -1 });

export const Payment = mongoose.model('Payment', PaymentSchema);
