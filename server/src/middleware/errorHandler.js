/** Error types and the final error-handling middleware. */

/** An error with an HTTP status, e.g. new HttpError(404, "Event not found"). */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Responds 404 for unknown routes. */
export function notFound(req, res) {
  res.status(404).json({ error: { message: `Route not found: ${req.method} ${req.originalUrl}` } });
}

/**
 * Sends errors as { error: { message } } and hides the details of unexpected 500s.
 * Express needs all four arguments to treat this as an error handler.
 */
export function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: { message: status >= 500 ? 'Internal server error' : err.message },
  });
}
