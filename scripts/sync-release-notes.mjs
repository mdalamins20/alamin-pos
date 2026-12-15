import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const pkgPath = join(rootDir, 'package.json');
const sourcePath = join(rootDir, 'src', 'data', 'releaseNotes.json');
const publicOutPath = join(rootDir, 'public', 'whats-new.json');

const safeGit = (cmd) => {
  try {
    return execSync(cmd, { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};

const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const curated = JSON.parse(readFileSync(sourcePath, 'utf8'));
const releases = Array.isArray(curated.releases) ? [...curated.releases] : [];

const latestHeadHash = safeGit('git rev-parse --short HEAD');
const latestHeadDate = safeGit('git log -1 --format=%cs') || new Date().toISOString().slice(0, 10);

// Auto-generate a dynamic release entry ONLY if package.json version was bumped
// ahead of the top entry in src/data/releaseNotes.json, OR if new semantic commits
// were made after the top release's recorded `commitHash`.
const topRelease = releases[0];
const versionChanged = topRelease && topRelease.version !== pkg.version;
const hasNewCommitsAfterTag =
  topRelease?.commitHash &&
  latestHeadHash &&
  topRelease.commitHash !== latestHeadHash;

if (!topRelease || versionChanged || hasNewCommitsAfterTag) {
  let rawLog = '';
  if (topRelease?.commitHash) {
    // L10: Check if commit hash is reachable (shallow clone / rebase safety)
    const reachable = safeGit(`git cat-file -t ${topRelease.commitHash}`);
    rawLog = reachable
      ? safeGit(`git log ${topRelease.commitHash}..HEAD --pretty=format:%s`)
      : safeGit('git log -n 15 --pretty=format:%s');
  } else {
    rawLog = safeGit('git log -n 15 --pretty=format:%s');
  }
  const subjects = rawLog
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const newFeatures = [];
  const fixes = [];
  const improvements = [];

  for (const msg of subjects) {
    const clean = msg.replace(/^[a-z]+(\([^)]+\))?:\s*/i, '');
    if (/^feat(\(|:)/i.test(msg)) {
      newFeatures.push(clean);
    } else if (/^fix(\(|:)/i.test(msg)) {
      fixes.push(clean);
    } else if (/^(perf|refactor|style|chore|docs|ui)(\(|:)/i.test(msg)) {
      improvements.push(clean);
    } else {
      improvements.push(clean);
    }
  }

  if (newFeatures.length > 0 || fixes.length > 0 || improvements.length > 0) {
    const autoId = latestHeadHash ? `v${pkg.version}-${latestHeadHash}` : `v${pkg.version}`;
    releases.unshift({
      id: autoId,
      version: pkg.version,
      date: latestHeadDate,
      title: `Update v${pkg.version}`,
      summary: 'New improvements and bug fixes have been published to Al-amin POS.',
      commitHash: latestHeadHash || undefined,
      newFeatures,
      fixes,
      improvements,
    });
  }
}

const payload = {
  generatedAt: new Date().toISOString(),
  latestReleaseId: releases[0]?.id || `v${pkg.version}`,
  releases,
};

mkdirSync(dirname(publicOutPath), { recursive: true });
writeFileSync(publicOutPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
console.log(`[whats-new] Synced ${releases.length} release(s) -> public/whats-new.json (latest: ${payload.latestReleaseId})`);
