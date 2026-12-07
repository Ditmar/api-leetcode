import { config } from '@config';
import pino from 'pino';

const logger = pino({
  level: config.app.logLevel ?? 'info',
  transport:
    config.app.nodeEnv === 'production'
      ? undefined
      : {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        },
  redact: {
    paths: [
      'authorization',
      'cookie',
      'cookies',
      'headers.authorization',
      'headers.cookie',
      'headers["set-cookie"]',
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      'password',
      'refreshToken',
      'accessToken',
      '*.password',
      '*.refreshToken',
      '*.accessToken',
      'req.body.password',
      'req.body.refreshToken',
      'req.body.accessToken',
    ],
    remove: true,
  },
  base: {
    services: 'api-leetcode',
  },
});
export default logger;
