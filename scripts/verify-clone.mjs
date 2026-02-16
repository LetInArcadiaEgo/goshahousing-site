#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const REQUIRED_FILES = [
  'index.html',
  'about/index.html',
  'our-team/index.html',
  'contact/index.html',
  'search/index.html',
  '404/index.html',
  'clone-meta/manifest.json',
  'clone-meta/url-map.json',
  'clone-meta/runtime-overrides.js'
];

const ROUTE_EXPECTATIONS = [
  { route: '/', status: 200 },
  { route: '/about', status: 200 },
  { route: '/our-team', status: 200 },
  { route: '/contact', status: 200 },
  { route: '/search', status: 200 },
  { route: '/search?q=test', status: 200 },
  { route: '/cart', status: 404 },
  { route: '/404', status: 404 },
  { route: '/__not-real__', status: 404 }
];

const BLOCKED_RUNTIME_TOKENS = [
  'use.typekit.net',
  'Typekit.load',
  'https://fonts.gstatic.com',
  'SQUARESPACE_ROLLUPS',
  'data-name="static-context"',
  'Static.SQUARESPACE_CONTEXT',
  'site-bundle.'
];

function fail(message) {
  throw new Error(message);
}

async function assertFileExists(relPath) {
  const abs = path.join(ROOT, relPath);
  try {
    const stat = await fs.stat(abs);
    if (!stat.isFile()) {
      fail(`Expected file, found non-file: ${relPath}`);
    }
  } catch {
    fail(`Missing required file: ${relPath}`);
  }
}

function extractLoadBearingRefs(html) {
  const refs = [];

  for (const match of html.matchAll(/<(?:script|img|source)\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
    refs.push(match[1]);
  }

  for (const match of html.matchAll(/<link\b[^>]*\brel=["'][^"']*stylesheet[^"']*["'][^>]*\bhref=["']([^"']+)["']/gi)) {
    refs.push(match[1]);
  }

  for (const match of html.matchAll(/\bsrcset=["']([^"']+)["']/gi)) {
    const parts = match[1].split(',').map((part) => part.trim().split(/\s+/)[0]).filter(Boolean);
    refs.push(...parts);
  }

  for (const match of html.matchAll(/url\((["']?)([^)"']+)\1\)/gi)) {
    refs.push(match[2]);
  }

  return refs;
}

function isIgnorableRef(ref) {
  return (
    !ref ||
    ref.startsWith('#') ||
    ref.startsWith('data:') ||
    ref.startsWith('mailto:') ||
    ref.startsWith('tel:') ||
    ref.startsWith('javascript:')
  );
}

function isExternalRef(ref) {
  return /^https?:\/\//i.test(ref) || ref.startsWith('//');
}

function toLocalFile(ref) {
  const clean = ref.split('#')[0].split('?')[0];
  if (!clean.startsWith('/')) {
    return null;
  }
  return path.join(ROOT, clean.replace(/^\/+/, ''));
}

async function verifyLocalAssetRefs(pageRelPath) {
  const html = await fs.readFile(path.join(ROOT, pageRelPath), 'utf8');
  const refs = extractLoadBearingRefs(html);

  const missing = [];
  const externals = [];

  for (const ref of refs) {
    if (isIgnorableRef(ref)) {
      continue;
    }

    if (isExternalRef(ref)) {
      externals.push(ref);
      continue;
    }

    if (ref.startsWith('/')) {
      const local = toLocalFile(ref);
      if (!local) {
        continue;
      }

      try {
        const stat = await fs.stat(local);
        if (!stat.isFile()) {
          missing.push(ref);
        }
      } catch {
        missing.push(ref);
      }
    }
  }

  if (externals.length > 0) {
    fail(`${pageRelPath} still has external load-bearing refs: ${externals.slice(0, 5).join(', ')}`);
  }

  if (missing.length > 0) {
    fail(`${pageRelPath} has missing local refs: ${missing.slice(0, 5).join(', ')}`);
  }
}

async function verifyRuntimeDependencyMarkers(pageRelPath) {
  const html = await fs.readFile(path.join(ROOT, pageRelPath), 'utf8');

  for (const token of BLOCKED_RUNTIME_TOKENS) {
    if (html.includes(token)) {
      fail(`${pageRelPath} still contains blocked runtime dependency marker: ${token}`);
    }
  }
}

async function verifyContentAssertions() {
  const home = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
  const contact = await fs.readFile(path.join(ROOT, 'contact/index.html'), 'utf8');

  const navPaths = ['/about', '/our-team', '/contact'];
  for (const navPath of navPaths) {
    if (!home.includes(`href="${navPath}"`)) {
      fail(`Homepage nav missing link to ${navPath}`);
    }
  }

  if (!home.includes('href="/contact"')) {
    fail('Homepage CTA does not link to /contact');
  }

  if (home.includes('href="/cart"') || home.includes('href="/cart/"')) {
    fail('Homepage still links to deprecated /cart route');
  }

  const contactChecks = [
    '"title":"Name"',
    '"title":"Email"',
    '"title":"Phone"',
    '"title":"Message"',
    '"required":true'
  ];

  for (const token of contactChecks) {
    if (!contact.includes(token)) {
      fail(`Contact page missing expected form marker: ${token}`);
    }
  }
}

function waitForServerReady(child) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timed out waiting for serve-clone process to start')), 10000);

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      if (text.includes('Serving clone on')) {
        clearTimeout(timeout);
        resolve();
      }
    });

    child.on('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`serve-clone exited early with code ${code}`));
    });
  });
}

async function verifyRouteStatuses() {
  const port = 4317;
  const child = spawn(process.execPath, ['scripts/serve-clone.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  child.stderr.on('data', (chunk) => {
    process.stderr.write(chunk);
  });

  try {
    await waitForServerReady(child);

    for (const check of ROUTE_EXPECTATIONS) {
      const response = await fetch(`http://127.0.0.1:${port}${check.route}`);
      if (response.status !== check.status) {
        fail(`Route status mismatch for ${check.route}: expected ${check.status}, got ${response.status}`);
      }
    }
  } finally {
    child.kill('SIGTERM');
  }
}

async function verifyManifest() {
  const manifestPath = path.join(ROOT, 'clone-meta/manifest.json');
  const raw = await fs.readFile(manifestPath, 'utf8');
  const manifest = JSON.parse(raw);
  const expectedRoutes = ['/', '/about', '/our-team', '/contact', '/search', '/404'];
  const manifestRoutes = Array.isArray(manifest.routes) ? manifest.routes.map((route) => route.route) : [];

  if (!manifest.capturedAt) {
    fail('Manifest missing capturedAt');
  }

  if (!Array.isArray(manifest.routes) || manifest.routes.length < expectedRoutes.length) {
    fail('Manifest missing expected route records');
  }

  if (!Array.isArray(manifest.assets) || manifest.assets.length === 0) {
    fail('Manifest missing vendored assets');
  }

  for (const route of expectedRoutes) {
    if (!manifestRoutes.includes(route)) {
      fail(`Manifest missing expected route: ${route}`);
    }
  }

  if (manifestRoutes.includes('/cart')) {
    fail('Manifest still contains deprecated /cart route');
  }
}

async function main() {
  console.log('Verifying clone files...');
  for (const relPath of REQUIRED_FILES) {
    await assertFileExists(relPath);
  }

  console.log('Verifying manifest...');
  await verifyManifest();

  console.log('Verifying local asset references...');
  const htmlPages = REQUIRED_FILES.filter((file) => file.endsWith('.html'));
  for (const page of htmlPages) {
    await verifyLocalAssetRefs(page);
    await verifyRuntimeDependencyMarkers(page);
  }

  console.log('Verifying route statuses...');
  await verifyRouteStatuses();

  console.log('Verifying content checkpoints...');
  await verifyContentAssertions();

  console.log('Visual parity screenshot diff: not automated in this script.');
  console.log('verify:clone completed successfully.');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
