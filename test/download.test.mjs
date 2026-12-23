import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { stageDownload } from "../scripts/download.mjs";

const bytes = Buffer.from("fixture only");
const sha256 = createHash("sha256").update(bytes).digest("hex");
const filename = "Tunistic-Trading-1.2.3-universal.dmg";
const manifest = {
  version: "1.2.3",
  filename,
  sha256,
  universal: true,
  developerIdSigned: true,
  notarized: true,
  stapled: true,
};

async function fixture(t) {
  const dir = await mkdtemp(join(process.cwd(), "node_modules", ".release-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return {
    dir,
    path: join(dir, filename),
    metadata: join(dir, "manifest.json"),
    env: {
      CONTEXT: "production",
      TRADING_RELEASE_DIR: dir,
      TRADING_PUBLIC_APPROVAL: filename + ":" + sha256,
    },
  };
}

test("unavailable or restricted releases never stage bytes", async (t) => {
  const { dir, path, metadata, env } = await fixture(t);
  const omit = async (overrides) => {
    assert.equal(await stageDownload(dir, { ...env, ...overrides }), null);
    assert.ok(!(await readdir(dir)).includes("downloads"));
  };
  await omit();
  await writeFile(metadata, "{");
  await omit();
  await writeFile(metadata, JSON.stringify(manifest));
  await omit();
  await writeFile(path, "tampered");
  await omit();
  await writeFile(path, bytes);
  await omit({ TRADING_PUBLIC_APPROVAL: "" });
  await omit({ TRADING_PUBLIC_APPROVAL: filename + ":" + "0".repeat(64) });
  await omit({ CONTEXT: "deploy-preview" });
  for (const change of [
    { universal: false },
    { developerIdSigned: false },
    { notarized: "true" },
    { stapled: false },
    { access: "private" },
    { filename: "../" + filename },
    { version: "1.2.3-test", filename: "Tunistic-Trading-1.2.3-test-universal.dmg" },
  ]) {
    const candidate = { ...manifest, ...change };
    await writeFile(metadata, JSON.stringify(candidate));
    if (candidate.version.endsWith("-test")) await writeFile(join(dir, candidate.filename), bytes);
    await omit({ TRADING_PUBLIC_APPROVAL: candidate.filename + ":" + sha256 });
  }
});

test("only an approved build serves the verified DMG and homepage link", async (t) => {
  const { dir, path, metadata, env } = await fixture(t);
  await mkdir(join(dir, "node_modules"));
  for (const file of ["scripts", "src", "site.config.mjs"]) {
    await cp(file, join(dir, file), { recursive: true });
  }
  await writeFile(path, bytes);
  await writeFile(metadata, JSON.stringify(manifest));
  const build = (approval) =>
    promisify(execFile)(process.execPath, ["scripts/build.mjs"], {
      cwd: dir,
      env: { ...env, TRADING_PUBLIC_APPROVAL: approval },
    });
  const read = (file) => readFile(join(dir, "dist", file), "utf8");
  await build(env.TRADING_PUBLIC_APPROVAL);
  const home = await read("index.html");
  assert.ok(home.includes(`href="/downloads/${filename}"`));
  assert.match(home, /Download for macOS/);
  assert.ok(home.includes("T² by Tunistic · 1.2.3"));
  assert.doesNotMatch(home, /Tunistic Trading/);
  assert.doesNotMatch(await read("about/index.html"), /downloads\//);
  assert.deepEqual(await readdir(join(dir, "dist/downloads")), [filename]);
  assert.deepEqual(await readFile(join(dir, "dist/downloads", filename)), bytes);
  const headers = await read("_headers");
  assert.ok(headers.startsWith("/downloads/" + filename + "\n"));
  assert.ok(headers.includes(`Content-Disposition: attachment; filename="${filename}"`));
  assert.match(headers, /Content-Type: application\/x-apple-diskimage/);
  await build("");
  assert.doesNotMatch(await read("index.html"), /T² by Tunistic|Download for macOS|downloads\//);
  await assert.rejects(read("_headers"), { code: "ENOENT" });
  await assert.rejects(read("downloads/" + filename), { code: "ENOENT" });
});
