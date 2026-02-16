#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();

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

async function main() {
  for (const mirror of DIR_MIRRORS) {
    await ensureSourceDirectory(mirror.source);
  }

  for (const mirror of DIR_MIRRORS) {
    await mirrorDirectory(mirror.source, mirror.target, mirror.excludeTopLevel ?? []);
    console.log(`Synced ${mirror.source} -> ${mirror.target}`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
