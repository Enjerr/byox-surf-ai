import { readdirSync, statSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { execFileSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const LIMIT = 16000;
const SECRET = /(AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{30,})/;
const errors = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else check(p);
  }
}

function check(p) {
  const rel = relative(root, p).replace(/\\/g, "/");
  const size = statSync(p).size;
  if (size > LIMIT) errors.push(`${rel}: ${size} bytes > ${LIMIT}`);
  if (/\.(m?js|html|css|json|md|webmanifest)$/.test(p)) {
    const text = readFileSync(p, "utf8");
    if (SECRET.test(text)) errors.push(`${rel}: posible credencial`);
    if (/\.m?js$/.test(p)) {
      try {
        execFileSync(process.execPath, ["--check", p], { stdio: "pipe" });
      } catch (e) {
        errors.push(`${rel}: error de sintaxis ${String(e.stderr).split("\n").slice(0, 3).join(" ")}`);
      }
    }
  }
}

walk(root);
if (errors.length) {
  console.error("Guardrails FALLAN:\n" + errors.join("\n"));
  process.exit(1);
}
console.log("Guardrails OK: tamaños <= 16 KB, sin credenciales, sintaxis válida");
