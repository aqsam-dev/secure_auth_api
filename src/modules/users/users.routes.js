'use strict';
const express = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const authenticate = require('../../middlewares/authenticate');
const controller = require('./users.controller');

const router = express.Router();

router.get('/me', authenticate, asyncHandler(controller.me));

module.exports = router;
