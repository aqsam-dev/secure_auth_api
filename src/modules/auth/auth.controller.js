'use strict';
const env = require('../../config/env');
const authService = require('./auth.service');
const AppError = require('../../utils/AppError');

const REFRESH_COOKIE = 'refreshToken';

// httpOnly: JavaScript cannot read it. secure: HTTPS only (production).
// sameSite=strict: not sent on cross-site requests. path=/auth: only sent to auth routes.
const cookieOptions = (expires) => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'strict',
  path: '/auth',
  ...(expires ? { expires: new Date(expires) } : {}),
});

exports.register = async (req, res) => {
  const user = await authService.register(req.body, req.ip);
  res.status(201).json(user);
};

exports.login = async (req, res) => {
  const result = await authService.login(req.body, req.ip);
  res.set('Cache-Control', 'no-store');
  res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOptions(result.refreshExpiresAt));
  res.json({
    accessToken: result.accessToken,
    tokenType: 'Bearer',
    expiresIn: env.ACCESS_TOKEN_TTL,
    user: result.user,
  });
};

exports.refresh = async (req, res) => {
  const rawToken = req.cookies[REFRESH_COOKIE];
  if (!rawToken) throw new AppError('Refresh token missing', 401, 'INVALID_REFRESH_TOKEN');

  try {
    const result = await authService.refresh(rawToken, req.ip);
    res.set('Cache-Control', 'no-store');
    res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOptions(result.refreshExpiresAt));
    res.json({ accessToken: result.accessToken, tokenType: 'Bearer', expiresIn: env.ACCESS_TOKEN_TTL });
  } catch (err) {
    // On a harmless race the browser may already hold the new cookie, so do not clear it.
    if (err.code !== 'REFRESH_RETRY') res.clearCookie(REFRESH_COOKIE, cookieOptions());
    throw err;
  }
};

exports.logout = async (req, res) => {
  await authService.logout(req.cookies[REFRESH_COOKIE], req.ip);
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
  res.status(204).end();
};
