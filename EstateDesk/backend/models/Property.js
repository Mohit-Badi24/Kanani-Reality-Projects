import mongoose from 'mongoose';

export const PROPERTY_TYPES = ['Apartment', 'Villa', 'House', 'Commercial'];
export const LISTING_TYPES = ['Buy', 'Rent'];
export const AVAILABILITY_STATUSES = ['Available', 'Sold', 'Rented', 'Pending'];
export const APPROVAL_STATUSES = ['Draft', 'Pending Approval', 'Approved', 'Rejected'];

const MAX_SEARCH_TOKENS = 200;

export const extractSearchTokens = ({ title = '', location = '', description = '' } = {}) => {
  const combined = `${title} ${location} ${description}`.toLowerCase();
  const matches = combined.match(/[a-z0-9]{2,}/g) || [];
  return [...new Set(matches)].slice(0, MAX_SEARCH_TOKENS);
};

const isHttpUrl = (value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const mediaImageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: [true, 'Image URL is required'],
      trim: true,
      validate: {
        validator: isHttpUrl,
        message: 'Image URL must be a valid http or https URL',
      },
    },
    caption: {
      type: String,
      trim: true,
      maxlength: [120, 'Image caption cannot exceed 120 characters'],
      default: '',
    },
  },
  { _id: false }
);

const propertySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Property title is required'],
      trim: true,
      minlength: [3, 'Property title must be at least 3 characters'],
      maxlength: [140, 'Property title cannot exceed 140 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [3000, 'Description cannot exceed 3000 characters'],
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price cannot be negative'],
    },
    propertyType: {
      type: String,
      required: [true, 'Property type is required'],
      enum: {
        values: PROPERTY_TYPES,
        message: `Property type must be one of: ${PROPERTY_TYPES.join(', ')}`,
      },
    },
    listingType: {
      type: String,
      required: [true, 'Listing type is required'],
      enum: {
        values: LISTING_TYPES,
        message: `Listing type must be one of: ${LISTING_TYPES.join(', ')}`,
      },
    },
    location: {
      type: String,
      required: [true, 'Location is required'],
      trim: true,
      minlength: [2, 'Location must be at least 2 characters'],
      maxlength: [160, 'Location cannot exceed 160 characters'],
    },
    bedrooms: {
      type: Number,
      required: [true, 'Number of bedrooms is required'],
      min: [0, 'Bedrooms cannot be negative'],
      max: [50, 'Bedrooms cannot exceed 50'],
    },
    bathrooms: {
      type: Number,
      required: [true, 'Number of bathrooms is required'],
      min: [0, 'Bathrooms cannot be negative'],
      max: [50, 'Bathrooms cannot exceed 50'],
    },
    areaSqFt: {
      type: Number,
      required: [true, 'Area in square feet is required'],
      min: [50, 'Area must be at least 50 sq ft'],
      max: [1000000, 'Area cannot exceed 1,000,000 sq ft'],
    },
    imageUrl: {
      type: String,
      required: [true, 'Property image URL is required'],
      trim: true,
      validate: {
        validator: isHttpUrl,
        message: 'Image URL must be a valid http or https URL',
      },
    },
    galleryImages: {
      type: [mediaImageSchema],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 10,
        message: 'A maximum of 10 gallery images is allowed',
      },
    },
    floorPlanImages: {
      type: [mediaImageSchema],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 5,
        message: 'A maximum of 5 floor plan images is allowed',
      },
    },
    amenities: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 20,
        message: 'A maximum of 20 amenities is allowed',
      },
    },
    availabilityStatus: {
      type: String,
      enum: {
        values: AVAILABILITY_STATUSES,
        message: `Availability status must be one of: ${AVAILABILITY_STATUSES.join(', ')}`,
      },
      default: 'Available',
    },
    approvalStatus: {
      type: String,
      enum: {
        values: APPROVAL_STATUSES,
        message: `Approval status must be one of: ${APPROVAL_STATUSES.join(', ')}`,
      },
      default: 'Approved',
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: [500, 'Rejection reason cannot exceed 500 characters'],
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
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    searchTokens: {
      type: [String],
      default: [],
      select: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.searchTokens;
        delete ret.__v;
        return ret;
      },
    },
  }
);

propertySchema.pre('save', function () {
  if (
    this.isNew ||
    this.isModified('title') ||
    this.isModified('location') ||
    this.isModified('description')
  ) {
    this.searchTokens = extractSearchTokens({
      title: this.title,
      location: this.location,
      description: this.description,
    });
  }
});

// Weighted full-text search across title, location, and description
propertySchema.index(
  { title: 'text', location: 'text', description: 'text' },
  {
    weights: { title: 10, location: 6, description: 2 },
    name: 'property_text_search',
  }
);

// Multikey index supporting anchored case-sensitive prefix searches on normalized tokens
propertySchema.index({ searchTokens: 1 });

// ESR (Equality, Sort, Range) compound indexes matching Phase 6 public & admin queries
propertySchema.index({
  approvalStatus: 1,
  availabilityStatus: 1,
  listingType: 1,
  propertyType: 1,
  createdAt: -1,
});
propertySchema.index({
  approvalStatus: 1,
  availabilityStatus: 1,
  listingType: 1,
  propertyType: 1,
  price: 1,
});
propertySchema.index({ availabilityStatus: 1, listingType: 1, propertyType: 1, createdAt: -1 });
propertySchema.index({ bedrooms: 1, bathrooms: 1, areaSqFt: 1 });
propertySchema.index({ bedrooms: 1, price: 1 });
propertySchema.index({ location: 1 });
propertySchema.index({ approvalStatus: 1, createdAt: -1 });
propertySchema.index({ createdBy: 1, createdAt: -1 });
propertySchema.index({ price: 1 });
propertySchema.index({ areaSqFt: -1 });
propertySchema.index({ createdAt: -1 });

const Property = mongoose.model('Property', propertySchema);
export default Property;
