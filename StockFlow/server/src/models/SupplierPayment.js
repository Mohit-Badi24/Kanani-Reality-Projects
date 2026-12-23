import mongoose from 'mongoose';

const SupplierPaymentSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    paymentNumber: {
      type: String,
      required: true,
      trim: true,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
      index: true,
    },
    purchaseOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PurchaseOrder',
      default: null,
    },
    amountPaise: {
      type: Number,
      required: true,
    },
    paymentMethod: {
      type: String,
      enum: ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE'],
      required: true,
    },
    referenceNumber: {
      type: String,
      trim: true,
    },
    notes: {
      type: String,
      trim: true,
    },
    paymentDate: {
      type: Date,
      default: Date.now,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

SupplierPaymentSchema.index({ businessId: 1, paymentNumber: 1 }, { unique: true });
SupplierPaymentSchema.index(
  { businessId: 1, supplierId: 1, referenceNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { referenceNumber: { $type: 'string', $gt: '' } },
  }
);
SupplierPaymentSchema.index({ businessId: 1, createdAt: -1 });

export const SupplierPayment = mongoose.model('SupplierPayment', SupplierPaymentSchema);
