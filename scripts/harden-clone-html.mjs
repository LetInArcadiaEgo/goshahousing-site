#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();

export const CLONE_HTML_FILES = [
  'index.html',
  'about/index.html',
  'our-team/index.html',
  'contact/index.html',
  'search/index.html',
  '404/index.html'
];

const TYPEKIT_SCRIPT_RE =
  /<script[^>]+src="(?:\/vendor\/|\/\/|https?:\/\/)(?:p\.|use\.)?typekit\.net\/[^"]+"[^>]*><\/script>\s*/gi;
const TYPEKIT_PRECONNECT_RE =
  /<link rel="preconnect" href="https:\/\/(?:p|use)\.typekit\.net"[^>]*>\s*/gi;
const FONT_LOADING_SCRIPT_RE =
  /<script>\s*document\.documentElement\.classList\.add\('wf-loading'\)\s*<\/script>\s*/gi;
const FONT_LOADING_STYLE_RE =
  /<style>@keyframes fonts-loading[\s\S]*?<\/style>\s*/gi;
const FONT_GSTATIC_PRECONNECT_RE =
  /<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>\s*/gi;
const POLYFILL_LEGACY_RE =
  /<script[^>]+src="\/vendor\/assets\.squarespace\.com\/_sqs\/polyfiller\/1\.6\/legacy\.js"[^>]*><\/script>\s*/gi;
const POLYFILL_MODERN_RE =
  /<script[^>]+src="\/vendor\/assets\.squarespace\.com\/_sqs\/polyfiller\/1\.6\/modern\.js"[^>]*><\/script>\s*/gi;
const SQUARESPACE_BOOTSTRAP_RE =
  /<script type="text\/javascript">SQUARESPACE_ROLLUPS = \{\};<\/script>[\s\S]*?<script data-name="static-context">[\s\S]*?<\/script>/gi;
const COOKIE_BANNER_RE = /<script>Static\.COOKIE_BANNER_CAPABLE = true;<\/script>\s*/gi;
const SITE_BUNDLE_RE =
  /<script defer="true" src="\/vendor\/static1\.squarespace\.com\/static\/vta\/[^"]+\/scripts\/site-bundle\.[^"]+\.js" type="text\/javascript"><\/script>\s*/gi;
const FLOATING_CART_RE =
  /<div id="floatingCart" class="floating-cart hidden">[\s\S]*?<\/a>\s*<\/div>\s*/gi;
const CART_LINK_RE = /\bhref="\/cart\/?"/g;

export function hardenCloneHtml(html) {
  let output = html;

  output = output.replace(TYPEKIT_SCRIPT_RE, '');
  output = output.replace(TYPEKIT_PRECONNECT_RE, '');
  output = output.replace(FONT_LOADING_SCRIPT_RE, '');
  output = output.replace(FONT_LOADING_STYLE_RE, '');
  output = output.replace(FONT_GSTATIC_PRECONNECT_RE, '');
  output = output.replace(POLYFILL_LEGACY_RE, '');
  output = output.replace(POLYFILL_MODERN_RE, '');
  output = output.replace(SQUARESPACE_BOOTSTRAP_RE, '');
  output = output.replace(COOKIE_BANNER_RE, '');
  output = output.replace(SITE_BUNDLE_RE, '');
  output = output.replace(FLOATING_CART_RE, '');
  output = output.replace(CART_LINK_RE, 'href="/404"');

  return output;
}

async function hardenFile(relPath) {
  const absPath = path.join(ROOT, relPath);
  const before = await fs.readFile(absPath, 'utf8');
  const after = hardenCloneHtml(before);

  if (before !== after) {
    await fs.writeFile(absPath, after);
    return { relPath, changed: true };
  }

  return { relPath, changed: false };
}

export async function hardenCloneFiles(relPaths = CLONE_HTML_FILES) {
  const results = [];
  for (const relPath of relPaths) {
    results.push(await hardenFile(relPath));
  }
  return results;
}

async function main() {
  const results = await hardenCloneFiles();
  const changed = results.filter((item) => item.changed).map((item) => item.relPath);

  if (changed.length === 0) {
    console.log('No HTML files required hardening updates.');
    return;
  }

  for (const relPath of changed) {
    console.log(`Hardened ${relPath}`);
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
