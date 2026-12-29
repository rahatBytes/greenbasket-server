export type ConfigInput = {
  isProd: boolean;
  clientUrl: string;
  serverUrl: string;
  betterAuthUrl: string;
  mongodbUri: string;
  betterAuthSecret: string;
  sslStoreId: string;
  sslStorePass: string;
};

export type ConfigValidationResult = {
  errors: string[];
  warnings: string[];
};

const LOCAL_HOST_RE = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?(\/|$)/i;

const URL_KEYS = ['CLIENT_URL', 'SERVER_URL', 'BETTER_AUTH_URL'] as const;

const REQUIRED_SECRET_KEYS = [
  'MONGODB_URI',
  'BETTER_AUTH_SECRET',
  'SSLCOMMERZ_STORE_ID',
  'SSLCOMMERZ_STORE_PASS',
] as const;

export function validateConfig(input: ConfigInput): ConfigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const urls: Record<(typeof URL_KEYS)[number], string> = {
    CLIENT_URL: input.clientUrl,
    SERVER_URL: input.serverUrl,
    BETTER_AUTH_URL: input.betterAuthUrl,
  };

  for (const key of URL_KEYS) {
    const value = urls[key].trim();
    if (input.isProd) {
      if (!/^https:\/\//i.test(value) || LOCAL_HOST_RE.test(value)) {
        errors.push(`${key} must be a public https:// URL in production`);
      }
    } else if (LOCAL_HOST_RE.test(value)) {
      warnings.push(`${key} points to localhost; set a public https:// URL before deploying`);
    }
  }

  const secrets: Record<(typeof REQUIRED_SECRET_KEYS)[number], string> = {
    MONGODB_URI: input.mongodbUri,
    BETTER_AUTH_SECRET: input.betterAuthSecret,
    SSLCOMMERZ_STORE_ID: input.sslStoreId,
    SSLCOMMERZ_STORE_PASS: input.sslStorePass,
  };

  for (const key of REQUIRED_SECRET_KEYS) {
    if (!secrets[key].trim()) {
      const message = `${key} is not set`;
      if (input.isProd) errors.push(message);
      else warnings.push(message);
    }
  }

  return { errors, warnings };
}

export function assertValidConfig(input: ConfigInput): void {
  const { errors, warnings } = validateConfig(input);
  for (const warning of warnings) {
    console.warn(`[config] ${warning}`);
  }
  if (errors.length > 0) {
    throw new Error(`Invalid server configuration:\n- ${errors.join('\n- ')}`);
  }
}
