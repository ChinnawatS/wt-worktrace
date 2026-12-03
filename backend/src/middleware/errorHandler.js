// helper สร้าง error พร้อม status
export const httpError = (status, message) => Object.assign(new Error(message), { status });

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal error' });
}
