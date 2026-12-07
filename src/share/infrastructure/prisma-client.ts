import { config } from '@config';
import logger from '@logger';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  log:
    config.app.nodeEnv === 'development'
      ? ['query', 'info', 'warn', 'error']
      : ['error'],
});

prisma
  .$connect()
  .then(() => {
    logger.info('Connected to PostgreSQL database');
  })
  .catch((error: Error) => {
    logger.error({ err: error }, 'Failed to connect to database');
    process.exit(1);
  });

export { prisma };
