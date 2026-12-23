import mongoose from 'mongoose';

const CustomerSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
    },
    isGstRegistered: {
      type: Boolean,
      default: false,
    },
    gstin: {
      type: String,
      uppercase: true,
      trim: true,
      required: function () {
        return this.isGstRegistered;
      },
      match: [
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
        'Please enter a valid 15-character GSTIN',
      ],
    },
    stateCode: {
      type: String,
      minLength: 2,
      maxLength: 2,
    },
    billingAddress: {
      line1: String,
      city: String,
      state: String,
      pincode: String,
    },
    shippingAddress: {
      line1: String,
      city: String,
      state: String,
      pincode: String,
    },
    totalPurchasesPaise: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isInteger,
    },
    outstandingBalancePaise: {
      type: Number,
      default: 0,
      validate: Number.isInteger,
    },
  },
  {
    timestamps: true,
  }
);

CustomerSchema.index({ businessId: 1, phone: 1 });

export const Customer = mongoose.model('Customer', CustomerSchema);
