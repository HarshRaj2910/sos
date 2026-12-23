export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  // MongoDB duplicate key error
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({
      success: false,
      message: `An account or record with that ${field} already exists.`,
    });
  }

  // Invalid MongoDB ObjectId
  if (err?.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid identifier format.',
    });
  }

  const statusCode = err?.statusCode || 500;
  const message =
    statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : err?.message || 'Internal server error.';

  if (statusCode >= 500) {
    console.error('[SERVER ERROR]', err);
  }

  return res.status(statusCode).json({
    success: false,
    message,
  });
}
