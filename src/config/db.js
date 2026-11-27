'use strict';
const { Pool } = require('pg');
const env = require('./env');
const logger = require('../utils/logger');

const pool = new Pool({ connectionString: env.DATABASE_URL, max: 10 });

pool.on('error', (err) => logger.error({ err }, 'unexpected database pool error'));

// Always pass user input through the params array ($1, $2, ...), never string concatenation.
const query = (text, params) => pool.query(text, params);

// Runs fn(client) inside BEGIN/COMMIT. Any thrown error rolls everything back.
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (_) {
      /* ignore rollback errors */
    }
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
