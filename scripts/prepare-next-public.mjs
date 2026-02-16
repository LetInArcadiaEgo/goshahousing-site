#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { CLONE_HTML_FILES } from './harden-clone-html.mjs';

const ROOT = process.cwd();
const CLONE_HTML_TARGET_DIR = 'public/clone-html';

const DIR_MIRRORS = [
  { source: 'vendor', target: 'public/vendor' },
  { source: 'clone-meta', target: 'public/clone-meta', excludeTopLevel: ['raw'] }
];

async function ensureSourceDirectory(relPath) {
  const absolute = path.join(ROOT, relPath);
  try {
    const stat = await fs.stat(absolute);
    if (!stat.isDirectory()) {
      throw new Error(`Not a directory: ${relPath}`);
    }
  } catch (error) {
    throw new Error(`Missing required source directory: ${relPath} (${error.message})`);
  }
}

async function ensureSourceFile(relPath) {
  const absolute = path.join(ROOT, relPath);
  try {
    const stat = await fs.stat(absolute);
    if (!stat.isFile()) {
      throw new Error(`Not a file: ${relPath}`);
    }
  } catch (error) {
    throw new Error(`Missing required source file: ${relPath} (${error.message})`);
  }
}

function shouldCopyEntry(sourceRoot, sourcePath, excludeTopLevel = []) {
  if (excludeTopLevel.length === 0) {
    return true;
  }

  const rel = path.relative(sourceRoot, sourcePath);
  if (!rel) {
    return true;
  }

  const [firstSegment] = rel.split(path.sep);
  return !excludeTopLevel.includes(firstSegment);
}

async function mirrorDirectory(sourceRelPath, targetRelPath, excludeTopLevel = []) {
  const source = path.join(ROOT, sourceRelPath);
  const target = path.join(ROOT, targetRelPath);

  await fs.rm(target, { recursive: true, force: true });
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.cp(source, target, {
    recursive: true,
    force: true,
    filter: (sourcePath) => shouldCopyEntry(source, sourcePath, excludeTopLevel)
  });
}

async function mirrorCloneHtmlFiles(relPaths, targetDirRelPath) {
  const targetRoot = path.join(ROOT, targetDirRelPath);
  await fs.rm(targetRoot, { recursive: true, force: true });
  await fs.mkdir(targetRoot, { recursive: true });

  for (const relPath of relPaths) {
    const source = path.join(ROOT, relPath);
    const target = path.join(targetRoot, relPath);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(source, target);
  }
}

async function main() {
  for (const mirror of DIR_MIRRORS) {
    await ensureSourceDirectory(mirror.source);
  }
  for (const relPath of CLONE_HTML_FILES) {
    await ensureSourceFile(relPath);
  }

  for (const mirror of DIR_MIRRORS) {
    await mirrorDirectory(mirror.source, mirror.target, mirror.excludeTopLevel ?? []);
    console.log(`Synced ${mirror.source} -> ${mirror.target}`);
  }

  await mirrorCloneHtmlFiles(CLONE_HTML_FILES, CLONE_HTML_TARGET_DIR);
  console.log(`Synced captured HTML -> ${CLONE_HTML_TARGET_DIR}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
