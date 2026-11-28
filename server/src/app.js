/** Builds the Express app: middleware, API routes and error handling. */

import express from 'express';
import cors from 'cors';
import eventsRouter from './routes/events.js';
import categoriesRouter from './routes/categories.js';
import geocodeRouter from './routes/geocode.js';
import meRouter from './routes/me.js';
import calendarRouter from './routes/calendar.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

/** Creates the configured Express app. */
export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ data: { status: 'ok' }, meta: {} });
  });

  app.use('/api/events', eventsRouter);
  app.use('/api/categories', categoriesRouter);
  app.use('/api/geocode', geocodeRouter);
  // Routes under /api/me require sign-in.
  app.use('/api/me', meRouter);
  // Public calendar feeds. The token in the URL is the key.
  app.use('/api/calendar', calendarRouter);

  // Error handlers must come after every route.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
