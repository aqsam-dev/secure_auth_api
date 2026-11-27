'use strict';
const AppError = require('../utils/AppError');
const { verifyAccessToken } = require('../utils/tokens');

// Authentication: who is calling? Verifies the Bearer access token and sets req.user.
module.exports = (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new AppError('Authentication required', 401, 'UNAUTHENTICATED'));
  }
  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, role: payload.role };
    return next();
  } catch (_) {
    return next(new AppError('Invalid or expired token', 401, 'INVALID_TOKEN'));
  }
};
