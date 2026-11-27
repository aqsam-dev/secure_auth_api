'use strict';
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

const notFound = (req, res, next) => next(new AppError('Route not found', 404, 'NOT_FOUND'));

// Central error handler. Clients get a safe, consistent message; details stay in the logs.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Internal server error';
  let details;

  if (err instanceof AppError) {
    ({ statusCode: status, code, message, details } = err);
  } else if (err.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body is too large';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    code = 'MALFORMED_JSON';
    message = 'Malformed JSON body';
  }

  if (status >= 500) {
    logger.error({ err, method: req.method, path: req.originalUrl.split('?')[0] }, 'unhandled error');
  }

  return res.status(status).json({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  });
};

module.exports = { notFound, errorHandler };
