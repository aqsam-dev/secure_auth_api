'use strict';
const db = require('../../config/db');
const { z } = require('zod');
const { paginationSchema, offsetOf } = require('../../utils/pagination');

const auditQuerySchema = paginationSchema.extend({ event: z.string().trim().max(64).optional() });

exports.listUsers = async (req, res) => {
  const { rows } = await db.query(
    `SELECT id, email, role, failed_attempts, locked_until, created_at
       FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
    [req.query.limit, offsetOf(req.query)]
  );
  const count = await db.query('SELECT COUNT(*)::int AS total FROM users');
  res.json({ page: req.query.page, limit: req.query.limit, total: count.rows[0].total, items: rows });
};

exports.listAuditLogs = async (req, res) => {
  const { event, limit } = req.query;
  const offset = offsetOf(req.query);
  const filter = event ? 'WHERE event = $3' : '';
  const params = event ? [limit, offset, event] : [limit, offset];

  const { rows } = await db.query(
    `SELECT id, user_id, event, ip, meta, created_at FROM audit_logs
      ${filter} ORDER BY id DESC LIMIT $1 OFFSET $2`,
    params
  );
  const count = await db.query(
    `SELECT COUNT(*)::int AS total FROM audit_logs ${event ? 'WHERE event = $1' : ''}`,
    event ? [event] : []
  );
  res.json({ page: req.query.page, limit, total: count.rows[0].total, items: rows });
};

exports.auditQuerySchema = auditQuerySchema;
