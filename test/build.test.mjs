// Smoke tests for the build: run it, then check the dist/ it produced.
//
// These are deliberately about structure, not copy. TUN-3 will change every word on the page;
// the build, the layout, the metadata and the deploy should still pass.

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { before, test } from "node:test";
import config from "../site.config.mjs";
import { checkLinks, countPlaceholders, pageMetaProblems, pageUrl, sentrySnippet } from "../scripts/build.mjs";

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
  // The baseline build is asserted to have no Sentry markup, even if the developer's shell has
  // SENTRY_DSN set. The configured case is covered by its own test below.
  const { stdout, stderr } = await run(process.execPath, [join(root, "scripts/build.mjs")], {
    cwd: root,
    env: { ...process.env, SENTRY_DSN: "" },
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
    assert.ok(html.includes(`<a href="${path}"`), `${path} should be linked in the header nav`);
    assert.doesNotMatch(
      html,
      /<meta name="robots" content="noindex">/,
      `${path} is a real page and should be indexable`,
    );
  }
});

test("builds privacy and terms as clearly-marked drafts", async () => {
  for (const file of ["privacy/index.html", "terms/index.html"]) {
    const html = await readFile(join(dist, file), "utf8");
    assert.match(html, /<meta name="robots" content="noindex">/, `${file} should stay noindex`);
    assert.match(html, /DRAFT/, `${file} should be marked as a draft`);
  }
});

test("the privacy notice discloses every third party the site can load or use", async () => {
  const html = await readFile(join(dist, "privacy/index.html"), "utf8");
  // The layout can emit the Sentry loader (see sentrySnippet); the notice must say so.
  assert.match(html, /Sentry/, "privacy notice must disclose Sentry error monitoring");
  assert.match(html, /js\.sentry-cdn\.com/, "privacy notice must name the Sentry script host");
  assert.match(html, /Netlify/, "privacy notice must disclose the hosting provider");
});

test("counts [[TODO: …]] placeholders", () => {
  assert.equal(countPlaceholders("<p>No gaps.</p>"), 0);
  assert.equal(countPlaceholders("<p>[[TODO: email]] and [[TODO: office]]</p>"), 2);
});

test("the footer carries the legal line, disclaimer and legal links on every page", async () => {
  for (const file of await htmlFiles()) {
    const html = await readFile(file, "utf8");
    assert.match(html, /© \d{4} Tunistic Capital/, `${distPath(file)} has no copyright line`);
    for (const path of ["/privacy/", "/terms/", "/contact/"]) {
      assert.ok(html.includes(`<a href="${path}"`), `${distPath(file)} does not link to ${path}`);
    }
    assert.match(
      html,
      /information only\. Nothing on it is an offer or solicitation[\s\S]*?investment advice[\s\S]*?regulated activity/,
      `${distPath(file)} has no footer disclaimer`,
    );
    assert.match(html, /\[\[TODO: company details/, `${distPath(file)} has no company-details placeholder`);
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
  assert.match(robots, new RegExp(`^Sitemap: ${siteUrl.replace(/\./g, "\\.")}/sitemap\\.xml$`, "m"));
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
    { title: "Typo", description: "A description long enough to pass the length warning.", noidnex: true },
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
    { title: "Quoted", description: "A description long enough to pass the length warning.", noindex: "true" },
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

test("emits no Sentry markup when SENTRY_DSN is unset", async () => {
  for (const file of await htmlFiles()) {
    const html = await readFile(file, "utf8");
    // Prose may mention Sentry (the privacy notice discloses it); markup must not load it.
    assert.doesNotMatch(html, /<script[^>]*sentry/i, `${distPath(file)} loads Sentry without a DSN`);
    assert.doesNotMatch(html, /sentryOnLoad|Sentry\.init/, `${distPath(file)} has Sentry init without a DSN`);
  }
});

test("emits the Sentry loader when SENTRY_DSN is set", async () => {
  // A synthetic DSN: the real project DSN stays in the deploy environment, never in the repo.
  const publicKey = "0123456789abcdef0123456789abcdef";
  const fakeDsn = `https://${publicKey}@o0.ingest.sentry.io/1`;
  try {
    await run(process.execPath, [join(root, "scripts/build.mjs")], {
      cwd: root,
      env: {
        ...process.env,
        SENTRY_DSN: fakeDsn,
        SENTRY_ENVIRONMENT: "",
        CONTEXT: "deploy-preview",
        SENTRY_RELEASE: "",
        COMMIT_REF: "abc1234",
      },
    });

    for (const file of await htmlFiles()) {
      const html = await readFile(file, "utf8");
      assert.match(
        html,
        new RegExp(
          `<script src="https://js\\.sentry-cdn\\.com/${publicKey}\\.min\\.js" crossorigin="anonymous"></script>`,
        ),
        `${distPath(file)} has no Sentry loader`,
      );
      assert.match(
        html,
        /window\.sentryOnLoad=function\(\)\{Sentry\.init\(\{"environment":"deploy-preview","release":"abc1234"\}\);\};/,
        `${distPath(file)} has no Sentry build context`,
      );
      assert.doesNotMatch(
        html,
        /o0\.ingest\.sentry\.io/,
        `${distPath(file)} must not contain the DSN`,
      );
    }
  } finally {
    // Restore the unconfigured dist/ for any tests that follow.
    await run(process.execPath, [join(root, "scripts/build.mjs")], {
      cwd: root,
      env: { ...process.env, SENTRY_DSN: "" },
    });
  }
});

test("rejects a malformed SENTRY_DSN without echoing it", () => {
  assert.throws(
    () => sentrySnippet({ SENTRY_DSN: "https://not-a-key@example.test/1" }),
    (error) =>
      /public key/.test(error.message) && !error.message.includes("not-a-key"),
  );
});
