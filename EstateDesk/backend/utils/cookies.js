import { env } from '../config/env.js';

const baseCookieOptions = () => ({
  secure: env.cookieSecure,
  sameSite: env.cookieSameSite,
});

export const accessCookieOptions = () => ({
  ...baseCookieOptions(),
  httpOnly: true,
  path: '/',
  maxAge: env.accessTokenMaxAgeMs,
});

export const refreshCookieOptions = () => ({
  ...baseCookieOptions(),
  httpOnly: true,
  path: '/api/auth',
  maxAge: env.refreshTokenMaxAgeMs,
});

export const csrfCookieOptions = () => ({
  ...baseCookieOptions(),
  httpOnly: false,
  path: '/',
  maxAge: env.refreshTokenMaxAgeMs,
});

export const setAuthCookies = (res, { accessToken, refreshToken, csrfToken }) => {
  res.cookie(env.accessCookieName, accessToken, accessCookieOptions());
  res.cookie(env.refreshCookieName, refreshToken, refreshCookieOptions());
  if (csrfToken) {
    res.cookie(env.csrfCookieName, csrfToken, csrfCookieOptions());
  }
};

export const clearAuthCookies = (res) => {
  res.clearCookie(env.accessCookieName, {
    ...baseCookieOptions(),
    httpOnly: true,
    path: '/',
  });
  res.clearCookie(env.refreshCookieName, {
    ...baseCookieOptions(),
    httpOnly: true,
    path: '/api/auth',
  });
};
