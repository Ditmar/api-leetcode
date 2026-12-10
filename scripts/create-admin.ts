import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaClient, Role } from '@prisma/client';
import { AuthUserPassword } from '../src/auth/domain/auth-user-password';
import { AuthUserEmail } from '../src/auth/domain/auth-user-email';

const prisma = new PrismaClient();

const main = async (): Promise<void> => {
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.ALLOW_SEED !== 'true'
  ) {
    throw new Error(
      'Admin creation does not run in production. Set ALLOW_SEED=true to allow it.'
    );
  }

  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error('ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD are required');
  }

  new AuthUserEmail(email);
  new AuthUserPassword(password);

  const existing = await prisma.user.findUnique({
    where: { email },
  });

  if (existing) {
    if (existing.role !== Role.ADMIN) {
      throw new Error('A normal user already exists with this email');
    }

    console.log('Administrator already exists. No changes made.');
    return;
  }

  const existingAdmin = await prisma.user.findFirst({
    where: { role: Role.ADMIN },
  });

  if (existingAdmin) {
    throw new Error('An administrator already exists');
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  await prisma.user.create({
    data: {
      name,
      email,
      password: hashedPassword,
      role: Role.ADMIN,
    },
  });

  console.log(`Administrator created: ${email}`);
};

main()
  .catch(error => {
    console.error('Admin creation failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
