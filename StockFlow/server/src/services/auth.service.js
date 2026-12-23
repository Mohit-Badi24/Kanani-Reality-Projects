import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Business } from '../models/Business.js';
import { Membership } from '../models/Membership.js';
import { ApiError } from '../utils/ApiError.js';
import { generateTokens } from '../utils/token.js';
import { ROLES } from '../constants/roles.js';
import { ROLE_PERMISSIONS } from '../config/permissions.js';
import { env } from '../config/env.js';

/**
 * Sanitizes user object to strip sensitive fields (password, internal flags)
 */
const sanitizeUser = (user) => {
  const obj = user.toObject ? user.toObject() : { ...user };
  delete obj.password;
  delete obj.__v;
  return obj;
};

/**
 * Register User, Initial Business, and Owner Membership
 */
export const register = async ({ name, email, password, phone, business: businessPayload }) => {
  // 1. Verify email uniqueness
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw ApiError.conflict('An account with this email address already exists');
  }

  // 2. Create User
  const user = await User.create({
    name,
    email,
    password,
    phone,
  });

  // 3. Create Business Entity
  const business = await Business.create({
    legalName: businessPayload.legalName,
    tradeName: businessPayload.tradeName || businessPayload.legalName,
    registrationType: businessPayload.registrationType,
    gstin: businessPayload.gstin,
    stateCode: businessPayload.stateCode,
    address: businessPayload.address,
    phone: businessPayload.phone,
    email: businessPayload.email || email,
  });

  // 4. Create Owner Membership
  const membership = await Membership.create({
    userId: user._id,
    businessId: business._id,
    role: ROLES.OWNER,
  });

  // 5. Generate Auth Tokens
  const tokens = generateTokens(user, membership);

  return {
    user: sanitizeUser(user),
    business,
    membership,
    tokens,
  };
};

/**
 * Authenticate User & Load Active Memberships
 */
export const login = async (email, password) => {
  // 1. Find user with explicit password selection
  const user = await User.findOne({ email }).select('+password');
  if (!user || !user.isActive) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  // 2. Verify password with bcrypt
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  // 3. Load active business memberships
  const memberships = await Membership.find({
    userId: user._id,
    isActive: true,
  }).populate('businessId', 'legalName tradeName gstin registrationType stateCode isActive');

  if (!memberships || memberships.length === 0) {
    throw ApiError.forbidden('No active business memberships found for this account');
  }

  // Default to first active membership
  const activeMembership = memberships[0];
  const tokens = generateTokens(user, activeMembership);

  return {
    user: sanitizeUser(user),
    activeMembership,
    memberships,
    tokens,
  };
};

/**
 * Switch Active Business Context
 */
export const selectTenant = async (userId, businessId) => {
  const membership = await Membership.findOne({
    userId,
    businessId,
    isActive: true,
  }).populate('businessId', 'legalName tradeName gstin registrationType stateCode isActive');

  if (!membership || !membership.businessId || !membership.businessId.isActive) {
    throw ApiError.forbidden('You do not hold an active membership with this business');
  }

  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw ApiError.unauthorized('User account is inactive or not found');
  }

  const tokens = generateTokens(user, membership);

  return {
    user: sanitizeUser(user),
    activeMembership: membership,
    tokens,
  };
};

/**
 * Refresh Access Token using HttpOnly Refresh Cookie
 */
export const refreshTokens = async (refreshToken) => {
  if (!refreshToken) {
    throw ApiError.unauthorized('Refresh token missing');
  }

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
  } catch {
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }

  const user = await User.findById(decoded.sub);
  if (!user || !user.isActive) {
    throw ApiError.unauthorized('User session invalidated');
  }

  // Retrieve user's primary membership
  const membership = await Membership.findOne({
    userId: user._id,
    isActive: true,
  }).populate('businessId', 'legalName tradeName gstin registrationType stateCode isActive');

  if (!membership) {
    throw ApiError.forbidden('No active memberships associated with user');
  }

  const tokens = generateTokens(user, membership);

  return {
    user: sanitizeUser(user),
    activeMembership: membership,
    tokens,
  };
};

/**
 * Get Profile of Currently Authenticated User
 */
export const getCurrentUser = async (userId, businessId = null) => {
  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw ApiError.notFound('User not found or inactive');
  }

  let activeMembership = null;
  let permissions = [];

  if (businessId) {
    activeMembership = await Membership.findOne({
      userId,
      businessId,
      isActive: true,
    }).populate('businessId', 'legalName tradeName gstin registrationType stateCode address phone email');

    if (activeMembership) {
      permissions = ROLE_PERMISSIONS[activeMembership.role] || [];
    }
  }

  const allMemberships = await Membership.find({
    userId,
    isActive: true,
  }).populate('businessId', 'legalName tradeName');

  return {
    user: sanitizeUser(user),
    activeMembership,
    permissions,
    allMemberships,
  };
};
