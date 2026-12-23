import mongoose from 'mongoose';

const BusinessSchema = new mongoose.Schema(
  {
    legalName: {
      type: String,
      required: [true, 'Legal business name is required'],
      trim: true,
      maxlength: [150, 'Legal name cannot exceed 150 characters'],
    },
    tradeName: {
      type: String,
      trim: true,
      maxlength: [150, 'Trade name cannot exceed 150 characters'],
    },
    registrationType: {
      type: String,
      enum: ['REGULAR_GST', 'COMPOSITION_GST', 'UNREGISTERED'],
      default: 'UNREGISTERED',
      required: true,
    },
    gstin: {
      type: String,
      uppercase: true,
      trim: true,
      required: function () {
        return this.registrationType !== 'UNREGISTERED';
      },
      match: [
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
        'Please enter a valid 15-character GSTIN format',
      ],
    },
    stateCode: {
      type: String,
      required: [true, '2-digit Indian State code is required'],
      minlength: 2,
      maxLength: 2,
    },
    address: {
      line1: { type: String, required: true },
      line2: { type: String },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pincode: {
        type: String,
        required: true,
        match: [/^[1-9][0-9]{5}$/, 'Invalid 6-digit Indian Pincode'],
      },
    },
    phone: {
      type: String,
      required: [true, 'Business phone is required'],
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
    },
    invoicePrefix: {
      type: String,
      default: 'INV',
      uppercase: true,
      trim: true,
    },
    currency: {
      type: String,
      default: 'INR',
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

BusinessSchema.index({ gstin: 1 }, { sparse: true });

export const Business = mongoose.model('Business', BusinessSchema);
