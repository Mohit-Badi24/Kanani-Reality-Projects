import mongoose from 'mongoose';
import { ALL_ROLES, ROLES } from '../constants/roles.js';

const MembershipSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ALL_ROLES,
      default: ROLES.CASHIER,
      required: true,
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

MembershipSchema.index({ userId: 1, businessId: 1 }, { unique: true });

export const Membership = mongoose.model('Membership', MembershipSchema);
