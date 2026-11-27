'use strict';
const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { audit } = require('../utils/audit');

function createLimiter(name, windowMs, limit) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res, next) => {
      audit('rate_limited', { ip: req.ip, meta: { limiter: name, path: req.originalUrl.split('?')[0] } });
      next(new AppError('Too many requests, please try again later', 429, 'RATE_LIMITED'));
    },
  });
}

// Applies to the whole API.
const generalLimiter = createLimiter('general', 60 * 1000, env.GENERAL_RATE_LIMIT_MAX);

// Stricter limit for login and registration (brute force protection).
const authLimiter = createLimiter(
  'auth',
  env.AUTH_RATE_LIMIT_WINDOW_MINUTES * 60 * 1000,
  env.AUTH_RATE_LIMIT_MAX
);

module.exports = { generalLimiter, authLimiter };
