import mongoose from 'mongoose';

export const HISTORY_CHANGE_TYPES = [
  'price_change',
  'availability_change',
  'source_status_change',
  'listing_type_change',
  'area_change',
  'specification_change',
  'title_change',
  'location_change',
  'media_change',
  'admin_review_change',
];

export const HISTORY_ORIGINS = ['importer', 'source_observation', 'admin'];

const propertyHistorySchema = new mongoose.Schema(
  {
    importedProperty: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ImportedProperty',
      required: true,
    },
    linkedPropertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      default: null,
    },
    sourceSlug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    sourceRecordKey: {
      type: String,
      required: true,
      trim: true,
    },
    changeType: {
      type: String,
      enum: HISTORY_CHANGE_TYPES,
      required: true,
    },
    fieldPath: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    previousValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    origin: {
      type: String,
      enum: HISTORY_ORIGINS,
      required: true,
      default: 'importer',
    },
    importBatchId: {
      type: String,
      trim: true,
      default: null,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    changedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

propertyHistorySchema.index({ changedAt: -1 });
propertyHistorySchema.index({ importedProperty: 1, changedAt: -1 });
propertyHistorySchema.index({ sourceRecordKey: 1, changedAt: -1 });
propertyHistorySchema.index({ changeType: 1, changedAt: -1 });

const PropertyHistory = mongoose.model('PropertyHistory', propertyHistorySchema);
export default PropertyHistory;
