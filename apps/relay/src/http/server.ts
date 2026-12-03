import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { applySecurityHeaders, buildCsp } from './headers';
import { serveStatic } from './static';

export interface HttpDeps {
  showcaseDir: string;
  allowedOrigins: string[];
  connectionCount(): number;
}

export function createHttpServer(deps: HttpDeps): Server {
  const csp = buildCsp(deps.allowedOrigins);
  return createServer((req, res) => {
    applySecurityHeaders(res, csp);
    const path = (req.url ?? '/').split('?')[0];
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.setHeader('Allow', 'GET, HEAD');
      return void res.end();
    }
    if (path === '/healthz') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      return void res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ ok: true, connections: deps.connectionCount() }));
    }
    void serveStatic(deps.showcaseDir, req, res);
  });
}