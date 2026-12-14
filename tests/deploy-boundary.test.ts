import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, copyFile, symlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";

async function fixture(change: (root: string) => Promise<void> = async () => {}) {
  const root = await mkdtemp(join(tmpdir(), "tube-upload-boundary-"));
  const files: Record<string, string> = {
    "package.json": JSON.stringify({ private: true, engines: { node: "26.x" }, dependencies: {}, devDependencies: {} }),
    "package-lock.json": JSON.stringify({ lockfileVersion: 3, packages: { "": { dependencies: {}, devDependencies: {} } } }),
    "next.config.ts": "export default {};", "tsconfig.json": "{}", "eslint.config.mjs": "export default [];",
    "public/fonts/golos-text.ttf": "font", "public/fonts/unbounded.ttf": "font",
    "public/fonts/GolosText-OFL.txt": "license", "public/fonts/Unbounded-OFL.txt": "license",
    "src/app/page.tsx": "export default function Page(){return null}",
    "src/data/generated/hackertube/cards.json": "[]",
    "src/data/generated/hackertube/provider-metadata.json": "{}",
    "src/data/generated/hackertube/details/a.json": "{}",
  };
  try {
    for (const [file, content] of Object.entries(files)) { await mkdir(dirname(join(root, file)), { recursive: true }); await writeFile(join(root, file), content); }
    await mkdir(join(root, "scripts"));
    await copyFile("scripts/deploy.mjs", join(root, "scripts/deploy.mjs"));
    await change(root);
    return spawnSync(process.execPath, [join(root, "scripts/deploy.mjs"), "--dry-run"], { encoding: "utf8", env: { ...process.env, YOUTUBE_API_KEY: "test-credential-do-not-ship" } });
  } finally { await rm(root, { recursive: true, force: true }); }
}

test("upload manifest admits only reviewed generated public JSON and excludes environment/private directories", async () => {
  const result = await fixture(async (root) => {
    await mkdir(join(root, "docs/private"), { recursive: true });
    await writeFile(join(root, "docs/private/transcript.txt"), "private fixture");
    await writeFile(join(root, ".env.local"), "FIXTURE_ONLY=true");
  });
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(result.stdout);
  assert.ok(manifest.files.some((file: { file: string }) => file.file.endsWith("provider-metadata.json")));
  assert.ok(!manifest.files.some((file: { file: string }) => /env|private|scripts|docs/.test(file.file)));
});

test("upload boundary rejects unreviewed JSON, symlinks, credential bytes and oversized files", async () => {
  for (const mutate of [
    async (root: string) => writeFile(join(root, "src/data/generated/hackertube/unreviewed.json"), "{}"),
    async (root: string) => symlink(join(root, "package.json"), join(root, "src/app/link.ts")),
    async (root: string) => writeFile(join(root, "src/app/page.tsx"), "test-credential-do-not-ship"),
    async (root: string) => writeFile(join(root, "src/data/generated/hackertube/cards.json"), Buffer.alloc(8 * 1024 * 1024 + 1, 32)),
    async (root: string) => writeFile(join(root, "src/app/private.ts"), "export {};"),
  ]) {
    const result = await fixture(mutate);
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stderr, /test-credential-do-not-ship/);
  }
});
