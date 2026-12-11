import {
  PUBLISHERS, MARKETS, STATUS_RULES, LEGAL, NON_OUTCOME, JS_STRING, DESTINATION, CIVIL, DAMAGES,
  OTHER_SUBJECT, DATE_IN_PATH, PROFILE_LANGUAGES, PROFILE_ROLES
} from "./constants.js";

const WIKIMEDIA = "https://api.wikimedia.org/core/v1/wikipedia";
const BRAVE = "https://search.brave.com";
const BING = "https://www.bing.com/news/search";
const BROWSER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
const WIKI_AGENT = "Riscontro/1.0 (personal news lookup)";
const SERP_TITLE = new RegExp(
  `title:(?<title>${JS_STRING}),(?:url:(?<url>${JS_STRING}),)?(?:full_title:(?:void 0|(?<fullTitle>${JS_STRING})),)?description:(?<description>${JS_STRING})`, "g"
);
const STATUS_PATTERNS = STATUS_RULES.map(([status, pattern]) => [status, new RegExp(pattern)]);
const PUBLISHER_DOMAINS = Object.keys(PUBLISHERS).sort((a, b) => b.length - a.length);
const WIKI_CACHE = new Map();

export class SourceUnavailable extends Error {}

class UpstreamError extends Error {
  constructor(status) {
    super("Fonte temporaneamente indisponibile.");
    this.status = status;
  }
}

async function readUrl(base, parameters, maxBytes = 1_600_000) {
  const url = new URL(base);
  if (parameters) url.search = new URLSearchParams(parameters);
  const isWiki = url.hostname.endsWith(".wikimedia.org") || url.hostname.endsWith(".wikipedia.org");
  const headers = { Accept: "*/*" };
  if (typeof window === "undefined") {
    headers["User-Agent"] = isWiki ? WIKI_AGENT : BROWSER_AGENT;
    if (isWiki) headers["Api-User-Agent"] = WIKI_AGENT;
  }
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(7000), redirect: "manual" });
  if (!response.ok) {
    await response.body?.cancel();
    throw new UpstreamError(response.status);
  }
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let value = "";
  try {
    while (total < maxBytes) {
      const chunk = await reader.read();
      if (chunk.done) return value + decoder.decode();
      const available = chunk.value.subarray(0, maxBytes - total);
      value += decoder.decode(available, { stream: true });
      total += available.byteLength;
    }
  } finally {
    await reader.cancel();
  }
  return value + decoder.decode();
}

const HTML_ENTITIES = {
  amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…",
  eacute: "é", Eacute: "É", egrave: "è", agrave: "à", aacute: "á", iacute: "í", oacute: "ó",
  uacute: "ú", ntilde: "ñ", auml: "ä", ouml: "ö", uuml: "ü", szlig: "ß"
};

function unescapeHtml(value) {
  return String(value ?? "").replace(/&(#(?:x[0-9a-f]+|[0-9]+)|[a-z][a-z0-9]*);/gi, (whole, entity) => {
    if (entity[0] !== "#") return HTML_ENTITIES[entity] ?? whole;
    const hex = entity[1].toLowerCase() === "x";
    const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

function clean(value) {
  return unescapeHtml(String(value ?? "").replace(/<[^>]*>/g, "")).trim().replace(/\s+/gu, " ");
}

function normalized(value) {
  return String(value ?? "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
}

function words(value) {
  return (normalized(value).match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");
}

function hasName(text, name) {
  const key = words(name);
  return Boolean(key && ` ${words(text)} `.includes(` ${key} `));
}

async function wikiPages(name, language, limit = 9) {
  const key = JSON.stringify([name, language, limit]);
  const saved = WIKI_CACHE.get(key);
  if (saved && Date.now() - saved.time < 300_000) return saved.pages;
  const parameters = { q: name, limit: String(limit) };
  let body;
  try {
    body = await readUrl(`${WIKIMEDIA}/${language}/search/page`, parameters);
  } catch (error) {
    if (error.status === 429) throw error;
    body = await readUrl(`https://${language}.wikipedia.org/w/rest.php/v1/search/page`, parameters);
  }
  const pages = JSON.parse(body).pages;
  if (!Array.isArray(pages)) throw new SourceUnavailable("Indice dei personaggi non disponibile.");
  if (WIKI_CACHE.size >= 64) WIKI_CACHE.delete(WIKI_CACHE.keys().next().value);
  WIKI_CACHE.set(key, { time: Date.now(), pages });
  return pages;
}

const COMMON_PROPER_NAMES = "American Italian British French Spanish Canadian German January February March April June July August September October November December United States".split(" ");

function identify(page, name, language) {
  const [base, qualifier] = page.title.split(" (");
  if (![words(base), words(page.matched_title)].includes(words(name)) || !page.description) return null;
  const description = normalized(page.description);
  if (/\b(?:list of|topics referred|disambiguation|liste de|lista di|film about|character|fictional|season|episode)\b/.test(description)) return null;
  const birth = description.match(/\b(?:born |nata? nel |ne[e]? en |geboren |nacid[oa] en )?(1[5-9]\d{2}|20[012]\d)(?=\s*[-–)—]|$)/u)?.[1] ?? "";
  const roleClues = Object.keys(PROFILE_ROLES).filter(role => hasName(description, role));
  const roles = [...new Set(roleClues.map(role => PROFILE_ROLES[role]))].slice(0, 2);
  if (!birth && !roles.length) return null;
  const excluded = new Set([...base.split(" "), ...COMMON_PROPER_NAMES]);
  const properNames = clean(page.excerpt).match(/(?<![.\w])[A-Z][a-z]{3,}\b/g) ?? [];
  const clues = [...new Set([...roleClues, ...properNames.filter(item => !excluded.has(item)), ...(qualifier ? [qualifier.replace(/\)$/, "")] : [])])];
  return { id: `${language}:${page.id}`, name: base, birth, occupation: roles.join(", "), context: clues,
    wiki: `https://${language}.wikipedia.org/wiki/${encodeURIComponent(page.key)}`, lang: language };
}

export async function findPeople(name) {
  let responses = 0;
  for (const language of PROFILE_LANGUAGES) {
    let pages;
    try {
      pages = await wikiPages(name, language);
      responses += 1;
    } catch (error) {
      if (error.status === 429) {
        if (responses) break;
        throw new SourceUnavailable("L’indice dei personaggi ha limitato le richieste. Riprova tra poco.");
      }
      continue;
    }
    const people = pages.map(page => identify(page, name, language)).filter(Boolean);
    if (people.length) return people.slice(0, 8);
  }
  if (!responses) throw new SourceUnavailable("L’indice dei personaggi non risponde. Riprova tra poco.");
  return [];
}

function publisher(host = "") {
  const domain = PUBLISHER_DOMAINS.find(item => host === item || host.endsWith("." + item));
  return domain ? { domain, source: PUBLISHERS[domain] } : null;
}

function safeLink(value) {
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port || !publisher(url.hostname)) return "";
    url.protocol = "https:";
    url.hash = "";
    return url.href;
  } catch {
    return "";
  }
}

function isoDate(value) {
  const date = Date.parse(value);
  return Number.isNaN(date) ? "" : new Date(date).toISOString().slice(0, 10);
}

function dateFromPath(link) {
  const path = new URL(link || "/", BRAVE).pathname;
  const numbered = path.match(DATE_IN_PATH);
  if (numbered) return isoDate(numbered.slice(1).join("-"));
  const named = path.match(/\/(20\d{2})\/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\/(\d{2})(?:\/|$)/i);
  return named ? isoDate(`${named[2]} ${named[3]}, ${named[1]} UTC`) : "";
}

async function braveResults(name, [country, lang, , terms], news = false) {
  const path = news ? "/news" : "/search";
  const document = await readUrl(BRAVE + path, { q: `"${name}" (${terms})`, source: "web", country, search_lang: lang });
  const matches = [...document.matchAll(SERP_TITLE)];
  if (!matches.length && !/no results found|couldn't find|data-type="(?:web|news)"/i.test(document)) throw new SourceUnavailable("Motore di ricerca non disponibile.");
  const results = [];
  for (const [index, match] of matches.entries()) {
    const after = match.index + match[0].length;
    const extension = document.slice(after, Math.min(matches[index + 1]?.index ?? Infinity, after + 2400));
    const { title, fullTitle, description, url } = match.groups;
    let link = url ? JSON.parse(url) : "";
    if (!link) {
      const leading = document.slice(Math.max(0, match.index - 760), match.index);
      const urls = [...leading.matchAll(new RegExp(`\\burl:(${JS_STRING}),`, "g"))];
      if (urls.length) link = JSON.parse(urls.at(-1)[1]);
    }
    if (!link) continue;
    const host = link.startsWith("/")
      ? JSON.parse(extension.match(new RegExp(`\\bhostname:(${JS_STRING})`))?.[1] || '""')
      : URL.parse(link)?.hostname;
    const outlet = publisher(host);
    if (!outlet) continue;
    const date = dateFromPath(link)
      || isoDate(extension.match(/article:\{.{0,900}?\bdate:"([A-Za-z]{3} \d{1,2}, \d{4})"/)?.[1])
      || isoDate(extension.match(/page_age:"(\d{4}-\d{2}-\d{2})/)?.[1]);
    results.push({ ...outlet, title: clean(JSON.parse(fullTitle || title)), snippet: clean(JSON.parse(description)), link, date, lang });
  }
  return results;
}

function rssText(item, tag) {
  const value = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"))?.[1] ?? "";
  return value.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
}

async function bingResults(name, locale, lang, terms) {
  const raw = await readUrl(BING, { q: `${name} (${terms})`, format: "rss", mkt: locale, setlang: lang, count: "30" });
  if (!/<rss[\s>]/i.test(raw)) throw new SourceUnavailable("Feed di notizie non disponibile.");
  const results = [];
  for (const [, item] of raw.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    const href = unescapeHtml(rssText(item, "link"));
    const link = safeLink(URL.parse(href)?.searchParams.get("url") || href);
    if (!link) continue;
    const title = clean(rssText(item, "title"));
    const snippet = clean(rssText(item, "description"));
    results.push({ ...publisher(new URL(link).hostname), title, snippet, link, lang, date: dateFromPath(link) || isoDate(rssText(item, "pubDate")) });
  }
  return results;
}

const DUCK_DUCK_GO = "https://html.duckduckgo.com/html/";

async function duckResults(name, [country, lang, , terms]) {
  const market = { us: "us-en", it: "it-it", es: "es-es", fr: "fr-fr", de: "de-de", br: "br-pt" }[country];
  const document = await readUrl(DUCK_DUCK_GO, { q: `"${name}" (${terms})`, kl: market });
  const matches = [...document.matchAll(/<a\b[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  if (!matches.length && !/no results found|no more results/i.test(document)) throw new SourceUnavailable("Indice di notizie non disponibile.");
  const results = [];
  for (const [index, match] of matches.entries()) {
    const [, href, label] = match;
    const target = URL.parse(unescapeHtml(href), DUCK_DUCK_GO);
    const link = safeLink(target?.searchParams.get("uddg") || target?.href);
    if (!link) continue;
    const body = document.slice(match.index, matches[index + 1]?.index ?? match.index + 5000);
    const snippet = clean(body.match(/<a\b[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/)?.[1]);
    results.push({ ...publisher(new URL(link).hostname), title: clean(label), snippet, link, lang, date: dateFromPath(link) });
  }
  return results;
}

function readReferences(document, names, lang) {
  const references = [];
  for (const [, citation] of document.matchAll(/<cite\b[^>]*>([\s\S]*?)<\/cite>/g)) {
    const anchor = citation.match(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!anchor) continue;
    const link = safeLink(unescapeHtml(anchor[1]));
    const title = clean(anchor[2]).replace(/^["“”]+|["“”]+$/g, "");
    if (!link || !names.some(name => hasName(title, name)) || !isLegal(title)) continue;
    const description = clean(citation).split(/\bRetrieved\b|\bArchived\b/)[0];
    const found = description.match(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 20\d{2}\b/);
    const date = dateFromPath(link) || isoDate(found?.[0]);
    references.push({ ...publisher(new URL(link).hostname), title, snippet: "", link, date, lang });
  }
  return references;
}

async function wikiDocument(lang, key) {
  const path = `/page/${encodeURIComponent(key)}/html`;
  try {
    return await readUrl(WIKIMEDIA + "/" + lang + path, null, 2_500_000);
  } catch (error) {
    if (error.status === 429) throw error;
    return readUrl(`https://${lang}.wikipedia.org/w/rest.php/v1` + path, null, 2_500_000);
  }
}

async function supplementalReferences(person, ambiguous) {
  const key = decodeURIComponent(new URL(person.wiki).pathname.split("/").at(-1));
  const names = [person.name];
  const lastname = person.name.split(" ").at(-1);
  if (!ambiguous && lastname.length > 4) names.push(lastname);
  const documents = [wikiDocument(person.lang, key)];
  if (!ambiguous && person.name.includes(" ")) {
    documents.push((async () => {
      const expected = "Procedimenti giudiziari a carico di " + person.name;
      const candidates = await wikiPages(expected, "it", 5);
      const anthology = candidates.find(page => words(page.title) === words(expected));
      return anthology ? wikiDocument("it", anthology.key) : "";
    })());
  }
  const sources = await Promise.allSettled(documents);
  if (sources.every(source => source.status === "rejected")) {
    throw new SourceUnavailable("Wikipedia non risponde al momento. Riprova tra poco.");
  }
  return sources.flatMap((source, i) => source.status === "fulfilled" ? readReferences(source.value, names, i ? "it" : person.lang) : []);
}

const CASE_PREFIXES = {
  en: ["Trial of ", "Prosecution of ", "United States v. "],
  it: ["Processo a ", "Processo contro "],
  es: ["Juicio de ", "Juicio contra "],
  fr: ["Procès de "]
};

async function lookupCasePages(person) {
  const { name, wiki, lang } = person;
  const prefix = CASE_PREFIXES[lang];
  if (!prefix) return [];
  const candidates = await wikiPages(prefix[0] + name, lang, 8);
  const names = new Set(prefix.map(start => words(start + name)));
  const profileKey = new URL(wiki).pathname.split("/").at(-1);
  const pages = [];
  for (const page of candidates.filter(item => names.has(words(item.title))).slice(0, 2)) {
    const document = await wikiDocument(lang, page.key);
    if (!["./", "/wiki/", `https://${lang}.wikipedia.org/wiki/`].some(start => document.includes(`href="${start}${profileKey}"`))) continue;
    const references = readReferences(document, [name], lang);
    if (references.length) pages.push({ title: page.title, references });
  }
  return pages;
}

function isLegal(value) {
  const text = normalized(value);
  return LEGAL.test(text) || /\b(?:storia giudiziaria|processi a carico|frode fiscale|indagat[oa]|archiviazion[ei]|mis en examen|ermittlungen|rinviat[oa] a giudizio|under criminal investigation)\b/.test(text);
}

function reportedStatus(headline, body, names) {
  const title = normalized(headline);
  const evidence = title + " " + normalized(body);
  if (CIVIL.test(evidence)) return "Procedimento civile";
  if (DAMAGES.test(evidence) && !/\b(?:prison|criminal sentence|carcere|reclusione)\b/.test(title)) return "Risarcimento riportato";
  for (const name of names) {
    const escaped = normalized(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const subject = new RegExp(`${escaped}(?:’s|'s)?[,:]?\\s+(?:former |ex |longtime |alleged )?${OTHER_SUBJECT.source}`);
    if (subject.test(title)) return "";
  }
  if (NON_OUTCOME.test(title) && !/fails? to overturn|court.{0,28}(?:rejects|denies)/.test(title)) return "";
  const statuses = STATUS_PATTERNS.filter(([, pattern]) => pattern.test(title)).map(([status]) => status);
  if (statuses.includes("Assoluzione") && statuses.some(status => status.startsWith("Condanna") && status !== "Condanna annullata")) return "Esiti diversi per capo d’accusa";
  return statuses[0] ?? "";
}

function enrichArticle(article, link, names) {
  const evidence = article.snippet + " " + new URL(link).pathname.replaceAll("-", " ");
  return { ...article, link, date: dateFromPath(link) || article.date, status: reportedStatus(article.title, evidence, names) };
}

async function resolveArticle(article, names) {
  let link = article.link;
  if (/^\/go\/v1\/[a-zA-Z0-9_-]{20,1500}$/.test(link)) {
    const page = await readUrl(BRAVE + link, null, 120_000);
    link = unescapeHtml(page.match(DESTINATION)?.[1] ?? "");
  }
  link = safeLink(link);
  if (!link || publisher(new URL(link).hostname)?.domain !== article.domain) return null;
  return enrichArticle(article, link, names);
}

function linkKey(value) {
  const { hostname, pathname } = new URL(value);
  return hostname.replace(/^www\./, "") + pathname.replace(/\/$/, "");
}

function byDate(a, b) {
  return b.date.localeCompare(a.date) || Number(Boolean(b.status)) - Number(Boolean(a.status));
}

export async function findReports(name, personId) {
  const people = await findPeople(name);
  const person = people.find(item => item.id === personId);
  if (!person) throw new SourceUnavailable("L’identità del personaggio non è più verificabile. Avvia una nuova ricerca.");
  const ambiguous = people.length > 1;
  const names = [...new Set([person.name, name])];
  const directProfile = new URL(person.wiki).pathname.endsWith("/" + encodeURIComponent(person.name.replaceAll(" ", "_")));
  const casesPromise = directProfile ? lookupCasePages(person).catch(() => []) : Promise.resolve([]);
  const jobs = MARKETS.map(async market => {
    const [country, lang, locale, terms] = market;
    const primary = await braveResults(person.name, market).catch(() => null);
    if (primary?.length) return primary;
    const alternatives = await Promise.allSettled([
      bingResults(person.name, locale, lang, terms),
      ...(["us", "it"].includes(country) ? [duckResults(person.name, market)] : [])
    ]);
    const results = alternatives.filter(result => result.status === "fulfilled").flatMap(result => result.value);
    if (primary || alternatives.some(result => result.status === "fulfilled")) return results;
    throw new SourceUnavailable("Ricerche online temporaneamente indisponibili.");
  });
  const responses = (await Promise.allSettled(jobs)).filter(result => result.status === "fulfilled");
  const clues = [...person.context, ...person.occupation.split(", ")].filter(clue => words(clue).length >= 4);
  const candidates = new Map();
  for (const { value } of responses) {
    for (const article of value) {
      const title = article.title.split(/\s+\|\s+|\s+[–-]\s+(?:AP News|BBC News|Reuters|CNN|NPR|NBC News|CBS News|The New York Times)\s*$/)[0].trim();
      if (!names.some(alias => hasName(title, alias)) || !isLegal(title)) continue;
      if (ambiguous && !clues.some(clue => hasName(title + " " + article.snippet, clue))) continue;
      const key = article.domain + " " + words(title);
      if (!candidates.has(key)) candidates.set(key, { ...article, title, status: reportedStatus(title, article.snippet, names) });
    }
  }
  const ordered = [...candidates.values()].sort((a, b) =>
    Number(Boolean(b.status)) - Number(Boolean(a.status)) || b.date.localeCompare(a.date)).slice(0, 24);
  const resolved = await Promise.allSettled(ordered.map(article => resolveArticle(article, names)));
  const articles = new Map();
  for (const result of resolved) {
    if (result.status === "fulfilled" && result.value) articles.set(linkKey(result.value.link), result.value);
  }
  const cases = groupCaseArticles(await casesPromise, articles, names);
  if (articles.size + cases.length < 5) {
    addSupplementalArticles(articles, cases, await supplementalReferences(person, ambiguous).catch(() => []), names);
  }
  if (!responses.length && !cases.length && !articles.size) {
    throw new SourceUnavailable("Le ricerche online non rispondono in questo momento. Riprova tra poco.");
  }
  return { person, cases, reports: [...articles.values()].sort(byDate).slice(0, 30), coverage: responses.length, expected: jobs.length,
    ambiguous, checked: new Date().toISOString() };
}


function groupCaseArticles(pages, articles, names) {
  const cases = [];
  for (const page of pages) {
    const timeline = new Map();
    for (const reference of page.references) {
      const key = linkKey(reference.link);
      if (timeline.has(key)) continue;
      timeline.set(key, articles.get(key) || enrichArticle(reference, reference.link, names));
      articles.delete(key);
    }
    if (timeline.size) cases.push({ title: page.title, articles: [...timeline.values()].sort(byDate).slice(0, 18) });
  }
  return cases;
}

function addSupplementalArticles(articles, cases, supplemental, names) {
  const caseLinks = new Set(cases.flatMap(item => item.articles.map(article => linkKey(article.link))));
  for (const article of supplemental) {
    const key = linkKey(article.link);
    if (!caseLinks.has(key) && !articles.has(key)) articles.set(key, enrichArticle(article, article.link, names));
  }
}

export async function findPublicReports(name, personId) {
  const people = await findPeople(name);
  const person = people.find(item => item.id === personId);
  if (!person) throw new SourceUnavailable("L’identità del personaggio non è più verificabile. Avvia una nuova ricerca.");
  const ambiguous = people.length > 1;
  const names = [...new Set([person.name, name])];
  const directProfile = new URL(person.wiki).pathname.endsWith("/" + encodeURIComponent(person.name.replaceAll(" ", "_")));
  const [pages, supplemental] = await Promise.all([
    directProfile ? lookupCasePages(person).catch(() => []) : [],
    supplementalReferences(person, ambiguous)
  ]);
  const articles = new Map();
  const cases = groupCaseArticles(pages, articles, names);
  addSupplementalArticles(articles, cases, supplemental, names);
  return { person, cases, reports: [...articles.values()].sort(byDate).slice(0, 30),
    ambiguous, checked: new Date().toISOString(), mode: "pages" };
}
