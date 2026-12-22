# Tunistic Capital

A static introduction to the firm and its systematic research for visitors to
https://tunistic.com. The directory leads to the firm overview, research approach and contact page.
Privacy and website terms are linked in every footer. Email links open the visitor’s mail client.
There are no forms, analytics scripts, client scripts or third-party requests.

## Local development

Use Node 22 and npm. Run `npm ci`, then `npm run build` and `npm test`.
Run `npm run dev` for a local preview at http://localhost:8000 (requires Python 3).
Rebuild after editing.

- `src/Site.svelte` renders the shared layout and directory at build time.
- `src/pages/*.html` contains trusted HTML fragments with a JSON metadata comment
  on the first line. Only include reviewed, repository-owned content.
- `site.config.mjs` defines the canonical origin, directory entries and social metadata.
- `scripts/build.mjs` validates metadata, renders pages with Svelte, copies
  `src/static/`, generates sitemap and robots files and checks local links and anchors.
- GitHub Actions installs dependencies, builds, runs smoke tests and archives `dist/`.

## Release

Netlify configuration uses Node 22, `node scripts/build.mjs` and the `dist/` directory.
The tunistic-web project publishes from main. Check the deploy preview and GitHub
CI before merging. Verify HTTPS, redirects and the deployed content after release.
Svelte is a required build dependency even when npm omits development packages.
The static output contains no Svelte runtime.

## Optional public macOS download

Downloads default to off. This static site can serve **public** Tunistic Trading
installers only. Never stage restricted, account-only or test builds. App
authentication and entitlements remain in Trading.

1. In a trusted release job, verify the universal app, Developer ID signature,
   notarization, staple and final DMG checksum on macOS. The web build trusts
   those native attestations and independently hashes the bytes.
2. Before building, set `TRADING_RELEASE_DIR` to an absolute directory outside
   the site and publish tree containing the DMG and `manifest.json`. The exact
   fields are `version` (stable X.Y.Z), `filename` (e.g.
   `Tunistic-Trading-1.2.3-universal.dmg`), `sha256` (64 lowercase hex digits),
   and the booleans `universal`, `developerIdSigned`, `notarized`, `stapled`.
3. Only after independent approval for unrestricted public distribution, set
   `TRADING_PUBLIC_APPROVAL` to `<filename>:<sha256>` in protected production
   build settings. Never derive approval automatically from the input manifest.
   Keep both inputs out of previews. Netlify contexts other than production
   are disabled.
4. Inspect the built homepage, DMG and Netlify `dist/_headers` rule. Verify
   the first-party response is HTTP 200 without redirects, with attachment
   disposition and matching SHA-256. The local Python dev server ignores
   Netlify headers. Clear approval and rebuild to remove the current link and
   file. Previously published copies may remain accessible.
