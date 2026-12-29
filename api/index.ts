import app from '../src/app.js';
import config from '../src/config/index.js';
import { assertValidConfig } from '../src/config/validateConfig.js';

assertValidConfig(config);

export default app;
