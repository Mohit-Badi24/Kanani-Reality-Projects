import mongoose from 'mongoose';
import Enquiry, { ENQUIRY_STATUSES } from '../models/Enquiry.js';
import Property from '../models/Property.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationParams } from '../utils/pagination.js';
import { validateEnquiryPayload, validateEnquiryStatusPayload } from '../utils/validators.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const createEnquiry = asyncHandler(async (req, res) => {
  const { isValid, errors, data } = validateEnquiryPayload(req.body);
  if (!isValid) {
    throw new ApiError(400, 'Please fix the enquiry form errors.', errors);
  }

  const property = await Property.findById(data.propertyId)
    .select('title location approvalStatus availabilityStatus')
    .lean();

  if (!property || property.approvalStatus !== 'Approved') {
    throw new ApiError(404, 'Property not found or unavailable for enquiries.');
  }

  const enquiry = await Enquiry.create({
    property: data.propertyId,
    user: req.user?._id || null,
    name: data.name,
    email: data.email,
    phone: data.phone,
    message: data.message,
    status: 'New',
  });

  res.status(201).json({
    success: true,
    message: 'Your enquiry has been recorded. Our advisory team will review it shortly.',
    enquiry: {
      _id: enquiry._id,
      property: {
        _id: property._id,
        title: property.title,
        location: property.location,
      },
      name: enquiry.name,
      email: enquiry.email,
      phone: enquiry.phone,
      message: enquiry.message,
      status: enquiry.status,
      createdAt: enquiry.createdAt,
    },
  });
});

export const getMyEnquiries = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 10,
    maxLimit: 50,
  });

  const filter = { user: req.user._id };
  if (status && status !== 'All') {
    if (!ENQUIRY_STATUSES.includes(status)) {
      throw new ApiError(400, `Invalid status. Allowed: ${ENQUIRY_STATUSES.join(', ')}`);
    }
    filter.status = status;
  }

  const [enquiries, total] = await Promise.all([
    Enquiry.find(filter)
      .select('-adminNotes -updatedBy -__v')
      .populate('property', 'title location price listingType propertyType imageUrl availabilityStatus approvalStatus')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .maxTimeMS(5000)
      .lean(),
    Enquiry.countDocuments(filter).maxTimeMS(5000),
  ]);

  res.status(200).json({
    success: true,
    enquiries,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const getAllEnquiries = asyncHandler(async (req, res) => {
  const { search, status, propertyId } = req.query;
  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 15,
    maxLimit: 50,
  });

  const filter = {};
  if (status && status !== 'All') {
    if (!ENQUIRY_STATUSES.includes(status)) {
      throw new ApiError(400, `Invalid status. Allowed: ${ENQUIRY_STATUSES.join(', ')}`);
    }
    filter.status = status;
  }

  if (propertyId && propertyId !== '') {
    if (!mongoose.Types.ObjectId.isValid(String(propertyId))) {
      throw new ApiError(400, 'Invalid propertyId filter.');
    }
    filter.property = propertyId;
  }

  const trimmedSearch = typeof search === 'string' ? search.trim() : '';
  if (trimmedSearch.length > 100) {
    throw new ApiError(400, 'Search query cannot exceed 100 characters.');
  }
  if (trimmedSearch.length > 0) {
    const regex = new RegExp(escapeRegex(trimmedSearch), 'i');
    filter.$or = [
      { name: regex },
      { email: regex },
      { phone: regex },
      { message: regex },
    ];
  }

  const [enquiries, total, summaryAgg] = await Promise.all([
    Enquiry.find(filter)
      .select('-__v')
      .populate('property', 'title location price listingType propertyType imageUrl availabilityStatus')
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .maxTimeMS(5000)
      .lean(),
    Enquiry.countDocuments(filter).maxTimeMS(5000),
    Enquiry.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]).option({ maxTimeMS: 5000 }),
  ]);

  const statusCounts = {
    total: 0,
    New: 0,
    Contacted: 0,
    'In Progress': 0,
    Closed: 0,
  };
  for (const row of summaryAgg) {
    statusCounts.total += row.count;
    if (Object.prototype.hasOwnProperty.call(statusCounts, row._id)) {
      statusCounts[row._id] = row.count;
    }
  }

  res.status(200).json({
    success: true,
    enquiries,
    summary: statusCounts,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const getEnquiryById = asyncHandler(async (req, res) => {
  const enquiry = await Enquiry.findById(req.params.id)
    .select('-__v')
    .populate('property', 'title location price listingType propertyType imageUrl')
    .populate('user', 'name email')
    .maxTimeMS(5000)
    .lean();

  if (!enquiry) {
    throw new ApiError(404, 'Enquiry not found.');
  }

  const isAdmin = req.user.role === 'admin';
  const isOwner = Boolean(enquiry.user?._id && enquiry.user._id.toString() === req.user._id.toString());

  if (!isAdmin && !isOwner) {
    throw new ApiError(403, 'You do not have permission to view this enquiry.');
  }

  if (!isAdmin) {
    delete enquiry.adminNotes;
    delete enquiry.updatedBy;
  }

  res.status(200).json({
    success: true,
    enquiry,
  });
});

export const updateEnquiryStatus = asyncHandler(async (req, res) => {
  const { isValid, errors, data } = validateEnquiryStatusPayload(req.body);
  if (!isValid) {
    throw new ApiError(400, 'Please fix the status update errors.', errors);
  }

  const updateFields = {
    status: data.status,
    updatedBy: req.user._id,
  };
  if ('adminNotes' in data) {
    updateFields.adminNotes = data.adminNotes;
  }

  const enquiry = await Enquiry.findByIdAndUpdate(req.params.id, updateFields, {
    returnDocument: 'after',
    runValidators: true,
  })
    .select('-__v')
    .populate('property', 'title location price listingType propertyType imageUrl')
    .populate('user', 'name email')
    .lean();

  if (!enquiry) {
    throw new ApiError(404, 'Enquiry not found.');
  }

  res.status(200).json({
    success: true,
    message: `Enquiry marked as ${enquiry.status}.`,
    enquiry,
  });
});
