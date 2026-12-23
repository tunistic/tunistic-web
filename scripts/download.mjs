import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const checks = ["universal", "developerIdSigned", "notarized", "stapled"];

async function verifiedInstaller(dir, approval) {
  const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8"));
  const { version, filename, sha256 } = manifest;
  if (
    typeof version !== "string" ||
    !stable.test(version) ||
    filename !== `Tunistic-Trading-${version}-universal.dmg` ||
    typeof sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(sha256) ||
    approval !== `${filename}:${sha256}` ||
    Object.keys(manifest).length !== checks.length + 3 ||
    !checks.every((key) => manifest[key] === true)
  )
    return null;

  // Stage exactly the buffer that passed verification.
  const bytes = await readFile(join(dir, filename));
  if (!bytes.length || createHash("sha256").update(bytes).digest("hex") !== sha256) return null;
  return { filename, version, bytes };
}

export async function stageDownload(out, env = process.env) {
  const { TRADING_RELEASE_DIR: dir, TRADING_PUBLIC_APPROVAL: approval, CONTEXT } = env;
  if (!dir || !isAbsolute(dir) || !approval || (CONTEXT && CONTEXT !== "production")) return null;

  const installer = await verifiedInstaller(dir, approval).catch(() => null);
  if (!installer) {
    console.warn("Trading download omitted: missing, invalid or unapproved release");
    return null;
  }

  const { filename, version, bytes } = installer;
  const href = `/downloads/${filename}`;
  await mkdir(join(out, "downloads"));
  await writeFile(join(out, href), bytes);
  await writeFile(
    join(out, "_headers"),
    `${href}
  Content-Type: application/x-apple-diskimage
  Content-Disposition: attachment; filename="${filename}"
  Cache-Control: no-store
  X-Content-Type-Options: nosniff
`,
    { flag: "wx" },
  );
  return { href, version };
}
