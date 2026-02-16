#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();

const DIR_MIRRORS = [
  { source: 'vendor', target: 'public/vendor' },
  { source: 'clone-meta', target: 'public/clone-meta' }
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

async function mirrorDirectory(sourceRelPath, targetRelPath) {
  const source = path.join(ROOT, sourceRelPath);
  const target = path.join(ROOT, targetRelPath);

  await fs.rm(target, { recursive: true, force: true });
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.cp(source, target, { recursive: true, force: true });
}

async function main() {
  for (const mirror of DIR_MIRRORS) {
    await ensureSourceDirectory(mirror.source);
  }

  for (const mirror of DIR_MIRRORS) {
    await mirrorDirectory(mirror.source, mirror.target);
    console.log(`Synced ${mirror.source} -> ${mirror.target}`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
