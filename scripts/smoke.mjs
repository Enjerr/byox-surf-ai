import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { spawn } from "node:child_process";

const root = new URL("../docs/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png" };
const server = createServer(async (req, res) => {
  const p = decodeURIComponent(req.url.split("?")[0]);
  const file = join(root, p.endsWith("/") ? p + "index.html" : p);
  try {
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end("404");
  }
});
const port = 8765;
server.listen(port, async () => {
  const browser = process.argv[2];
  const routes = (process.argv[3] || "#/").split(",");
  for (const r of routes) {
    const out = await new Promise((resolve) => {
      const p = spawn(browser, ["--headless=new", "--disable-gpu", "--no-first-run", "--virtual-time-budget=15000", "--dump-dom", `http://localhost:${port}/${r}`]);
      let s = "";
      p.stdout.on("data", (d) => (s += d));
      p.on("close", () => resolve(s));
    });
    const main = out.match(/<main[\s\S]*?<\/main>/)?.[0] || out.slice(0, 500);
    const text = main.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    console.log(`=== ${r} (${out.length} bytes)\n${text.slice(0, 1400)}\n`);
  }
  server.close();
});
