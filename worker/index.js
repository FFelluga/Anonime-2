import { ASSETS } from "./assets.js";
import { findPeople, findReports, SourceUnavailable } from "./sources.js";

const API_PATHS = new Set(["/api/personaggi", "/api/notizie"]);
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy": "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'"
};

function reply(status, data) {
  return Response.json(data, { status, headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" } });
}

async function post(request, pathname) {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  if (contentType !== "application/json" || Number(request.headers.get("content-length")) > 2048) {
    return reply(400, { error: "Controlla il nome del personaggio e riprova." });
  }
  let data;
  try {
    const payload = await request.text();
    if (payload.length > 2048) throw new Error();
    data = JSON.parse(payload);
  } catch {
    return reply(400, { error: "Controlla il nome del personaggio e riprova." });
  }
  const name = typeof data?.nome === "string" ? data.nome.trim().replace(/\s+/gu, " ") : "";
  if (!/^[\p{L}\p{M}\p{N} .'’ʻ\-‐–·]{2,100}$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) {
    return reply(400, { error: "Controlla il nome del personaggio e riprova." });
  }
  try {
    if (pathname === "/api/personaggi") return reply(200, { people: await findPeople(name) });
    if (typeof data.personaggio !== "string" || !/^(?:en|it|es|fr|de|pt):[1-9][0-9]{0,11}$/.test(data.personaggio)) {
      return reply(400, { error: "Seleziona un personaggio e riprova." });
    }
    return reply(200, await findReports(name, data.personaggio));
  } catch (error) {
    const message = error instanceof SourceUnavailable ? error.message : "La ricerca è temporaneamente indisponibile. Riprova tra poco.";
    return reply(503, { error: message });
  }
}

export async function serve(request) {
  const { pathname } = new URL(request.url);
  if (API_PATHS.has(pathname)) {
    return request.method === "POST" ? post(request, pathname) : reply(405, { error: "Metodo non disponibile." });
  }
  const asset = Object.hasOwn(ASSETS, pathname) ? ASSETS[pathname] : null;
  if (!asset || !["GET", "HEAD"].includes(request.method)) return reply(404, { error: "Pagina non trovata." });
  const body = request.method === "HEAD" ? null : asset.base64 ? Uint8Array.from(atob(asset.body), char => char.charCodeAt(0)) : asset.body;
  return new Response(body, {
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": asset.type,
      "Cache-Control": pathname === "/archivio.webp" ? "private, max-age=3600" : "private, no-cache"
    }
  });
}

async function verifiedCredentials(request, username, password) {
  const header = request.headers.get("Authorization");
  const encoded = header?.match(/^Basic ([A-Za-z0-9+/]+={0,2})$/i)?.[1];
  if (!encoded || encoded.length > 1024) return false;
  let actual;
  try {
    actual = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  } catch {
    return false;
  }
  const expected = new TextEncoder().encode(`${username}:${password}`);
  const digests = await Promise.all([actual, expected].map(bytes => crypto.subtle.digest("SHA-256", bytes)));
  const [submitted, target] = digests.map(digest => new Uint8Array(digest));
  let difference = 0;
  for (let index = 0; index < submitted.length; index += 1) difference |= submitted[index] ^ target[index];
  return difference === 0;
}

function authPage(text, status, extra = {}) {
  return new Response(text, {
    status,
    headers: { ...SECURITY_HEADERS, ...extra, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export default {
  async fetch(request, env) {
    const password = env?.RISCONTRO_PASSWORD;
    if (typeof password !== "string" || password.length < 16 || password.length > 192) {
      return authPage("Configura il segreto RISCONTRO_PASSWORD per attivare il sito.", 503);
    }
    const username = env?.RISCONTRO_USER ?? "riscontro";
    if (!(await verifiedCredentials(request, username, password))) {
      return authPage("Accedi a Riscontro.", 401, { "WWW-Authenticate": 'Basic realm="Riscontro", charset="UTF-8"' });
    }
    return serve(request);
  }
};
