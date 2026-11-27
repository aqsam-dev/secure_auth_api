'use strict';
const db = require('../../config/db');
const AppError = require('../../utils/AppError');
const { audit } = require('../../utils/audit');
const { offsetOf } = require('../../utils/pagination');

const COLUMNS = 'id, content, created_at, updated_at';

async function list(ownerId, paging) {
  const [items, count] = await Promise.all([
    db.query(
      `SELECT ${COLUMNS} FROM notes WHERE owner_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [ownerId, paging.limit, offsetOf(paging)]
    ),
    db.query('SELECT COUNT(*)::int AS total FROM notes WHERE owner_id = $1', [ownerId]),
  ]);
  return { page: paging.page, limit: paging.limit, total: count.rows[0].total, items: items.rows };
}

async function create(ownerId, content) {
  const { rows } = await db.query(
    `INSERT INTO notes (owner_id, content) VALUES ($1, $2) RETURNING ${COLUMNS}`,
    [ownerId, content]
  );
  return rows[0];
}

/**
 * Ownership check (prevents IDOR/BOLA). If the note belongs to someone else, the caller gets
 * the same 404 as for a note that does not exist, and the attempt is written to the audit log.
 */
async function getOwned(id, user, ip) {
  const { rows } = await db.query('SELECT id, owner_id FROM notes WHERE id = $1', [id]);
  const note = rows[0];
  if (!note) throw new AppError('Note not found', 404, 'NOT_FOUND');
  if (note.owner_id !== user.id) {
    await audit('access_denied', { userId: user.id, ip, meta: { resource: 'note', id } });
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }
  return note;
}

async function get(id, user, ip) {
  await getOwned(id, user, ip);
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM notes WHERE id = $1 AND owner_id = $2`, [id, user.id]);
  return rows[0];
}

async function update(id, user, content, ip) {
  await getOwned(id, user, ip);
  const { rows } = await db.query(
    `UPDATE notes SET content = $3, updated_at = now() WHERE id = $1 AND owner_id = $2 RETURNING ${COLUMNS}`,
    [id, user.id, content]
  );
  return rows[0];
}

async function remove(id, user, ip) {
  await getOwned(id, user, ip);
  await db.query('DELETE FROM notes WHERE id = $1 AND owner_id = $2', [id, user.id]);
}

module.exports = { list, create, get, update, remove };
