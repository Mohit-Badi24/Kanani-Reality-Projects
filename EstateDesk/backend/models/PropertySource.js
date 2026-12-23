import mongoose from 'mongoose';

const propertySourceSchema = new mongoose.Schema(
  {
    sourceName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    sourceSlug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 80,
    },
    sourceBaseUrl: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    // Safety lock preventing persistent DB import from sources without licensing clearance (e.g. Vital Space)
    allowPersistentImport: {
      type: Boolean,
      default: false,
    },
    integrationType: {
      type: String,
      enum: ['synthetic', 'partner_api', 'json_feed', 'xml_feed', 'csv_feed', 'dry_run_poc'],
      default: 'synthetic',
    },
    authorization: {
      status: {
        type: String,
        enum: ['authorized', 'pending_authorization', 'sandbox_only', 'revoked'],
        default: 'pending_authorization',
      },
      basis: {
        type: String,
        trim: true,
        maxlength: 200,
        default: 'Synthetic / unverified development status',
      },
      documentedRateLimitRpm: {
        type: Number,
        default: null,
        min: 1,
      },
      verifiedAt: {
        type: Date,
        default: null,
      },
      fieldPermissions: {
        storeDescription: { type: Boolean, default: true },
        publishDescription: { type: Boolean, default: true },
        storeImageReferences: { type: Boolean, default: true },
        publishImageReferences: { type: Boolean, default: true },
        storeFloorPlans: { type: Boolean, default: true },
        allowImageDownload: { type: Boolean, default: false },
        requireSourceAttribution: { type: Boolean, default: true },
      },
    },
    removalThresholdScans: {
      type: Number,
      default: 3,
      min: 1,
      max: 20,
    },
    removalVerificationWindowHours: {
      type: Number,
      default: 72,
      min: 1,
      max: 720,
    },
    scheduleEnabled: {
      type: Boolean,
      default: false,
    },
    syncIntervalMinutes: {
      type: Number,
      default: 360,
      min: 5,
      max: 10080,
    },
    lastScheduledRunAt: {
      type: Date,
      default: null,
    },
    nextScheduledRunAt: {
      type: Date,
      default: null,
    },
    lastSuccessfulSyncAt: {
      type: Date,
      default: null,
    },
    lastSyncError: {
      type: String,
      default: '',
      trim: true,
    },
    lastSyncStartedAt: {
      type: Date,
      default: null,
    },
    lastSyncCompletedAt: {
      type: Date,
      default: null,
    },
    lastSyncStatus: {
      type: String,
      enum: ['idle', 'running', 'completed', 'partial', 'failed', 'dry_run'],
      default: 'idle',
    },
    lastSyncSummary: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    totalImported: { type: Number, default: 0, min: 0 },
    totalUpdated: { type: Number, default: 0, min: 0 },
    totalSkipped: { type: Number, default: 0, min: 0 },
    totalFailed: { type: Number, default: 0, min: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

propertySourceSchema.index({ sourceSlug: 1 }, { unique: true });

const PropertySource = mongoose.model('PropertySource', propertySourceSchema);
export default PropertySource;
