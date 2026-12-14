import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, readdir } from "node:fs/promises";
import { loadEnvFile } from "node:process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const supported = new Set(["--dry-run", "--deploy", "--noncommercial-hobby"]);
const fixedFiles = ["package.json", "package-lock.json", "next.config.ts", "tsconfig.json", "eslint.config.mjs"];
const assets = [
  "public/fonts/golos-text.ttf", "public/fonts/unbounded.ttf",
  "public/fonts/GolosText-OFL.txt", "public/fonts/Unbounded-OFL.txt",
];
const forbiddenPath = /(?:^|\/)(?:\.[^/]*|docs|tests|scripts|private|research|node_modules|AGENTS\.md|CLAUDE\.md)(?:\/|$)|(?:private|transcript)|\.(?:map|pem|key|log)$/i;
const sourcePath = /^src\/(?:app|components|data|lib)\/(?:[A-Za-z0-9_()[\]@.-]+\/)*[A-Za-z0-9_()[\]@.-]+\.(?:ts|tsx|css)$/;
const generatedPath = /^src\/data\/generated\/hackertube\/(?:cards|search-index|runtime-manifest|provider-metadata)\.json$|^src\/data\/generated\/hackertube\/details\/[0-9a-f]\.json$/;
function allowedSource(path) { return sourcePath.test(path) || generatedPath.test(path); }
const suspiciousContent = [
  /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/,
  /(?:^|\n)\s*(?:export\s+)?(?:VERCEL_TOKEN|[A-Z_]*(?:SECRET|PASSWORD|API_KEY))\s*=\s*[^\s]/,
  /<user>|<assistant>|"role"\s*:\s*"(?:user|assistant)"/,
];

function fail(message) {
  const error = new Error(message);
  error.safeToDisplay = true;
  throw error;
}

async function loadLocalEnvironment() {
  try { loadEnvFile(join(root, ".env.local")); }
  catch (error) {
    if (error.code !== "ENOENT") fail("Cannot load local deployment environment; contents withheld.");
  }
}

async function sourceFiles(directory) {
  const absolute = join(root, directory);
  if (!(await lstat(absolute)).isDirectory()) fail("Application source directory must not be a symlink.");
  const files = [];
  for (const entry of await readdir(absolute, { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (entry.isSymbolicLink()) fail("Symlinks are not allowed in application source.");
    if (forbiddenPath.test(path)) fail("Forbidden filename found inside application source.");
    if (entry.isDirectory()) files.push(...await sourceFiles(path));
    else if (entry.isFile() && allowedSource(path)) files.push(path);
    else fail("Unexpected file type found inside application source; inspect the allowlist.");
  }
  return files;
}

async function manifest() {
  const files = [...fixedFiles, ...assets, ...await sourceFiles("src")].sort();
  const secrets = Object.entries(process.env)
    .filter(([name, value]) => /(?:TOKEN|SECRET|PASSWORD|(?:^|_)KEY)$/.test(name) && value && value.length >= 8)
    .map(([, value]) => Buffer.from(value));
  const entries = [];
  let total = 0;
  for (const file of files) {
    if (forbiddenPath.test(file) || (!fixedFiles.includes(file) && !assets.includes(file) && !allowedSource(file))) {
      fail("Upload boundary rejected a path.");
    }
    // Every directory component is checked; O_NOFOLLOW also protects the final file.
    for (const part of [file, ...file.split("/").slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join("/"))]) {
      if ((await lstat(join(root, part))).isSymbolicLink()) fail("Symlinks are not allowed in the upload set.");
    }
    const handle = await open(join(root, file), constants.O_RDONLY | constants.O_NOFOLLOW);
    let bytes;
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > 8 * 1024 * 1024) fail("Upload file exceeds the file boundary.");
      bytes = await handle.readFile();
    } finally { await handle.close(); }
    total += bytes.length;
    if (total > 32 * 1024 * 1024) fail("Upload exceeds the application-only size limit.");
    if (secrets.some((secret) => bytes.includes(secret))) fail("Credential bytes detected in the upload set; contents withheld.");
    if (!file.endsWith(".ttf") && suspiciousContent.some((pattern) => pattern.test(bytes.toString("utf8")))) {
      fail("Private or credential-shaped content detected in the upload set; contents withheld.");
    }
    entries.push({ file, size: bytes.length, sha: createHash("sha1").update(bytes).digest("hex"), sha256: createHash("sha256").update(bytes).digest("hex"), bytes });
  }
  const pkg = JSON.parse(entries.find((entry) => entry.file === "package.json").bytes.toString("utf8"));
  const lock = JSON.parse(entries.find((entry) => entry.file === "package-lock.json").bytes.toString("utf8"));
  if (!pkg.private || pkg.engines?.node !== "26.x" || lock.lockfileVersion !== 3) fail("Expected private Node 26 application with an npm v3 lockfile.");
  for (const field of ["dependencies", "devDependencies"]) {
    const recorded = lock.packages?.[""]?.[field] || {};
    if (Object.keys(pkg[field] || {}).length !== Object.keys(recorded).length || Object.entries(pkg[field] || {}).some(([name, version]) => recorded[name] !== version)) fail("Package manifest and lockfile disagree; run the central install first.");
  }
  return entries;
}

async function api(path, { method = "GET", body, headers = {}, allowMissing = false, teamId } = {}) {
  const url = new URL(path, "https://api.vercel.com");
  if (teamId) url.searchParams.set("teamId", teamId);
  let response;
  try {
    response = await fetch(url, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
      headers: { Authorization: `Bearer ${process.env.VERCEL_TOKEN}`, ...headers },
      body,
    });
  } catch { fail("Vercel API transport failed; request details withheld."); }
  if (response.status === 404 && allowMissing) return null;
  if (!response.ok) fail(`Vercel API returned HTTP ${response.status}; response contents withheld.`);
  const text = await response.text();
  if (!text) return {};
  try { return JSON.parse(text); }
  catch { fail("Vercel API returned an invalid response; contents withheld."); }
}

async function jsonApi(path, method, body, teamId) {
  return api(path, { method, body: JSON.stringify(body), headers: { "Content-Type": "application/json" }, teamId });
}

async function hobbyTeam() {
  let team;
  if (process.env.VERCEL_TEAM_ID) {
    if (!/^team_[A-Za-z0-9]+$/.test(process.env.VERCEL_TEAM_ID)) fail("Invalid VERCEL_TEAM_ID.");
    team = await api(`/v2/teams/${encodeURIComponent(process.env.VERCEL_TEAM_ID)}`);
  } else {
    const result = await api("/v2/teams?limit=100");
    if (result.pagination?.next || result.teams?.length !== 1) fail("Select the owner-authorized existing Hobby scope with VERCEL_TEAM_ID.");
    team = result.teams[0];
  }
  if (team.billing?.plan !== "hobby" || team.membership?.role !== "OWNER" || team.membership?.confirmed !== true) {
    fail("Deployment requires confirmed OWNER access to the authorized existing Hobby scope; no plan changes are permitted.");
  }
  return team.id;
}

async function deploy(entries) {
  if (!process.env.VERCEL_TOKEN) fail("VERCEL_TOKEN must be available locally; never pass it as an argument.");
  const teamId = await hobbyTeam();
  const name = process.env.VERCEL_PROJECT_NAME || "redsquare-tv";
  if (!/^[a-z0-9][a-z0-9-]{0,98}[a-z0-9]$/.test(name)) fail("Invalid VERCEL_PROJECT_NAME.");
  const settings = { framework: "nextjs", nodeVersion: "26.x", buildCommand: "npm run build", installCommand: "npm ci --include=dev", outputDirectory: null, rootDirectory: null };
  let project = await api(`/v9/projects/${encodeURIComponent(name)}`, { teamId, allowMissing: true });
  if (project && process.env.VERCEL_APPROVED_PROJECT_ID !== project.id) {
    fail("Existing project requires explicit owner approval of VERCEL_APPROVED_PROJECT_ID before any settings change or upload.");
  }
  if (!project) {
    project = await jsonApi("/v11/projects", "POST", {
      name, framework: "nextjs", buildCommand: "npm run build", installCommand: "npm ci --include=dev",
      ssoProtection: { deploymentType: "preview" }, skipGitConnectDuringLink: true,
      enableProductionFeedback: false,
    }, teamId);
  }
  if (!project.id || project.accountId !== teamId || project.name !== name || project.link || project.env?.length || (project.framework && project.framework !== "nextjs")) {
    fail("Project is not an isolated, credential-free app project in the authorized scope; no deployment was uploaded.");
  }
  // Change only this demonstration project. Do not change team defaults or billing.
  project = await jsonApi(`/v9/projects/${encodeURIComponent(project.id)}`, "PATCH", {
    ...settings,
    directoryListing: false,
    customerSupportCodeVisibility: false,
    protectedSourcemaps: true,
    ssoProtection: { deploymentType: "preview" },
    passwordProtection: null,
    trustedIps: null,
    enableProductionFeedback: false,
  }, teamId);
  if (project.ssoProtection?.deploymentType !== "preview" || project.passwordProtection || project.trustedIps) {
    fail("Project production protection did not match the authorized public-demo settings; no upload occurred.");
  }
  // Upload exactly the immutable bytes that passed the local checks; never read the repository again.
  for (const entry of entries) {
    await api("/v2/files", {
      method: "POST", teamId, body: entry.bytes,
      headers: { "Content-Type": "application/octet-stream", "Content-Length": String(entry.size), "x-vercel-digest": entry.sha },
    });
  }
  let deployment = await jsonApi("/v13/deployments", "POST", {
    name, project: project.id, target: "production", projectSettings: settings,
    files: entries.map(({ file, size, sha }) => ({ file, size, sha })),
    meta: { purpose: "owner-authorized-noncommercial-hobby-demo" },
  }, teamId);
  if (!/^dpl_[A-Za-z0-9]+$/.test(deployment.id || "")) fail("Vercel did not return a deployment identifier.");
  const deploymentId = deployment.id;
  console.log(JSON.stringify({ deploymentId, state: deployment.readyState || "QUEUED" }));
  const deadline = Date.now() + 20 * 60_000;
  let lastState;
  while (Date.now() < deadline) {
    deployment = await api(`/v13/deployments/${encodeURIComponent(deploymentId)}`, { teamId });
    if (deployment.readyState !== lastState) {
      console.log(JSON.stringify({ deploymentId, state: deployment.readyState }));
      lastState = deployment.readyState;
    }
    if (["ERROR", "CANCELED", "BLOCKED"].includes(deployment.readyState)) fail("Deployment did not become ready; inspect the Vercel dashboard without copying environment values.");
    if (deployment.public === true) fail("Deployment unexpectedly exposes source; investigate visibility in the Vercel dashboard.");
    if (deployment.readyState === "READY" && deployment.aliasAssigned) {
      if (deployment.target !== "production" || !/^[a-z0-9.-]+\.vercel\.app$/.test(deployment.url || "")) fail("Deployment did not return an expected production HTTPS hostname.");
      const url = `https://${deployment.url}`;
      let publicResponse;
      try { publicResponse = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(30_000) }); }
      catch { fail("Deployment is ready but the unauthenticated HTTPS check failed."); }
      if (publicResponse.status !== 200 || !publicResponse.headers.get("content-type")?.includes("text/html")) fail("Deployment is ready but not publicly serving application HTML without authentication.");
      const html = await publicResponse.text();
      if (!html.includes("/_next/") || /vercel\.com\/login|Authentication Required/.test(html)) fail("Deployment returned a protection page rather than the application.");
      console.log(JSON.stringify({ deploymentId, state: "READY", url, publicHttpStatus: 200, browserPlaybackAndPrivacyReview: "required" }));
      return;
    }
    if (deployment.aliasError) fail("Deployment alias assignment failed; inspect the Vercel dashboard.");
    await delay(5_000);
  }
  fail("Stopped waiting after 20 minutes; deployment may still be building. Inspect the saved deployment identifier before creating another deployment.");
}

async function main() {
  if ([...args].some((arg) => !supported.has(arg)) || args.has("--dry-run") === args.has("--deploy")) {
    fail("Use --dry-run, or --deploy --noncommercial-hobby. Tokens are never accepted as arguments.");
  }
  if (args.has("--deploy") && !args.has("--noncommercial-hobby")) fail("Deployment requires the explicit --noncommercial-hobby authorization flag.");
  if (process.versions.node.split(".")[0] !== "26") fail("Use Node 26.x for this application and deployment helper.");
  await loadLocalEnvironment();
  const entries = await manifest();
  const safeEntries = entries.map(({ file, size, sha, sha256 }) => ({ file, size, sha, sha256 }));
  const manifestSha256 = createHash("sha256").update(JSON.stringify(safeEntries)).digest("hex");
  if (args.has("--deploy") && process.env.VERCEL_APPROVED_MANIFEST_SHA256 !== manifestSha256) {
    fail("Set VERCEL_APPROVED_MANIFEST_SHA256 to the reviewed dry-run fingerprint before deploying. No account request or upload occurred.");
  }
  console.log(JSON.stringify({ mode: args.has("--dry-run") ? "dry-run" : "deploy", manifestSha256, files: safeEntries, totalBytes: entries.reduce((sum, entry) => sum + entry.size, 0), exclusions: "all environment, documentation, Harness, reports, tests, scripts, private material and source maps" }, null, 2));
  if (args.has("--deploy")) await deploy(entries);
}

main().catch((error) => {
  // Only locally authored messages may reach logs; never print raw exceptions or API payloads.
  console.error(error.safeToDisplay ? error.message : "Deployment helper stopped during a local file operation. Check that the application, licenses and lockfile exist; no contents were printed.");
  process.exitCode = 1;
});
