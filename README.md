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
