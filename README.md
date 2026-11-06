# tunistic-web

The Tunistic Capital website. Plain HTML, one stylesheet and a small Node build that wraps every
page in one layout; deployed on Netlify.

> **Placeholder.** This repo is the TUN-4 scaffold: structure, build, CI and deploy only. The copy,
> the structure of the page and the brand are TUN-3's, and every string on the site today is a
> placeholder, not a claim. No analytics or third-party vendors are wired in; TUN-7 decides that.

## Layout

```
src/pages/
  index.html          placeholder home page (marked noindex until TUN-3)
  404.html            not-found page
src/partials/
  header.html         shared header: site name, nav from site.config.mjs
  footer.html         shared footer
src/static/           copied to dist/ as is: styles.css (neutral tokens only)
scripts/build.mjs     layout, {{TOKENS}}, link check; writes dist/
site.config.mjs       site name, canonical URL, API/build version token, nav
test/                 build smoke tests (npm test)
netlify.toml          build command, publish directory, security and cache headers
.github/workflows/ci.yml  npm ci → build → smoke test on every push and PR
```

### Pages and tokens

Each page starts with a `<!-- {json} -->` line holding its meta:

| Key | Meaning |
| --- | --- |
| `title` | Page title; the site name is appended automatically |
| `description` | `<meta name="description">`, omitted when absent |
| `nav` | Id of the current nav item in `site.config.mjs` (highlighted in the header) |
| `noindex` | Adds `<meta name="robots" content="noindex">` |
| `bodyClass` | Optional class on `<body>` |

Pages are wrapped in one layout with `src/partials/header.html` and `src/partials/footer.html`.
Tokens available in a page, a partial or the layout:

`{{SITE_NAME}}`, `{{SITE_URL}}`, `{{API_VERSION}}`, `{{YEAR}}`, `{{PAGE_TITLE}}`,
`{{PAGE_DESCRIPTION}}`, `{{NAV}}`

An unknown token fails the build rather than shipping as literal braces.

Files map to clean URLs: `index.html` → `/`, `404.html` → `/404.html`,
`about.html` → `/about/index.html` (link to it as `/about/`). The build also fails on a broken
internal link or `#anchor`.

## Develop

Requires Node 20 or newer (CI and Netlify use 22). There are no runtime dependencies.

```bash
npm install        # writes package-lock.json the first time; no dependencies to fetch
npm run dev        # builds, then serves dist/ on http://localhost:8000
npm run build      # writes dist/
npm test           # builds and runs the smoke tests in test/
```

`npm run dev` serves `dist/` with `python3 -m http.server`; use any static file server if you prefer.

## Deploy

Netlify site linked to this repo:

- **Production:** every push to `main` builds with `node scripts/build.mjs` and publishes `dist/`.
- **Deploy previews:** every pull request gets one.
- **Domain:** `https://tunistic.com` (DNS on Cloudflare; see `site.config.mjs`).

The build is portable: `npm ci && npm run build` on a clean checkout produces the site, which is
exactly what CI checks.

Security headers (HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
`Permissions-Policy`) are set in `netlify.toml` for every response.

## Notes for the next tickets

- **TUN-3 (brand):** replace the copy in `src/pages/`, the tokens in `src/static/styles.css` and
  drop `noindex` from the home page. Nothing in `scripts/build.mjs` or `netlify.toml` should need
  to change.
- **TUN-7 (vendors):** no scripts, fonts, analytics or embeds are loaded from third parties today,
  on purpose. Add them here and in `netlify.toml` when that decision is made.
- No secrets belong in this repo; anything a build or function needs is a Netlify environment
  variable set in the site settings.
