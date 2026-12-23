import mongoose from 'mongoose';

const StockMovementSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['INITIAL', 'SALE', 'GOODS_RECEIPT', 'ADJUSTMENT', 'CUSTOMER_RETURN', 'SUPPLIER_RETURN'],
      required: true,
    },
    quantityDelta: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
    },
    balanceAfter: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
    },
    referenceModel: {
      type: String,
      enum: ['Invoice', 'GoodsReceipt', 'SalesReturn', null],
      default: null,
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'referenceModel',
      default: null,
    },
    reason: {
      type: String,
      trim: true,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

StockMovementSchema.index({ businessId: 1, productId: 1, createdAt: -1 });

export const StockMovement = mongoose.model('StockMovement', StockMovementSchema);
