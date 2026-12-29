import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { databaseGuard } from './middleware/databaseGuard.js';
import { checkOrigin } from './middleware/originCheck.js';
import { notFoundHandler, errorHandler } from './utils/ApiError.js';
import authRoutes from './routes/authRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import apiRoutes from './routes/apiRoutes.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());
  app.use(
    cors({
      origin: [env.CLIENT_URL],
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
    })
  );

  app.get('/api/health', (req, res) => {
    res.json({ data: { status: 'ok', service: 'releaselens-api', time: new Date().toISOString() } });
  });

  // Root path information
  app.get('/', (req, res) => {
    res.json({
      service: 'ReleaseLens API',
      version: '1.0.0',
      status: 'running',
      documentation: 'See README.md for API endpoints',
      frontend: env.CLIENT_URL,
      endpoints: {
        health: '/api/health',
        auth: '/api/auth/*',
        projects: '/api/projects/*',
        environments: '/api/environments/*',
        snapshots: '/api/snapshots/*',
        drift: '/api/drift/*',
        deployments: '/api/deployments/*',
        dashboard: '/api/dashboard/*',
        reports: '/api/reports/*'
      }
    });
  });

  app.use('/api', checkOrigin);
  app.use('/api', databaseGuard);

  app.use('/api/auth', authRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
