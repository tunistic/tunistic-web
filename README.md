# Tunistic Capital

A static introduction to the firm and its systematic research for visitors to
https://tunistic.com. The directory leads to the firm overview and research approach.
Unconfirmed contact details and legal notices are excluded pending owner review.
There are no forms, analytics, client scripts or third-party requests.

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
The configuration alone does not establish a linked project or enable previews.
Confirm the existing Tunistic project, its repository link and the approved deploy
before publishing. Serve the site at the apex only. Verify TLS and HTTP redirects
to the canonical HTTPS origin. Keep DNS changes limited to verified web records
and preserve mail records, nameservers and unrelated subdomains.
