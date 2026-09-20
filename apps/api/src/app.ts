import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import sdkRoutes from './routes/sdk';
import eventsRoutes from './routes/events';
import formsRoutes from './routes/forms';
import responsesRoutes from './routes/responses';
import domainsRoutes from './routes/domains';
import webhooksRoutes from './routes/webhooks';
import analyticsRoutes from './routes/analytics';
import projectsRoutes from './routes/projects';
import aiRoutes from './routes/ai';
import { errorHandler } from './middleware/errorHandler';

export function createApp(): Express {
  const app = express();

  // Allow cross-origin requests for browser SDKs and Dashboard
  app.use(
    cors({
      origin: true, // Echo origin
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-FeedbackLab-Key',
        'X-FeedbackLab-Origin',
        'X-FeedbackLab-Signature',
        'X-FeedbackLab-Event',
      ],
    })
  );

  app.use(express.json({ limit: '5mb' }));

  // Health check endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'healthy',
      service: 'feedbacklab-api',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
    });
  });

  // Mount API v1 Routes
  app.use('/api/v1/sdk', sdkRoutes);
  app.use('/api/v1', sdkRoutes); // Also mount /api/v1/identify directly
  app.use('/api/v1', eventsRoutes);
  app.use('/api/v1', formsRoutes);
  app.use('/api/v1', responsesRoutes);
  app.use('/api/v1', domainsRoutes);
  app.use('/api/v1', webhooksRoutes);
  app.use('/api/v1', analyticsRoutes);
  app.use('/api/v1', projectsRoutes);
  app.use('/api/v1/ai', aiRoutes);

  // Global error handler
  app.use(errorHandler);

  return app;
}
