'use strict';
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

const ISSUER = 'secureauth-api';
const ALGORITHM = 'HS256';

function signAccessToken({ id, role }) {
  return jwt.sign({ role }, env.JWT_SECRET, {
    subject: id,
    issuer: ISSUER,
    algorithm: ALGORITHM,
    expiresIn: env.ACCESS_TOKEN_TTL,
  });
}

// The algorithm is pinned, so tokens using "alg: none" or another algorithm are rejected.
function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_SECRET, { algorithms: [ALGORITHM], issuer: ISSUER });
}

// Opaque refresh token: 64 random bytes with no meaning of their own.
const generateRefreshToken = () => crypto.randomBytes(64).toString('base64url');

// Only this hash is stored. SHA-256 is enough because the input is high-entropy random data.
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

module.exports = { signAccessToken, verifyAccessToken, generateRefreshToken, hashToken };
