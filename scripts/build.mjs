import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const file = path => new URL(path, root);
const types = {
  "index.html": "text/html; charset=utf-8",
  "static/styles.css": "text/css; charset=utf-8",
  "static/app.js": "text/javascript; charset=utf-8",
  "static/icon.svg": "image/svg+xml",
  "static/archivio.webp": "image/webp"
};

const assets = {};
for (const [name, type] of Object.entries(types)) {
  const base64 = name.endsWith(".webp");
  const body = (await readFile(file(name))).toString(base64 ? "base64" : "utf-8");
  assets[name === "index.html" ? "/" : "/" + name] = { type, body, base64 };
}
await mkdir(file("dist/server"), { recursive: true });
await Promise.all([
  writeFile(file("dist/server/assets.js"), "export const ASSETS = " + JSON.stringify(assets) + ";\n"),
  ...["constants", "sources", "index"].map(name => copyFile(file(`worker/${name}.js`), file(`dist/server/${name}.js`)))
]);
