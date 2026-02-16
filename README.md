# Gosha Housing Clone

Self-hosted clone of `https://www.goshahousing.com` built from captured HTML and vendored assets.

This repo serves the cloned pages in two ways:
- A lightweight static server (`scripts/serve-clone.mjs`)
- A Next.js app router that maps request paths to captured HTML (`app/`, `lib/clone-site.ts`)

## Repository Contents

- Captured route HTML:
  - `/` -> `index.html`
  - `/about` -> `about/index.html`
  - `/our-team` -> `our-team/index.html`
  - `/contact` -> `contact/index.html`
  - `/search` -> `search/index.html`
  - `/404` -> `404/index.html`
- Vendored assets under `vendor/`
- Clone metadata under `clone-meta/` (`manifest.json`, `url-map.json`, raw snapshots)
- Mirrored runtime assets for Next static serving under `public/vendor`, `public/clone-meta` (raw snapshots excluded), and `public/clone-html`

## Self-Hosting Guarantees

- Captured pages are rewritten to local asset paths only.
- Squarespace runtime bootstrap hooks are stripped from served route HTML.
- `/cart` is intentionally deprecated and resolves to `404` (no ecommerce backend is included).
- Runtime fallback logic in `clone-meta/runtime-overrides.js` blocks external runtime calls and provides local stubs for unsupported integrations.

## Prerequisites

- Node.js 20+
- npm

## Quick Start

```bash
npm install
npm run dev
```

Open: `http://127.0.0.1:4300`

## Scripts

- `npm run dev`
  - Syncs `vendor` plus filtered `clone-meta` (without raw snapshots) into `public/`, then starts Next dev server on `127.0.0.1:4300`.
- `npm run build`
  - Prepares public assets, then builds production Next output.
- `npm run start`
  - Prepares public assets, then runs Next production server on `127.0.0.1:4300`.
- `npm run clone:goshahousing`
  - Re-crawls configured routes from production, vendors assets, rewrites references, applies self-hosting hardening, and regenerates manifests.
- `npm run harden:clone`
  - Re-applies local hardening transforms to captured HTML (removes Squarespace runtime bootstrap hooks and deprecated cart links).
- `npm run prepare:next-public`
  - Copies `vendor -> public/vendor`, selected `clone-meta` files -> `public/clone-meta` (excluding `clone-meta/raw`), and captured route HTML -> `public/clone-html`.
- `npm run serve:clone`
  - Runs standalone static clone server on `127.0.0.1:3000` (override with `HOST`/`PORT`).
- `npm run verify:clone`
  - Verifies required files, local asset references, route statuses, and key content checkpoints.
- `npm run screenshots:capture`
  - Captures source-vs-clone screenshots across multiple viewports into `screenshots/<timestamp>/`.

## Re-Clone Workflow

1. `npm run clone:goshahousing`
2. `npm run prepare:next-public`
3. `npm run verify:clone`
4. Optional: `npm run screenshots:capture`

## Project Layout

```text
app/                      # Next.js route handlers
lib/                      # Shared clone-serving logic
scripts/                  # Clone/verify/screenshot utilities
vendor/                   # Vendored external assets
clone-meta/               # Clone manifests and raw source snapshots
public/vendor/            # Next-served mirror of vendor/
public/clone-meta/        # Next-served mirror of clone-meta/ (without raw snapshots)
public/clone-html/        # Next-served mirror of captured route HTML
index.html + route dirs/  # Captured route HTML files
```

## Known Limitations

- Form submission and search are local stubs in this clone; they do not call a backend service.
- `verify:clone` validates functional structure but does not run pixel-diff visual parity checks.

## Troubleshooting

- `Missing required source directory` during `prepare:next-public`:
  - Run `npm run clone:goshahousing` first.
- Port in use:
  - Override `PORT` for `serve:clone`, or stop the conflicting process.
- Browser sandbox/environment blocks local binds:
  - Run commands in a normal local shell session with loopback networking enabled.
