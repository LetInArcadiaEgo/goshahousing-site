import { readFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();

const ROUTE_MAP = new Map<string, { file: string; status: number }>([
  ['/', { file: 'index.html', status: 200 }],
  ['/about', { file: 'about/index.html', status: 200 }],
  ['/our-team', { file: 'our-team/index.html', status: 200 }],
  ['/contact', { file: 'contact/index.html', status: 200 }],
  ['/search', { file: 'search/index.html', status: 200 }],
  ['/cart', { file: 'cart/index.html', status: 200 }],
  ['/404', { file: '404/index.html', status: 404 }]
]);

const htmlCache = new Map<string, Promise<string>>();

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') {
    return '/';
  }
  return pathname.replace(/\/+$/, '') || '/';
}

function resolveRoute(pathname: string): { file: string; status: number } {
  const normalized = normalizePathname(pathname);
  return ROUTE_MAP.get(normalized) ?? { file: '404/index.html', status: 404 };
}

async function readHtmlFile(relPath: string): Promise<string> {
  if (!htmlCache.has(relPath)) {
    const absolute = path.join(ROOT, relPath);
    htmlCache.set(relPath, readFile(absolute, 'utf8'));
  }
  return htmlCache.get(relPath)!;
}

export async function buildCloneHtmlResponse(pathname: string, method: 'GET' | 'HEAD'): Promise<Response> {
  const route = resolveRoute(pathname);
  const html = await readHtmlFile(route.file);

  return new Response(method === 'HEAD' ? null : html, {
    status: route.status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}
