// Builds the site into dist/.
//
// - Every page in src/pages/ starts with a `<!-- {json} -->` meta line and is wrapped in one
//   shared layout (below), with the header and footer partials from src/partials/.
// - {{TOKENS}} in pages, partials and the layout are replaced from site.config.mjs, the page's
//   meta and the build itself. An unknown token fails the build, so a typo never ships.
// - src/static/ is copied to dist/ as is.
// - Every page gets its own title, description, canonical and Open Graph/Twitter tags, plus
//   Organization/WebSite JSON-LD, from its front-matter and site.config.mjs.
// - sitemap.xml (indexable pages only) and robots.txt are generated from the same data.
// - Optional Sentry browser monitoring: when SENTRY_DSN is set in the build environment, one
//   Loader Script tag and a small init snippet are added to every page; otherwise nothing is emitted.
// - The build fails on a broken internal link or #anchor, on a page with no title, on an
//   indexable page with no description, and on two pages claiming one canonical URL. It warns
//   on titles and descriptions that search results will truncate.
//
// Pages map to clean URLs: index.html → index.html, 404.html → 404.html,
// about.html → about/index.html (link to it as /about/).

import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import config from "../site.config.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src");
const out = join(root, "dist");

const seo = config.seo || {};
const language = seo.language || "en";
const locale = seo.locale || "en_US";

// Front-matter keys a page may use. Anything else is almost always a typo (`noidnex`), and a
// typo here means a page ships indexable when it should not, or without its description.
const META_KEYS = new Set([
  "title",
  "description",
  "nav",
  "noindex",
  "bodyClass",
  "canonical",
  "image",
  "imageAlt",
  "type",
  "updated",
]);

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const escXml = (s) => esc(s).replace(/'/g, "&apos;");

async function read(rel) {
  return readFile(join(src, rel), "utf8");
}

// ---------------------------------------------------------------------------------------------
// URLs

// siteUrl is the canonical origin: https, no trailing slash, no path. A typo here would land in
// every canonical tag and every sitemap entry, so it fails the build instead of shipping.
function siteOrigin() {
  const url = String(config.siteUrl || "");
  if (!/^https:\/\/[^/]+$/.test(url)) {
    throw new Error(
      `site.config.mjs: siteUrl must be https with no trailing slash or path (got "${url}")`,
    );
  }
  return url;
}

function absoluteUrl(pathOrUrl) {
  const value = String(pathOrUrl);
  if (/^https?:\/\//i.test(value)) return value;
  if (!value.startsWith("/")) throw new Error(`not a site-relative path: ${value}`);
  return siteOrigin() + value;
}

// The public URL of a source page, derived from the same mapping as outPath():
// index.html → /, 404.html → /404.html, about.html → /about/, docs/mcp.html → /docs/mcp/
function pageUrl(rel) {
  return "/" + outPath(rel.split("\\").join("/")).replace(/index\.html$/, "");
}

// A usable override is a site-relative path or an absolute URL on this origin; anything else is
// reported by pageMetaProblems and ignored here, so the build fails with the whole list of
// problems instead of a one-line throw from URL handling.
function canonicalOverride(meta) {
  const value = typeof meta.canonical === "string" ? meta.canonical : "";
  if (!value) return "";
  if (value.startsWith("/")) return siteOrigin() + value;
  if (/^https:\/\//i.test(value) && (value === siteOrigin() || value.startsWith(siteOrigin() + "/"))) {
    return value;
  }
  return "";
}

function canonicalFor(meta, rel) {
  return canonicalOverride(meta) || siteOrigin() + pageUrl(rel);
}

// ---------------------------------------------------------------------------------------------
// Sentry (optional browser error monitoring)

// The build only emits Sentry when SENTRY_DSN is set. The DSN never enters the repository or the
// generated HTML: the Loader Script is addressed by the DSN's public key and Sentry provides the
// rest of the project configuration. An unset DSN means no tag at all.
function sentrySnippet(env = process.env) {
  const dsn = String(env.SENTRY_DSN || "").trim();
  if (!dsn) return "";

  let url;
  try {
    url = new URL(dsn);
  } catch {
    // Deliberately do not include the value: a malformed DSN may still be sensitive.
    throw new Error("SENTRY_DSN is not a valid URL");
  }

  const publicKey = url.username;
  if (!/^[0-9a-f]{32}$/i.test(publicKey)) {
    throw new Error(
      "SENTRY_DSN does not contain a valid public key (expected https://<publicKey>@<host>/<projectId>)",
    );
  }

  const environment = String(env.SENTRY_ENVIRONMENT || env.CONTEXT || "").trim();
  const release = String(env.SENTRY_RELEASE || env.COMMIT_REF || "").trim();
  const init = {
    ...(environment ? { environment } : {}),
    ...(release ? { release } : {}),
  };

  // The Loader Script initializes with the project DSN itself; sentryOnLoad only adds the build
  // context. Escape `<` so an environment string can never close the script element.
  const config = Object.keys(init).length
    ? `<script>window.sentryOnLoad=function(){Sentry.init(${JSON.stringify(init).replace(/</g, "\\u003c")});};</script>\n`
    : "";

  return `${config}<script src="https://js.sentry-cdn.com/${publicKey}.min.js" crossorigin="anonymous"></script>`;
}

// ---------------------------------------------------------------------------------------------
// Layout

function layout({ title, head, body, bodyClass, header, footer, sentry }) {
  return `<!doctype html>
<html lang="${esc(language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${sentry || ""}
${head}
<link rel="icon" href="/logo.svg" type="image/svg+xml">
<meta name="theme-color" content="#faf9f6" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#101613" media="(prefers-color-scheme: dark)">
<link rel="stylesheet" href="/styles.css">
</head>
<body${bodyClass ? ` class="${esc(bodyClass)}"` : ""}>
<a class="skip" href="#main">Skip to content</a>
${header}
<main id="main">
${body}
</main>
${footer}
</body>
</html>
`;
}

// ---------------------------------------------------------------------------------------------
// Tokens

function navLinks(current) {
  return (config.nav || [])
    .map(
      (item) =>
        `<a href="${item.href}"${item.id === current ? ' aria-current="page"' : ""}>${esc(item.label)}</a>`,
    )
    .join("\n      ");
}

function fill(text, tokens, where) {
  return text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, name) => {
    if (!(name in tokens)) throw new Error(`${where}: unknown token {{${name}}}`);
    return tokens[name];
  });
}

// ---------------------------------------------------------------------------------------------
// Pages

function parsePage(text, file) {
  const meta = /^<!--\s*(\{[\s\S]*?\})\s*-->\n?/.exec(text);
  if (!meta) throw new Error(`${file}: missing <!-- {meta json} --> on the first line`);
  return { meta: JSON.parse(meta[1]), body: text.slice(meta[0].length) };
}

// index.html → index.html, docs/mcp.html → docs/mcp/index.html, 404.html stays 404.html
function outPath(rel) {
  if (rel.endsWith("index.html") || rel === "404.html") return rel;
  return rel.replace(/\.html$/, "/index.html");
}

async function walk(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else files.push(path);
  }
  return files;
}

async function write(rel, content) {
  const file = join(out, rel);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
}

// ---------------------------------------------------------------------------------------------
// Metadata checks: light, but they fail the build rather than ship a page search engines read
// badly. Length limits are warnings, because copy is TUN-3's and a long title is a judgement call.

function pageTitle(meta) {
  const title = typeof meta.title === "string" ? meta.title.trim() : "";
  return title ? `${title} · ${config.siteName}` : config.siteName;
}

function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function pageMetaProblems(meta, file) {
  const errors = [];
  const warnings = [];

  for (const key of Object.keys(meta)) {
    if (!META_KEYS.has(key)) warnings.push(`${file}: unknown front-matter key "${key}" (typo?)`);
  }

  if (typeof meta.title !== "string" || !meta.title.trim()) {
    errors.push(`${file}: missing "title"`);
  } else {
    const title = pageTitle(meta);
    if (title.length > 60) {
      warnings.push(`${file}: title is ${title.length} characters; search results cut around 60`);
    }
  }

  const description = meta.description;
  if (description !== undefined && typeof description !== "string") {
    errors.push(`${file}: "description" must be a string`);
  } else if (typeof description === "string" && description.trim()) {
    if (description.length > 160) {
      warnings.push(
        `${file}: description is ${description.length} characters; search results cut around 160`,
      );
    } else if (description.length < 50) {
      warnings.push(`${file}: description is only ${description.length} characters`);
    }
  } else if (!meta.noindex) {
    errors.push(`${file}: missing "description" (required unless the page is noindex)`);
  }

  if (meta.canonical !== undefined) {
    const canonical = String(meta.canonical);
    const offSite =
      /^https?:\/\//i.test(canonical) &&
      canonical !== siteOrigin() &&
      !canonical.startsWith(siteOrigin() + "/");
    if (!canonical.startsWith("/") && !/^https:\/\//i.test(canonical)) {
      errors.push(`${file}: "canonical" must start with "/" or "https://"`);
    } else if (offSite) {
      errors.push(`${file}: "canonical" points off-site (${canonical})`);
    }
  }

  if (meta.image !== undefined && (typeof meta.image !== "string" || !meta.image.startsWith("/"))) {
    errors.push(`${file}: "image" must be a site-relative path such as "/og-image.png"`);
  }

  if (meta.updated !== undefined && !isIsoDate(String(meta.updated))) {
    errors.push(`${file}: "updated" must be an ISO date such as "2026-01-31"`);
  }

  if (meta.noindex !== undefined && typeof meta.noindex !== "boolean") {
    errors.push(`${file}: "noindex" must be true or false`);
  }
  if (meta.bodyClass !== undefined && typeof meta.bodyClass !== "string") {
    errors.push(`${file}: "bodyClass" must be a string`);
  }
  if (meta.type !== undefined && (typeof meta.type !== "string" || !meta.type.trim())) {
    errors.push(`${file}: "type" must be an Open Graph type such as "website" or "article"`);
  }
  if (meta.imageAlt !== undefined && (typeof meta.imageAlt !== "string" || !meta.imageAlt.trim())) {
    errors.push(`${file}: "imageAlt" must be a non-empty string`);
  }
  if (meta.nav !== undefined && typeof meta.nav !== "string") {
    errors.push(`${file}: "nav" must be a nav id from site.config.mjs`);
  } else if (meta.nav && !(config.nav || []).some((item) => item.id === meta.nav)) {
    warnings.push(`${file}: nav id "${meta.nav}" is not in site.config.mjs`);
  }

  return { errors, warnings };
}

// ---------------------------------------------------------------------------------------------
// Head: meta description, canonical, Open Graph, Twitter and JSON-LD.

function normalizeHandle(value) {
  const handle = String(value || "").trim();
  if (!handle) return "";
  return handle.startsWith("@") ? handle : `@${handle}`;
}

function structuredData({ title, description, canonical, image }) {
  const origin = siteOrigin();
  const organizationId = `${origin}/#organization`;
  const websiteId = `${origin}/#website`;
  const logo = seo.organization?.logo ? absoluteUrl(seo.organization.logo) : "";
  const sameAs = (seo.organization?.sameAs || []).filter(Boolean);

  const organization = {
    "@type": "Organization",
    "@id": organizationId,
    name: config.siteName,
    url: `${origin}/`,
    ...(logo ? { logo } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };

  const website = {
    "@type": "WebSite",
    "@id": websiteId,
    name: config.siteName,
    url: `${origin}/`,
    inLanguage: language,
    publisher: { "@id": organizationId },
  };

  const webpage = {
    "@type": "WebPage",
    "@id": `${canonical}#webpage`,
    url: canonical,
    name: title,
    ...(description ? { description } : {}),
    isPartOf: { "@id": websiteId },
    inLanguage: language,
    ...(image ? { primaryImageOfPage: { "@type": "ImageObject", url: image } } : {}),
  };

  // A `<` inside the JSON would close the script tag early; escape it for HTML.
  return JSON.stringify({ "@context": "https://schema.org", "@graph": [organization, website, webpage] }, null, 2).replace(
    /</g,
    "\\u003c",
  );
}

function headFor(meta, rel) {
  const title = pageTitle(meta);
  const canonical = canonicalFor(meta, rel);
  const description = typeof meta.description === "string" ? meta.description.trim() : "";
  const image = meta.image ? absoluteUrl(meta.image) : seo.socialImage ? absoluteUrl(seo.socialImage) : "";
  const imageAlt = meta.imageAlt || seo.socialImageAlt || config.siteName;
  const imageWidth = seo.socialImageWidth;
  const imageHeight = seo.socialImageHeight;
  const twitterSite = normalizeHandle(seo.twitterSite);
  const twitterCard = image ? seo.twitterCard || "summary_large_image" : "summary";
  const type = meta.type || "website";

  const tags = [];
  if (description) tags.push(`<meta name="description" content="${esc(description)}">`);
  tags.push(`<link rel="canonical" href="${esc(canonical)}">`);
  if (meta.noindex) tags.push(`<meta name="robots" content="noindex">`);

  tags.push(
    `<meta property="og:type" content="${esc(type)}">`,
    `<meta property="og:site_name" content="${esc(config.siteName)}">`,
    `<meta property="og:locale" content="${esc(locale)}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:url" content="${esc(canonical)}">`,
  );
  if (description) tags.push(`<meta property="og:description" content="${esc(description)}">`);
  if (image) {
    tags.push(
      `<meta property="og:image" content="${esc(image)}">`,
      `<meta property="og:image:alt" content="${esc(imageAlt)}">`,
    );
    // The configured card has known dimensions; a page's own image may not.
    if (!meta.image && imageWidth && imageHeight) {
      tags.push(
        `<meta property="og:image:width" content="${esc(imageWidth)}">`,
        `<meta property="og:image:height" content="${esc(imageHeight)}">`,
      );
    }
  }

  tags.push(
    `<meta name="twitter:card" content="${esc(twitterCard)}">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
  );
  if (description) tags.push(`<meta name="twitter:description" content="${esc(description)}">`);
  if (image) {
    tags.push(
      `<meta name="twitter:image" content="${esc(image)}">`,
      `<meta name="twitter:image:alt" content="${esc(imageAlt)}">`,
    );
  }
  if (twitterSite) tags.push(`<meta name="twitter:site" content="${esc(twitterSite)}">`);

  tags.push(`<script type="application/ld+json">\n${structuredData({ title, description, canonical, image })}\n</script>`);
  return tags.join("\n");
}

// ---------------------------------------------------------------------------------------------
// Placeholders: unconfirmed facts are written as [[TODO: …]] so they are easy to find and cannot
// pass for real copy. The build reports how many each page still carries.

function countPlaceholders(html) {
  return (html.replace(/<!--[\s\S]*?-->/g, "").match(/\[\[TODO:/g) || []).length;
}

// ---------------------------------------------------------------------------------------------
// sitemap.xml and robots.txt

function sitemapXml(entries) {
  const urls = entries
    .map(({ loc, lastmod }) => {
      const modified = lastmod ? `\n    <lastmod>${escXml(lastmod)}</lastmod>` : "";
      return `  <url>\n    <loc>${escXml(loc)}</loc>${modified}\n  </url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}${urls ? "\n" : ""}</urlset>
`;
}

function robotsTxt() {
  const disallow = (seo.robotsDisallow || []).filter(Boolean);
  return `# ${config.siteName} — generated by scripts/build.mjs. Edit site.config.mjs, not dist/.
User-agent: *
Allow: /
${disallow.map((path) => `Disallow: ${path}`).join("\n")}${disallow.length ? "\n" : ""}
Sitemap: ${siteOrigin()}/sitemap.xml
`;
}

// ---------------------------------------------------------------------------------------------
// Link check: every internal href must point at a built file, and every #fragment at an id.

async function checkLinks(dir = out) {
  const files = (await walk(dir)).filter((file) => file.endsWith(".html"));
  const ids = new Map();
  for (const file of files) {
    const html = await readFile(file, "utf8");
    ids.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  }
  const problems = [];
  for (const file of files) {
    const html = await readFile(file, "utf8");
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
      if (/^(https?:|mailto:|tel:)/.test(href)) continue;
      const [path, frag] = href.split("#");
      let target = file;
      if (path) {
        target = path.startsWith("/") ? join(dir, path) : join(dirname(file), path);
        if (path.endsWith("/")) target = join(target, "index.html");
        const exists = await stat(target).then((s) => s.isFile(), () => false);
        if (!exists) {
          problems.push(`${relative(dir, file)}: ${href} (no such file)`);
          continue;
        }
      }
      if (frag && target.endsWith(".html") && !ids.get(target)?.has(frag)) {
        problems.push(`${relative(dir, file)}: ${href} (no such id)`);
      }
    }
  }
  if (problems.length) throw new Error(`broken links:\n  ${problems.join("\n  ")}`);
  console.log(`links: ${files.length} pages checked`);
}

// ---------------------------------------------------------------------------------------------

function validateConfig() {
  siteOrigin(); // canonical origin: https, no trailing slash
  for (const path of seo.robotsDisallow || []) {
    if (!String(path).startsWith("/")) {
      throw new Error(`site.config.mjs: robotsDisallow entry "${path}" must start with "/"`);
    }
  }
}

async function buildSite() {
  validateConfig(); // fail before writing anything if the config is malformed
  const sentry = sentrySnippet(); // empty unless SENTRY_DSN is set; fails on a malformed value
  const headerPartial = await read("partials/header.html");
  const footerPartial = await read("partials/footer.html");

  const baseTokens = {
    SITE_NAME: esc(config.siteName),
    SITE_URL: esc(siteOrigin()),
    API_VERSION: esc(config.apiVersion),
    YEAR: String(new Date().getFullYear()),
  };

  await rm(out, { recursive: true, force: true });
  await cp(join(src, "static"), out, { recursive: true });

  const pagesDir = join(src, "pages");
  const errors = [];
  const warnings = [];
  const pages = [];
  const canonicals = new Map();

  for (const file of await walk(pagesDir)) {
    const rel = relative(pagesDir, file);
    const { meta, body } = parsePage(await readFile(file, "utf8"), rel);
    const problems = pageMetaProblems(meta, rel);
    errors.push(...problems.errors);
    warnings.push(...problems.warnings);

    const canonical = canonicalFor(meta, rel);
    if (!meta.noindex) {
      if (canonicals.has(canonical)) {
        errors.push(`${rel}: canonical ${canonical} is already used by ${canonicals.get(canonical)}`);
      } else {
        canonicals.set(canonical, rel);
      }
    }
    pages.push({ rel, meta, body, canonical, title: pageTitle(meta) });
  }

  if (errors.length) throw new Error(`metadata problems:\n  ${errors.join("\n  ")}`);

  const todos = [];
  for (const { rel, meta, body, canonical, title } of pages) {
    const pageTokens = {
      ...baseTokens,
      PAGE_TITLE: esc(title),
      PAGE_DESCRIPTION: esc(meta.description || ""),
      PAGE_URL: esc(canonical),
      NAV: navLinks(meta.nav),
    };
    pageTokens.BODY = fill(body, pageTokens, rel);

    const header = fill(headerPartial, pageTokens, "partials/header.html");
    const footer = fill(footerPartial, pageTokens, "partials/footer.html");

    await write(
      outPath(rel),
      layout({
        title,
        head: headFor(meta, rel),
        body: pageTokens.BODY,
        bodyClass: meta.bodyClass,
        header,
        footer,
        sentry,
      }),
    );
    console.log(`page: ${pageUrl(rel)}`);
    const count = countPlaceholders(body + footer);
    if (count) todos.push(`${pageUrl(rel)} (${count})`);
  }
  if (todos.length) {
    // Not a failure: drafts are expected before launch. The count keeps them from going unnoticed.
    warnings.push(`unfilled [[TODO: …]] placeholders on ${todos.length} pages: ${todos.join(", ")}`);
  }

  const indexable = pages.filter((page) => !page.meta.noindex);
  await write(
    "sitemap.xml",
    sitemapXml(
      indexable
        .map((page) => ({ loc: page.canonical, lastmod: page.meta.updated }))
        .sort((a, b) => a.loc.localeCompare(b.loc)),
    ),
  );
  await write("robots.txt", robotsTxt());
  console.log(
    `seo: ${indexable.length} of ${pages.length} pages in sitemap.xml, robots.txt written` +
      (indexable.length < pages.length ? " (noindex pages are left out)" : ""),
  );
  if (!indexable.length) {
    warnings.push(
      "sitemap.xml has no URLs: every page is noindex. It fills in when TUN-3 drops noindex from the home page.",
    );
  }

  for (const warning of warnings) console.warn(`warning: ${warning}`);

  await checkLinks();
  console.log(`built dist/ from src/ (${config.siteName})`);
}

const isMain =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  buildSite().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

export { buildSite, checkLinks, countPlaceholders, pageMetaProblems, pageTitle, pageUrl, sentrySnippet };
