import { buildCloneHtmlResponse } from '../../lib/clone-site';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getPathname(request: Request): string {
  return new URL(request.url).pathname;
}

async function handleRequest(request: Request, method: 'GET' | 'HEAD'): Promise<Response> {
  try {
    return await buildCloneHtmlResponse(getPathname(request), method);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(`Unable to serve cloned page: ${message}`, {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

export async function GET(request: Request): Promise<Response> {
  return handleRequest(request, 'GET');
}

export async function HEAD(request: Request): Promise<Response> {
  return handleRequest(request, 'HEAD');
}
