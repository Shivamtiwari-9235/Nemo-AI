const express = require('express');
const cors = require('cors');
const { getEnvConfig } = require('./config/env');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();
  const config = getEnvConfig();

  app.disable('x-powered-by');

  const corsOptions = config.corsOrigins.length > 0
    ? {
        origin: config.corsOrigins,
        credentials: true,
      }
    : {
        origin: !config.isProduction,
      };

  app.use(cors(corsOptions));
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
