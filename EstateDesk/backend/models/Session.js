import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
    },
    usedTokenHashes: {
      type: [String],
      default: [],
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedReason: {
      type: String,
      default: null,
    },
    lastRotatedAt: {
      type: Date,
      default: Date.now,
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 256,
    },
    ipAddress: {
      type: String,
      default: '',
      maxlength: 64,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.tokenHash;
        delete ret.usedTokenHashes;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Automatically remove expired session records from MongoDB
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ user: 1, revokedAt: 1, expiresAt: 1 });

const Session = mongoose.model('Session', sessionSchema);
export default Session;
