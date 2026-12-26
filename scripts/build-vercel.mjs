import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'vercel-out');
const cacheRoot = process.env.VERCEL_DIST_CACHE_DIR
  ? path.resolve(process.env.VERCEL_DIST_CACHE_DIR)
  : path.join(root, '.cache', 'vercel-dist');
const modelsJsonPath = path.join(root, 'aggregator', 'models.json');

const args = new Set(process.argv.slice(2));
const forceInstall = args.has('--ci') || process.env.CI === '1' || process.env.VERCEL === '1';
const forceRebuild = args.has('--rebuild');
const useCache = !args.has('--no-cache') && !forceRebuild;
const concurrencyArg = process.argv.find((a) => a.startsWith('--concurrency='));
const concurrency = concurrencyArg
  ? Math.max(1, Number(concurrencyArg.split('=')[1]) || 4)
  : Math.max(2, Math.min(6, os.cpus().length || 4));

const HASH_SKIP_DIRS = new Set(['node_modules', 'dist', 'dist-ssr', '.vite', '.git']);
const HASH_SKIP_FILES = new Set(['.DS_Store']);

function hashPackageDir(dir) {
  const hash = createHash('sha256');
  const files = [];

  function walk(current) {
    const entries = readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (HASH_SKIP_DIRS.has(entry.name)) continue;
        walk(path.join(current, entry.name));
      } else if (entry.isFile()) {
        if (HASH_SKIP_FILES.has(entry.name)) continue;
        files.push(path.join(current, entry.name));
      }
    }
  }

  walk(dir);
  files.sort();
  for (const file of files) {
    const rel = path.relative(dir, file).split(path.sep).join('/');
    hash.update(rel);
    hash.update('\0');
    hash.update(readFileSync(file));
    hash.update('\0');
  }
  return hash.digest('hex');
}

// Map lowercase folder names to actual directory names on disk
// (handles GLM-5.3-Codebuddy and Kimi-K2.8-Codebuddy on case-sensitive Linux).
const topEntries = readdirSync(root, { withFileTypes: true });
const dirMap = new Map();
for (const entry of topEntries) {
  if (entry.isDirectory() && !entry.name.startsWith('.')) {
    dirMap.set(entry.name.toLowerCase(), entry.name);
  }
}

const models = JSON.parse(readFileSync(modelsJsonPath, 'utf8'));

function run(cmd, cmdArgs, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, cmdArgs, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    });
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(output);
      else reject(new Error(`${cmd} ${cmdArgs.join(' ')} exited with code ${code}\n${output}`));
    });
  });
}

async function buildPackage(label, dir, destDir) {
  const pkgJson = path.join(dir, 'package.json');
  const lockFile = path.join(dir, 'package-lock.json');
  const nodeModules = path.join(dir, 'node_modules');
  const distDir = path.join(dir, 'dist');

  if (!existsSync(pkgJson)) {
    throw new Error(`[${label}] Missing package.json in ${dir}`);
  }

  const start = Date.now();
  const srcHash = useCache ? hashPackageDir(dir) : '';
  const pkgCacheDir = path.join(cacheRoot, label);
  const pkgCacheHash = path.join(pkgCacheDir, 'hash.txt');
  const pkgCacheDist = path.join(pkgCacheDir, 'dist');

  if (
    useCache &&
    existsSync(pkgCacheHash) &&
    existsSync(path.join(pkgCacheDist, 'index.html')) &&
    readFileSync(pkgCacheHash, 'utf8').trim() === srcHash
  ) {
    mkdirSync(destDir, { recursive: true });
    cpSync(pkgCacheDist, destDir, { recursive: true });
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    console.log(`  hit ${label} (cache, ${elapsed}s)`);
    return 'hit';
  }

  const needInstall = forceInstall || !existsSync(nodeModules);
  const needBuild = forceRebuild || useCache || needInstall || !existsSync(path.join(distDir, 'index.html'));

  if (needInstall) {
    const installArgs = existsSync(lockFile)
      ? ['ci', '--prefer-offline', '--no-audit', '--no-fund']
      : ['install', '--no-audit', '--no-fund'];
    await run('npm', installArgs, dir);
  }
  if (needBuild) {
    await run('npm', ['run', 'build'], dir);
  }

  if (!existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(`[${label}] Build finished without dist/index.html`);
  }

  if (useCache) {
    rmSync(pkgCacheDir, { recursive: true, force: true });
    mkdirSync(pkgCacheDist, { recursive: true });
    cpSync(distDir, pkgCacheDist, { recursive: true });
    writeFileSync(pkgCacheHash, `${srcHash}\n`);
  }

  mkdirSync(destDir, { recursive: true });
  cpSync(distDir, destDir, { recursive: true });

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  const action = needInstall ? 'install+build' : needBuild ? 'build' : 'cached';
  console.log(`  ok  ${label} (${action}, ${elapsed}s)`);
  return 'built';
}

async function main() {
  const totalStart = Date.now();
  const tasks = [
    {
      label: 'aggregator',
      dir: path.join(root, 'aggregator'),
      destDir: outDir,
    },
  ];

  const missing = [];
  for (const model of models) {
    const folder = dirMap.get(model.id.toLowerCase());
    if (!folder) {
      missing.push(model.id);
      continue;
    }
    tasks.push({
      label: model.id,
      dir: path.join(root, folder),
      destDir: path.join(outDir, model.id),
    });
  }

  if (missing.length > 0) {
    throw new Error(`Missing model directories for: ${missing.join(', ')}`);
  }

  console.log(
    `Building ${tasks.length} packages into vercel-out/ (concurrency=${concurrency}, useCache=${useCache}, forceInstall=${forceInstall}, forceRebuild=${forceRebuild})...`
  );

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  if (useCache) {
    mkdirSync(cacheRoot, { recursive: true });
  }

  let index = 0;
  let cacheHits = 0;
  let builtCount = 0;
  const failures = [];

  async function worker() {
    while (index < tasks.length) {
      const current = tasks[index++];
      try {
        const result = await buildPackage(current.label, current.dir, current.destDir);
        if (result === 'hit') cacheHits++;
        else builtCount++;
      } catch (err) {
        console.error(`  FAIL ${current.label}: ${err.message.split('\n')[0]}`);
        failures.push({ label: current.label, err });
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  if (failures.length > 0) {
    console.error(`\n${failures.length} build(s) failed:`);
    for (const f of failures) {
      console.error(`\n--- ${f.label} ---\n${f.err.message}`);
    }
    process.exit(1);
  }

  // Ensure models.json is always present at the output root.
  cpSync(modelsJsonPath, path.join(outDir, 'models.json'));

  // Emit Build Output API v3 metadata so `vercel deploy --prebuilt` has the
  // cache header for /models.json and 308 trailing-slash redirects for every
  // model route (keeping relative ./assets/ URLs intact).
  if (args.has('--prebuilt')) {
    const prebuiltDir = path.join(root, '.vercel', 'output');
    rmSync(prebuiltDir, { recursive: true, force: true });
    mkdirSync(prebuiltDir, { recursive: true });
    cpSync(outDir, path.join(prebuiltDir, 'static'), { recursive: true });

    const routes = [
      {
        src: '^/models\\.json$',
        headers: { 'Cache-Control': 'public, max-age=60, must-revalidate' },
        continue: true,
      },
      ...models.map((m) => {
        const escaped = m.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return {
          src: `^/${escaped}$`,
          status: 308,
          headers: { Location: `/${m.id}/` },
        };
      }),
      { handle: 'filesystem' },
    ];
    writeFileSync(
      path.join(prebuiltDir, 'config.json'),
      JSON.stringify({ version: 3, routes }, null, 2) + '\n'
    );
  }

  const totalElapsed = ((Date.now() - totalStart) / 1000).toFixed(1);
  console.log(
    `\nDone: ${tasks.length} packages assembled in vercel-out/ (cacheHits=${cacheHits}, built=${builtCount}, ${totalElapsed}s).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
