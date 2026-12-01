import 'reflect-metadata';
import dotenv from 'dotenv';
dotenv.config();

import { config } from '@config';
import logger from '@logger';
import { prisma } from './share/infrastructure/prisma-client';
import { createContainer } from './container';
import { createApp } from './app';

const app = createApp({
  controllers: createContainer(prisma),
  checkDatabase: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
});

const server = app.listen(config.app.port, () => {
  logger.info(`Server is running on port ${config.app.port}`);

  if (config.app.nodeEnv !== 'production') {
    logger.info(`Swagger is running on port ${config.app.port}/api-docs`);
  }

  logger.info(`Environment: ${config.app.nodeEnv}`);
});

server.on('error', (err: Error) => {
  logger.error(`Failed to start server: ${err.message}`);
  process.exit(1);
});

let isShuttingDown = false;
let shutdownExitCode = 0;

const shutdown = (signal: string, exitCode = 0): void => {
  if (isShuttingDown) {
    shutdownExitCode = Math.max(shutdownExitCode, exitCode);
    return;
  }

  isShuttingDown = true;
  shutdownExitCode = exitCode;
  logger.info(`${signal} received. Starting graceful shutdown...`);

  // Maximum shutdown time: 8 seconds
  const timeout = setTimeout(() => {
    logger.error('Graceful shutdown timed out');
    server.closeAllConnections();
    process.exit(1);
  }, 8000);

  // Stop accepting requests and wait for active requests
  server.close(async (error?: Error) => {
    if (error) {
      logger.error(`HTTP server close error: ${error.message}`);
    }

    try {
      await prisma.$disconnect();

      clearTimeout(timeout);
      logger.info('Server closed: HTTP server and Prisma disconnected');

      process.exit(error ? 1 : shutdownExitCode);
    } catch (err) {
      clearTimeout(timeout);
      logger.error(`Prisma shutdown error: ${String(err)}`);
      process.exit(1);
    }
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', reason => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  logger.error({ err }, 'Unhandled rejection');
  shutdown('unhandledRejection', 1);
});
process.on('uncaughtException', error => {
  logger.fatal({ err: error }, 'Uncaught exception');
  shutdown('uncaughtException', 1);
});
