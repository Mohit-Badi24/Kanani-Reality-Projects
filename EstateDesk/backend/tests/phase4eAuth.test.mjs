import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import app from '../app.js';
import { closeDB, connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { login } from '../controllers/authController.js';
import { verifyTrustedOrigin } from '../middleware/csrfMiddleware.js';
import { errorHandler } from '../middleware/errorMiddleware.js';
import { createAuthLimiter } from '../middleware/rateLimitMiddleware.js';
import Session from '../models/Session.js';
import User from '../models/User.js';

const parseCookieMap = (setCookieHeaders = []) => {
  const map = new Map();
  for (const header of setCookieHeaders) {
    const [pair, ...attrs] = header.split(';').map((p) => p.trim());
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const name = pair.slice(0, eqIdx);
    const value = pair.slice(eqIdx + 1);
    map.set(name, { value, raw: header, attrs });
  }
  return map;
};

const toCookieHeader = (cookieMap, names = []) =>
  names
    .filter((n) => cookieMap.has(n))
    .map((n) => `${n}=${cookieMap.get(n).value}`)
    .join('; ');

describe('Phase 4E: Authentication Optimization & Security Regression Suite', () => {
  let server;
  let baseUrl;
  const createdEmails = [];
  const createdSessionIds = [];

  before(async () => {
    await connectDB();
    await User.syncIndexes();
    server = app.listen(0);
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;
  });

  after(async () => {
    if (createdSessionIds.length > 0) {
      await Session.deleteMany({ _id: { $in: createdSessionIds } });
    }
    if (createdEmails.length > 0) {
      const users = await User.find({ email: { $in: createdEmails } }).select('_id').lean();
      const userIds = users.map((u) => u._id);
      if (userIds.length > 0) {
        await Session.deleteMany({ user: { $in: userIds } });
      }
      await User.deleteMany({ email: { $in: createdEmails } });
    }
    await new Promise((resolve) => server.close(resolve));
    await closeDB();
  });

  it('registers once with normalized email, rejects sequential duplicate (409), and preserves HttpOnly cookies', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const normalizedEmail = `phase4e.dup.${suffix}@estatedesk.test`;
    createdEmails.push(normalizedEmail);

    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({
        name: 'Phase4E Reg User',
        email: `  Phase4E.Dup.${suffix}@EstateDesk.TEST  `,
        password: 'SecurePassword#2026',
      }),
    });
    assert.equal(regRes.status, 201);
    const regJson = await regRes.json();
    assert.equal(regJson.success, true);
    assert.equal(regJson.user.email, normalizedEmail);
    assert.equal(regJson.user.role, 'user');
    assert.equal(regJson.user.password, undefined);

    const cookies = parseCookieMap(regRes.headers.getSetCookie());
    assert.ok(cookies.get(env.accessCookieName)?.raw.includes('HttpOnly'));
    assert.ok(cookies.get(env.refreshCookieName)?.raw.includes('HttpOnly'));
    assert.ok(!cookies.get(env.csrfCookieName)?.raw.includes('HttpOnly'));

    const dupRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({
        name: 'Phase4E Dup Attempt',
        email: normalizedEmail.toUpperCase(),
        password: 'SecurePassword#2026',
      }),
    });
    assert.equal(dupRes.status, 409);
    const dupJson = await dupRes.json();
    assert.equal(dupJson.success, false);
    assert.match(dupJson.message, /already exists/i);
  });

  it('prevents duplicate accounts under concurrent registration race with identical email', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const raceEmail = `phase4e.race.${suffix}@estatedesk.test`;
    createdEmails.push(raceEmail);

    const responses = await Promise.all(
      Array.from({ length: 6 }, (_v, idx) =>
        fetch(`${baseUrl}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
          body: JSON.stringify({
            name: `Race User ${idx}`,
            email: idx % 2 === 0 ? raceEmail : ` ${raceEmail.toUpperCase()} `,
            password: 'RacePassword#2026',
          }),
        })
      )
    );

    const statuses = responses.map((r) => r.status);
    const createdCount = statuses.filter((s) => s === 201).length;
    const conflictCount = statuses.filter((s) => s === 409).length;

    assert.equal(createdCount, 1);
    assert.equal(conflictCount, 5);

    const dbCount = await User.countDocuments({ email: raceEmail });
    assert.equal(dbCount, 1);
  });

  it('verifies valid login, invalid password, non-existent email, CSRF, refresh rotation, reuse detection, and logout revocation', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const email = `phase4e.flow.${suffix}@estatedesk.test`;
    const password = 'FlowPassword#2026';
    createdEmails.push(email);

    const createdUser = await User.create({
      name: 'Flow Test User',
      email,
      password,
      role: 'user',
    });

    // Non-existent email -> 401
    const unknownRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email: `missing.${suffix}@estatedesk.test`, password }),
    });
    assert.equal(unknownRes.status, 401);

    // Invalid password -> 401
    const badPassRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email, password: 'WrongPassword!123' }),
    });
    assert.equal(badPassRes.status, 401);

    // Valid login -> 200 + HttpOnly cookies + Session
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = await loginRes.json();
    assert.equal(loginJson.user.email, email);
    assert.equal(loginJson.user.password, undefined);

    const loginCookies = parseCookieMap(loginRes.headers.getSetCookie());
    assert.ok(loginCookies.get(env.accessCookieName)?.raw.includes('HttpOnly'));
    assert.ok(loginCookies.get(env.refreshCookieName)?.raw.includes('HttpOnly'));

    const sessionRecord = await Session.findOne({ user: createdUser._id }).lean();
    assert.ok(sessionRecord);
    createdSessionIds.push(sessionRecord._id);

    // Authenticated GET /auth/me -> 200
    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: {
        Cookie: toCookieHeader(loginCookies, [env.accessCookieName]),
      },
    });
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.user.email, email);

    // CSRF missing on refresh -> 403
    const csrfFailRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        Cookie: toCookieHeader(loginCookies, [env.refreshCookieName, env.csrfCookieName]),
      },
    });
    assert.equal(csrfFailRes.status, 403);

    // Refresh token rotation -> 200 + new refresh token
    const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'X-CSRF-Token': loginJson.csrfToken,
        Cookie: toCookieHeader(loginCookies, [env.refreshCookieName, env.csrfCookieName]),
      },
    });
    assert.equal(refreshRes.status, 200);
    const refreshJson = await refreshRes.json();
    const rotatedCookies = parseCookieMap(refreshRes.headers.getSetCookie());
    assert.notEqual(
      rotatedCookies.get(env.refreshCookieName).value,
      loginCookies.get(env.refreshCookieName).value
    );

    // Reuse of previous refresh token -> 401 + session revoked
    const reuseRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'X-CSRF-Token': loginJson.csrfToken,
        Cookie: toCookieHeader(loginCookies, [env.refreshCookieName, env.csrfCookieName]),
      },
    });
    assert.equal(reuseRes.status, 401);

    const revokedAfterReuse = await Session.findById(sessionRecord._id).lean();
    assert.ok(revokedAfterReuse.revokedAt);
    assert.equal(revokedAfterReuse.revokedReason, 'refresh_token_reuse_detected');

    // Fresh login then explicit logout revocation -> 200 + session revoked
    const login2Res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(login2Res.status, 200);
    const login2Json = await login2Res.json();
    const login2Cookies = parseCookieMap(login2Res.headers.getSetCookie());

    const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'X-CSRF-Token': login2Json.csrfToken,
        Cookie: toCookieHeader(login2Cookies, [
          env.accessCookieName,
          env.refreshCookieName,
          env.csrfCookieName,
        ]),
      },
    });
    assert.equal(logoutRes.status, 200);

    // Access token from logged-out session must be rejected
    const postLogoutMe = await fetch(`${baseUrl}/auth/me`, {
      headers: {
        Cookie: toCookieHeader(login2Cookies, [env.accessCookieName]),
      },
    });
    assert.equal(postLogoutMe.status, 401);
  });

  it('enforces auth rate limiting cleanly without weakening security checks', async () => {
    const limitedApp = express();
    limitedApp.use(express.json());
    limitedApp.post('/api/auth/login', createAuthLimiter({ windowMs: 60000, limit: 2 }), verifyTrustedOrigin, login);
    limitedApp.use(errorHandler);

    const srv = limitedApp.listen(0);
    const { port } = srv.address();
    try {
      const url = `http://127.0.0.1:${port}/api/auth/login`;
      const payload = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
        body: JSON.stringify({ email: 'nobody@estatedesk.test', password: 'wrong' }),
      };
      const r1 = await fetch(url, payload);
      const r2 = await fetch(url, payload);
      const r3 = await fetch(url, payload);
      assert.equal(r1.status, 401);
      assert.equal(r2.status, 401);
      assert.equal(r3.status, 429);
    } finally {
      await new Promise((resolve) => srv.close(resolve));
    }
  });
});
