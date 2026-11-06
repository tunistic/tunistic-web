# tunistic-web

The Tunistic Capital website. Plain HTML, one stylesheet and a small Node build that wraps every
page in one layout and generates its metadata; deployed on Netlify.

> **Placeholder.** The copy, the structure of the page and the brand are TUN-3's, and every string
> on the site today is a placeholder, not a claim. No analytics or third-party vendors are wired
> in; TUN-7 leaves that decision to Nate.

## Layout

```
src/pages/
  index.html          placeholder home page (marked noindex until TUN-3)
  404.html            not-found page
src/partials/
  header.html         shared header: site name, nav from site.config.mjs
  footer.html         shared footer
src/static/           copied to dist/ as is: styles.css, og-image.png (placeholder social card)
scripts/build.mjs     layout, {{TOKENS}}, SEO tags, sitemap/robots, link check; writes dist/
site.config.mjs       site name, canonical URL, API/build version token, nav, SEO defaults
test/                 build smoke tests (npm test)
netlify.toml          build command, publish directory, security and cache headers
.github/workflows/ci.yml  npm ci → build → smoke test on every push and PR
```

The build also writes `dist/sitemap.xml` and `dist/robots.txt`; neither is committed.

### Pages and tokens

Each page starts with a `<!-- {json} -->` line holding its meta:

| Key | Meaning |
| --- | --- |
| `title` | Page title; the site name is appended automatically. Required. |
| `description` | `<meta name="description">` and the social description. Required unless `noindex`. |
| `nav` | Id of the current nav item in `site.config.mjs` (highlighted in the header) |
| `noindex` | Adds `<meta name="robots" content="noindex">` and keeps the page out of `sitemap.xml` |
| `bodyClass` | Optional class on `<body>` |
| `canonical` | Optional canonical override: a site-relative path or an absolute URL on the same origin |
| `image` | Optional site-relative social image, replacing `seo.socialImage` from `site.config.mjs` |
| `imageAlt` | Alt text for that image |
| `type` | Open Graph type, default `website` (e.g. `article`) |
| `updated` | Optional ISO date (`2026-01-31`) for `<lastmod>` in the sitemap |

Pages are wrapped in one layout with `src/partials/header.html` and `src/partials/footer.html`.
Tokens available in a page, a partial or the layout:

`{{SITE_NAME}}`, `{{SITE_URL}}`, `{{API_VERSION}}`, `{{YEAR}}`, `{{PAGE_TITLE}}`,
`{{PAGE_DESCRIPTION}}`, `{{PAGE_URL}}`, `{{NAV}}`

An unknown token fails the build rather than shipping as literal braces.

Files map to clean URLs: `index.html` → `/`, `404.html` → `/404.html`,
`about.html` → `/about/index.html` (link to it as `/about/`). The build also fails on a broken
internal link or `#anchor`.

## SEO and metadata

Everything is generated from `site.config.mjs` and the page's front-matter; there is nothing to
maintain per page beyond `title` and `description`.

- **Head tags:** per-page `<title>`, meta description, self-referential absolute `<link rel="canonical">`,
  and Open Graph/Twitter tags (`og:title`, `og:description`, `og:url`, `og:image`, `twitter:card`,
  …). The social card defaults to `/og-image.png`, a neutral 1200×630 placeholder that TUN-3
  replaces with real brand art; point `seo.socialImage` at the new file and no page changes.
- **Structured data:** every page carries one JSON-LD `@graph` with `Organization`, `WebSite` and
  the page's own `WebPage`, linked by `@id`. `Organization.url`, `logo` and `sameAs` come from
  `site.config.mjs`; the brand's profiles and logo are empty placeholders until TUN-3 sets them.
- **`sitemap.xml`:** every indexable page, with `<lastmod>` when front-matter has `updated`.
  `noindex` pages are left out, as are 404s.
- **`robots.txt`:** allows everything, adds any `seo.robotsDisallow` paths, and points at the
  absolute sitemap URL.
- **Checks:** the build fails on a missing `title`, on an indexable page with no `description`,
  on an unknown front-matter key (a misspelled `noindex` is a real risk), on an off-site
  `canonical`, and on two pages claiming the same canonical. It warns when a title or description
  is long enough for search results to truncate it.
- **Right now:** every page is still `noindex` (TUN-3's copy is not written), so `sitemap.xml` is
  valid XML but empty and the build warns about it. When TUN-3 drops `noindex` from the home page
  the sitemap fills in; no build change is needed.

No analytics, fonts, scripts or embeds are loaded from third parties.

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
exactly what CI checks (including that `dist/sitemap.xml` and `dist/robots.txt` were written).

Security headers (HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
`Permissions-Policy`) are set in `netlify.toml` for every response; `styles.css`, `sitemap.xml`,
`robots.txt` and `og-image.png` get a short cache lifetime.

## Notes for the next tickets

- **TUN-3 (brand):** replace the copy in `src/pages/`, the tokens in `src/static/styles.css`, the
  placeholder `src/static/og-image.png` (then update `seo.socialImage` if the name changes) and
  drop `noindex` from the home page. Fill in `seo.organization.logo` and `sameAs`. Nothing in the
  layout, the sitemap or `netlify.toml` should need to change.
- **TUN-7 (vendors):** no scripts, fonts, analytics or embeds are loaded from third parties today,
  on purpose. Add them here and in `netlify.toml` when that decision is made.
- No secrets belong in this repo; anything a build or function needs is a Netlify environment
  variable set in the site settings.
