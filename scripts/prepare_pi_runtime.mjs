import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const assets = join(root, "release-assets");
const target = join(assets, "pi-runtime");
const stage = join(assets, `.pi-stage-${randomUUID()}`);
const packageName = "@earendil-works/pi-coding-agent";
const cli = join("node_modules", packageName, "dist", "cli.js");
const version = "0.82.1";
const marker = ".sidera-pi-runtime.json";
const fingerprint = createHash("sha256").update(readFileSync(join(root, "pnpm-lock.yaml")))
  .update(readFileSync(fileURLToPath(import.meta.url))).update(readFileSync(process.execPath)).digest("hex");
if (process.platform !== "win32" || process.arch !== "x64") throw Error("Use Windows x64 Node to prepare the Windows runtime.");
function smoke(directory) {
  const cleanEnv = { ...process.env, PATH: dirname(process.env.SystemRoot || "C:\\Windows") };
  delete cleanEnv.NODE_PATH; delete cleanEnv.NODE_OPTIONS;
  const output = execFileSync(join(directory, "node.exe"), [join(directory, cli), "--version"], {
    cwd: directory, env: cleanEnv, encoding: "utf8", timeout: 60000, windowsHide: true,
  }).trim();
  if (!output.split(/\s+/u).some((word) => word === version)) throw Error(`Unexpected packaged Pi version ${output}`);
}
if (existsSync(target)) {
  const saved = JSON.parse(readFileSync(join(target, marker), "utf8"));
  if (saved.fingerprint === fingerprint) { smoke(target); console.log(`Existing standalone Pi ${version} passed.`); process.exit(0); }
  if (saved.kind !== "sidera-pi-runtime") throw Error("The runtime directory has an unrecognized build marker.");
}
mkdirSync(stage, { recursive: true });
const graph = new Map();
function installedDependency(source, name) {
  for (let dir = source; ; dir = dirname(dir)) {
    const candidate = join(dir, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) return realpathSync(candidate);
    if (dir === dirname(dir)) return;
  }
}
function collect(source) {
  if (graph.has(source)) return;
  const manifest = JSON.parse(readFileSync(join(source, "package.json"), "utf8"));
  const node = { manifest, edges: new Map() }; graph.set(source, node);
  for (const name of Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies, ...manifest.peerDependencies })) {
    const dependency = installedDependency(source, name);
    if (!dependency) {
      if (manifest.dependencies?.[name] && !manifest.optionalDependencies?.[name]) throw Error(`Missing ${manifest.name} dependency ${name}`);
      continue;
    }
    node.edges.set(name, dependency); collect(dependency);
  }
}
function run() {
  const pi = realpathSync(join(root, "node_modules", packageName)); collect(pi);
  if (graph.get(pi).manifest.version !== version) throw Error("Installed Pi differs from the desktop lock.");
  const modules = join(stage, "node_modules"), placed = new Map(), defaults = new Map();
  function copy(source, destination) {
    cpSync(source, destination, { recursive: true, dereference: true,
      filter: (file) => !["node_modules", ".git", ".bin"].includes(basename(file)) });
    placed.set(destination, source);
  }
  // Hoist one version at the top, nesting conflicts at their actual consumer.
  for (const [source, { manifest }] of graph) if (!defaults.has(manifest.name)) {
    defaults.set(manifest.name, source); copy(source, join(modules, manifest.name));
  }
  const queue = [...placed.entries()];
  for (let i = 0; i < queue.length; i++) {
    const [destination, source] = queue[i];
    for (const [name, expected] of graph.get(source).edges) {
      let found;
      for (let directory = destination; directory.startsWith(stage + sep); directory = dirname(directory)) {
        const path = join(directory, "node_modules", name);
        if (placed.has(path)) { found = placed.get(path); break; }
      }
      if ((found ?? defaults.get(name)) === expected) continue;
      const nested = join(destination, "node_modules", name); copy(expected, nested); queue.push([nested, expected]);
    }
  }
  const nodeLicense = [join(dirname(process.execPath), "LICENSE"), join(dirname(process.execPath), "LICENSE.txt")].find(existsSync);
  if (!nodeLicense) throw Error("The Node distribution license is required for packaging.");
  cpSync(process.execPath, join(stage, "node.exe")); cpSync(nodeLicense, join(stage, "NODE-LICENSE.txt"));
  writeFileSync(join(stage, marker), JSON.stringify({ kind: "sidera-pi-runtime", fingerprint, node: process.version, pi: version, packages: placed.size }, null, 2));
  smoke(stage);
  let previous;
  if (existsSync(target)) {
    previous = join(assets, `.pi-previous-${randomUUID()}`); renameSync(target, previous);
  }
  try { renameSync(stage, target); } catch (error) { if (previous) renameSync(previous, target); throw error; }
  if (previous && dirname(realpathSync(previous)) === realpathSync(assets)) rmSync(previous, { recursive: true });
  console.log(`Standalone Node ${process.version} and Pi ${version} passed, ${placed.size} package directories.`);
}
try { run(); } finally {
  if (existsSync(stage) && dirname(realpathSync(stage)) === realpathSync(assets)) rmSync(stage, { recursive: true });
}
