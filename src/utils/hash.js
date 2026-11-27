'use strict';
const crypto = require('crypto');
const argon2 = require('argon2');

// argon2id with OWASP-recommended minimum parameters.
const OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

const hashPassword = (password) => argon2.hash(password, OPTIONS);

const verifyPassword = async (hash, password) => {
  try {
    return await argon2.verify(hash, password);
  } catch (_) {
    return false;
  }
};

// Used when the email does not exist, so "unknown email" takes as long as "wrong password"
// and attackers cannot tell the two cases apart by response time.
let dummyHash;
const getDummyHash = () => {
  if (!dummyHash) dummyHash = argon2.hash(crypto.randomBytes(16).toString('hex'), OPTIONS);
  return dummyHash;
};

module.exports = { hashPassword, verifyPassword, getDummyHash };
