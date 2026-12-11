import "./build.mjs";
import { createServer } from "node:http";
import { Readable } from "node:stream";

const { serve } = await import("../dist/server/index.js");
const port = Number(process.env.PORT ?? 3000);
createServer(async (req, res) => {
  try {
    const method = req.method;
    const url = new URL(req.url, "http://localhost");
    const hasBody = method !== "GET" && method !== "HEAD";
    const request = new Request(url, { method, headers: req.headers, ...(hasBody ? { body: Readable.toWeb(req), duplex: "half" } : {}) });
    const response = await serve(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch {
    res.writeHead(500).end();
  }
}).listen(port, "127.0.0.1", () => console.log(`Riscontro su http://127.0.0.1:${port}`));
