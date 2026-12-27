import 'dotenv/config';

const env = (key: string, fallback = ''): string => process.env[key] ?? fallback;

const nodeEnv = env('NODE_ENV', 'development');
const trimSlash = (value: string) => value.replace(/\/+$/, '');

const config = {
  port: Number(env('PORT', '5000')) || 5000,
  nodeEnv,
  isProd: nodeEnv === 'production',
  clientUrl: trimSlash(env('CLIENT_URL', 'http://localhost:3000')),
  serverUrl: trimSlash(env('SERVER_URL', 'http://localhost:5000')),

  mongodbUri: env('MONGODB_URI'),

  betterAuthSecret: env('BETTER_AUTH_SECRET'),
  betterAuthUrl: trimSlash(env('BETTER_AUTH_URL') || env('CLIENT_URL', 'http://localhost:3000')),
  googleClientId: env('GOOGLE_CLIENT_ID'),
  googleClientSecret: env('GOOGLE_CLIENT_SECRET'),

  cloudinaryCloudName: env('CLOUDINARY_CLOUD_NAME'),
  cloudinaryApiKey: env('CLOUDINARY_API_KEY'),
  cloudinaryApiSecret: env('CLOUDINARY_API_SECRET'),

  sslStoreId: env('SSLCOMMERZ_STORE_ID'),
  sslStorePass: env('SSLCOMMERZ_STORE_PASS'),
  sslIsLive: env('SSLCOMMERZ_IS_LIVE', 'false') === 'true',

  geminiApiKey: env('GEMINI_API_KEY'),
  geminiModel: env('GEMINI_MODEL', 'gemini-2.5-flash'),

  smtpHost: env('SMTP_HOST'),
  smtpPort: Number(env('SMTP_PORT', '587')) || 587,
  smtpUser: env('SMTP_USER'),
  smtpPass: env('SMTP_PASS'),
  mailFrom: env('MAIL_FROM', 'GreenBasket <no-reply@greenbasket.local>'),

  seedAdminName: env('SEED_ADMIN_NAME', 'GreenBasket Admin'),
  seedAdminEmail: env('SEED_ADMIN_EMAIL'),
  seedAdminPassword: env('SEED_ADMIN_PASSWORD'),

  deliveryCharge: Number(env('DELIVERY_CHARGE', '60')) || 60,
} as const;

export default config;
