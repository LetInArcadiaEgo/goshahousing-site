#!/usr/bin/env node
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';

const ROOT = process.cwd();
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';

const ROUTE_MAP = new Map([
  ['/', { file: 'index.html', status: 200 }],
  ['/about', { file: 'about/index.html', status: 200 }],
  ['/our-team', { file: 'our-team/index.html', status: 200 }],
  ['/contact', { file: 'contact/index.html', status: 200 }],
  ['/search', { file: 'search/index.html', status: 200 }],
  ['/cart', { file: 'cart/index.html', status: 200 }],
  ['/404', { file: '404/index.html', status: 404 }]
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

function normalizeRoute(inputPath) {
  if (!inputPath || inputPath === '/') {
    return '/';
  }
  return inputPath.replace(/\/+$/, '') || '/';
}

function resolveStaticCandidate(requestPath) {
  const cleanPath = requestPath.replace(/^\/+/, '');
  if (!cleanPath) {
    return null;
  }

  const absolute = path.resolve(ROOT, cleanPath);
  if (!absolute.startsWith(ROOT)) {
    return null;
  }

  return absolute;
}

async function readResponse(fileRelPath) {
  const absolute = path.join(ROOT, fileRelPath);
  const body = await fs.readFile(absolute);
  const ext = path.extname(absolute).toLowerCase();
  const type = MIME_TYPES[ext] || 'application/octet-stream';
  return { body, type };
}

const server = http.createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    const pathname = requestUrl.pathname;

    const staticCandidate = resolveStaticCandidate(pathname);
    if (staticCandidate) {
      try {
        const stat = await fs.stat(staticCandidate);
        if (stat.isFile()) {
          const body = await fs.readFile(staticCandidate);
          const ext = path.extname(staticCandidate).toLowerCase();
          const type = MIME_TYPES[ext] || 'application/octet-stream';
          res.writeHead(200, { 'Content-Type': type });
          res.end(body);
          return;
        }
      } catch {
        // Not a static file; continue to route handling.
      }
    }

    const normalizedPath = normalizeRoute(pathname);
    const routeDef = ROUTE_MAP.get(normalizedPath);

    if (routeDef) {
      const { body, type } = await readResponse(routeDef.file);
      res.writeHead(routeDef.status, { 'Content-Type': type });
      res.end(body);
      return;
    }

    const fallback = await readResponse('404/index.html');
    res.writeHead(404, { 'Content-Type': fallback.type });
    res.end(fallback.body);
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Server error: ${error.message}`);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Serving clone on http://${HOST}:${PORT}`);
});
