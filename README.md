# tunistic-web

The Tunistic Capital website. Plain HTML, one stylesheet and a small Node build that wraps every
page in one layout and generates its metadata; deployed on Netlify.

> **Provisional copy.** The brand and design system are settled (TUN-3); the words are not. Every
> unverifiable fact — company registration, address, team, track record, regulatory status and
> contact channels — is marked as a placeholder or a TODO. The only optional third-party script is
> Sentry error monitoring, which is off unless `SENTRY_DSN` is set at build time (see below); any
> further vendor decision belongs to TUN-7.

## Layout

```
src/pages/
  index.html          home page
  about.html          the firm, its principles and the details still to confirm
  approach.html       the research process (research first, systematic, risk controlled)
  contact.html        contact page (contact channels are placeholders)
  privacy.html        privacy notice (DRAFT pending review, noindex)
  terms.html          terms of use (DRAFT pending review, noindex)
  404.html            not-found page
src/partials/
  header.html         shared header: site name, nav from site.config.mjs
  footer.html         shared footer: copyright, disclaimer, company-details placeholder, legal links
src/static/           copied to dist/ as is: styles.css, og-image.png (placeholder social card)
scripts/build.mjs     layout, {{TOKENS}}, SEO tags, sitemap/robots, link check, optional Sentry; writes dist/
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

### Pages

| Source | URL | In the header nav | Indexable |
| --- | --- | --- | --- |
| `index.html` | `/` | Home | yes |
| `about.html` | `/about/` | About | yes |
| `approach.html` | `/approach/` | Approach | yes |
| `contact.html` | `/contact/` | Contact | yes |
| `privacy.html` | `/privacy/` | no (footer) | no, draft |
| `terms.html` | `/terms/` | no (footer) | no, draft |
| `404.html` | `/404.html` | no | no |

The header nav is generated from `nav` in `site.config.mjs`; add a page there once it exists.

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
- **Right now:** the home, about, approach and contact pages are indexable and listed in
  `sitemap.xml`. Privacy and terms are clearly-marked placeholders and stay `noindex` (and out of
  the sitemap) until their wording is reviewed; remove `noindex` from their front-matter then.

No analytics, fonts or embeds are loaded from third parties. The only optional third-party script
is the Sentry loader described below, and it is emitted only when `SENTRY_DSN` is set.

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

## Error monitoring (Sentry, optional and off by default)

The build injects the Sentry Loader Script only when `SENTRY_DSN` is present in the build
environment. With it unset there is no Sentry tag, no request and no runtime dependency; the build
and tests behave exactly as before.

- **Required to enable:** `SENTRY_DSN` — the public client DSN for the `tunistic-web` Sentry
  project. Set it in Netlify's site environment (or locally for a manual build), never in this
  repository. Nate must confirm the Sentry project and supply this value.
- **Optional overrides:** `SENTRY_ENVIRONMENT` (otherwise Netlify's `CONTEXT`, e.g. `production` or
  `deploy-preview`) and `SENTRY_RELEASE` (otherwise Netlify's `COMMIT_REF`).
- **How it is wired:** the build derives the public key from the DSN and emits one
  `<script src="https://js.sentry-cdn.com/<publicKey>.min.js" crossorigin="anonymous">` tag in the
  shared layout. Sentry's loader supplies the rest of the project configuration; the DSN is never
  written into the HTML or logged. A malformed DSN fails the build without printing its value.
- **No npm dependency and no bundler:** this is the Sentry Loader Script, not `@sentry/browser`.
- **No CSP header today,** so `netlify.toml` needs no change. If a CSP is added later, allow the
  Sentry loader/bundle hosts in `script-src` and the ingest host in `connect-src`.

## Placeholders for Nate

Unconfirmed facts are written in the pages as `[[TODO: …]]` (styled as a mono placeholder note),
so they cannot pass for real copy. The build prints a per-page count as a warning; find them all
with `grep -rn "\[\[TODO:" src/`. The scope, audiences and launch gate are in `docs/scope.md`.

- **Company (footer, about, contact, privacy, terms):** legal name and form, company registration
  number, registered office, regulatory status wording.
- **People (about):** team names and biographies, or a decision to stay unnamed.
- **Contact (contact, privacy, terms):** contact email, privacy-request email, reply expectations.
- **Privacy (privacy):** Netlify log retention, whether Sentry is on in production and its
  settings (data region, IP storage, replay/tracing off, no browser storage), Sentry retention,
  email provider and correspondence retention, transfer safeguards, approval date.
- **Terms (terms):** regulatory status wording, liability wording, governing law and courts,
  approval date.

Privacy and terms are marked DRAFT and stay `noindex` until approved.

## Notes for the next tickets

- **TUN-2 (scope and copy):** confirm or replace the provisional positioning copy, fill in every
  placeholder listed above, and remove the `TODO` comments in `src/pages/` as each fact is
  confirmed. Drop `noindex` from `privacy.html` and `terms.html` once their text is reviewed.
- **TUN-3 (brand):** replace the placeholder `src/static/og-image.png` (then update
  `seo.socialImage` if the name changes). Fill in `seo.organization.logo` and `sameAs`. Nothing in
  the layout, the sitemap or `netlify.toml` should need to change.
- **TUN-7 (vendors):** analytics, fonts and other embeds are still absent on purpose. Sentry error
  monitoring is opt-in through `SENTRY_DSN` (see above); no other vendor script is loaded.
- No secrets belong in this repo; anything a build or function needs is a Netlify environment
  variable set in the site settings.
