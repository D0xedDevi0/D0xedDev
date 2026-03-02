// CORS middleware placeholder — the server currently allows all origins.
// Extend this with the `cors` package when cross-origin restrictions are needed.
export function corsMiddleware(_req, _res, next) {
  next();
}
