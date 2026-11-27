'use strict';
const AppError = require('../utils/AppError');
const { audit } = require('../utils/audit');

// Authorization: is this caller allowed? Must run after authenticate. Deny by default.
module.exports = (...allowedRoles) => async (req, res, next) => {
  try {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      await audit('permission_denied', {
        userId: req.user ? req.user.id : null,
        ip: req.ip,
        meta: { method: req.method, path: req.originalUrl.split('?')[0] },
      });
      return next(new AppError('You do not have permission to perform this action', 403, 'FORBIDDEN'));
    }
    return next();
  } catch (err) {
    return next(err);
  }
};
