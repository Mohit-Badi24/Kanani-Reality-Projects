import mongoose from 'mongoose';

export const IMPORT_STATUSES = ['imported', 'updated', 'skipped', 'failed', 'pending_verification'];
export const SOURCE_STATUSES = [
  'available',
  'sold',
  'rented',
  'removed',
  'pending_verification',
  'not_seen',
];
export const ADMIN_REVIEW_STATUSES = ['pending_review', 'approved', 'rejected'];
export const IMPORTED_LISTING_TYPES = ['resale', 'new_project', 'rental', 'other'];

const mediaCaptionSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    caption: { type: String, trim: true, default: '', maxlength: 160 },
  },
  { _id: false }
);

const crossSourceMatchSchema = new mongoose.Schema(
  {
    matchedRecordId: { type: mongoose.Schema.Types.ObjectId, ref: 'ImportedProperty' },
    matchedSourceName: { type: String, trim: true },
    matchedSourceRecordKey: { type: String, trim: true },
    reason: { type: String, trim: true },
    flaggedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const mediaMetadataSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    mediaType: { type: String, enum: ['image', 'floor_plan', 'video'], default: 'image' },
    caption: { type: String, trim: true, default: '', maxlength: 160 },
    sourceSlug: { type: String, trim: true, default: null },
    verificationStatus: {
      type: String,
      enum: ['unverified_reference', 'verified', 'invalid'],
      default: 'unverified_reference',
    },
  },
  { _id: false }
);

const fieldProvenanceSchema = new mongoose.Schema(
  {
    fieldPath: { type: String, required: true, trim: true },
    originalValue: { type: mongoose.Schema.Types.Mixed, default: null },
    normalizedValue: { type: mongoose.Schema.Types.Mixed, default: null },
    sourceSlug: { type: String, trim: true, default: null },
    extractionMethod: { type: String, trim: true, default: 'unknown' },
    extractedAt: { type: Date, default: Date.now },
    confidence: {
      type: String,
      enum: ['high', 'medium', 'low', 'unknown'],
      default: 'unknown',
    },
    validationStatus: {
      type: String,
      enum: ['valid', 'warning', 'invalid', 'missing'],
      default: 'valid',
    },
  },
  { _id: false }
);

const dataQualityBreakdownSchema = new mongoose.Schema(
  {
    category: { type: String, required: true, trim: true },
    earned: { type: Number, required: true, min: 0 },
    max: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const importedPropertySchema = new mongoose.Schema(
  {
    // Source identity and lifecycle tracking
    sourceName: {
      type: String,
      required: [true, 'sourceName is required'],
      trim: true,
      maxlength: 80,
    },
    sourceSlug: {
      type: String,
      required: [true, 'sourceSlug is required'],
      trim: true,
      lowercase: true,
      maxlength: 80,
    },
    sourceListingId: {
      type: String,
      trim: true,
      default: null,
    },
    sourceUrl: {
      type: String,
      required: [true, 'sourceUrl is required'],
      trim: true,
      maxlength: 1000,
    },
    sourceRecordKey: {
      type: String,
      required: [true, 'sourceRecordKey is required'],
      trim: true,
      maxlength: 220,
    },
    firstImportedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    lastImportedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      default: null,
    },
    lastCheckedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    lastSuccessfulSyncAt: {
      type: Date,
      default: null,
    },
    importStatus: {
      type: String,
      enum: IMPORT_STATUSES,
      default: 'imported',
    },
    sourceStatus: {
      type: String,
      enum: SOURCE_STATUSES,
      default: 'pending_verification',
    },
    consecutiveMissingScans: {
      type: Number,
      default: 0,
      min: 0,
    },
    firstMissingAt: {
      type: Date,
      default: null,
    },
    lastImportError: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    sourcePublicationDate: {
      type: Date,
      default: null,
    },
    extractionTimestamp: {
      type: Date,
      default: Date.now,
    },

    // Separate Admin review & EstateDesk promotion workflow
    adminReviewStatus: {
      type: String,
      enum: ADMIN_REVIEW_STATUSES,
      default: 'pending_review',
    },
    adminReviewReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    linkedPropertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      default: null,
    },
    linkedAt: {
      type: Date,
      default: null,
    },

    // Source-independent normalized property data
    normalized: {
      title: { type: String, required: true, trim: true, maxlength: 180 },
      description: { type: String, trim: true, maxlength: 4000, default: null },
      listingType: {
        type: String,
        enum: IMPORTED_LISTING_TYPES,
        default: 'other',
      },
      propertyCategory: { type: String, trim: true, maxlength: 40, default: null },
      propertyType: { type: String, trim: true, maxlength: 60, default: null },
      transactionType: { type: String, trim: true, maxlength: 40, default: null },
      estateDeskPropertyType: {
        type: String,
        enum: ['Apartment', 'Villa', 'House', 'Commercial'],
        default: 'Apartment',
      },
      estateDeskListingType: {
        type: String,
        enum: ['Buy', 'Rent'],
        default: 'Buy',
      },
      location: {
        country: { type: String, trim: true, maxlength: 80, default: null },
        state: { type: String, trim: true, maxlength: 100, default: null },
        city: { type: String, trim: true, maxlength: 100, default: null },
        locality: { type: String, trim: true, maxlength: 140, default: null },
        subLocality: { type: String, trim: true, maxlength: 140, default: null },
        projectOrSocietyName: { type: String, trim: true, maxlength: 160, default: null },
        address: { type: String, trim: true, maxlength: 400, default: null },
        pincode: { type: String, trim: true, maxlength: 16, default: null },
        postalCode: { type: String, trim: true, maxlength: 16, default: null },
        latitude: { type: Number, default: null },
        longitude: { type: Number, default: null },
      },
      specifications: {
        bhk: { type: Number, default: null, min: 0, max: 50 },
        bathrooms: { type: Number, default: null, min: 0, max: 50 },
        balconies: { type: Number, default: null, min: 0, max: 50 },
        parking: { type: Number, default: null, min: 0, max: 50 },
        builtUpArea: { type: Number, default: null, min: 0 },
        carpetArea: { type: Number, default: null, min: 0 },
        superBuiltUpArea: { type: Number, default: null, min: 0 },
        plotArea: { type: Number, default: null, min: 0 },
        areaValue: { type: Number, default: null, min: 0 },
        areaMin: { type: Number, default: null, min: 0 },
        areaMax: { type: Number, default: null, min: 0 },
        areaUnit: { type: String, trim: true, maxlength: 30, default: null },
        normalizedAreaSqFt: { type: Number, default: null, min: 0 },
        furnishingStatus: { type: String, trim: true, maxlength: 60, default: null },
        floorNumber: { type: Number, default: null },
        totalFloors: { type: Number, default: null },
        facing: { type: String, trim: true, maxlength: 40, default: null },
        ageOfProperty: { type: String, trim: true, maxlength: 60, default: null },
        possessionOrAvailability: { type: String, trim: true, maxlength: 80, default: null },
        amenities: { type: [String], default: [] },
      },
      pricing: {
        originalDisplayPrice: { type: String, trim: true, maxlength: 120, default: null },
        minPriceInr: { type: Number, default: null, min: 0 },
        maxPriceInr: { type: Number, default: null, min: 0 },
        numericPriceInr: { type: Number, default: null, min: 0 },
        pricePerSqFt: { type: Number, default: null, min: 0 },
        rentAmountInr: { type: Number, default: null, min: 0 },
        securityDepositInr: { type: Number, default: null, min: 0 },
        negotiable: { type: Boolean, default: false },
        priceOnRequest: { type: Boolean, default: false },
        maintenanceCharges: { type: String, trim: true, maxlength: 100, default: null },
      },
      media: {
        mainImageUrl: { type: String, trim: true, maxlength: 1000, default: null },
        galleryImageUrls: { type: [String], default: [] },
        floorPlanImageUrls: { type: [String], default: [] },
        videoUrls: { type: [String], default: [] },
        imageCaptions: { type: [mediaCaptionSchema], default: [] },
        mediaMetadata: { type: [mediaMetadataSchema], default: [] },
        verificationStatus: {
          type: String,
          enum: ['unverified_reference', 'verified', 'missing'],
          default: 'unverified_reference',
        },
      },
    },

    validationWarnings: {
      type: [String],
      default: [],
    },
    completenessScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    dataQuality: {
      score: { type: Number, default: 0, min: 0, max: 100 },
      missingFields: { type: [String], default: [] },
      invalidFields: { type: [String], default: [] },
      conflictingFields: { type: [String], default: [] },
      routingState: {
        type: String,
        enum: ['ready_for_admin_review', 'incomplete_review', 'needs_verification'],
        default: 'incomplete_review',
      },
      breakdown: { type: [dataQualityBreakdownSchema], default: [] },
    },
    normalizationDetails: {
      priceNote: { type: String, trim: true, default: null },
      areaConversionNote: { type: String, trim: true, default: null },
      locationAliasesApplied: { type: [String], default: [] },
      bhkExtractionMethod: { type: String, trim: true, default: null },
      mediaVerificationStatus: { type: String, trim: true, default: null },
    },
    fieldProvenance: {
      type: [fieldProvenanceSchema],
      default: [],
    },
    possibleCrossSourceMatches: {
      type: [crossSourceMatchSchema],
      default: [],
    },

    // Raw source payload kept strictly isolated from normalized fields
    rawSourceData: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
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

// Primary unique identity and duplicate prevention indexes
importedPropertySchema.index({ sourceRecordKey: 1 }, { unique: true });
importedPropertySchema.index({ sourceSlug: 1, sourceUrl: 1 }, { unique: true });
importedPropertySchema.index(
  { sourceSlug: 1, sourceListingId: 1 },
  {
    unique: true,
    partialFilterExpression: { sourceListingId: { $type: 'string' } },
  }
);

// Admin moderation, source tracking, sorting, and cross-source candidate lookup indexes
importedPropertySchema.index({ lastImportedAt: -1, _id: -1 });
importedPropertySchema.index({ sourceSlug: 1, lastImportedAt: -1, _id: -1 });
importedPropertySchema.index({ adminReviewStatus: 1, sourceStatus: 1, lastImportedAt: -1, _id: -1 });
importedPropertySchema.index({ 'normalized.pricing.numericPriceInr': -1, lastImportedAt: -1 });
importedPropertySchema.index({ sourceSlug: 1, sourceStatus: 1, lastSeenAt: -1 });
importedPropertySchema.index({ sourceStatus: 1, lastCheckedAt: -1 });
importedPropertySchema.index({ sourceStatus: 1, sourceSlug: 1, lastCheckedAt: -1 });
importedPropertySchema.index({
  'normalized.location.city': 1,
  'normalized.location.locality': 1,
  'normalized.specifications.bhk': 1,
});
importedPropertySchema.index({ linkedPropertyId: 1 });

const ImportedProperty = mongoose.model('ImportedProperty', importedPropertySchema);
export default ImportedProperty;
