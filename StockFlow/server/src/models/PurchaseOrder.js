import mongoose from 'mongoose';

const PurchaseOrderItemSchema = new mongoose.Schema(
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
    orderedQuantity: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
    },
    totalReceivedQuantity: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => mongoose.Types.Decimal128.fromString('0.000'),
    },
    unitCostPaise: {
      type: Number,
      required: true,
    },
    gstRate: {
      type: Number,
      required: true,
      default: 0,
    },
    taxAmountPaise: {
      type: Number,
      required: true,
      default: 0,
    },
    lineTotalPaise: {
      type: Number,
      required: true,
    },
  },
  { _id: true }
);

const PurchaseOrderSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
      index: true,
    },
    orderNumber: {
      type: String,
      required: true,
      trim: true,
    },
    items: [PurchaseOrderItemSchema],
    subtotalPaise: {
      type: Number,
      required: true,
    },
    taxAmountPaise: {
      type: Number,
      required: true,
      default: 0,
    },
    roundOffPaise: {
      type: Number,
      default: 0,
    },
    totalAmountPaise: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'],
      default: 'ORDERED',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['UNPAID', 'PARTIALLY_PAID', 'PAID'],
      default: 'UNPAID',
    },
    paidAmountPaise: {
      type: Number,
      default: 0,
    },
    expectedDeliveryDate: {
      type: Date,
    },
    notes: {
      type: String,
      trim: true,
    },
    orderedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

PurchaseOrderSchema.index({ businessId: 1, orderNumber: 1 }, { unique: true });
PurchaseOrderSchema.index({ businessId: 1, createdAt: -1 });

export const PurchaseOrder = mongoose.model('PurchaseOrder', PurchaseOrderSchema);
