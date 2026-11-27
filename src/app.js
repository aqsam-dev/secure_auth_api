'use strict';
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const env = require('./config/env');
const logger = require('./utils/logger');
const { generalLimiter } = require('./middlewares/rateLimiters');
const { notFound, errorHandler } = require('./middlewares/errorHandler');

const authRoutes = require('./modules/auth/auth.routes');
const usersRoutes = require('./modules/users/users.routes');
const notesRoutes = require('./modules/notes/notes.routes');
const adminRoutes = require('./modules/admin/admin.routes');

// The app is built here and started in server.js, so tests can import it without opening a port.
const app = express();

// Needed for correct client IPs (rate limiting, audit logs) when running behind a proxy.
app.set('trust proxy', env.TRUST_PROXY);

// Request log (method, path without query string, status, duration).
app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    logger.info(
      {
        method: req.method,
        path: req.originalUrl.split('?')[0],
        status: res.statusCode,
        ms: Number(process.hrtime.bigint() - start) / 1e6,
        ip: req.ip,
      },
      'request'
    );
  });
  next();
});

app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
  })
);
app.use(generalLimiter);
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use('/auth', authRoutes);
app.use('/users', usersRoutes);
app.use('/notes', notesRoutes);
app.use('/admin', adminRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
