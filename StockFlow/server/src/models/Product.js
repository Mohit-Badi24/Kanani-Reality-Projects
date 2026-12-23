import mongoose from 'mongoose';

const ProductSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
    },
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
    },
    sku: {
      type: String,
      required: [true, 'SKU is required'],
      uppercase: true,
      trim: true,
    },
    barcode: {
      type: String,
      trim: true,
      default: null,
    },
    hsnCode: {
      type: String,
      trim: true,
    },
    unit: {
      type: String,
      enum: ['PCS', 'KG', 'MTR', 'LTR', 'BOX', 'PACK'],
      default: 'PCS',
    },
    purchasePricePaise: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    sellingPricePaise: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    isTaxInclusive: {
      type: Boolean,
      default: false,
    },
    gstRate: {
      type: Number,
      required: true,
      min: 0,
    },
    currentStock: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => mongoose.Types.Decimal128.fromString('0.000'),
    },
    minStockAlert: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => mongoose.Types.Decimal128.fromString('5.000'),
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

ProductSchema.index({ businessId: 1, sku: 1 }, { unique: true });
ProductSchema.index(
  { businessId: 1, barcode: 1 },
  {
    unique: true,
    partialFilterExpression: { barcode: { $type: 'string' } },
  }
);
ProductSchema.index({ businessId: 1, name: 'text' });

export const Product = mongoose.model('Product', ProductSchema);
