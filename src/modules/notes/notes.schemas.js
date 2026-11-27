'use strict';
const { z } = require('zod');
const { paginationSchema } = require('../../utils/pagination');

const noteBodySchema = z.object({ content: z.string().trim().min(1).max(5000) }).strict();
const idParamSchema = z.object({ id: z.string().uuid() });

module.exports = { noteBodySchema, idParamSchema, listQuerySchema: paginationSchema };
