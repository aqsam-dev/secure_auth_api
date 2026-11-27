'use strict';
const { z } = require('zod');

const email = z.string().trim().toLowerCase().email().max(254);

// .strict() rejects unknown keys, which blocks mass assignment (for example { "role": "admin" }).
const registerSchema = z
  .object({
    email,
    // Length matters more than complexity rules. The upper bound stops huge inputs hitting the hasher.
    password: z.string().min(10, 'Password must be at least 10 characters').max(128),
  })
  .strict();

const loginSchema = z
  .object({
    email,
    password: z.string().min(1).max(128),
  })
  .strict();

module.exports = { registerSchema, loginSchema };
