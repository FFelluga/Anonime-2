"use strict";

const form = document.querySelector("#search-form");
const input = document.querySelector("#person-name");
const results = document.querySelector("#results");
const body = document.querySelector("#results-body");
const resultsCount = document.querySelector("#results-count");
const title = document.querySelector("#results-title");
const announcement = document.querySelector("#announcement");
const reportDialog = document.querySelector("#report-dialog");
const reportForm = document.querySelector("#report-form");
const dateFormatter = new Intl.DateTimeFormat("it-IT", { dateStyle: "long", timeZone: "UTC" });
const checkedFormatter = new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short" });
let activeRequest;
let displayedData;
let reporting;
let localReports = readLocalReports();

function node(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value) element.textContent = value;
  return element;
}

function icon(name, className = "icon") {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const use = document.createElementNS(ns, "use");
  svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}

function externalLink(url, label, className) {
  const anchor = node("a", className, label + " ");
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.append(icon("diagonal"));
  return anchor;
}

function readLocalReports() {
  try {
    const stored = JSON.parse(localStorage.getItem("riscontro-segnalazioni") || "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function announce(message) {
  announcement.textContent = message;
}

function setBody(content, count = "") {
  body.replaceChildren(content);
  resultsCount.textContent = count;
}

function message(heading, description, glyph = "document", loading = false) {
  const card = node("div", "empty-card");
  const mark = node("div", "empty-icon");
  mark.append(loading ? node("span", "spinner") : icon(glyph));
  card.append(mark, node("h3", "", heading), node("p", "", description));
  return card;
}

function showLoading(heading, description) {
  results.setAttribute("aria-busy", "true");
  announce(heading);
  setBody(message(heading, description, "search", true));
}

function finish(messageText) {
  results.setAttribute("aria-busy", "false");
  announce(messageText);
}

function showError(error) {
  const detail = error instanceof TypeError ? "Controlla la connessione e riprova." : error.message;
  setBody(message("Ricerca non disponibile", detail, "info"));
  finish("Ricerca non disponibile. " + detail);
  title.focus({ preventScroll: true });
}

async function requestFromPages(path, data, signal) {
  const { findPeople, findPublicReports } = await import("../worker/sources.js");
  if (signal.aborted) throw signal.reason;
  return path === "/api/personaggi"
    ? { people: await findPeople(data.nome) }
    : findPublicReports(data.nome, data.personaggio);
}

async function request(path, data, signal) {
  if (location.hostname.endsWith(".github.io")) return requestFromPages(path, data, signal);
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    cache: "no-store",
    signal
  });
  const json = response.headers.get("content-type")?.includes("application/json");
  if (!json && (response.ok || response.status === 404 || response.status === 405)) {
    return requestFromPages(path, data, signal);
  }
  const result = json ? await response.json() : {};
  if (!response.ok) throw new Error(result.error || "Riprova tra poco.");
  return result;
}

function personCard(person, selectable = false) {
  const element = node(selectable ? "button" : "div", "person-card");
  if (selectable) element.type = "button";
  const mark = node("span", "person-image");
  mark.append(icon("person"));
  const text = node("div");
  const heading = node(selectable ? "strong" : "h3", "", person.name);
  const info = [person.occupation, person.birth ? "Anno di nascita " + person.birth : ""].filter(Boolean).join(" · ");
  text.append(heading);
  if (info) text.append(node("p", "", info));
  element.append(mark, text);
  if (selectable) element.append(icon("arrow"));
  else element.append(externalLink(person.wiki, "Profilo", "source-link"));
  return element;
}

function selectPerson(people, name, signal) {
  const card = node("div", "person-picker");
  card.append(node("p", "notice", "Sono stati trovati più profili. Scegli la persona che vuoi cercare."));
  people.forEach(person => {
    const option = personCard(person, true);
    option.addEventListener("click", () => searchReports(name, person, signal));
    card.append(option);
  });
  setBody(card);
  finish("Sono stati trovati più profili. Scegli la persona.");
  card.querySelector("button")?.focus({ preventScroll: true });
}

async function search(name) {
  activeRequest?.abort();
  activeRequest = new AbortController();
  const { signal } = activeRequest;
  displayedData = null;
  showLoading("Identificazione in corso", "Cerco il profilo pubblico associato al nome.");
  results.scrollIntoView({ block: "nearest", behavior: "instant" });
  try {
    const { people } = await request("/api/personaggi", { nome: name }, signal);
    if (signal.aborted) return;
    if (!people.length) {
      setBody(message("Personaggio non trovato", "Controlla il nome completo o prova con il nome d’arte.", "person"));
      finish("Personaggio non trovato.");
      title.focus({ preventScroll: true });
    } else if (people.length === 1) {
      await searchReports(name, people[0], signal);
    } else {
      selectPerson(people, name, signal);
    }
  } catch (error) {
    if (!signal.aborted) showError(error);
  }
}

async function searchReports(name, person, signal) {
  showLoading("Ricerca delle notizie", "Consulto le fonti pubbliche per " + person.name + ".");
  try {
    const data = await request("/api/notizie", { nome: name, personaggio: person.id }, signal);
    if (signal.aborted) return;
    displayedData = data;
    render(data);
    title.focus({ preventScroll: true });
  } catch (error) {
    if (!signal.aborted) showError(error);
  }
}

function report(article) {
  reporting = { person: displayedData.person.id, link: article.link, title: article.title };
  reportForm.reset();
  document.querySelector("#report-source").textContent = article.source + " · " + article.title;
  reportDialog.showModal();
}

function articleContent(article, showSnippet = true) {
  const detail = node("div");
  const meta = node("div", "article-line");
  if (article.status) {
    const badge = node("span", "status", article.status);
    badge.dataset.status = article.status;
    meta.append(badge);
  }
  meta.append(node("span", "", article.source));
  const formattedDate = article.date ? dateFormatter.format(new Date(article.date + "T12:00:00Z")) : "Data non disponibile";
  meta.append(node("span", "", "· " + formattedDate));
  detail.append(meta, externalLink(article.link, article.title, "article-title"));
  if (article.snippet && showSnippet) detail.append(node("p", "article-text", article.snippet));
  const tools = node("div", "article-tools");
  const flag = node("button", "text-button");
  flag.type = "button";
  flag.append(icon("flag"), document.createTextNode("Segnala"));
  flag.addEventListener("click", () => report(article));
  tools.append(flag);
  detail.append(tools);
  return detail;
}

function caseCard(item) {
  const card = node("article", "result-card case-card");
  const latest = item.articles.find(article => article.status && article.date) ?? item.articles[0];
  const content = articleContent(latest, false);
  content.className = "case-source";
  card.append(node("h3", "", item.title), content);
  if (item.articles.length > 1) {
    const timeline = node("details");
    timeline.append(node("summary", "", "Cronologia delle fonti (" + (item.articles.length - 1) + ")"));
    item.articles.filter(article => article !== latest).forEach(article => timeline.append(articleContent(article, false)));
    card.append(timeline);
  }
  return card;
}

function pagesSourceNote(name) {
  const note = node("div", "notice", "Su GitHub Pages, Riscontro cerca tra le fonti pubbliche citate da Wikipedia. Per ampliare la ricerca, apri i risultati su Google News.");
  const links = node("div", "pages-links");
  const markets = [
    ["Notizie in italiano", "it", "IT", "IT:it", "processo OR condanna OR assoluzione OR indagine"],
    ["Notizie in inglese", "en-US", "US", "US:en", "trial OR conviction OR acquittal OR investigation"]
  ];
  for (const [label, hl, gl, ceid, terms] of markets) {
    const url = new URL("https://news.google.com/search");
    url.search = new URLSearchParams({ q: `"${name}" (${terms})`, hl, gl, ceid });
    links.append(externalLink(url.href, label, "source-link"));
  }
  note.append(links);
  return note;
}

function render(data) {
  const visible = article => !localReports.some(report => report.person === data.person.id && report.link === article.link);
  const reports = data.reports.filter(visible);
  const cases = data.cases.map(item => ({ ...item, articles: item.articles.filter(visible) })).filter(item => item.articles.length);
  const count = reports.length + cases.reduce((total, item) => total + item.articles.length, 0);
  const fragment = document.createDocumentFragment();
  fragment.append(personCard(data.person));
  const checked = checkedFormatter.format(new Date(data.checked));
  fragment.append(node("p", "results-note", "Ultima ricerca " + checked));
  if (data.mode === "pages") fragment.append(pagesSourceNote(data.person.name));
  if (data.coverage < data.expected) {
    fragment.append(node("p", "notice", "Copertura parziale. Alcune ricerche online sono temporaneamente indisponibili."));
  }
  if (data.ambiguous) {
    fragment.append(node("p", "notice", "Ci sono omonimi. Le notizie mostrate contengono anche un riferimento compatibile con il profilo scelto."));
  }
  if (!count) {
    const hidden = data.cases.length || data.reports.length;
    const emptyTitle = hidden ? "Nessuna notizia visibile" : "Nessun caso trovato nelle fonti consultate";
    const detail = hidden ? "Le schede segnalate sono nascoste in questo browser." : "La copertura varia in base alle fonti, al periodo e alla lingua.";
    fragment.append(message(emptyTitle, detail));
    setBody(fragment);
    finish(emptyTitle);
    return;
  }
  if (cases.length) {
    fragment.append(node("h3", "results-subheading", "Casi identificati"));
    cases.forEach(item => fragment.append(caseCard(item)));
  }
  if (reports.length) {
    fragment.append(node("h3", "results-subheading", "Altre notizie pertinenti"));
    reports.forEach(article => {
      const card = node("article", "result-card");
      card.append(articleContent(article));
      fragment.append(card);
    });
  }
  const label = count === 1 ? "1 articolo" : count + " articoli";
  setBody(fragment, label);
  finish(label + " per " + data.person.name + ".");
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const name = input.value.trim().replace(/\s+/gu, " ");
  if (name.length < 2) {
    input.setCustomValidity("Inserisci il nome del personaggio.");
    input.reportValidity();
    return;
  }
  input.value = name;
  search(name);
});

input.addEventListener("input", () => input.setCustomValidity(""));
document.querySelectorAll(".example").forEach(button => button.addEventListener("click", () => {
  input.setCustomValidity("");
  input.value = button.textContent;
  form.requestSubmit();
}));
document.querySelectorAll(".guide-trigger").forEach(button => button.addEventListener("click", () => document.querySelector("#guide-dialog").showModal()));
reportForm.addEventListener("submit", event => {
  event.preventDefault();
  const reason = document.querySelector("#report-reason").value;
  const note = document.querySelector("#report-note").value.trim();
  const updated = [...localReports, { ...reporting, reason, note }];
  try {
    localStorage.setItem("riscontro-segnalazioni", JSON.stringify(updated));
  } catch {
    announce("La segnalazione resterà disponibile durante questa visita.");
  }
  localReports = updated;
  reportDialog.close();
  if (displayedData) render(displayedData);
  announce("Segnalazione registrata. La scheda è stata nascosta.");
  title.focus({ preventScroll: true });
});
