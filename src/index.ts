import 'reflect-metadata';
import dotenv from 'dotenv';
dotenv.config();

import { config } from '@config';
import logger from '@logger';
import express, { Application, Request, Response } from 'express';
import { createAuthRoutes } from './auth/infrastructure/routes/auth-routes';
import { createTestRoutes } from './tests/infraestructure/routes/test-routes';
import { createCourseRoutes } from './course/infrastructure/routes/course-routes';
import { createContestRoutes } from './contests/infrastructure/contests.router';
import { createProblemsRouter } from './problems/infrastructure/problems.router';
import { configureSwagger } from './config/swagger.config';
import { createSubmissionsRouter } from './submissions/infrastructure/submissions.router';
import { prisma } from './share/infrastructure/prisma-client';
import helmet from 'helmet';
import cors from 'cors';
import { globalLimiter } from './share/infrastructure/middleware/rate-limit.middleware';
import { createTimeoutMiddleware } from './share/infrastructure/middleware/timeout.middleware';
import { createContainer } from './container';

const controllers = createContainer(prisma);

const app: Application = express();

// Security (API-010). Order: client IP resolution -> headers -> CORS -> rate limit -> timeout -> body parsing.
app.set('trust proxy', config.security.trustProxy);
app.use(helmet());
app.use(cors({ origin: config.security.corsOrigin }));
app.use(globalLimiter);
app.use(createTimeoutMiddleware(config.security.requestTimeoutMs, logger));

// JSON body limit: 5 MB (larger payloads get HTTP 413).
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

if (config.app.nodeEnv !== 'production') {
  configureSwagger(app);
}

app.get('/', (req: Request, res: Response) => {
  res.json({
    message: 'API is working correctly! 🚀',
    timestamp: new Date().toISOString(),
    endpoints: {
      health: '/health',
      healthLive: '/health/live',
      healthReady: '/health/ready',
      auth: '/api/auth',
      tests: '/api/tests',
      courses: '/api/courses',
    },
  });
});

app.get('/health/live', (req: Request, res: Response) => {
  res.status(200).json({
    status: 'OK',
    uptime: process.uptime(),
  });
});

// Temporary compatibility route for existing health monitors
app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({
    status: 'OK',
    uptime: process.uptime(),
  });
});

app.get('/health/ready', async (req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      status: 'ready',
      database: 'connected',
    });
  } catch {
    res.status(503).json({
      status: 'unavailable',
      database: 'disconnected',
    });
  }
});

// API-006 (#60): legacy /api/user routes are disabled; code remains in Git history.
// Profile/statistics replacement: API-032 (https://github.com/Ditmar/api-leetcode/issues/86).
app.use('/api/auth', createAuthRoutes(controllers.auth));
app.use('/api/tests', createTestRoutes(controllers.tests));
app.use('/api/courses', createCourseRoutes(controllers.course));
app.use('/api/contests', createContestRoutes(controllers.contests));
app.use('/api/problems', createProblemsRouter(controllers.problems));
app.use('/api', createSubmissionsRouter(controllers.submissions));

app.use('*', (req: Request, res: Response) => {
  res.status(404).json({
    error: 'Route not found',
    path: req.originalUrl,
  });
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

const shutdown = (signal: string): void => {
  if (isShuttingDown) return;

  isShuttingDown = true;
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

      process.exit(error ? 1 : 0);
    } catch (err) {
      clearTimeout(timeout);
      logger.error(`Prisma shutdown error: ${String(err)}`);
      process.exit(1);
    }
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export default app;
