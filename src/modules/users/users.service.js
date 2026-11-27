'use strict';
const db = require('../../config/db');
const AppError = require('../../utils/AppError');

async function getById(id) {
  const { rows } = await db.query('SELECT id, email, role, created_at FROM users WHERE id = $1', [id]);
  if (!rows[0]) throw new AppError('User not found', 404, 'NOT_FOUND');
  return rows[0];
}

module.exports = { getById };
