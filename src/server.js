'use strict';
const env = require('./config/env');
const app = require('./app');
const db = require('./config/db');
const logger = require('./utils/logger');
const authService = require('./modules/auth/auth.service');

const server = app.listen(env.PORT, () => {
  logger.info(`SecureAuth API listening on port ${env.PORT} (${env.NODE_ENV})`);
});

// Hourly cleanup of expired refresh tokens.
const purgeTimer = setInterval(() => {
  authService.purgeExpiredTokens().catch((err) => logger.error({ err }, 'token purge failed'));
}, 60 * 60 * 1000);
purgeTimer.unref();

function shutdown(signal) {
  logger.info({ signal }, 'shutting down');
  clearInterval(purgeTimer);
  server.close(async () => {
    await db.pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => logger.error({ reason }, 'unhandled promise rejection'));
