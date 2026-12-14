import { mkdtempSync, readFileSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// MakeNSIS opens each input by name and can reject paths of 260 characters.
// Only the build-time source changes. The installer retains pi-runtime/*.
export function withShortRuntimePath(root, configPath, build) {
  if (process.platform !== "win32") return build(configPath);
  const config = JSON.parse(readFileSync(resolve(root, configPath), "utf8").replace(/^\uFEFF/, ""));
  const resources = config.bundle.resources;
  const entry = Object.keys(resources).find((key) => resources[key] === "pi-runtime/");
  if (!entry) return build(configPath);
  const temp = mkdtempSync(join(tmpdir(), "sdr-"));
  const link = join(temp, "p");
  const configFile = join(temp, "bundle.json");
  try {
    symlinkSync(resolve(root, "src-tauri", entry), link, "junction");
    delete resources[entry];
    resources[`${link}/`] = "pi-runtime/";
    writeFileSync(configFile, JSON.stringify(config));
    return build(configFile);
  } finally {
    for (const file of [configFile, link]) {
      try { unlinkSync(file); } catch (error) { if (error.code !== "ENOENT") throw error; }
    }
    rmdirSync(temp);
  }
}
