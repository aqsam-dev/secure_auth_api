'use strict';
// Usage (PowerShell):
//   $env:ADMIN_EMAIL="admin@example.com"; $env:ADMIN_PASSWORD="a-long-password"; npm run create-admin
// Credentials come from environment variables so they do not end up in shell history as arguments.
const db = require('../src/config/db');
const { hashPassword } = require('../src/utils/hash');

(async () => {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || password.length < 10) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 10 characters)');
  }
  const passwordHash = await hashPassword(password);
  await db.query(
    `INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'admin')
     ON CONFLICT (email) DO UPDATE SET role = 'admin', password_hash = EXCLUDED.password_hash`,
    [email, passwordHash]
  );
  console.log(`admin ready: ${email}`);
  await db.pool.end();
})().catch((err) => {
  console.error('create-admin failed:', err.message);
  process.exit(1);
});
