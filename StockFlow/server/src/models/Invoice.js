import mongoose from 'mongoose';

const InvoiceItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },
  nameSnapshot: {
    type: String,
    required: true,
  },
  skuSnapshot: {
    type: String,
    required: true,
  },
  hsnCodeSnapshot: {
    type: String,
  },
  unitSnapshot: {
    type: String,
    required: true,
  },
  quantity: {
    type: mongoose.Schema.Types.Decimal128,
    required: true,
  },
  returnedQuantity: {
    type: mongoose.Schema.Types.Decimal128,
    default: () => mongoose.Types.Decimal128.fromString('0.000'),
  },
  unitPricePaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isInteger,
  },
  purchaseCostPaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isInteger,
  },
  discountPaise: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isInteger,
  },
  taxableValuePaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isInteger,
  },
  gstRate: {
    type: Number,
    required: true,
    min: 0,
  },
  cgstRate: { type: Number, default: 0 },
  cgstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  sgstRate: { type: Number, default: 0 },
  sgstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  igstRate: { type: Number, default: 0 },
  igstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  totalTaxPaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isInteger,
  },
  lineTotalPaise: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isInteger,
  },
});

const InvoiceSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
    },
    customerSnapshot: {
      name: { type: String, required: true },
      phone: { type: String },
      gstin: { type: String },
      placeOfSupplyStateCode: { type: String, required: true },
      billingAddress: { type: Object },
    },
    businessSnapshot: {
      legalName: { type: String, required: true },
      tradeName: { type: String },
      registrationType: { type: String, required: true },
      gstin: { type: String },
      stateCode: { type: String, required: true },
      address: { type: Object, required: true },
      phone: { type: String },
    },
    isInterState: {
      type: Boolean,
      required: true,
    },
    items: [InvoiceItemSchema],

    totalTaxableValuePaise: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    totalCgstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    totalSgstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    totalIgstAmountPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    totalTaxPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    roundOffPaise: {
      type: Number,
      default: 0,
      validate: Number.isInteger,
    },
    grandTotalPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    paidAmountPaise: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isInteger,
    },
    refundedAmountPaise: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isInteger,
    },

    // Decoupled Status Lifecycles
    paymentStatus: {
      type: String,
      enum: ['UNPAID', 'PARTIALLY_PAID', 'PAID'],
      default: 'UNPAID',
    },
    returnStatus: {
      type: String,
      enum: ['NONE', 'PARTIALLY_RETURNED', 'FULLY_RETURNED'],
      default: 'NONE',
    },
    refundStatus: {
      type: String,
      enum: ['NONE', 'PARTIALLY_REFUNDED', 'FULLY_REFUNDED'],
      default: 'NONE',
    },
    status: {
      type: String,
      enum: ['COMPLETED', 'CANCELLED'],
      default: 'COMPLETED',
    },
    cancellationReason: {
      type: String,
      trim: true,
    },
    cancelledAt: {
      type: Date,
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

InvoiceSchema.index({ businessId: 1, invoiceNumber: 1 }, { unique: true });
InvoiceSchema.index({ businessId: 1, createdAt: -1 });

export const Invoice = mongoose.model('Invoice', InvoiceSchema);
