import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import config from './index';
import { getMongoClient } from './db';
import { sendPasswordResetEmail } from './mailer';

const buildAuth = async () => {
  if (!config.betterAuthSecret) {
    throw new Error('BETTER_AUTH_SECRET is not set');
  }

  const client = await getMongoClient();
  const db = client.db();

  return betterAuth({
    database: mongodbAdapter(db, { client }),
    baseURL: config.betterAuthUrl,
    basePath: '/api/auth',
    secret: config.betterAuthSecret,
    trustedOrigins: [config.clientUrl],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
      sendResetPassword: async ({ user, token }) => {
        const resetLink = `${config.clientUrl}/reset-password?token=${encodeURIComponent(token)}`;
        await sendPasswordResetEmail(user.email, resetLink);
      },
    },
    ...(config.googleClientId && config.googleClientSecret
      ? {
          socialProviders: {
            google: {
              clientId: config.googleClientId,
              clientSecret: config.googleClientSecret,
            },
          },
        }
      : {}),
  });
};

export type Auth = Awaited<ReturnType<typeof buildAuth>>;

const globalForAuth = globalThis as unknown as {
  __greenbasketAuth?: Promise<Auth> | undefined;
};

export async function getAuth(): Promise<Auth> {
  if (!globalForAuth.__greenbasketAuth) {
    globalForAuth.__greenbasketAuth = buildAuth().catch((error: unknown) => {
      globalForAuth.__greenbasketAuth = undefined;
      throw error;
    });
  }
  return globalForAuth.__greenbasketAuth;
}

export default getAuth;
