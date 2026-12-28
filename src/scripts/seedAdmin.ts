import config from '../config/index.js';
import { connectDB, getMongoClient } from '../config/db.js';
import { getAuth } from '../config/auth.js';
import { User } from '../modules/user/user.model.js';

const main = async () => {
  if (!config.seedAdminEmail || !config.seedAdminPassword) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required');
  }

  await connectDB();
  const auth = await getAuth();

  let authUserId: string;

  try {
    const result = await auth.api.signUpEmail({
      body: {
        name: config.seedAdminName,
        email: config.seedAdminEmail,
        password: config.seedAdminPassword,
      },
    });
    authUserId = result.user.id;
    console.log('Created Better Auth admin identity');
  } catch (error) {
    const client = await getMongoClient();
    const existing = await client
      .db()
      .collection('user')
      .findOne({ email: config.seedAdminEmail.toLowerCase() });

    if (!existing) {
      throw error;
    }
    authUserId = String((existing as { id?: unknown; _id?: unknown }).id ?? (existing as { _id?: unknown })._id);
    console.log('Admin identity already exists, reusing it');
  }

  await User.findOneAndUpdate(
    { authUserId },
    {
      $set: {
        authUserId,
        email: config.seedAdminEmail.toLowerCase(),
        name: config.seedAdminName,
        role: 'admin',
        accountStatus: 'active',
        managerApprovalStatus: 'not_applicable',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  console.log(`Admin profile ready: ${config.seedAdminEmail}`);
};

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Failed to seed admin:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
