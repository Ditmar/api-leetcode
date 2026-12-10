import 'reflect-metadata';
import dotenv from 'dotenv';
dotenv.config();

import { config } from '@config';
import logger from '@logger';
import { prisma } from './share/infrastructure/prisma-client';
import { createContainer, createTestSubmissionUseCase } from './container';
import { startTestExpiryFinalizer } from './tests/application/finalize-expired/FinalizeExpiredTests';
import { createApp } from './app';
import { PistonCodeRunner } from './infrastructure/code-runner/piston-code-runner';
import { validatePistonAtStartup } from './startup/piston-startup';
import {
  flushSentry,
  initSentry,
} from './share/infrastructure/monitoring/sentry';

initSentry();

const app = createApp({
  controllers: createContainer(prisma),
  checkDatabase: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
});

let server: ReturnType<typeof app.listen> | undefined;
let isShuttingDown = false;
let stopTestExpiry: () => void = () => undefined;

const startServer = async (): Promise<void> => {
  const codeRunner = new PistonCodeRunner();

  const pistonReady = await validatePistonAtStartup({
    codeRunner,
    required: config.PISTON_REQUIRED,
    logger,
  });

  if (!pistonReady) return;

  if (isShuttingDown) return;

  server = app.listen(config.app.port, () => {
    stopTestExpiry = startTestExpiryFinalizer(
      prisma,
      createTestSubmissionUseCase(prisma, codeRunner),
      () =>
        logger.warn(
          'Test expiry finalization failed; pending answers will be retried'
        )
    );
    logger.info(`Server is running on port ${config.app.port}`);

    if (config.app.nodeEnv !== 'production') {
      logger.info(`Swagger is running on port ${config.app.port}/docs`);
    }

    logger.info(`Environment: ${config.app.nodeEnv}`);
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
  stopTestExpiry();
  logger.info(`${signal} received. Starting graceful shutdown...`);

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
