#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { CLONE_HTML_FILES } from './harden-clone-html.mjs';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

const DIR_MIRRORS = [
  { source: 'vendor' },
  { source: 'clone-meta', excludeTopLevel: ['raw'] }
];

async function ensureSourceDirectory(relPath) {
  const absolute = path.join(ROOT, relPath);
  const stat = await fs.stat(absolute);
  if (!stat.isDirectory()) {
    throw new Error(`Not a directory: ${relPath}`);
  }
}

async function ensureSourceFile(relPath) {
  const absolute = path.join(ROOT, relPath);
  const stat = await fs.stat(absolute);
  if (!stat.isFile()) {
    throw new Error(`Not a file: ${relPath}`);
  }
}

function shouldCopyEntry(sourceRoot, sourcePath, excludeTopLevel = []) {
  if (excludeTopLevel.length === 0) return true;
  const rel = path.relative(sourceRoot, sourcePath);
  if (!rel) return true;
  const [firstSegment] = rel.split(path.sep);
  return !excludeTopLevel.includes(firstSegment);
}

async function mirrorDirectory(sourceRelPath, excludeTopLevel = []) {
  const source = path.join(ROOT, sourceRelPath);
  const target = path.join(DIST, sourceRelPath);
  await fs.cp(source, target, {
    recursive: true,
    force: true,
    filter: (sourcePath) => shouldCopyEntry(source, sourcePath, excludeTopLevel)
  });
}

async function copyHtmlFile(relPath) {
  const source = path.join(ROOT, relPath);
  const target = path.join(DIST, relPath);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.copyFile(source, target);
}

async function main() {
  for (const mirror of DIR_MIRRORS) {
    await ensureSourceDirectory(mirror.source);
  }
  for (const relPath of CLONE_HTML_FILES) {
    await ensureSourceFile(relPath);
  }

  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(DIST, { recursive: true });

  for (const mirror of DIR_MIRRORS) {
    await mirrorDirectory(mirror.source, mirror.excludeTopLevel ?? []);
    console.log(`Copied ${mirror.source}/ -> dist/${mirror.source}/`);
  }

  for (const relPath of CLONE_HTML_FILES) {
    await copyHtmlFile(relPath);
  }
  console.log(`Copied ${CLONE_HTML_FILES.length} HTML routes -> dist/`);

  // Cloudflare Pages looks for `dist/404.html` at the site root as the default
  // not-found page. Keep dist/404/index.html too so explicit /404 visits still
  // serve the captured 404 HTML (cart links are rewritten to /404).
  await fs.copyFile(path.join(ROOT, '404/index.html'), path.join(DIST, '404.html'));
  console.log('Copied 404/index.html -> dist/404.html (Cloudflare Pages 404 handler)');

  console.log(`Static build ready at ${path.relative(ROOT, DIST)}/`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
