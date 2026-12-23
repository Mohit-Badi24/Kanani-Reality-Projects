import mongoose from 'mongoose';
import Favorite from '../models/Favorite.js';
import Property from '../models/Property.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const SHORTLIST_PROPERTY_SELECT =
  'title description price propertyType listingType location bedrooms bathrooms areaSqFt imageUrl galleryImages floorPlanImages amenities availabilityStatus approvalStatus averageRating reviewCount createdAt';

const loadUserFavorites = async (userId) => {
  const docs = await Favorite.find({ user: userId })
    .sort({ createdAt: -1 })
    .populate({
      path: 'property',
      select: SHORTLIST_PROPERTY_SELECT,
    })
    .maxTimeMS(5000)
    .lean();

  const staleFavoriteIds = [];
  const validFavorites = [];

  for (const item of docs) {
    if (!item.property || item.property.approvalStatus !== 'Approved') {
      staleFavoriteIds.push(item._id);
      continue;
    }
    validFavorites.push({
      _id: item._id,
      addedAt: item.createdAt,
      property: item.property,
    });
  }

  // Clean up references to deleted/unapproved listings silently without breaking response
  if (staleFavoriteIds.length > 0) {
    await Favorite.deleteMany({ _id: { $in: staleFavoriteIds } });
  }

  return {
    favorites: validFavorites,
    properties: validFavorites.map((entry) => entry.property),
    propertyIds: validFavorites.map((entry) => entry.property._id.toString()),
  };
};

export const getFavorites = asyncHandler(async (req, res) => {
  const payload = await loadUserFavorites(req.user._id);
  res.status(200).json({
    success: true,
    ...payload,
  });
});

export const addFavorite = asyncHandler(async (req, res) => {
  const { propertyId } = req.params;

  const property = await Property.findById(propertyId).select('approvalStatus').lean();
  if (!property || property.approvalStatus !== 'Approved') {
    throw new ApiError(404, 'Property not found or unavailable for shortlisting.');
  }

  await Favorite.findOneAndUpdate(
    { user: req.user._id, property: propertyId },
    { $setOnInsert: { user: req.user._id, property: propertyId } },
    { upsert: true, returnDocument: 'after' }
  );

  const payload = await loadUserFavorites(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Property saved to your shortlist.',
    ...payload,
  });
});

export const removeFavorite = asyncHandler(async (req, res) => {
  const { propertyId } = req.params;

  await Favorite.deleteOne({ user: req.user._id, property: propertyId });
  const payload = await loadUserFavorites(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Property removed from your shortlist.',
    ...payload,
  });
});

export const syncFavorites = asyncHandler(async (req, res) => {
  const rawIds = Array.isArray(req.body?.propertyIds) ? req.body.propertyIds : [];
  if (rawIds.length > 50) {
    throw new ApiError(400, 'Cannot sync more than 50 shortlisted properties at once.');
  }

  const candidateIds = [
    ...new Set(
      rawIds
        .filter((id) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id.trim()))
        .map((id) => id.trim())
    ),
  ];

  if (candidateIds.length > 0) {
    const validProperties = await Property.find({
      _id: { $in: candidateIds },
      approvalStatus: 'Approved',
    })
      .select('_id')
      .lean();

    if (validProperties.length > 0) {
      const operations = validProperties.map((prop) => ({
        updateOne: {
          filter: { user: req.user._id, property: prop._id },
          update: { $setOnInsert: { user: req.user._id, property: prop._id } },
          upsert: true,
        },
      }));
      await Favorite.bulkWrite(operations, { ordered: false });
    }
  }

  const payload = await loadUserFavorites(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Shortlist synchronized with your account.',
    ...payload,
  });
});
