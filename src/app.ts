import { config } from '@config';
import logger from '@logger';
import express, { Application, Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { createAuthRoutes } from './auth/infrastructure/routes/auth-routes';
import { createTestRoutes } from './tests/infraestructure/routes/test-routes';
import { createCourseRoutes } from './course/infrastructure/routes/course-routes';
import { createContestRoutes } from './contests/infrastructure/contests.router';
import { createProblemsRouter } from './problems/infrastructure/problems.router';
import { createSubmissionsRouter } from './submissions/infrastructure/submissions.router';
import { createExploreRouter } from './explore/infrastructure/explore.router';
import { createAdminRouter } from './admin/infrastructure/admin.router';
import { configureSwagger } from './config/swagger.config';
import { globalLimiter } from './share/infrastructure/middleware/rate-limit.middleware';
import { createTimeoutMiddleware } from './share/infrastructure/middleware/timeout.middleware';
import { createRequestLogger } from './share/infrastructure/middleware/request-logger.middleware';
import { requestIdMiddleware } from './share/infrastructure/middleware/request-id.middleware';
import { createSlowRequestMiddleware } from './share/infrastructure/middleware/slow-request.middleware';
import {
  sentryErrorReporter,
  sentryResponseReporter,
} from './share/infrastructure/monitoring/sentry';
import type { Controllers } from './container';

export interface AppDependencies {
  controllers: Controllers;
  /** Resolves if the database answers, rejects otherwise. Used by /health/ready. */
  checkDatabase: () => Promise<void>;
}

/**
 * Builds the Express app without opening a port, so tests can import it
 * and pass fake dependencies.
 */
export const createApp = (deps: AppDependencies): Application => {
  const app: Application = express();
  app.use(createRequestLogger(logger));

  app.use(requestIdMiddleware);
  app.use(createSlowRequestMiddleware(config.monitoring.slowRequestMs, logger));
  app.use(sentryResponseReporter);

  // Security (API-010). Order: client IP resolution -> headers -> CORS -> rate limit -> timeout -> body parsing.
  app.set('trust proxy', config.security.trustProxy);
  app.use(helmet());
  app.use(
    cors({
      origin: config.security.corsOrigin,
      exposedHeaders: ['X-Request-Id'],
    })
  );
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
        explore: '/api/explore',
        admin: '/api/admin',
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
      await deps.checkDatabase();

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
  app.use('/api/auth', createAuthRoutes(deps.controllers.auth));
  app.use('/api/tests', createTestRoutes(deps.controllers.tests));
  app.use('/api/courses', createCourseRoutes(deps.controllers.course));
  app.use('/api/contests', createContestRoutes(deps.controllers.contests));
  app.use('/api/problems', createProblemsRouter(deps.controllers.problems));
  app.use('/api/explore', createExploreRouter(deps.controllers.explore));
  app.use('/api/admin', createAdminRouter(deps.controllers.admin));
  app.use('/api', createSubmissionsRouter(deps.controllers.submissions));

  app.use('*', (req: Request, res: Response) => {
    res.status(404).json({
      error: 'Route not found',
      path: req.originalUrl,
    });
  });

  app.use(sentryErrorReporter);

  return app;
};
