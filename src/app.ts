import { config } from '@config';
import logger from '@logger';
import express, { Application, Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { createAuthRoutes } from './auth/infrastructure/routes/auth-routes';
import { createTestRoutes } from './tests/infraestructure/routes/test-routes';
import { createCourseRoutes } from './course/infrastructure/routes/course-routes';
import { createUserRoutes } from './user/infrastructure/routes/user-routes';
import { createContestRoutes } from './contests/infrastructure/contests.router';
import { createProblemsRouter } from './problems/infrastructure/problems.router';
import { createSubmissionsRouter } from './submissions/infrastructure/submissions.router';
import { configureSwagger } from './config/swagger.config';
import { globalLimiter } from './share/infrastructure/middleware/rate-limit.middleware';
import { createTimeoutMiddleware } from './share/infrastructure/middleware/timeout.middleware';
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

  app.set('trust proxy', config.security.trustProxy);
  app.use(helmet());
  app.use(cors({ origin: config.security.corsOrigin }));
  app.use(globalLimiter);
  app.use(createTimeoutMiddleware(config.security.requestTimeoutMs, logger));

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
        users: '/api/users',
      },
    });
  });

  app.get('/health/live', (req: Request, res: Response) => {
    res.status(200).json({
      status: 'OK',
      uptime: process.uptime(),
    });
  });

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

  app.use('/api/auth', createAuthRoutes(deps.controllers.auth));
  app.use('/api/tests', createTestRoutes(deps.controllers.tests));
  app.use('/api/courses', createCourseRoutes(deps.controllers.course));
  app.use('/api/users', createUserRoutes(deps.controllers.course));
  app.use('/api/contests', createContestRoutes(deps.controllers.contests));
  app.use('/api/problems', createProblemsRouter(deps.controllers.problems));
  app.use('/api', createSubmissionsRouter(deps.controllers.submissions));

  app.use('*', (req: Request, res: Response) => {
    res.status(404).json({
      error: 'Route not found',
      path: req.originalUrl,
    });
  });

  return app;
};
