import mongoose from 'mongoose';

const importErrorEntrySchema = new mongoose.Schema(
  {
    sourceRecordKey: { type: String, trim: true, default: null },
    sourceUrl: { type: String, trim: true, default: null },
    message: { type: String, trim: true, required: true, maxlength: 400 },
  },
  { _id: false }
);

const propertyImportLogSchema = new mongoose.Schema(
  {
    sourceName: { type: String, required: true, trim: true, maxlength: 80 },
    sourceSlug: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    importBatchId: { type: String, required: true, trim: true, maxlength: 100 },
    executionId: { type: String, trim: true, maxlength: 100, default: '' },
    triggerType: {
      type: String,
      enum: ['manual_batch', 'manual_sync', 'scheduled_sync', 'dry_run_poc', 'recovery'],
      default: 'manual_batch',
    },
    mode: {
      type: String,
      enum: ['persistent', 'dry_run'],
      default: 'persistent',
    },
    triggeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    startedAt: { type: Date, required: true, default: Date.now },
    completedAt: { type: Date, default: null },
    discoveredCount: { type: Number, default: 0, min: 0 },
    insertedCount: { type: Number, default: 0, min: 0 },
    updatedCount: { type: Number, default: 0, min: 0 },
    unchangedCount: { type: Number, default: 0, min: 0 },
    skippedCount: { type: Number, default: 0, min: 0 },
    failedCount: { type: Number, default: 0, min: 0 },
    duplicateCount: { type: Number, default: 0, min: 0 },
    notSeenCount: { type: Number, default: 0, min: 0 },
    removedCount: { type: Number, default: 0, min: 0 },
    pendingVerificationCount: { type: Number, default: 0, min: 0 },
    priceChangesCount: { type: Number, default: 0, min: 0 },
    availabilityChangesCount: { type: Number, default: 0, min: 0 },
    lockAcquired: { type: Boolean, default: true },
    lockMessage: { type: String, trim: true, maxlength: 250, default: '' },
    scanCompleteness: {
      status: {
        type: String,
        enum: ['complete', 'partial', 'failed', 'empty_suspicious', 'not_applicable'],
        default: 'not_applicable',
      },
      isComplete: { type: Boolean, default: false },
      expectedPages: { type: Number, default: null },
      processedPages: { type: Number, default: 0 },
      failedPages: { type: Number, default: 0 },
      validationPassed: { type: Boolean, default: true },
      suspiciousEmpty: { type: Boolean, default: false },
      incrementalOnly: { type: Boolean, default: false },
      scope: { type: String, trim: true, maxlength: 160, default: '' },
      reason: { type: String, trim: true, maxlength: 300, default: '' },
    },
    errorSummaries: { type: [importErrorEntrySchema], default: [] },
    executionStatus: {
      type: String,
      enum: [
        'running',
        'completed',
        'partial',
        'failed',
        'dry_run',
        'skipped_locked',
        'recovered_interrupted',
      ],
      default: 'running',
    },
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

propertyImportLogSchema.index({ importBatchId: 1 }, { unique: true });
propertyImportLogSchema.index({ startedAt: -1 });
propertyImportLogSchema.index({ executionStatus: 1, startedAt: -1 });
propertyImportLogSchema.index({ sourceSlug: 1, startedAt: -1 });

const PropertyImportLog = mongoose.model('PropertyImportLog', propertyImportLogSchema);
export default PropertyImportLog;
