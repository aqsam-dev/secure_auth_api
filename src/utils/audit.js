'use strict';
const db = require('../config/db');
const logger = require('./logger');

/**
 * Records a security event in the audit_logs table and in the application log.
 * Never throws: a failed audit write must not break the request that triggered it.
 * Pass a transaction client as the third argument to write inside a transaction.
 */
async function audit(event, { userId = null, ip = null, meta = null } = {}, executor = db) {
  logger.info({ event, userId, ip, meta }, 'audit');
  try {
    await executor.query(
      'INSERT INTO audit_logs (user_id, event, ip, meta) VALUES ($1, $2, $3, $4)',
      [userId, event, ip, meta ? JSON.stringify(meta) : null]
    );
  } catch (err) {
    logger.error({ err, event }, 'failed to write audit log');
  }
}

module.exports = { audit };
