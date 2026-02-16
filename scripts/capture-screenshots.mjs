#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const ROOT = process.cwd();
const SOURCE_BASE = 'https://www.goshahousing.com';
const LOCAL_HOST = '127.0.0.1';
const LOCAL_PORT = Number(process.env.CLONE_SCREENSHOT_PORT || 4300);
const LOCAL_BASE = `http://${LOCAL_HOST}:${LOCAL_PORT}`;

const ROUTES = ['/', '/about', '/our-team', '/contact', '/search', '/cart', '/404'];

const VIEWPORTS = [
  { name: 'mobile-375x667', width: 375, height: 667 },
  { name: 'mobile-390x844', width: 390, height: 844 },
  { name: 'tablet-768x1024', width: 768, height: 1024 },
  { name: 'desktop-1366x768', width: 1366, height: 768 },
  { name: 'desktop-1920x1080', width: 1920, height: 1080 }
];

function timestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function routeSlug(route) {
  if (route === '/') {
    return 'home';
  }
  return route.replace(/^\//, '').replace(/\//g, '_');
}

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

function waitForServerReady(child) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Timed out waiting for local server startup'));
    }, 12000);

    const onData = (chunk) => {
      const text = chunk.toString();
      if (text.includes('Serving clone on')) {
        clearTimeout(timeout);
        resolve();
      }
    };

    child.stdout.on('data', onData);

    child.on('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`serve-clone exited unexpectedly with code ${code}`));
    });
  });
}

async function main() {
  const stamp = timestamp();
  const outRoot = path.join(ROOT, 'screenshots', stamp);
  const sourceRoot = path.join(outRoot, 'source');
  const cloneRoot = path.join(outRoot, 'clone');

  await ensureDir(sourceRoot);
  await ensureDir(cloneRoot);

  const localServer = spawn(process.execPath, ['scripts/serve-clone.mjs'], {
    cwd: ROOT,
    env: { ...process.env, HOST: LOCAL_HOST, PORT: String(LOCAL_PORT) },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  localServer.stderr.on('data', (chunk) => {
    process.stderr.write(chunk);
  });

  try {
    await waitForServerReady(localServer);

    const browser = await chromium.launch({ headless: true });

    const records = [];

    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: 1,
        ignoreHTTPSErrors: true
      });

      const page = await context.newPage();

      for (const route of ROUTES) {
        const slug = routeSlug(route);

        const sourceUrl = `${SOURCE_BASE}${route}`;
        const sourceOut = path.join(sourceRoot, viewport.name, `${slug}.png`);
        await ensureDir(path.dirname(sourceOut));

        await page.goto(sourceUrl, { waitUntil: 'networkidle', timeout: 90000 });
        await page.waitForTimeout(1200);
        await page.screenshot({ path: sourceOut, fullPage: true });

        const cloneUrl = `${LOCAL_BASE}${route}`;
        const cloneOut = path.join(cloneRoot, viewport.name, `${slug}.png`);
        await ensureDir(path.dirname(cloneOut));

        await page.goto(cloneUrl, { waitUntil: 'networkidle', timeout: 90000 });
        await page.waitForTimeout(1200);
        await page.screenshot({ path: cloneOut, fullPage: true });

        records.push({
          viewport: viewport.name,
          route,
          sourceUrl,
          cloneUrl,
          sourceFile: path.relative(ROOT, sourceOut),
          cloneFile: path.relative(ROOT, cloneOut)
        });

        console.log(`captured ${viewport.name} ${route}`);
      }

      await context.close();
    }

    await browser.close();

    await fs.writeFile(
      path.join(outRoot, 'manifest.json'),
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          sourceBase: SOURCE_BASE,
          cloneBase: LOCAL_BASE,
          routes: ROUTES,
          viewports: VIEWPORTS,
          captures: records
        },
        null,
        2
      )
    );

    console.log(`screenshots written to ${path.relative(ROOT, outRoot)}`);
  } finally {
    localServer.kill('SIGTERM');
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
