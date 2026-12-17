import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDir = path.resolve(__dirname, "..");

const targetArg = process.argv[2] ?? ".cloudrun-bundle";
const bundleRoot = path.resolve(frontendDir, targetArg);
const standaloneDir = path.join(frontendDir, ".next", "standalone");
const staticSrcDir = path.join(frontendDir, ".next", "static");
const publicSrcDir = path.join(frontendDir, "public");

function findServerJs(dir) {
  const direct = path.join(dir, "server.js");
  if (fs.existsSync(direct)) {
    return direct;
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const found = findServerJs(path.join(dir, entry.name));
    if (found) return found;
  }
  return null;
}

if (!fs.existsSync(standaloneDir)) {
  console.error(
    `Missing ${standaloneDir}. Run "pnpm build" with output: "standalone" first.`
  );
  process.exit(1);
}

const standaloneServerJs = findServerJs(standaloneDir);
if (!standaloneServerJs) {
  console.error(`Could not locate server.js inside ${standaloneDir}.`);
  process.exit(1);
}

if (!fs.existsSync(staticSrcDir)) {
  console.error(`Missing ${staticSrcDir}. Run "pnpm build" first.`);
  process.exit(1);
}

function copyDereferenced(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyDereferenced(path.join(src, entry), path.join(dest, entry));
    }
    return;
  }

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  fs.chmodSync(dest, stat.mode);
}

function listPackagesInNodeModules(nmDir) {
  if (!fs.existsSync(nmDir)) return [];
  const packages = [];
  for (const entry of fs.readdirSync(nmDir)) {
    if (entry.startsWith(".")) continue;
    const fullPath = path.join(nmDir, entry);
    if (!fs.statSync(fullPath).isDirectory()) continue;
    if (entry.startsWith("@")) {
      for (const scoped of fs.readdirSync(fullPath)) {
        if (scoped.startsWith(".")) continue;
        const scopedPath = path.join(fullPath, scoped);
        if (fs.statSync(scopedPath).isDirectory()) {
          packages.push({ name: `${entry}/${scoped}`, path: scopedPath });
        }
      }
    } else {
      packages.push({ name: entry, path: fullPath });
    }
  }
  return packages;
}

function copyNodeModulesFlat(srcNm, destNm) {
  fs.mkdirSync(destNm, { recursive: true });
  const hoistedRealPaths = new Map();

  for (const pkg of listPackagesInNodeModules(srcNm)) {
    copyDereferenced(pkg.path, path.join(destNm, pkg.name));
    hoistedRealPaths.set(pkg.name, fs.realpathSync(pkg.path));
  }

  const pnpmDir = path.join(srcNm, ".pnpm");
  if (!fs.existsSync(pnpmDir)) return;

  const pnpmHoistedNm = path.join(pnpmDir, "node_modules");
  for (const pkg of listPackagesInNodeModules(pnpmHoistedNm)) {
    if (!hoistedRealPaths.has(pkg.name)) {
      copyDereferenced(pkg.path, path.join(destNm, pkg.name));
      hoistedRealPaths.set(pkg.name, fs.realpathSync(pkg.path));
    }
  }

  for (const storeEntry of fs.readdirSync(pnpmDir)) {
    if (storeEntry === "node_modules" || storeEntry.startsWith(".")) continue;
    const storeNm = path.join(pnpmDir, storeEntry, "node_modules");
    const storePkgs = listPackagesInNodeModules(storeNm);
    if (storePkgs.length === 0) continue;

    for (const pkg of storePkgs) {
      if (!hoistedRealPaths.has(pkg.name)) {
        copyDereferenced(pkg.path, path.join(destNm, pkg.name));
        hoistedRealPaths.set(pkg.name, fs.realpathSync(pkg.path));
      }
    }

    const ownerPkg = storePkgs.find((pkg) =>
      storeEntry.startsWith(`${pkg.name.replace("/", "+")}@`)
    );
    if (!ownerPkg) continue;

    const ownerRealPath = fs.realpathSync(ownerPkg.path);
    if (hoistedRealPaths.get(ownerPkg.name) !== ownerRealPath) continue;

    for (const dep of storePkgs) {
      if (dep.name === ownerPkg.name) continue;
      const depRealPath = fs.realpathSync(dep.path);
      if (hoistedRealPaths.get(dep.name) !== depRealPath) {
        copyDereferenced(
          dep.path,
          path.join(destNm, ownerPkg.name, "node_modules", dep.name)
        );
      }
    }
  }
}

function copyStandaloneTree(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir)) {
    const srcPath = path.join(srcDir, entry);
    const destPath = path.join(destDir, entry);
    if (entry === "node_modules") {
      copyNodeModulesFlat(srcPath, destPath);
      continue;
    }
    const stat = fs.statSync(srcPath);
    if (stat.isDirectory()) {
      copyStandaloneTree(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
      fs.chmodSync(destPath, stat.mode);
    }
  }
}

const relAppDir = path.relative(standaloneDir, path.dirname(standaloneServerJs));

fs.rmSync(bundleRoot, { recursive: true, force: true });
copyStandaloneTree(standaloneDir, bundleRoot);

const bundleAppDir = relAppDir
  ? path.join(bundleRoot, relAppDir)
  : bundleRoot;

const staticDestDir = path.join(bundleAppDir, ".next", "static");
fs.mkdirSync(path.dirname(staticDestDir), { recursive: true });
fs.cpSync(staticSrcDir, staticDestDir, { recursive: true });

if (fs.existsSync(publicSrcDir)) {
  fs.cpSync(publicSrcDir, path.join(bundleAppDir, "public"), {
    recursive: true,
  });
}

for (const cachePath of [
  path.join(bundleAppDir, ".next", "cache"),
  path.join(bundleRoot, ".next", "cache"),
  path.join(bundleRoot, "node_modules", ".cache"),
  path.join(bundleAppDir, "node_modules", ".cache"),
]) {
  fs.rmSync(cachePath, { recursive: true, force: true });
}

// Never ship a Dockerfile in the --no-build --run-upload bundle
fs.rmSync(path.join(bundleRoot, "Dockerfile"), { force: true });
fs.rmSync(path.join(bundleAppDir, "Dockerfile"), { force: true });

const relServerJs = relAppDir
  ? path.posix.join(...relAppDir.split(path.sep), "server.js")
  : "server.js";

fs.writeFileSync(
  path.join(bundleRoot, "Procfile"),
  `web: node ${relServerJs}\n`,
  "utf8"
);

const gcloudIgnore = [
  ".git/",
  ".env*",
  ".venv/",
  "venv/",
  "__pycache__/",
  "*.pyc",
  ".next/cache/",
  "node_modules/.cache/",
  ".cache/",
  "",
].join("\n");

fs.writeFileSync(path.join(bundleRoot, ".gcloudignore"), gcloudIgnore, "utf8");

const requiredPaths = [
  path.join(bundleAppDir, "server.js"),
  path.join(bundleRoot, "node_modules"),
  path.join(bundleAppDir, ".next", "static"),
  path.join(bundleRoot, "Procfile"),
  path.join(bundleRoot, ".gcloudignore"),
];

for (const reqPath of requiredPaths) {
  if (!fs.existsSync(reqPath)) {
    console.error(`Bundle verification failed: missing ${reqPath}`);
    process.exit(1);
  }
}

if (fs.existsSync(path.join(bundleRoot, "Dockerfile"))) {
  console.error("Bundle verification failed: Dockerfile must not be present.");
  process.exit(1);
}

console.log(`Cloud Run bundle prepared at: ${bundleRoot}`);
console.log(`Procfile entrypoint: web: node ${relServerJs}`);
