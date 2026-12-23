import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { setAuthCookies, clearAuthCookies } from '../utils/token.js';
import * as authService from '../services/auth.service.js';

export const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body);

  // Set secure cookies for Refresh Token and CSRF Token
  setAuthCookies(res, result.tokens.refreshToken, result.tokens.csrfToken);

  return ApiResponse.created(
    res,
    {
      user: result.user,
      business: result.business,
      membership: result.membership,
      accessToken: result.tokens.accessToken,
    },
    'User and initial store registered successfully'
  );
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const result = await authService.login(email, password);

  setAuthCookies(res, result.tokens.refreshToken, result.tokens.csrfToken);

  return ApiResponse.success(
    res,
    {
      user: result.user,
      activeMembership: result.activeMembership,
      memberships: result.memberships,
      accessToken: result.tokens.accessToken,
    },
    'Authentication successful'
  );
});

export const selectTenant = asyncHandler(async (req, res) => {
  const { businessId } = req.body;
  const result = await authService.selectTenant(req.user.id, businessId);

  setAuthCookies(res, result.tokens.refreshToken, result.tokens.csrfToken);

  return ApiResponse.success(
    res,
    {
      activeMembership: result.activeMembership,
      accessToken: result.tokens.accessToken,
    },
    'Switched active business context successfully'
  );
});

export const refreshToken = asyncHandler(async (req, res) => {
  const incomingRefreshToken = req.cookies.refreshToken;
  const result = await authService.refreshTokens(incomingRefreshToken);

  setAuthCookies(res, result.tokens.refreshToken, result.tokens.csrfToken);

  return ApiResponse.success(
    res,
    {
      accessToken: result.tokens.accessToken,
      activeMembership: result.activeMembership,
    },
    'Tokens refreshed successfully'
  );
});

export const logout = asyncHandler(async (req, res) => {
  clearAuthCookies(res);
  return ApiResponse.success(res, null, 'Logged out successfully');
});

export const getMe = asyncHandler(async (req, res) => {
  const profile = await authService.getCurrentUser(req.user.id, req.user.businessId);
  return ApiResponse.success(res, profile, 'Current user profile fetched');
});
