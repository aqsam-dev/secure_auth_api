'use strict';
const AppError = require('../utils/AppError');

// Validates req[source] against a Zod schema and replaces it with the cleaned result.
// Schemas use .strict() so unknown fields (for example "role") are rejected.
module.exports = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || source,
      message: issue.message,
    }));
    return next(new AppError('Validation failed', 422, 'VALIDATION_ERROR', details));
  }
  req[source] = result.data;
  return next();
};
