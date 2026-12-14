// Local static server for playtesting: node serve.ts, then open
// http://127.0.0.1:8931/index.html (ES modules need http, not file://).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "game");
const types: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
};

createServer(async (req, res) => {
  const path = (req.url ?? "/").split("?")[0];
  const file = join(root, path === "/" ? "index.html" : path);
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end("not found");
  }
}).listen(8931, "127.0.0.1", () => console.log("TETHERLINE at http://127.0.0.1:8931/"));
