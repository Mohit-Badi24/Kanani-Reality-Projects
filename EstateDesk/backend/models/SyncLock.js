import mongoose from 'mongoose';

export const SYNC_LOCK_STATUSES = ['active', 'released', 'expired', 'recovered'];

const syncLockSchema = new mongoose.Schema(
  {
    sourceSlug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    lockOwner: {
      type: String,
      required: true,
      trim: true,
    },
    executionId: {
      type: String,
      required: true,
      trim: true,
    },
    acquiredAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    releasedAt: {
      type: Date,
      default: null,
    },
    jobStatus: {
      type: String,
      enum: SYNC_LOCK_STATUSES,
      default: 'active',
    },
    metadata: {
      triggeredBy: { type: String, trim: true, default: 'system' },
      host: { type: String, trim: true, default: '' },
      pid: { type: Number, default: null },
    },
  },
  {
    timestamps: true,
  }
);

// One lock document per sourceSlug ensures DB-level mutual exclusion via atomic findOneAndUpdate
syncLockSchema.index({ sourceSlug: 1 }, { unique: true });
syncLockSchema.index({ jobStatus: 1, expiresAt: 1 });

const SyncLock = mongoose.model('SyncLock', syncLockSchema);

export default SyncLock;
