'use strict';
const express = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const authenticate = require('../../middlewares/authenticate');
const requireRole = require('../../middlewares/requireRole');
const validate = require('../../middlewares/validate');
const { paginationSchema } = require('../../utils/pagination');
const controller = require('./admin.controller');

const router = express.Router();

// Every admin route needs a valid token AND the admin role.
router.use(authenticate, requireRole('admin'));

router.get('/users', validate(paginationSchema, 'query'), asyncHandler(controller.listUsers));
router.get('/audit-logs', validate(controller.auditQuerySchema, 'query'), asyncHandler(controller.listAuditLogs));

module.exports = router;
