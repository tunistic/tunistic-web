// Smoke tests for the build: run it, then check the dist/ it produced.
//
// These are deliberately about structure, not copy. TUN-3 will change every word on the page;
// the build, the layout and the deploy should still pass.

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { before, test } from "node:test";

const run = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

let buildOutput = "";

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

before(async () => {
  const { stdout } = await run(process.execPath, [join(root, "scripts/build.mjs")], { cwd: root });
  buildOutput = stdout;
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

test("leaves no unresolved {{TOKEN}} in the output", async () => {
  for (const file of await htmlFiles()) {
    const html = await readFile(file, "utf8");
    assert.doesNotMatch(html, /\{\{[A-Z0-9_]+\}\}/, `${relative(dist, file)} has an unresolved token`);
  }
});

test("copies src/static/ as is", async () => {
  const built = await readFile(join(dist, "styles.css"), "utf8");
  const source = await readFile(join(root, "src", "static", "styles.css"), "utf8");
  assert.equal(built, source);
});

test("gives every page a title with the site name", async () => {
  const files = await htmlFiles();
  assert.ok(files.length >= 2, "expected at least the home and 404 pages");
  for (const file of files) {
    const html = await readFile(file, "utf8");
    assert.match(html, /<title>.+ · Tunistic Capital<\/title>/, `${relative(dist, file)} has no site title`);
  }
});

test("checks internal links while building", () => {
  assert.match(buildOutput, /links: \d+ pages checked/);
});
