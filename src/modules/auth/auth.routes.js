'use strict';
const express = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const validate = require('../../middlewares/validate');
const { authLimiter } = require('../../middlewares/rateLimiters');
const { registerSchema, loginSchema } = require('./auth.schemas');
const controller = require('./auth.controller');

const router = express.Router();

router.post('/register', authLimiter, validate(registerSchema), asyncHandler(controller.register));
router.post('/login', authLimiter, validate(loginSchema), asyncHandler(controller.login));
router.post('/refresh', asyncHandler(controller.refresh));
router.post('/logout', asyncHandler(controller.logout));

module.exports = router;
