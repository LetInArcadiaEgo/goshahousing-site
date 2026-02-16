#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const BASE_URL = 'https://www.goshahousing.com';
const BASE_HOST = new URL(BASE_URL).host;

const ROUTES = [
  { route: '/', out: 'index.html' },
  { route: '/about', out: 'about/index.html' },
  { route: '/our-team', out: 'our-team/index.html' },
  { route: '/contact', out: 'contact/index.html' },
  { route: '/search', out: 'search/index.html' },
  { route: '/cart', out: 'cart/index.html' },
  { route: '/404', out: '404/index.html' }
];

const ROUTE_SET = new Set(ROUTES.map((item) => normalizeRoutePath(item.route)));

const ALLOWED_HOSTS = new Set([
  'www.goshahousing.com',
  'static1.squarespace.com',
  'assets.squarespace.com',
  'images.squarespace-cdn.com',
  'definitions.sqspcdn.com',
  'use.typekit.net',
  'p.typekit.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
]);

const ROOT = process.cwd();
const META_DIR = path.join(ROOT, 'clone-meta');
const RAW_DIR = path.join(META_DIR, 'raw');

const urlTokenToCanonical = new Map();
const canonicalToAsset = new Map();
const queued = new Set();
const queue = [];
const routeSnapshots = [];

function normalizeRoutePath(route) {
  if (!route || route === '/') {
    return '/';
  }
  return route.replace(/\/+$/, '') || '/';
}

function hash(input) {
  return crypto.createHash('sha1').update(input).digest('hex');
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function trimUrlToken(raw) {
  return raw.replace(/[\"'`),;]+$/g, '');
}

function normalizeExternalUrl(raw, parentUrl) {
  if (!raw) {
    return null;
  }

  let candidate = decodeHtmlEntities(raw).replace(/\\\//g, '/').trim();
  candidate = trimUrlToken(candidate);

  if (!candidate) {
    return null;
  }

  if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  }

  if (candidate.startsWith('http://') || candidate.startsWith('https://')) {
    try {
      return new URL(candidate).href;
    } catch {
      return null;
    }
  }

  try {
    return new URL(candidate, parentUrl).href;
  } catch {
    return null;
  }
}

function shouldDownloadUrl(urlString) {
  try {
    const urlObj = new URL(urlString);
    if (!ALLOWED_HOSTS.has(urlObj.host)) {
      return false;
    }

    if (urlObj.host === BASE_HOST) {
      const normalizedPath = normalizeRoutePath(urlObj.pathname);
      if (ROUTE_SET.has(normalizedPath)) {
        return false;
      }

      const hasLikelyAssetPath =
        /\.[a-zA-Z0-9]{1,10}$/.test(urlObj.pathname) ||
        urlObj.pathname.startsWith('/api/') ||
        urlObj.pathname.startsWith('/s/') ||
        urlObj.pathname.startsWith('/static/');

      if (!hasLikelyAssetPath) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

function extractUrlTokens(text) {
  const tokens = new Set();
  const patterns = [
    /https?:\/\/[^\s"'()<>`]+/g,
    /\\\/\\\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}[^\s"'()<>`]*/g,
    /\/[\/][A-Za-z0-9.-]+\.[A-Za-z]{2,}[^\s"'()<>`]*/g,
    /https?:\\\/\\\/[^\s"'()<>`]+/g
  ];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const token = trimUrlToken(match[0]);
      if (token) {
        tokens.add(token);
      }
    }
  }

  return [...tokens];
}

function buildAssetRelativePath(assetUrl, contentType = '') {
  const urlObj = new URL(assetUrl);
  let pathname = decodeURIComponent(urlObj.pathname);
  if (pathname.endsWith('/')) {
    pathname += 'index';
  }

  let extension = path.extname(pathname);
  if (!extension) {
    if (contentType.includes('text/css')) {
      extension = '.css';
    } else if (contentType.includes('javascript')) {
      extension = '.js';
    } else if (contentType.includes('json')) {
      extension = '.json';
    } else if (contentType.includes('image/png')) {
      extension = '.png';
    } else if (contentType.includes('image/jpeg')) {
      extension = '.jpg';
    } else if (contentType.includes('image/svg')) {
      extension = '.svg';
    } else if (contentType.includes('font/woff2')) {
      extension = '.woff2';
    }
  }

  const rawDir = path.dirname(pathname).replace(/^\/+/, '');
  const safeDir = rawDir
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.replace(/[^a-zA-Z0-9._-]/g, '_'))
    .join('/');

  const base = path.basename(pathname, path.extname(pathname) || extension).replace(/[^a-zA-Z0-9._-]/g, '_') || 'file';
  const querySuffix = urlObj.search ? `__q_${hash(urlObj.search).slice(0, 10)}` : '';
  const finalExtension = extension || '.bin';

  const rel = path.posix.join('vendor', urlObj.host, safeDir, `${base}${querySuffix}${finalExtension}`);
  return rel.startsWith('/') ? rel.slice(1) : rel;
}

async function ensureDirForFile(filePath) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
}

function queueAsset(url) {
  if (canonicalToAsset.has(url) || queued.has(url)) {
    return;
  }
  queued.add(url);
  queue.push(url);
}

function registerTokens(text, parentUrl) {
  for (const token of extractUrlTokens(text)) {
    const canonical = normalizeExternalUrl(token, parentUrl);
    if (!canonical) {
      continue;
    }

    urlTokenToCanonical.set(token, canonical);
    if (shouldDownloadUrl(canonical)) {
      queueAsset(canonical);
    }
  }
}

function isTextAsset(contentType, relPath) {
  if (contentType.includes('text/')) {
    return true;
  }
  if (contentType.includes('javascript') || contentType.includes('json') || contentType.includes('xml')) {
    return true;
  }
  return /\.(css|js|json|xml|txt|map)$/i.test(relPath);
}

async function downloadOneAsset(url) {
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok) {
    throw new Error(`Failed ${url} -> HTTP ${response.status}`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const finalUrl = response.url;
  const bytes = Buffer.from(await response.arrayBuffer());

  const relPath = buildAssetRelativePath(finalUrl, contentType);
  const absPath = path.join(ROOT, relPath);

  await ensureDirForFile(absPath);
  await fs.writeFile(absPath, bytes);

  const entry = {
    sourceUrl: url,
    finalUrl,
    relPath,
    webPath: `/${relPath.replace(/\\/g, '/')}`,
    contentType,
    bytes: bytes.length,
    text: isTextAsset(contentType, relPath)
  };

  canonicalToAsset.set(url, entry);
  canonicalToAsset.set(finalUrl, entry);

  if (entry.text) {
    const text = bytes.toString('utf8');
    registerTokens(text, finalUrl);
  }
}

function buildReplacementPairs() {
  const pairs = new Map();

  const addPair = (from, to) => {
    if (!from || !to || from === to) {
      return;
    }
    pairs.set(from, to);
  };

  for (const [token, canonical] of urlTokenToCanonical.entries()) {
    const asset = canonicalToAsset.get(canonical);
    if (!asset) {
      continue;
    }

    addPair(token, asset.webPath);
    addPair(token.replace(/\\\//g, '/'), asset.webPath);
    addPair(token.replace(/\//g, '\\/'), asset.webPath.replace(/\//g, '\\/'));
  }

  for (const [canonical, asset] of canonicalToAsset.entries()) {
    addPair(canonical, asset.webPath);
    addPair(canonical.replace(/^https:/, 'http:'), asset.webPath);

    try {
      const urlObj = new URL(canonical);
      const protocolRelative = `//${urlObj.host}${urlObj.pathname}${urlObj.search}${urlObj.hash}`;
      addPair(protocolRelative, asset.webPath);
      addPair(canonical.replace(/\//g, '\\/'), asset.webPath.replace(/\//g, '\\/'));
      addPair(protocolRelative.replace(/\//g, '\\/'), asset.webPath.replace(/\//g, '\\/'));
    } catch {
      // Ignore invalid URL.
    }
  }

  return [...pairs.entries()].sort((a, b) => b[0].length - a[0].length);
}

function rewriteWithPairs(content, pairs) {
  let updated = content;
  for (const [from, to] of pairs) {
    updated = updated.split(from).join(to);
  }
  return updated;
}

function injectRuntimeScript(html) {
  const scriptTag = '<script src="/clone-meta/runtime-overrides.js"></script>';
  if (html.includes(scriptTag)) {
    return html;
  }

  if (html.includes('</body>')) {
    return html.replace('</body>', `  ${scriptTag}\n</body>`);
  }

  return `${html}\n${scriptTag}\n`;
}

function runtimeScriptSource() {
  return `(() => {
  const path = window.location.pathname;

  function onReady(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else {
      fn();
    }
  }

  function setupContactStub() {
    if (path !== '/contact') {
      return;
    }

    const form = document.querySelector('form');
    if (!form) {
      return;
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();

      let banner = document.querySelector('[data-local-clone-form-message]');
      if (!banner) {
        banner = document.createElement('div');
        banner.setAttribute('data-local-clone-form-message', 'true');
        banner.textContent = 'Thank you!';
        banner.style.marginTop = '16px';
        banner.style.fontWeight = '600';
        form.parentElement?.appendChild(banner);
      }
    });
  }

  function setupSearchStub() {
    if (path !== '/search') {
      return;
    }

    const renderEmpty = () => {
      const output = document.querySelector('.sqs-search-page-output');
      const list = document.querySelector('.sqs-search-container-list');
      const notice = document.querySelector('.sqs-search-page-notice');

      if (output) {
        output.classList.remove('hide');
        output.style.opacity = '1';
      }

      if (list) {
        list.innerHTML = '';
      }

      if (notice) {
        notice.classList.remove('hide');
        notice.textContent = 'No results found';
      }
    };

    renderEmpty();

    const form = document.querySelector('.sqs-search-page-input form') || document.querySelector('form');
    const input = document.querySelector('.search-input') || document.querySelector('input[type="search"]');

    if (form) {
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const query = input && input.value ? '?q=' + encodeURIComponent(input.value) : '';
        window.history.replaceState({}, '', '/search' + query);
        renderEmpty();
      });
    }
  }

  onReady(() => {
    setupContactStub();
    setupSearchStub();
  });
})();
`;
}

async function writeTextFile(filePath, content) {
  await ensureDirForFile(filePath);
  await fs.writeFile(filePath, content);
}

async function main() {
  console.log('Cloning source pages...');

  await fs.mkdir(META_DIR, { recursive: true });
  await fs.mkdir(RAW_DIR, { recursive: true });

  for (const routeDef of ROUTES) {
    const sourceUrl = new URL(routeDef.route, BASE_URL).href;
    const response = await fetch(sourceUrl, { redirect: 'follow' });
    const html = await response.text();

    const snapshot = {
      route: routeDef.route,
      sourceUrl,
      finalUrl: response.url,
      status: response.status,
      out: routeDef.out,
      bytes: Buffer.byteLength(html)
    };

    routeSnapshots.push({ ...snapshot, html });
    await writeTextFile(path.join(RAW_DIR, `${routeDef.route === '/' ? 'home' : routeDef.route.slice(1).replace(/\//g, '_')}.html`), html);

    registerTokens(html, response.url);

    console.log(`  ${routeDef.route} -> ${response.status}`);
  }

  console.log(`Discovered initial asset queue: ${queue.length}`);

  while (queue.length > 0) {
    const url = queue.shift();
    if (!url) {
      continue;
    }
    if (canonicalToAsset.has(url)) {
      continue;
    }

    try {
      await downloadOneAsset(url);
      const asset = canonicalToAsset.get(url);
      console.log(`  asset ${asset?.relPath ?? url}`);
    } catch (error) {
      console.warn(`  warning: ${error.message}`);
    }
  }

  const replacementPairs = buildReplacementPairs();
  console.log(`Replacement pairs: ${replacementPairs.length}`);

  for (const asset of new Set(canonicalToAsset.values())) {
    if (!asset.text || !/\.css$/i.test(asset.relPath)) {
      continue;
    }

    const absPath = path.join(ROOT, asset.relPath);
    const css = await fs.readFile(absPath, 'utf8');
    const rewrittenCss = rewriteWithPairs(css, replacementPairs);
    await fs.writeFile(absPath, rewrittenCss);
  }

  await writeTextFile(path.join(META_DIR, 'runtime-overrides.js'), runtimeScriptSource());

  for (const routeSnapshot of routeSnapshots) {
    let html = rewriteWithPairs(routeSnapshot.html, replacementPairs);
    html = injectRuntimeScript(html);
    await writeTextFile(path.join(ROOT, routeSnapshot.out), html);
  }

  const manifest = {
    capturedAt: new Date().toISOString(),
    sourceBaseUrl: BASE_URL,
    allowedHosts: [...ALLOWED_HOSTS],
    routes: routeSnapshots.map(({ html, ...rest }) => rest),
    assets: [...new Set(canonicalToAsset.values())]
      .map((item) => ({
        sourceUrl: item.sourceUrl,
        finalUrl: item.finalUrl,
        relPath: item.relPath,
        webPath: item.webPath,
        contentType: item.contentType,
        bytes: item.bytes
      }))
      .sort((a, b) => a.relPath.localeCompare(b.relPath))
  };

  await writeTextFile(path.join(META_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

  const urlMap = {};
  for (const [canonical, asset] of canonicalToAsset.entries()) {
    urlMap[canonical] = asset.webPath;
  }
  await writeTextFile(path.join(META_DIR, 'url-map.json'), JSON.stringify(urlMap, null, 2));

  console.log('Clone complete.');
  console.log(`Routes written: ${routeSnapshots.length}`);
  console.log(`Assets written: ${manifest.assets.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
