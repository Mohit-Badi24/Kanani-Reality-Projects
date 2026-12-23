import mongoose from 'mongoose';
import { ENQUIRY_STATUSES } from '../models/Enquiry.js';
import {
  APPROVAL_STATUSES,
  AVAILABILITY_STATUSES,
  LISTING_TYPES,
  PROPERTY_TYPES,
} from '../models/Property.js';

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;
const PHONE_DIGIT_MIN = 7;
const PHONE_DIGIT_MAX = 15;

export const isValidHttpUrl = (value) => {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const normalizeMediaArray = (rawList, fieldName, maxCount, errors) => {
  if (!Array.isArray(rawList)) {
    errors[fieldName] = `${fieldName} must be an array`;
    return undefined;
  }
  if (rawList.length > maxCount) {
    errors[fieldName] = `A maximum of ${maxCount} ${fieldName === 'galleryImages' ? 'gallery images' : 'floor plan images'} is allowed`;
    return undefined;
  }

  const normalized = [];
  for (let i = 0; i < rawList.length; i += 1) {
    const item = rawList[i];
    const url =
      typeof item === 'string'
        ? item.trim()
        : item && typeof item.url === 'string'
        ? item.url.trim()
        : '';
    const caption =
      item && typeof item === 'object' && typeof item.caption === 'string'
        ? item.caption.trim()
        : '';

    if (!isValidHttpUrl(url)) {
      errors[fieldName] = `Item ${i + 1} must contain a valid http or https image URL`;
      return undefined;
    }
    if (caption.length > 120) {
      errors[fieldName] = `Image caption ${i + 1} cannot exceed 120 characters`;
      return undefined;
    }
    normalized.push({ url, caption });
  }
  return normalized;
};

const normalizeAmenities = (rawAmenities, errors) => {
  let items;
  if (Array.isArray(rawAmenities)) {
    items = rawAmenities;
  } else if (typeof rawAmenities === 'string') {
    items = rawAmenities.split(',');
  } else {
    errors.amenities = 'Amenities must be an array or comma-separated list';
    return undefined;
  }

  const cleaned = [];
  const seen = new Set();
  for (const entry of items) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    if (trimmed.length < 2 || trimmed.length > 40) {
      errors.amenities = 'Each amenity must be between 2 and 40 characters';
      return undefined;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
  }

  if (cleaned.length > 20) {
    errors.amenities = 'A maximum of 20 amenities is allowed';
    return undefined;
  }

  return cleaned;
};

export const validateRegisterPayload = (body = {}) => {
  const errors = {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (name.length < 2 || name.length > 80) {
    errors.name = 'Name must be between 2 and 80 characters';
  }
  if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please provide a valid email address';
  }
  if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: { name, email, password },
  };
};

export const validateLoginPayload = (body = {}) => {
  const errors = {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please provide a valid email address';
  }
  if (!password) {
    errors.password = 'Password is required';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: { email, password },
  };
};

export const validatePropertyPayload = (body = {}, { isUpdate = false } = {}) => {
  const errors = {};
  const data = {};

  const hasField = (field) => Object.prototype.hasOwnProperty.call(body, field);

  if (!isUpdate || hasField('title')) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (title.length < 3 || title.length > 140) {
      errors.title = 'Property title must be between 3 and 140 characters';
    } else {
      data.title = title;
    }
  }

  if (!isUpdate || hasField('description')) {
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (description.length < 10 || description.length > 3000) {
      errors.description = 'Description must be between 10 and 3000 characters';
    } else {
      data.description = description;
    }
  }

  if (!isUpdate || hasField('price')) {
    const price = Number(body.price);
    if (
      body.price === '' ||
      body.price === null ||
      body.price === undefined ||
      !Number.isFinite(price) ||
      price < 0 ||
      price > 100000000000
    ) {
      errors.price = 'Price in INR must be a valid non-negative number';
    } else {
      data.price = price;
    }
  }

  if (!isUpdate || hasField('propertyType')) {
    if (!PROPERTY_TYPES.includes(body.propertyType)) {
      errors.propertyType = `Property type must be one of: ${PROPERTY_TYPES.join(', ')}`;
    } else {
      data.propertyType = body.propertyType;
    }
  }

  if (!isUpdate || hasField('listingType')) {
    if (!LISTING_TYPES.includes(body.listingType)) {
      errors.listingType = `Listing type must be one of: ${LISTING_TYPES.join(', ')}`;
    } else {
      data.listingType = body.listingType;
    }
  }

  if (!isUpdate || hasField('location')) {
    const location = typeof body.location === 'string' ? body.location.trim() : '';
    if (location.length < 2 || location.length > 160) {
      errors.location = 'Location must be between 2 and 160 characters';
    } else {
      data.location = location;
    }
  }

  if (!isUpdate || hasField('bedrooms')) {
    const bedrooms = Number(body.bedrooms);
    if (
      body.bedrooms === '' ||
      body.bedrooms === null ||
      body.bedrooms === undefined ||
      !Number.isInteger(bedrooms) ||
      bedrooms < 0 ||
      bedrooms > 50
    ) {
      errors.bedrooms = 'Bedrooms must be a whole number between 0 and 50';
    } else {
      data.bedrooms = bedrooms;
    }
  }

  if (!isUpdate || hasField('bathrooms')) {
    const bathrooms = Number(body.bathrooms);
    if (
      body.bathrooms === '' ||
      body.bathrooms === null ||
      body.bathrooms === undefined ||
      !Number.isFinite(bathrooms) ||
      bathrooms < 0 ||
      bathrooms > 50
    ) {
      errors.bathrooms = 'Bathrooms must be a number between 0 and 50';
    } else {
      data.bathrooms = bathrooms;
    }
  }

  if (!isUpdate || hasField('areaSqFt')) {
    const areaSqFt = Number(body.areaSqFt);
    if (
      body.areaSqFt === '' ||
      body.areaSqFt === null ||
      body.areaSqFt === undefined ||
      !Number.isFinite(areaSqFt) ||
      areaSqFt < 50 ||
      areaSqFt > 1000000
    ) {
      errors.areaSqFt = 'Area must be between 50 and 1,000,000 sq ft';
    } else {
      data.areaSqFt = areaSqFt;
    }
  }

  if (!isUpdate || hasField('imageUrl')) {
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
    if (!isValidHttpUrl(imageUrl)) {
      errors.imageUrl = 'Image URL must be a valid http or https URL';
    } else {
      data.imageUrl = imageUrl;
    }
  }

  if (hasField('galleryImages')) {
    const galleryImages = normalizeMediaArray(body.galleryImages, 'galleryImages', 10, errors);
    if (galleryImages !== undefined) {
      data.galleryImages = galleryImages;
    }
  } else if (!isUpdate) {
    data.galleryImages = [];
  }

  if (hasField('floorPlanImages')) {
    const floorPlanImages = normalizeMediaArray(body.floorPlanImages, 'floorPlanImages', 5, errors);
    if (floorPlanImages !== undefined) {
      data.floorPlanImages = floorPlanImages;
    }
  } else if (!isUpdate) {
    data.floorPlanImages = [];
  }

  if (hasField('amenities')) {
    const amenities = normalizeAmenities(body.amenities, errors);
    if (amenities !== undefined) {
      data.amenities = amenities;
    }
  } else if (!isUpdate) {
    data.amenities = [];
  }

  if (hasField('availabilityStatus')) {
    if (!AVAILABILITY_STATUSES.includes(body.availabilityStatus)) {
      errors.availabilityStatus = `Availability status must be one of: ${AVAILABILITY_STATUSES.join(', ')}`;
    } else {
      data.availabilityStatus = body.availabilityStatus;
    }
  } else if (!isUpdate) {
    data.availabilityStatus = 'Available';
  }

  if (hasField('approvalStatus')) {
    if (!APPROVAL_STATUSES.includes(body.approvalStatus)) {
      errors.approvalStatus = `Approval status must be one of: ${APPROVAL_STATUSES.join(', ')}`;
    } else {
      data.approvalStatus = body.approvalStatus;
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data,
  };
};

export const validateEnquiryPayload = (body = {}) => {
  const errors = {};
  const propertyId = typeof body.propertyId === 'string' ? body.propertyId.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (!mongoose.Types.ObjectId.isValid(propertyId)) {
    errors.propertyId = 'A valid property reference is required';
  }
  if (name.length < 2 || name.length > 80) {
    errors.name = 'Name must be between 2 and 80 characters';
  }
  if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please provide a valid email address';
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (
    phone.length < 7 ||
    phone.length > 24 ||
    !/^[+\d][\d\s()-]+$/.test(phone) ||
    phoneDigits.length < PHONE_DIGIT_MIN ||
    phoneDigits.length > PHONE_DIGIT_MAX
  ) {
    errors.phone = 'Please provide a valid phone number (7 to 15 digits)';
  }
  if (message.length < 10 || message.length > 2000) {
    errors.message = 'Message must be between 10 and 2000 characters';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: { propertyId, name, email, phone, message },
  };
};

export const validateEnquiryStatusPayload = (body = {}) => {
  const errors = {};
  const status = typeof body.status === 'string' ? body.status.trim() : '';
  const hasNotes = Object.prototype.hasOwnProperty.call(body, 'adminNotes');
  const adminNotes = typeof body.adminNotes === 'string' ? body.adminNotes.trim() : '';

  if (!ENQUIRY_STATUSES.includes(status)) {
    errors.status = `Status must be one of: ${ENQUIRY_STATUSES.join(', ')}`;
  }
  if (hasNotes && adminNotes.length > 1000) {
    errors.adminNotes = 'Admin notes cannot exceed 1000 characters';
  }

  const data = { status };
  if (hasNotes) {
    data.adminNotes = adminNotes;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data,
  };
};

export const validateReviewPayload = (body = {}) => {
  const errors = {};
  const rating = Number(body.rating);
  const comment = typeof body.comment === 'string' ? body.comment.trim() : '';

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    errors.rating = 'Rating must be a whole number between 1 and 5';
  }
  if (comment.length < 5 || comment.length > 1200) {
    errors.comment = 'Review comment must be between 5 and 1200 characters';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: { rating, comment },
  };
};
