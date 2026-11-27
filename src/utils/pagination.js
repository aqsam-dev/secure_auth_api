'use strict';
const { z } = require('zod');

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const offsetOf = ({ page, limit }) => (page - 1) * limit;

module.exports = { paginationSchema, offsetOf };
