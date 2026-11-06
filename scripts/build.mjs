// Builds the site into dist/.
//
// - Every page in src/pages/ starts with a `<!-- {json} -->` meta line and is wrapped in one
//   shared layout (below), with the header and footer partials from src/partials/.
// - {{TOKENS}} in pages, partials and the layout are replaced from site.config.mjs, the page's
//   meta and the build itself. An unknown token fails the build, so a typo never ships.
// - src/static/ is copied to dist/ as is.
// - The build fails on a broken internal link or #anchor, so the deploy is never half-right.
//
// Pages map to clean URLs: index.html → index.html, 404.html → 404.html,
// about.html → about/index.html (link to it as /about/).

import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import config from "../site.config.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src");
const out = join(root, "dist");

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function read(rel) {
  return readFile(join(src, rel), "utf8");
}

// ---------------------------------------------------------------------------------------------
// Layout

function layout({ title, head, body, bodyClass, header, footer }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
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
// Link check: every internal href must point at a built file, and every #fragment at an id.

async function checkLinks() {
  const files = (await walk(out)).filter((file) => file.endsWith(".html"));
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
        target = path.startsWith("/") ? join(out, path) : join(dirname(file), path);
        if (path.endsWith("/")) target = join(target, "index.html");
        const exists = await stat(target).then((s) => s.isFile(), () => false);
        if (!exists) {
          problems.push(`${relative(out, file)}: ${href} (no such file)`);
          continue;
        }
      }
      if (frag && target.endsWith(".html") && !ids.get(target)?.has(frag)) {
        problems.push(`${relative(out, file)}: ${href} (no such id)`);
      }
    }
  }
  if (problems.length) throw new Error(`broken links:\n  ${problems.join("\n  ")}`);
  console.log(`links: ${files.length} pages checked`);
}

// ---------------------------------------------------------------------------------------------

async function main() {
  const headerPartial = await read("partials/header.html");
  const footerPartial = await read("partials/footer.html");

  const tokens = {
    SITE_NAME: esc(config.siteName),
    SITE_URL: esc(config.siteUrl),
    API_VERSION: esc(config.apiVersion),
    YEAR: String(new Date().getFullYear()),
  };

  await rm(out, { recursive: true, force: true });
  await cp(join(src, "static"), out, { recursive: true });

  const pagesDir = join(src, "pages");
  for (const file of await walk(pagesDir)) {
    const rel = relative(pagesDir, file);
    const { meta, body } = parsePage(await readFile(file, "utf8"), rel);
    const title = meta.title ? `${meta.title} · ${config.siteName}` : config.siteName;
    const head = [
      meta.description ? `<meta name="description" content="${esc(meta.description)}">` : "",
      `<meta property="og:site_name" content="${esc(config.siteName)}">`,
      `<meta property="og:title" content="${esc(title)}">`,
      meta.noindex ? '<meta name="robots" content="noindex">' : "",
    ]
      .filter(Boolean)
      .join("\n");

    const pageTokens = {
      ...tokens,
      PAGE_TITLE: esc(title),
      PAGE_DESCRIPTION: esc(meta.description || ""),
      NAV: navLinks(meta.nav),
      BODY: fill(body, tokens, rel),
    };

    const header = fill(headerPartial, pageTokens, "partials/header.html");
    const footer = fill(footerPartial, pageTokens, "partials/footer.html");

    await write(
      outPath(rel),
      layout({ title, head, body: pageTokens.BODY, bodyClass: meta.bodyClass, header, footer }),
    );
    console.log(`page: /${outPath(rel).replace(/index\.html$/, "")}`);
  }

  await checkLinks();
  console.log(`built dist/ from src/ (${config.siteName})`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
