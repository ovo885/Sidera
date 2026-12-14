import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const esbuild = createRequire(require.resolve("vite/package.json"))("esbuild");
const browser = [process.env.SIDERA_TEST_BROWSER,
  join(process.env["ProgramFiles(x86)"] || "", "Microsoft/Edge/Application/msedge.exe"),
  "/usr/bin/chromium", "/usr/bin/google-chrome"].find((path) => path && existsSync(path));
assert.ok(browser, "Set SIDERA_TEST_BROWSER to a Chromium browser executable.");
const bundle = await esbuild.build({ absWorkingDir: root, entryPoints: ["scripts/fixtures/literature-workbench.jsx"],
  bundle: true, write: false, format: "esm", jsx: "automatic", target: "es2022", loader: { ".css": "empty" },
  define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' } });
const worker = await readFile(require.resolve("pdfjs-dist/build/pdf.worker.min.mjs"));
const pdf = await readFile(join(root, "scripts/fixtures/document-reader-r2-four-page.pdf"));
const profile = await mkdtemp(join(tmpdir(), "sidera-workbench-audit-"));
const complete = Promise.withResolvers();
const server = createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/result") {
    let message = ""; for await (const part of req) message += part;
    res.end(); complete.resolve(JSON.parse(message)); return;
  }
  const routes = {
    "/test.js": ["text/javascript", bundle.outputFiles[0].contents],
    "/worker.mjs": ["text/javascript", worker], "/sample.pdf": ["application/pdf", pdf],
    "/": ["text/html", '<meta charset="utf-8"><div id="root"></div><script type="module" src="/test.js"></script>'],
  };
  const route = routes[req.url];
  if (!route) { res.writeHead(404); res.end(); return; }
  res.setHeader("content-type", route[0]); res.end(route[1]);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const child = spawn(browser, ["--headless=new", "--disable-gpu", "--disable-background-networking", "--no-first-run",
  "--no-default-browser-check", "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1",
  `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`], { windowsHide: true, stdio: "ignore" });
const closed = once(child, "exit");
let timeout;
try {
  const result = await Promise.race([complete.promise, closed.then(([code]) => ({ error: `Browser exited ${code}` })),
    new Promise((resolve) => { timeout = setTimeout(() => resolve({ error: "Browser fixture timed out" }), 85000); })]);
  assert.ok(!result.error, result.error);
  for (const check of result.checks) console.log(`PASS ${check}`);
} finally {
  clearTimeout(timeout);
  try {
    const [port, path] = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).trim().split(/\r?\n/);
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`); await once(ws, "open");
    ws.send(JSON.stringify({ id: 1, method: "Browser.close" }));
    await Promise.race([closed, new Promise((r) => { setTimeout(r, 3000).unref(); })]);
  } catch { /* The isolated instance may already have exited. */ }
  if (child.exitCode === null) child.kill();
  server.closeAllConnections(); server.close();
  if (dirname(resolve(profile)) === resolve(tmpdir()) && profile.startsWith(join(tmpdir(), "sidera-workbench-audit-")))
    await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
}
