import 'dotenv/config';

const config = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  serverUrl: process.env.SERVER_URL || 'http://localhost:5000',
  mongodbUri: process.env.MONGODB_URI || '',
  deliveryCharge: 60,
};

export default config;
