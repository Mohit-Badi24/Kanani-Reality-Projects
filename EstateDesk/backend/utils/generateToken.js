import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const generateAccessToken = (user, sessionId) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      sid: sessionId.toString(),
      type: 'access',
    },
    env.jwtAccessSecret,
    {
      expiresIn: env.accessTokenExpiresIn,
    }
  );
};

export const generateRefreshToken = (user, sessionId) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      sid: sessionId.toString(),
      jti: crypto.randomUUID(),
      type: 'refresh',
    },
    env.jwtRefreshSecret,
    {
      expiresIn: env.refreshTokenExpiresIn,
    }
  );
};

export const hashToken = (rawToken) => {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
};

export const generateCsrfToken = () => {
  return crypto.randomBytes(32).toString('hex');
};
