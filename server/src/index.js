const { getEnvConfig, validateRequiredEnv } = require('./config/env');
const { createApp } = require('./app');

function startServer() {
  const config = getEnvConfig();

  try {
    validateRequiredEnv(config);
  } catch (err) {
    console.error(`[Startup Error] ${err.message}`);
    console.error('Copy server/.env.example to server/.env and fill in the required values.');
    process.exit(1);
  }

  const app = createApp();
  app.listen(config.port, () => {
    console.log(
      `Nemo backend listening on http://localhost:${config.port} (${config.nodeEnv})`
    );
  });
}

startServer();
