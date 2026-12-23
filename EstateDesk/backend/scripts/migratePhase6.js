import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Enquiry from '../models/Enquiry.js';
import Favorite from '../models/Favorite.js';
import Property from '../models/Property.js';
import Review from '../models/Review.js';

dotenv.config();

const DEFAULT_GALLERY_IMAGES = [
  {
    url: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=80',
    caption: 'Primary living hall with architectural glazing',
  },
  {
    url: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1200&q=80',
    caption: 'Custom kitchen and dining interior',
  },
  {
    url: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
    caption: 'Quiet bedroom suite and private terrace',
  },
];

const DEFAULT_RESIDENTIAL_AMENITIES = [
  '24x7 Security',
  'Covered Parking',
  'Smart Climate Control',
  'Power Backup',
  'Modular Kitchen',
];

const DEFAULT_COMMERCIAL_AMENITIES = [
  'High-Speed Fiber',
  '24x7 Security',
  'Reserved Parking',
  'Power Backup',
  'Executive Lounge',
];

const runMigration = async () => {
  await connectDB();

  // Safely mark legacy listings without approvalStatus as Approved so existing inventory stays visible
  const approvalResult = await Property.updateMany(
    {
      $or: [
        { approvalStatus: { $exists: false } },
        { approvalStatus: null },
        { approvalStatus: '' },
      ],
    },
    {
      $set: {
        approvalStatus: 'Approved',
        rejectionReason: '',
      },
    }
  );

  // Initialize rating counters where absent
  await Property.updateMany(
    {
      $or: [{ averageRating: { $exists: false } }, { reviewCount: { $exists: false } }],
    },
    {
      $set: {
        averageRating: 0,
        reviewCount: 0,
      },
    }
  );

  // Ensure existing seeded records have galleryImages & amenities defaults without modifying prices
  const propertiesToEnrich = await Property.find({
    $or: [
      { galleryImages: { $exists: false } },
      { galleryImages: { $size: 0 } },
      { amenities: { $exists: false } },
      { amenities: { $size: 0 } },
    ],
  });

  let enrichedCount = 0;
  for (const prop of propertiesToEnrich) {
    let changed = false;
    if (!Array.isArray(prop.galleryImages) || prop.galleryImages.length === 0) {
      prop.galleryImages = DEFAULT_GALLERY_IMAGES;
      changed = true;
    }
    if (!Array.isArray(prop.amenities) || prop.amenities.length === 0) {
      prop.amenities =
        prop.propertyType === 'Commercial'
          ? DEFAULT_COMMERCIAL_AMENITIES
          : DEFAULT_RESIDENTIAL_AMENITIES;
      changed = true;
    }
    if (!Array.isArray(prop.floorPlanImages)) {
      prop.floorPlanImages = [];
      changed = true;
    }
    if (changed) {
      await prop.save();
      enrichedCount += 1;
    }
  }

  // Ensure all Phase 6 MongoDB indexes exist
  await Promise.all([
    Property.syncIndexes(),
    Favorite.syncIndexes(),
    Enquiry.syncIndexes(),
    Review.syncIndexes(),
  ]);

  console.log(
    `Phase 6 migration complete: ${approvalResult.modifiedCount} approvalStatus backfills, ${enrichedCount} media/amenity enrichments, indexes synchronized.`
  );

  await mongoose.connection.close();
};

runMigration().catch(async (error) => {
  console.error('Phase 6 migration failed:', error);
  await mongoose.connection.close();
  process.exit(1);
});
