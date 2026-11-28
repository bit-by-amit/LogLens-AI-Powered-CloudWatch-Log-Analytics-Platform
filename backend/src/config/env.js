const path = require('node:path');
require('dotenv').config({ path: path.resolve(process.cwd(), '.env') });

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  role: process.env.ROLE || 'api',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/cloudwatch_assistant',
  jwtSecret: process.env.JWT_SECRET || 'local-development-only-change-me',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  logSource: (process.env.LOG_SOURCE || 'mock').toLowerCase(),
  awsRegion: process.env.AWS_REGION || 'ap-south-1',
  awsLogGroup: process.env.AWS_LOG_GROUP || '/aws/application/auth',
  cloudWatchQueryLimit: Math.min(Math.max(Number(process.env.CLOUDWATCH_QUERY_LIMIT || 1000), 1), 10000),
  cloudWatchQueryTimeoutMs: Number(process.env.CLOUDWATCH_QUERY_TIMEOUT_MS || 300000),
  workerPollIntervalMs: Number(process.env.WORKER_POLL_INTERVAL_MS || 2000),
  openAiApiKey: process.env.OPENAI_API_KEY || '',
  openAiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  openAiBaseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
};

if (env.nodeEnv === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || /local|change|replace/i.test(process.env.JWT_SECRET))) {
  throw new Error('Set JWT_SECRET to a unique random value of at least 32 characters in production.');
}

if (!['mock', 'cloudwatch'].includes(env.logSource)) {
  throw new Error('LOG_SOURCE must be either "mock" or "cloudwatch".');
}

module.exports = env;
