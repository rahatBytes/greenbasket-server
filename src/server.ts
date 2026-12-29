import app from './app.js';
import config from './config/index.js';
import { connectDB } from './config/db.js';
import { assertValidConfig } from './config/validateConfig.js';

const start = async () => {
  assertValidConfig(config);
  try {
    await connectDB();
    console.log('MongoDB connected');
  } catch (error) {
    console.error(
      'MongoDB connection failed:',
      error instanceof Error ? error.message : error
    );
  }
  app.listen(config.port, () => {
    console.log(`GreenBasket API running at ${config.serverUrl}`);
  });
};

void start();
