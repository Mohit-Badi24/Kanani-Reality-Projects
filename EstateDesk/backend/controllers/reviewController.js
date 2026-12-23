import mongoose from 'mongoose';
import Property from '../models/Property.js';
import Review from '../models/Review.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { invalidatePropertyCaches } from '../utils/cache.js';
import { parsePaginationParams } from '../utils/pagination.js';
import { validateReviewPayload } from '../utils/validators.js';

const recalculatePropertyRating = async (propertyId) => {
  const objectId = new mongoose.Types.ObjectId(propertyId);
  const [aggregated] = await Review.aggregate([
    { $match: { property: objectId } },
    {
      $group: {
        _id: null,
        averageRating: { $avg: '$rating' },
        reviewCount: { $sum: 1 },
      },
    },
  ]).option({ maxTimeMS: 5000 });

  const averageRating = aggregated?.averageRating
    ? Number(aggregated.averageRating.toFixed(1))
    : 0;
  const reviewCount = aggregated?.reviewCount || 0;

  await Property.findByIdAndUpdate(propertyId, {
    averageRating,
    reviewCount,
  });

  invalidatePropertyCaches(propertyId);
  return { averageRating, reviewCount };
};

export const getPropertyReviews = asyncHandler(async (req, res) => {
  const propertyId = req.params.id;
  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 10,
    maxLimit: 50,
  });

  const property = await Property.findById(propertyId)
    .select('approvalStatus createdBy averageRating reviewCount')
    .lean();

  if (!property) {
    throw new ApiError(404, 'Property not found.');
  }

  const isAdmin = req.user?.role === 'admin';
  const isOwner = Boolean(req.user && property.createdBy?.toString() === req.user._id.toString());
  if (property.approvalStatus !== 'Approved' && !isAdmin && !isOwner) {
    throw new ApiError(404, 'Property not found.');
  }

  const [rawReviews, total] = await Promise.all([
    Review.find({ property: propertyId })
      .select('rating comment user createdAt updatedAt')
      .populate('user', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .maxTimeMS(5000)
      .lean(),
    Review.countDocuments({ property: propertyId }).maxTimeMS(5000),
  ]);

  const requesterId = req.user?._id?.toString() || null;
  const reviews = rawReviews.map((review) => ({
    _id: review._id,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    authorName: review.user?.name || 'Verified Member',
    isMine: Boolean(requesterId && review.user?._id?.toString() === requesterId),
  }));

  res.status(200).json({
    success: true,
    reviews,
    summary: {
      averageRating: property.averageRating || 0,
      reviewCount: property.reviewCount || 0,
    },
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const createPropertyReview = asyncHandler(async (req, res) => {
  const propertyId = req.params.id;
  const { isValid, errors, data } = validateReviewPayload(req.body);
  if (!isValid) {
    throw new ApiError(400, 'Please fix the review validation errors.', errors);
  }

  const property = await Property.findById(propertyId).select('approvalStatus').lean();
  if (!property || property.approvalStatus !== 'Approved') {
    throw new ApiError(404, 'Property not found or not open for reviews.');
  }

  let review;
  try {
    review = await Review.create({
      property: propertyId,
      user: req.user._id,
      rating: data.rating,
      comment: data.comment,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(
        409,
        'You have already reviewed this property. You may edit or delete your existing review.'
      );
    }
    throw error;
  }

  const summary = await recalculatePropertyRating(propertyId);

  res.status(201).json({
    success: true,
    message: 'Thank you. Your review has been published.',
    review: {
      _id: review._id,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
      authorName: req.user.name,
      isMine: true,
    },
    summary,
  });
});

export const updateReview = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) {
    throw new ApiError(404, 'Review not found.');
  }

  if (review.user.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'You can only edit your own reviews.');
  }

  const { isValid, errors, data } = validateReviewPayload(req.body);
  if (!isValid) {
    throw new ApiError(400, 'Please fix the review validation errors.', errors);
  }

  review.rating = data.rating;
  review.comment = data.comment;
  await review.save();

  const summary = await recalculatePropertyRating(review.property.toString());

  res.status(200).json({
    success: true,
    message: 'Your review has been updated.',
    review: {
      _id: review._id,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
      authorName: req.user.name,
      isMine: true,
    },
    summary,
  });
});

export const deleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) {
    throw new ApiError(404, 'Review not found.');
  }

  const isAdmin = req.user.role === 'admin';
  const isOwner = review.user.toString() === req.user._id.toString();

  if (!isAdmin && !isOwner) {
    throw new ApiError(403, 'You do not have permission to delete this review.');
  }

  const propertyId = review.property.toString();
  await Review.findByIdAndDelete(req.params.id);
  const summary = await recalculatePropertyRating(propertyId);

  res.status(200).json({
    success: true,
    message: 'Review removed successfully.',
    summary,
  });
});

export const getAllReviews = asyncHandler(async (req, res) => {
  const { rating, propertyId } = req.query;
  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 15,
    maxLimit: 50,
  });

  const filter = {};
  if (rating && rating !== 'All') {
    const parsedRating = Number(rating);
    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      throw new ApiError(400, 'Rating filter must be an integer between 1 and 5.');
    }
    filter.rating = parsedRating;
  }

  if (propertyId && propertyId !== '') {
    if (!mongoose.Types.ObjectId.isValid(String(propertyId))) {
      throw new ApiError(400, 'Invalid propertyId filter.');
    }
    filter.property = propertyId;
  }

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .select('-__v')
      .populate('property', 'title location listingType')
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .maxTimeMS(5000)
      .lean(),
    Review.countDocuments(filter).maxTimeMS(5000),
  ]);

  res.status(200).json({
    success: true,
    reviews,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});
