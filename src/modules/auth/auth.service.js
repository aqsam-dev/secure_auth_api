'use strict';
const crypto = require('crypto');
const env = require('../../config/env');
const db = require('../../config/db');
const AppError = require('../../utils/AppError');
const { hashPassword, verifyPassword, getDummyHash } = require('../../utils/hash');
const { signAccessToken, generateRefreshToken, hashToken } = require('../../utils/tokens');
const { audit } = require('../../utils/audit');

// One message for every login failure, so attackers cannot learn which emails exist.
const invalidCredentials = () => new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');

async function register({ email, password }, ip) {
  const passwordHash = await hashPassword(password);
  try {
    const { rows } = await db.query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, role',
      [email, passwordHash]
    );
    await audit('user_registered', { userId: rows[0].id, ip });
    return rows[0];
  } catch (err) {
    if (err.code === '23505') throw new AppError('Email is already registered', 409, 'EMAIL_TAKEN');
    throw err;
  }
}

// Stores only the hash of the new refresh token. Works with the pool or a transaction client.
async function issueRefreshToken(executor, userId, familyId) {
  const token = generateRefreshToken();
  const { rows } = await executor.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(days => $4))
     RETURNING expires_at`,
    [userId, hashToken(token), familyId, env.REFRESH_TOKEN_TTL_DAYS]
  );
  return { token, expiresAt: rows[0].expires_at };
}

async function registerFailedAttempt(user, ip) {
  const { rows } = await db.query(
    `UPDATE users
        SET failed_attempts = failed_attempts + 1,
            locked_until = CASE WHEN failed_attempts + 1 >= $2
                                THEN now() + make_interval(mins => $3)
                                ELSE locked_until END
      WHERE id = $1
      RETURNING failed_attempts`,
    [user.id, env.MAX_FAILED_LOGINS, env.LOCKOUT_MINUTES]
  );
  const attempts = rows[0].failed_attempts;
  await audit('login_failed', { userId: user.id, ip, meta: { attempts } });
  if (attempts >= env.MAX_FAILED_LOGINS) {
    await audit('account_locked', { userId: user.id, ip, meta: { minutes: env.LOCKOUT_MINUTES } });
  }
}

async function login({ email, password }, ip) {
  const { rows } = await db.query(
    'SELECT id, email, role, password_hash, locked_until FROM users WHERE email = $1',
    [email]
  );
  const user = rows[0];

  if (user && user.locked_until && new Date(user.locked_until) > new Date()) {
    // Same work and same message as a normal failure, so lock status is not exposed.
    await verifyPassword(await getDummyHash(), password);
    await audit('login_blocked_locked', { userId: user.id, ip });
    throw invalidCredentials();
  }

  const passwordOk = await verifyPassword(user ? user.password_hash : await getDummyHash(), password);

  if (!user || !passwordOk) {
    if (user) await registerFailedAttempt(user, ip);
    else await audit('login_failed_unknown_email', { ip });
    throw invalidCredentials();
  }

  await db.query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [user.id]);

  // Each login starts a new token family (one family = one session).
  const refresh = await issueRefreshToken(db, user.id, crypto.randomUUID());
  await audit('login_success', { userId: user.id, ip });

  return {
    user: { id: user.id, email: user.email, role: user.role },
    accessToken: signAccessToken(user),
    refreshToken: refresh.token,
    refreshExpiresAt: refresh.expiresAt,
  };
}

/**
 * Refresh token rotation with reuse detection.
 * The lookup, check and rotation run in one transaction with a row lock (FOR UPDATE),
 * so two simultaneous requests with the same token cannot both succeed.
 */
async function refresh(rawToken, ip) {
  const outcome = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT rt.id, rt.user_id, rt.family_id, rt.used_at, rt.revoked_at, u.role,
              (rt.expires_at <= now()) AS expired,
              EXTRACT(EPOCH FROM (now() - rt.used_at)) AS used_age_seconds
         FROM refresh_tokens rt
         JOIN users u ON u.id = rt.user_id
        WHERE rt.token_hash = $1
        FOR UPDATE OF rt`,
      [hashToken(rawToken)]
    );
    const row = rows[0];

    if (!row || row.revoked_at || row.expired) return { status: 'invalid' };

    if (row.used_at) {
      // Used a moment ago: most likely two tabs refreshing together. Reject without punishing.
      if (Number(row.used_age_seconds) <= env.REFRESH_REUSE_GRACE_SECONDS) return { status: 'race' };

      // Used earlier and presented again: the token was probably copied. Revoke the whole session.
      await client.query(
        'UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL',
        [row.family_id]
      );
      await audit(
        'refresh_token_reuse_detected',
        { userId: row.user_id, ip, meta: { familyId: row.family_id } },
        client
      );
      return { status: 'reuse' };
    }

    await client.query('UPDATE refresh_tokens SET used_at = now() WHERE id = $1', [row.id]);
    const next = await issueRefreshToken(client, row.user_id, row.family_id);
    return { status: 'ok', userId: row.user_id, role: row.role, ...next };
  });

  // Errors are thrown after the transaction commits, so the revoke above is not rolled back.
  if (outcome.status === 'ok') {
    return {
      accessToken: signAccessToken({ id: outcome.userId, role: outcome.role }),
      refreshToken: outcome.token,
      refreshExpiresAt: outcome.expiresAt,
    };
  }
  if (outcome.status === 'race') {
    throw new AppError('Token was just refreshed, retry with the new cookie', 401, 'REFRESH_RETRY');
  }
  throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
}

async function logout(rawToken, ip) {
  if (!rawToken) return;
  const { rows } = await db.query(
    `UPDATE refresh_tokens SET revoked_at = now()
      WHERE family_id = (SELECT family_id FROM refresh_tokens WHERE token_hash = $1)
        AND revoked_at IS NULL
      RETURNING user_id`,
    [hashToken(rawToken)]
  );
  if (rows[0]) await audit('logout', { userId: rows[0].user_id, ip });
}

// Housekeeping: remove tokens that expired more than a day ago.
async function purgeExpiredTokens() {
  await db.query("DELETE FROM refresh_tokens WHERE expires_at < now() - interval '1 day'");
}

module.exports = { register, login, refresh, logout, purgeExpiredTokens };
