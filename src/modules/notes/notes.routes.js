'use strict';
const express = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const authenticate = require('../../middlewares/authenticate');
const validate = require('../../middlewares/validate');
const { noteBodySchema, idParamSchema, listQuerySchema } = require('./notes.schemas');
const controller = require('./notes.controller');

const router = express.Router();

// Every notes route requires a logged-in user.
router.use(authenticate);

router.get('/', validate(listQuerySchema, 'query'), asyncHandler(controller.list));
router.post('/', validate(noteBodySchema), asyncHandler(controller.create));
router.get('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.get));
router.patch('/:id', validate(idParamSchema, 'params'), validate(noteBodySchema), asyncHandler(controller.update));
router.delete('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.remove));

module.exports = router;
