import { config } from '@config';
import logger from '@logger';
import { PrismaClient } from '@prisma/client';
import { createSlowQueryLogger } from './monitoring/slow-query-logger';

const prisma = new PrismaClient({
  log: [
    { emit: 'event', level: 'query' },
    { emit: 'stdout', level: 'error' },
    ...(config.app.nodeEnv === 'development'
      ? ([
          { emit: 'stdout', level: 'info' },
          { emit: 'stdout', level: 'warn' },
        ] as const)
      : []),
  ],
});

prisma.$on(
  'query',
  createSlowQueryLogger(config.monitoring.slowQueryMs, logger)
);

prisma
  .$connect()
  .then(() => {
    logger.info('Connected to PostgreSQL database');
  })
  .catch((error: Error) => {
    logger.error(`Failed to connect to database: ${error.message}`);
    process.exit(1);
  });

export { prisma };
