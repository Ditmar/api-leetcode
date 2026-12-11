import 'reflect-metadata';
import dotenv from 'dotenv';
dotenv.config();

import { config } from '@config';
import logger from '@logger';
import { prisma } from './share/infrastructure/prisma-client';
import { createContainer } from './container';
import { createApp } from './app';
import { PistonCodeRunner } from './infrastructure/code-runner/piston-code-runner';
import { validatePistonAtStartup } from './startup/piston-startup';
import {
  flushSentry,
  initSentry,
} from './share/infrastructure/monitoring/sentry';

initSentry();

const controllers = createContainer(prisma);

const app = createApp({
  controllers,
  checkDatabase: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
});

const cleanupExpiredRefreshTokens = async (): Promise<void> => {
  try {
    await controllers.refreshTokenRepository.deleteExpired();
    logger.info('Expired refresh tokens cleaned up successfully');
  } catch (error) {
    logger.error({
      message: 'Failed to clean up expired refresh tokens',
      error,
    });
  }
};

let refreshTokenCleanupInterval: ReturnType<typeof setInterval> | undefined;
let server: ReturnType<typeof app.listen> | undefined;
let isShuttingDown = false;

const startServer = async (): Promise<void> => {
  const codeRunner = new PistonCodeRunner();

  const pistonReady = await validatePistonAtStartup({
    codeRunner,
    required: config.PISTON_REQUIRED,
    logger,
  });

  if (!pistonReady || isShuttingDown) return;

  server = app.listen(config.app.port, () => {
    logger.info(`Server is running on port ${config.app.port}`);

    if (config.app.nodeEnv !== 'production') {
      logger.info(`Swagger is running on port ${config.app.port}/docs`);
    }

    logger.info(`Environment: ${config.app.nodeEnv}`);

    void cleanupExpiredRefreshTokens();

    refreshTokenCleanupInterval = setInterval(
      () => {
        void cleanupExpiredRefreshTokens();
      },
      60 * 60 * 1000
    );
  });

  server.on('error', (err: Error) => {
    logger.error({ err }, 'Failed to start server');
    process.exit(1);
  });
};

void startServer();

const shutdown = (signal: string): void => {
  if (isShuttingDown) return;

  isShuttingDown = true;
  logger.info(`${signal} received. Starting graceful shutdown...`);

  if (refreshTokenCleanupInterval) {
    clearInterval(refreshTokenCleanupInterval);
  }

  // Maximum shutdown time: 8 seconds
  const activeServer = server;
  const timeout = setTimeout(() => {
    logger.error('Graceful shutdown timed out');
    activeServer?.closeAllConnections();
    process.exit(1);
  }, 8000);

  if (!activeServer) {
    void prisma
      .$disconnect()
      .then(() => {
        clearTimeout(timeout);
        logger.info('Prisma disconnected');
        process.exit(0);
      })
      .catch((err: unknown) => {
        clearTimeout(timeout);
        logger.error(`Prisma shutdown error: ${String(err)}`);
        process.exit(1);
      });
    return;
  }

  // Stop accepting requests and wait for active requests
  activeServer.close(async (error?: Error) => {
    if (error) {
      logger.error({ err: error }, 'HTTP server close error');
    }

    try {
      await prisma.$disconnect();
      await flushSentry();

      clearTimeout(timeout);
      logger.info('Server closed: HTTP server and Prisma disconnected');

      process.exit(error ? 1 : 0);
    } catch (err) {
      clearTimeout(timeout);
      logger.error({ err }, 'Prisma shutdown error');
      process.exit(1);
    }
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export default app;
