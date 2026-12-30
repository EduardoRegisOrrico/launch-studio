import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** A throwaway copy of the studio with its own home folder, so no test touches real settings or accounts. */
export function makeStudio() {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "launch-studio-test-")));
  const root = path.join(base, "studio");
  const home = path.join(base, "home");
  fs.mkdirSync(home, { recursive: true });
  for (const item of ["bin", "scripts", "skills", "references", "src", "public/brands", "public/projects/example", "package.json", "tsconfig.json", "remotion.config.ts", ".gitignore"]) {
    fs.cpSync(path.join(REPO, item), path.join(root, item), { recursive: true });
  }
  fs.symlinkSync(path.join(REPO, "node_modules"), path.join(root, "node_modules"));

  const run = (args, { env = {}, input } = {}) =>
    new Promise((resolve) => {
      const child = spawn(process.execPath, [path.join(root, "bin/launch-studio.mjs"), ...args], {
        cwd: root,
        env: { PATH: process.env.PATH, HOME: home, LAUNCH_STUDIO_POLL_MS: "10", ...env },
        stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
      });
      if (input !== undefined) child.stdin.end(input);
      let output = "";
      child.stdout.on("data", (chunk) => (output += chunk));
      child.stderr.on("data", (chunk) => (output += chunk));
      child.on("close", (code) => resolve({ code, output }));
    });

  const at = (...parts) => path.join(root, ...parts);
  return { root, home, run, at, read: (...parts) => fs.readFileSync(at(...parts), "utf8"), remove: () => fs.rmSync(base, { recursive: true, force: true }) };
}

/** A local stand-in for a provider. `routes` maps "METHOD /path" to (request) => [status, body]. */
export async function fakeService(routes) {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", async () => {
      const raw = Buffer.concat(chunks);
      const url = new URL(req.url, "http://localhost");
      const request = { method: req.method, path: url.pathname, query: url.searchParams, headers: req.headers, raw };
      if (/json/.test(req.headers["content-type"] ?? "") && raw.length) request.body = JSON.parse(raw);
      requests.push(request);
      const route = routes[`${req.method} ${url.pathname}`];
      const answer = route ? await route(request) : [404, { error: "no such route" }];
      if (answer === "hang up") return req.socket.destroy();
      const [status, body] = answer;
      res.writeHead(status, { "content-type": Buffer.isBuffer(body) ? "application/octet-stream" : "application/json" });
      res.end(Buffer.isBuffer(body) ? body : JSON.stringify(body ?? null));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    requests,
    count: (method, route) => requests.filter((r) => r.method === method && r.path === route).length,
    find: (method, route) => requests.find((r) => r.method === method && r.path === route),
    close: () => server.close(),
  };
}
