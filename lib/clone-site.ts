import { readFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const HTML_SOURCE_ROOTS = [path.join(ROOT, 'public/clone-html'), ROOT];

const ROUTE_MAP = new Map<string, { file: string; status: number }>([
  ['/', { file: 'index.html', status: 200 }],
  ['/about', { file: 'about/index.html', status: 200 }],
  ['/our-team', { file: 'our-team/index.html', status: 200 }],
  ['/contact', { file: 'contact/index.html', status: 200 }],
  ['/search', { file: 'search/index.html', status: 200 }],
  ['/404', { file: '404/index.html', status: 404 }]
]);

const htmlCache = new Map<string, Promise<string>>();

function isEnoent(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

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
    htmlCache.set(
      relPath,
      (async () => {
        for (const sourceRoot of HTML_SOURCE_ROOTS) {
          const absolute = path.join(sourceRoot, relPath);
          try {
            return await readFile(absolute, 'utf8');
          } catch (error) {
            if (!isEnoent(error)) {
              throw error;
            }
          }
        }

        throw new Error(`Missing clone HTML file: ${relPath}`);
      })()
    );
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
