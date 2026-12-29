import assert from 'node:assert/strict';
import test from 'node:test';
import { validateConfig, type ConfigInput } from './validateConfig.js';

const validProd: ConfigInput = {
  isProd: true,
  clientUrl: 'https://greenbasket-ai.vercel.app',
  serverUrl: 'https://greenbasket-server-api.vercel.app',
  betterAuthUrl: 'https://greenbasket-server-api.vercel.app',
  mongodbUri: 'mongodb+srv://example',
  betterAuthSecret: 'secret',
  sslStoreId: 'store-id',
  sslStorePass: 'store-pass',
};

test('accepts a complete production config with public https URLs', () => {
  assert.deepEqual(validateConfig(validProd).errors, []);
});

test('rejects localhost and non-https URLs in production', () => {
  const result = validateConfig({
    ...validProd,
    clientUrl: 'http://localhost:3000',
    serverUrl: 'http://greenbasket-server-api.vercel.app',
    betterAuthUrl: 'http://127.0.0.1:5000',
  });
  assert.equal(result.errors.length, 3);
  assert.match(result.errors.join(' '), /CLIENT_URL/);
  assert.match(result.errors.join(' '), /SERVER_URL/);
  assert.match(result.errors.join(' '), /BETTER_AUTH_URL/);
});

test('rejects missing required secrets in production', () => {
  const result = validateConfig({
    ...validProd,
    mongodbUri: '',
    betterAuthSecret: ' ',
    sslStoreId: '',
    sslStorePass: '',
  });
  assert.equal(result.errors.length, 4);
});

test('warns but does not fail for localhost URLs in development', () => {
  const result = validateConfig({
    ...validProd,
    isProd: false,
    clientUrl: 'http://localhost:3000',
    serverUrl: 'http://localhost:5000',
    betterAuthUrl: 'http://localhost:3000',
  });
  assert.deepEqual(result.errors, []);
  assert.match(result.warnings.join(' '), /CLIENT_URL/);
});
