import mongoose from 'mongoose';

const CounterSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    seq: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

CounterSchema.index({ businessId: 1, name: 1 }, { unique: true });

export const Counter = mongoose.model('Counter', CounterSchema);
