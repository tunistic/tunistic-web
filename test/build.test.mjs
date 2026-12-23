import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { before, test } from "node:test";
import config from "../site.config.mjs";
import { checkLinks, pageMetaProblems, pageUrl } from "../scripts/build.mjs";

const run = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const siteUrl = config.siteUrl;

let buildOutput = "";
let buildWarnings = "";

async function walk(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else files.push(path);
  }
  return files;
}

const htmlFiles = async () => (await walk(dist)).filter((file) => file.endsWith(".html"));
const distPath = (file) => relative(dist, file).split("\\").join("/");

// index.html → /, docs/mcp/index.html → /docs/mcp/, 404.html → /404.html
function urlFor(distRel) {
  if (distRel === "index.html") return "/";
  if (distRel.endsWith("/index.html")) return "/" + distRel.slice(0, -"index.html".length);
  return "/" + distRel;
}

function metaContent(html, selector) {
  const match = new RegExp(`<meta ${selector} content="([^"]*)">`).exec(html);
  return match?.[1];
}

before(async () => {
  const { stdout, stderr } = await run(process.execPath, [join(root, "scripts/build.mjs")], {
    cwd: root,
    env: { ...process.env, SENTRY_DSN: "https://abc123@example.test/1" },
  });
  buildOutput = stdout;
  buildWarnings = stderr;
});

test("builds an index page", async () => {
  const html = await readFile(join(dist, "index.html"), "utf8");
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /<main id="main">/);
  assert.match(html, /<link rel="stylesheet" href="\/styles\.css">/);
  assert.match(html, /Tunistic Capital/);
});

test("builds the 404 page", async () => {
  const html = await readFile(join(dist, "404.html"), "utf8");
  assert.match(html, /404/);
  assert.match(html, /<meta name="robots" content="noindex">/);
});

test("builds the core content pages and registers them in the nav", async () => {
  const pages = [
    ["about/index.html", "/about/"],
    ["approach/index.html", "/approach/"],
    ["contact/index.html", "/contact/"],
  ];
  for (const [file, path] of pages) {
    const html = await readFile(join(dist, file), "utf8");
    assert.match(html, /<main id="main">/, `${path} has no main landmark`);
    assert.ok(
      config.nav.some((item) => item.href === path),
      `${path} should be registered in site.config.mjs nav`,
    );
    assert.ok((await readFile(join(dist, "index.html"), "utf8")).includes(`href="${path}"`));
    assert.doesNotMatch(
      html,
      /<meta name="robots" content="noindex">/,
      `${path} is a real page and should be indexable`,
    );
  }
});

test("ships only public routes, static content and structured data", async () => {
  assert.deepEqual((await htmlFiles()).map(distPath).sort(), [
    "404.html",
    "about/index.html",
    "approach/index.html",
    "contact/index.html",
    "index.html",
    "privacy/index.html",
    "terms/index.html",
  ]);
  for (const file of await htmlFiles()) {
    const html = await readFile(file, "utf8");
    assert.doesNotMatch(
      html,
      /placeholder|todo|draft|sentry|<script(?! type="application\/ld\+json")/i,
    );
    assert.equal(html.match(/<h1>/g)?.length, 1);
    assert.match(html, /href="#main"/);
    assert.match(html, /<nav aria-label="Directory">/);
  }
});

test("every page links directly to the notices and names the publisher", async () => {
  for (const file of await htmlFiles()) {
    const html = await readFile(file, "utf8");
    assert.doesNotMatch(html, /<form\b|tel:|<iframe\b|<img\b|<script\s+src=/i);
    const footer = html.split("<footer>")[1].split("</footer>")[0];
    assert.ok(footer.includes(config.legalName));
    for (const path of ["/privacy/", "/terms/"]) assert.ok(footer.includes(`href="${path}"`));
  }
});

test("email links show the exact approved mailbox and use the same mailto target", async () => {
  for (const file of await htmlFiles()) {
    const html = await readFile(file, "utf8");
    const links = [...html.matchAll(/<a href="mailto:([^"]+)">([^<]+)<\/a>/g)];
    const addresses =
      {
        "contact/index.html": ["contact@tunistic.com", "privacy@tunistic.com"],
        "privacy/index.html": ["privacy@tunistic.com"],
      }[distPath(file)] || [];
    assert.deepEqual(
      links.map(([, target, label]) => [target, label]),
      addresses.map((a) => [a, a]),
    );
    assert.equal(html.match(/mailto:/g)?.length || 0, addresses.length);
  }
});

test("leaves no unresolved {{TOKEN}} in the output", async () => {
  for (const file of await htmlFiles()) {
    const html = await readFile(file, "utf8");
    assert.doesNotMatch(html, /\{\{[A-Z0-9_]+\}\}/, `${distPath(file)} has an unresolved token`);
  }
});

test("copies src/static/ as is", async () => {
  for (const name of ["styles.css", "og-image.png"]) {
    const built = await readFile(join(dist, name));
    const source = await readFile(join(root, "src", "static", name));
    assert.deepEqual(built, source, `${name} differs from src/static/${name}`);
  }
});

test("serves humans.txt at the site root with no personal data", async () => {
  const humans = await readFile(join(dist, "humans.txt"), "utf8");
  assert.match(humans, /^\/\* TEAM \*\/$/m);
  assert.match(humans, /Built by the Tunistic team\./);
  assert.match(humans, /Svelte/);
  assert.match(humans, /Node\.js/);
  assert.match(humans, /Netlify/);
  assert.doesNotMatch(
    humans,
    /@[a-z0-9.-]+\.[a-z]{2,}/i,
    "humans.txt should not contain email addresses",
  );
});

test("gives every page a title with the site name", async () => {
  const files = await htmlFiles();
  assert.ok(files.length >= 2, "expected at least the home and 404 pages");
  for (const file of files) {
    const html = await readFile(file, "utf8");
    assert.match(
      html,
      /<title>.+ · Tunistic Capital<\/title>/,
      `${distPath(file)} has no site title`,
    );
  }
});

test("gives every page a description unless it is noindex", async () => {
  for (const file of await htmlFiles()) {
    const html = await readFile(file, "utf8");
    const description = metaContent(html, 'name="description"');
    if (/<meta name="robots" content="noindex">/.test(html)) continue;
    assert.ok(description?.trim(), `${distPath(file)} is indexable but has no meta description`);
  }
});

test("gives every page a self-referential absolute canonical", async () => {
  for (const file of await htmlFiles()) {
    const html = await readFile(file, "utf8");
    const canonical = /<link rel="canonical" href="([^"]+)">/.exec(html)?.[1];
    const expected = siteUrl + urlFor(distPath(file));
    assert.equal(canonical, expected, `${distPath(file)} has the wrong canonical`);
  }
});

test("emits Open Graph and Twitter tags from the page and site config", async () => {
  const html = await readFile(join(dist, "index.html"), "utf8");
  const title = /<title>([^<]+)<\/title>/.exec(html)?.[1];
  const canonical = /<link rel="canonical" href="([^"]+)">/.exec(html)?.[1];

  assert.equal(metaContent(html, 'property="og:type"'), "website");
  assert.equal(metaContent(html, 'property="og:site_name"'), config.siteName);
  assert.equal(metaContent(html, 'property="og:locale"'), config.seo.locale);
  assert.equal(metaContent(html, 'property="og:title"'), title);
  assert.equal(metaContent(html, 'property="og:url"'), canonical);
  assert.ok(metaContent(html, 'property="og:description"'), "missing og:description");
  assert.equal(
    metaContent(html, 'property="og:image"'),
    siteUrl + config.seo.socialImage,
    "og:image should be the absolute social card URL",
  );
  assert.equal(metaContent(html, 'property="og:image:width"'), String(config.seo.socialImageWidth));

  assert.equal(metaContent(html, 'name="twitter:card"'), config.seo.twitterCard);
  assert.equal(metaContent(html, 'name="twitter:title"'), title);
  assert.ok(metaContent(html, 'name="twitter:description"'), "missing twitter:description");
  assert.equal(metaContent(html, 'name="twitter:image"'), siteUrl + config.seo.socialImage);
});

test("emits Organization and WebSite structured data on every page", async () => {
  for (const file of await htmlFiles()) {
    const html = await readFile(file, "utf8");
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.equal(blocks.length, 1, `${distPath(file)} should carry exactly one JSON-LD block`);

    const data = JSON.parse(blocks[0][1]);
    assert.equal(data["@context"], "https://schema.org");
    const graph = data["@graph"];
    const organization = graph.find((node) => node["@type"] === "Organization");
    const website = graph.find((node) => node["@type"] === "WebSite");
    const webpage = graph.find((node) => node["@type"] === "WebPage");

    assert.ok(organization, `${distPath(file)} has no Organization`);
    assert.ok(website, `${distPath(file)} has no WebSite`);
    assert.ok(webpage, `${distPath(file)} has no WebPage`);
    assert.equal(organization.name, config.siteName);
    assert.equal(organization.legalName, "Tunistic Inc.");
    assert.equal(organization.url, siteUrl + "/");
    assert.equal(website.url, siteUrl + "/");
    assert.equal(website.publisher["@id"], organization["@id"]);
    assert.equal(webpage.url, siteUrl + urlFor(distPath(file)));
    assert.equal(webpage.isPartOf["@id"], website["@id"]);
  }
});

test("writes a sitemap of every indexable page and nothing else", async () => {
  const sitemap = await readFile(join(dist, "sitemap.xml"), "utf8");
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);

  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.equal(new Set(locs).size, locs.length, "sitemap has duplicate URLs");

  const expected = [];
  for (const file of await htmlFiles()) {
    const html = await readFile(file, "utf8");
    if (/<meta name="robots" content="noindex">/.test(html)) continue;
    expected.push(siteUrl + urlFor(distPath(file)));
  }
  assert.deepEqual(locs.sort(), expected.sort());
  for (const loc of locs) {
    assert.ok(loc.startsWith(siteUrl + "/"), `${loc} is not on ${siteUrl}`);
  }
});

test("writes robots.txt that allows the site and points at the sitemap", async () => {
  const robots = await readFile(join(dist, "robots.txt"), "utf8");
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.doesNotMatch(robots, /^Disallow: \/$/m);
  assert.match(
    robots,
    new RegExp(`^Sitemap: ${siteUrl.replace(/\./g, "\\.")}/sitemap\\.xml$`, "m"),
  );
});

test("checks internal links while building", () => {
  assert.match(buildOutput, /links: \d+ pages checked/);
});

test("reports the sitemap state in the build output", async () => {
  assert.match(buildOutput, /seo: \d+ of \d+ pages in sitemap\.xml/);
  const sitemap = await readFile(join(dist, "sitemap.xml"), "utf8");
  if (!/<loc>/.test(sitemap)) {
    // No indexable pages yet: the empty sitemap is called out instead of shipping silently.
    assert.match(buildWarnings, /sitemap\.xml has no URLs/);
  }
});

test("maps source pages to clean URLs", () => {
  assert.equal(pageUrl("index.html"), "/");
  assert.equal(pageUrl("404.html"), "/404.html");
  assert.equal(pageUrl("about.html"), "/about/");
  assert.equal(pageUrl("docs/mcp.html"), "/docs/mcp/");
  assert.equal(pageUrl("docs/index.html"), "/docs/");
});

test("flags a page with no title or description", () => {
  const missing = pageMetaProblems({ nav: "home" }, "draft.html");
  assert.ok(
    missing.errors.some((error) => /missing "title"/.test(error)),
    "missing title should fail",
  );
  assert.ok(
    missing.errors.some((error) => /missing "description"/.test(error)),
    "missing description on an indexable page should fail",
  );

  const noindex = pageMetaProblems({ title: "Page not found", noindex: true }, "404.html");
  assert.deepEqual(noindex.errors, []);

  const typo = pageMetaProblems(
    {
      title: "Typo",
      description: "A description long enough to pass the length warning.",
      noidnex: true,
    },
    "typo.html",
  );
  assert.ok(
    typo.warnings.some((warning) => /unknown front-matter key "noidnex"/.test(warning)),
    "a misspelled noindex should be warned about",
  );

  const impossibleDate = pageMetaProblems(
    {
      title: "Impossible date",
      description: "A description long enough to pass the length warning.",
      updated: "2026-02-31",
    },
    "date.html",
  );
  assert.ok(impossibleDate.errors.some((error) => /"updated"/.test(error)));

  const quotedNoindex = pageMetaProblems(
    {
      title: "Quoted",
      description: "A description long enough to pass the length warning.",
      noindex: "true",
    },
    "quoted.html",
  );
  assert.ok(quotedNoindex.errors.some((error) => /"noindex"/.test(error)));
});

test("fails the link check on a broken internal link", async () => {
  const dir = await mkdtemp(join(tmpdir(), "tunistic-links-"));
  try {
    await writeFile(join(dir, "index.html"), '<a href="/missing/">Missing</a>\n');
    await assert.rejects(() => checkLinks(dir), /no such file/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
