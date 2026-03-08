/**
 * Middleware unit tests.
 *
 * Tests individual middleware modules in isolation using a minimal Express app:
 *  - corsMiddleware
 *  - securityHeaders
 *  - errorHandler
 */
import { describe, it, expect, vi } from 'vitest';
import express, { Request, Response, NextFunction } from 'express';
import supertest from 'supertest';
import { corsMiddleware } from '../middleware/cors.js';
import { securityHeaders } from '../middleware/security-headers.js';
import { errorHandler } from '../middleware/error-handler.js';

// ---------------------------------------------------------------------------
// corsMiddleware
// ---------------------------------------------------------------------------

describe('corsMiddleware — allowed origin', () => {
  const app = express();
  app.use(corsMiddleware);
  app.get('/ping', (_req: Request, res: Response) => res.json({ ok: true }));
  const request = supertest(app);

  it('sets Access-Control-Allow-Origin for allowed origin', async () => {
    const res = await request.get('/ping').set('Origin', 'http://localhost:3000');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });

  it('sets Vary: Origin header', async () => {
    const res = await request.get('/ping').set('Origin', 'http://localhost:3000');
    expect(res.headers['vary']).toContain('Origin');
  });

  it('sets Access-Control-Allow-Methods', async () => {
    const res = await request.get('/ping').set('Origin', 'http://localhost:3000');
    expect(res.headers['access-control-allow-methods']).toBeDefined();
  });

  it('sets Access-Control-Allow-Headers', async () => {
    const res = await request.get('/ping').set('Origin', 'http://localhost:3000');
    expect(res.headers['access-control-allow-headers']).toBeDefined();
  });

  it('sets Access-Control-Allow-Credentials', async () => {
    const res = await request.get('/ping').set('Origin', 'http://localhost:3000');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });
});

describe('corsMiddleware — disallowed origin', () => {
  const app = express();
  app.use(corsMiddleware);
  app.get('/ping', (_req: Request, res: Response) => res.json({ ok: true }));
  const request = supertest(app);

  it('does not set ACAO header for unknown origin', async () => {
    const res = await request.get('/ping').set('Origin', 'https://evil.example.com');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('corsMiddleware — OPTIONS preflight', () => {
  const app = express();
  app.use(corsMiddleware);
  app.get('/ping', (_req: Request, res: Response) => res.json({ ok: true }));
  const request = supertest(app);

  it('returns 204 for OPTIONS preflight from allowed origin', async () => {
    const res = await request
      .options('/ping')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'GET');
    expect(res.status).toBe(204);
  });

  it('returns 204 for OPTIONS preflight (body is empty)', async () => {
    const res = await request
      .options('/ping')
      .set('Origin', 'http://localhost:3000');
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
  });
});

describe('corsMiddleware — no Origin header', () => {
  it('passes through requests with no Origin header', async () => {
    const app = express();
    app.use(corsMiddleware);
    app.get('/ping', (_req: Request, res: Response) => res.json({ ok: true }));
    const res = await supertest(app).get('/ping');
    expect(res.status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// securityHeaders
// ---------------------------------------------------------------------------

describe('securityHeaders middleware', () => {
  const app = express();
  app.use(securityHeaders);
  app.get('/ping', (_req: Request, res: Response) => res.json({ ok: true }));
  const request = supertest(app);

  it('sets X-Content-Type-Options: nosniff', async () => {
    const res = await request.get('/ping');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('sets X-Frame-Options: DENY', async () => {
    const res = await request.get('/ping');
    expect(res.headers['x-frame-options']).toBe('DENY');
  });

  it('sets Strict-Transport-Security header', async () => {
    const res = await request.get('/ping');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=/);
  });

  it('sets Referrer-Policy header', async () => {
    const res = await request.get('/ping');
    expect(res.headers['referrer-policy']).toBeDefined();
  });

  it('sets Content-Security-Policy header', async () => {
    const res = await request.get('/ping');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
  });

  it('sets Permissions-Policy header', async () => {
    const res = await request.get('/ping');
    expect(res.headers['permissions-policy']).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// errorHandler
// ---------------------------------------------------------------------------

describe('errorHandler middleware', () => {
  it('catches thrown errors and returns 500', async () => {
    const app = express();
    app.use(express.json());
    app.get('/error', (_req: Request, _res: Response, next: NextFunction) => {
      next(new Error('Something went wrong'));
    });
    // Express 5-compatible error handler: four parameters
    app.use(errorHandler);

    const res = await supertest(app).get('/error');
    expect(res.status).toBe(500);
    expect(res.body.status).toBe('error');
    expect(res.body.message).toBe('Internal server error.');
  });

  it('returns JSON content-type on error', async () => {
    const app = express();
    app.get('/error', (_req: Request, _res: Response, next: NextFunction) => {
      next(new Error('Boom'));
    });
    app.use(errorHandler);

    const res = await supertest(app).get('/error');
    expect(res.headers['content-type']).toMatch(/application\/json/);
  });
});

// ---------------------------------------------------------------------------
// Body parser
// ---------------------------------------------------------------------------

describe('Body parser — content-type handling', () => {
  it('parses application/json body', async () => {
    const app = express();
    app.use(express.json());
    app.post('/echo', (req: Request, res: Response) => res.json(req.body));

    const res = await supertest(app)
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send({ hello: 'world' });
    expect(res.status).toBe(200);
    expect(res.body.hello).toBe('world');
  });

  it('accepts empty body without error', async () => {
    const app = express();
    app.use(express.json());
    app.post('/echo', (req: Request, res: Response) => res.json({ body: req.body }));

    const res = await supertest(app).post('/echo');
    expect(res.status).toBe(200);
  });
});
