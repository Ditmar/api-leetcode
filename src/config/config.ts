import configIn from 'config';
import pino from 'pino';
import { configSchema } from './config-schema';

const safeParseConfig = (config: unknown) => {
  const result = configSchema.safeParse(config);

  if (!result.success) {
    const details = result.error.issues
      .map(issue => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');

    const logger = pino(pino.destination({ dest: 2, sync: true }));
    logger.error(
      'Configuration validation failed. Application startup aborted.'
    );
    logger.error(details);
    process.exit(1);
  }

  return result.data;
};

const getConfig = () => {
  return safeParseConfig(configIn);
};

const config = getConfig();

export { config };
