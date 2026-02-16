#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = process.cwd();
const BASE_URL = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:3000';

const ROUTES = ['/', '/about', '/our-team', '/contact', '/search', '/404'];

const VIEWPORTS = [
  { name: 'mobile-320x568', width: 320, height: 568 },
  { name: 'mobile-375x667', width: 375, height: 667 },
  { name: 'mobile-390x844', width: 390, height: 844 },
  { name: 'mobile-414x896', width: 414, height: 896 },
  { name: 'tablet-768x1024', width: 768, height: 1024 },
  { name: 'tablet-834x1112', width: 834, height: 1112 },
  { name: 'desktop-1280x720', width: 1280, height: 720 },
  { name: 'desktop-1366x768', width: 1366, height: 768 },
  { name: 'desktop-1536x960', width: 1536, height: 960 },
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
  return route.replace(/^\//, '').replace(/\//g, '_') || 'home';
}

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

async function capture() {
  const stamp = timestamp();
  const outRoot = path.join(ROOT, 'screenshots', `local-audit-${stamp}`);
  const records = [];

  await ensureDir(outRoot);

  const browser = await chromium.launch({ headless: true });

  try {
    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: 1
      });

      const page = await context.newPage();
      const viewportDir = path.join(outRoot, viewport.name);
      await ensureDir(viewportDir);

      for (const route of ROUTES) {
        const slug = routeSlug(route);
        const url = `${BASE_URL}${route}`;

        await page.goto(url, { waitUntil: 'networkidle', timeout: 90000 });
        await page.waitForTimeout(1500);

        const foldShot = path.join(viewportDir, `${slug}--fold.png`);
        const fullShot = path.join(viewportDir, `${slug}--full.png`);

        await page.screenshot({ path: foldShot, fullPage: false });
        await page.screenshot({ path: fullShot, fullPage: true });

        const metrics = await page.evaluate(() => {
          const q = (selector) => document.querySelector(selector);
          const header = q('#header');
          const firstSection = q('main #sections section');
          const navLink = q('#header nav a, .header-nav a, .header-menu-nav-item a');
          const bodyStyle = getComputedStyle(document.body);

          const getRect = (node) => {
            if (!node) {
              return null;
            }
            const r = node.getBoundingClientRect();
            return { top: r.top, left: r.left, width: r.width, height: r.height };
          };

          return {
            url: window.location.href,
            title: document.title,
            scrollHeight: document.documentElement.scrollHeight,
            bodyFontFamily: bodyStyle.fontFamily,
            bodyFontSize: bodyStyle.fontSize,
            headerRect: getRect(header),
            firstSectionRect: getRect(firstSection),
            navFontFamily: navLink ? getComputedStyle(navLink).fontFamily : null,
            navFontSize: navLink ? getComputedStyle(navLink).fontSize : null
          };
        });

        records.push({
          route,
          viewport,
          url,
          foldShot: path.relative(ROOT, foldShot),
          fullShot: path.relative(ROOT, fullShot),
          metrics
        });

        console.log(`captured ${viewport.name} ${route}`);
      }

      await context.close();
    }
  } finally {
    await browser.close();
  }

  const manifestPath = path.join(outRoot, 'audit.json');
  await fs.writeFile(
    manifestPath,
    JSON.stringify(
      {
        capturedAt: new Date().toISOString(),
        baseUrl: BASE_URL,
        viewports: VIEWPORTS,
        routes: ROUTES,
        records
      },
      null,
      2
    )
  );

  console.log(`local audit screenshots written to ${path.relative(ROOT, outRoot)}`);
}

capture().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

