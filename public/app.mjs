import { renderResults } from "./results.mjs";
import { mountFilters, updateFilters } from "./filters.mjs";
import { createSavedStore } from "./saved.mjs";

const byId = id => document.getElementById(id);
const searchInput = byId("search-input");
const heading = byId("catalog-title");
const filterForm = byId("catalog-filters");
const status = byId("catalog-status");
const results = byId("results");
const pagination = byId("pagination");
const detail = byId("series-detail");
const saved = createSavedStore();
const similarPanel = document.createElement("section");
const similarHeading = document.createElement("h3");
const similarStatus = document.createElement("p");
const similarList = document.createElement("ul");
similarPanel.hidden = true;
similarPanel.className = "search-similar";
similarPanel.setAttribute("aria-labelledby", "search-similar-title");
similarHeading.id = "search-similar-title";
similarHeading.tabIndex = -1;
similarStatus.setAttribute("role", "status");
similarPanel.append(similarHeading, similarStatus, similarList);
results.before(similarPanel);
let searchSimilarRequest;

let listRequest;
let detailRequest;
let recommendationRequest;
let currentItems = [];
let detailItem;
let detailOrigin;
let detailScroll = 0;
let undoItem;

mountFilters(filterForm, new URL(location.href).searchParams);
history.scrollRestoration = "manual";

function isSavedView() {
  return new URL(location.href).searchParams.get("view") === "saved";
}

function pageNumber(params) {
  const page = Number(params.get("page") ?? 1);
  return Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1;
}

function storageMessage(message) {
  byId("storage-status").textContent = message;
  byId("storage-status").hidden = !message;
}

function syncSavedControls() {
  byId("saved-count").textContent = saved.items().length;
  for (const button of results.querySelectorAll("[data-save-id]")) {
    const active = saved.has(button.dataset.saveId);
    button.textContent = active ? "Remove" : "Save for later";
    button.setAttribute("aria-pressed", String(active));
    const item = currentItems.find(item => item.id === button.dataset.saveId);
    button.setAttribute("aria-label", `${active ? "Remove" : "Save"} ${item?.title ?? "series"}${active ? " from saved" : " for later"}`);
  }
  byId("detail-save").disabled = !detailItem;
  const active = detailItem ? saved.has(detailItem.id) : false;
  byId("detail-save").textContent = active ? "Remove from saved" : "Save for later";
  byId("detail-save").setAttribute("aria-pressed", String(active));
}

function renderCurrentItems(findSimilar) {
  renderResults(results, currentItems, showSeries, {
    isSaved: id => saved.has(id),
    toggleSaved,
    findSimilar
  });
  syncSavedControls();
}

function renderSavedItems() {
  currentItems = saved.items();
  renderCurrentItems();
  status.textContent = currentItems.length
    ? `${currentItems.length} saved series`
    : "Nothing saved yet. Browse All manga and choose Save for later to keep a shortlist.";
}

function announceSaved(message) {
  byId("saved-notice").hidden = false;
  byId("saved-message").textContent = message;
  byId("undo-save").hidden = !undoItem;
}

function toggleSaved(item) {
  try {
    const change = saved.toggle(item);
    storageMessage("");
    undoItem = change.saved ? null : change.item;
    const focusedId = document.activeElement?.dataset.saveId;
    if (isSavedView()) {
      renderSavedItems();
      if (focusedId && !detail.open) heading.focus({ preventScroll: true });
    } else syncSavedControls();
    announceSaved(change.saved ? `Saved ${item.title} on this device.` : `Removed ${item.title} from saved.`);
  } catch (error) {
    storageMessage(error.message);
  }
}

byId("undo-save").addEventListener("click", () => {
  if (!undoItem) return;
  try {
    const item = saved.restore(undoItem);
    undoItem = null;
    storageMessage("");
    if (isSavedView()) renderSavedItems();
    else syncSavedControls();
    announceSaved(`Restored ${item.title} to saved.`);
    // The Undo control is now hidden, so move focus to a meaningful destination.
    if (detail.open) byId("detail-save").focus({ preventScroll: true });
    else heading.focus({ preventScroll: true });
  } catch (error) {
    storageMessage(error.message);
  }
});

async function fetchSeries(params, signal) {
  const response = await fetch(`/api/series?${new URLSearchParams(params)}`, { signal });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error ?? "Request failed.");
  return payload;
}

function restoreControls(params) {
  searchInput.value = (params.get("q") ?? "").slice(0, 120);
  for (const control of filterForm.elements) {
    if (!control.name) continue;
    if (control.type === "checkbox" || control.type === "radio") {
      control.checked = params.getAll(control.name).includes(control.value);
    } else if (control.multiple) {
      for (const option of control.options) option.selected = params.getAll(control.name).includes(option.value);
    } else control.value = params.get(control.name) ?? "";
  }
  filterForm.hidden = isSavedView() || filterForm.elements.length === 0;
}

function rememberPosition() {
  if (detail.open) return;
  const active = document.activeElement;
  history.replaceState({
    ...history.state,
    scrollY: window.scrollY,
    seriesId: active?.dataset.seriesId ?? null,
    saveId: active?.dataset.saveId ?? null
  }, "");
}

function normalizedTitle(text) {
  return text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}

async function showSearchSimilar(seed, focus = false) {
  searchSimilarRequest?.abort();
  searchSimilarRequest = new AbortController();
  const { signal } = searchSimilarRequest;
  similarHeading.textContent = `Similar to ${seed.title}`;
  similarList.replaceChildren();
  similarPanel.hidden = false;
  similarStatus.textContent = "Finding similar titles…";
  if (focus) similarHeading.focus();
  try {
    const response = await fetch(`/api/recommendations?${new URLSearchParams({ seed_id: seed.id })}`, { signal });
    if (!response.ok) throw new Error("Recommendations unavailable");
    const { items } = await response.json();
    if (signal.aborted) return;
    for (const item of items) {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "result-title";
      button.textContent = item.title;
      button.addEventListener("click", () => showSeries(item.id));
      const reason = document.createElement("p");
      reason.className = "catalog-note";
      reason.textContent = item.reason;
      row.append(button, reason);
      similarList.append(row);
    }
    similarStatus.textContent = items.length ? "" : "No similar titles found.";
  } catch {
    if (!signal.aborted) similarStatus.textContent = "Similar titles are unavailable.";
  }
}

async function loadResults({ focus = false, restore = null } = {}) {
  searchSimilarRequest?.abort();
  similarPanel.hidden = true;
  listRequest?.abort();
  listRequest = new AbortController();
  const { signal } = listRequest;
  const params = new URL(location.href).searchParams;
  const savedView = isSavedView();
  restoreControls(params);
  byId("all-series").setAttribute("aria-pressed", String(!savedView));
  byId("saved-series").setAttribute("aria-pressed", String(savedView));
  byId("saved-note").hidden = !savedView;
  const query = searchInput.value;
  heading.textContent = savedView ? "Your shortlist" : query ? `Results for “${query}”` : "Browse the catalog";
  if (focus) heading.focus({ preventScroll: true });
  pagination.hidden = true;
  currentItems = [];
  results.replaceChildren();
  if (savedView) renderSavedItems();
  else {
    status.textContent = "Loading manga…";
    const apiParams = new URLSearchParams(params);
    apiParams.delete("view");
    apiParams.set("q", query);
    apiParams.set("page", pageNumber(params));
    try {
      const { items, total, page_size, facets } = await fetchSeries(apiParams, signal);
      if (signal.aborted) return;
      currentItems = items;
      const normalizedQuery = normalizedTitle(query);
      const recommend = normalizedQuery && pageNumber(params) === 1;
      const exact = recommend ? items.filter(item => normalizedTitle(item.title) === normalizedQuery) : [];
      renderCurrentItems(recommend && exact.length !== 1 ? item => showSearchSimilar(item, true) : undefined);
      if (exact.length === 1) showSearchSimilar(exact[0]);
      updateFilters(filterForm, facets, params);
      const filtered = [...filterForm.elements].some(control => control.name && control.value);
      status.textContent = total
        ? `${total} series`
        : `No series found. Try a different title, creator, or description${filtered ? ", or clear the filters" : ""}.`;
      if (!items.length && total) status.textContent = "There are no series on this page. Try Previous.";
      const page = pageNumber(params);
      byId("previous-page").disabled = page <= 1;
      byId("next-page").disabled = page * page_size >= total || page >= 1000;
      pagination.hidden = total <= page_size && page === 1;
    } catch (error) {
      if (signal.aborted) return;
      status.textContent = error.message || "The catalog is unavailable.";
    }
  }
  if (signal.aborted) return;
  if (restore) {
    requestAnimationFrame(() => {
      if (signal.aborted) return;
      const button = [...byId("catalog").querySelectorAll("[data-series-id], [data-save-id]")].find(button =>
        (restore.seriesId && button.dataset.seriesId === restore.seriesId) ||
        (restore.saveId && button.dataset.saveId === restore.saveId));
      button?.focus({ preventScroll: true });
      window.scrollTo(0, restore.scrollY ?? 0);
    });
  }
}

function navigate(url) {
  rememberPosition();
  if (url.href !== location.href) history.pushState({ scrollY: window.scrollY }, "", url);
  loadResults({ focus: true });
}

async function showSeries(id) {
  if (!detail.open) {
    detailOrigin = document.activeElement;
    detailScroll = window.scrollY;
  }
  recommendationRequest?.abort();
  recommendationRequest = null;
  byId("recommendations-list").replaceChildren();
  byId("recommendations-status").textContent = "";
  detailRequest?.abort();
  detailRequest = new AbortController();
  const { signal } = detailRequest;
  detailItem = null;
  const title = byId("detail-title");
  const description = byId("detail-description");
  const sources = byId("detail-sources");
  title.textContent = "Series details";
  byId("detail-creator").textContent = "";
  byId("detail-aliases").hidden = true;
  byId("detail-genres").hidden = true;
  byId("detail-recommendations").hidden = isSavedView();
  description.textContent = "Loading series…";
  sources.replaceChildren();
  detail.insertBefore(byId("storage-status"), description);
  detail.insertBefore(byId("saved-notice"), description);
  syncSavedControls();
  if (!detail.open) detail.showModal();
  detail.scrollTop = 0;
  title.focus();
  try {
    // Saved details use the stored snapshot; similar series opened from them come from the catalog.
    const item = (isSavedView() && currentItems.find(item => item.id === id)) || (await fetchSeries({ id }, signal)).item;
    if (signal.aborted) return;
    detailItem = item;
    title.textContent = item.title;
    byId("detail-creator").textContent = [item.creator, item.publisher].filter(value => value != null && value !== "").join(" · ");
    byId("detail-aliases").textContent = `Also known as: ${(item.aliases ?? []).join(" · ")}`;
    byId("detail-aliases").hidden = !item.aliases?.length;
    byId("detail-genres").textContent = `Genres: ${(item.genres ?? []).join(", ")}`;
    byId("detail-genres").hidden = !item.genres?.length;
    description.textContent = item.description || "No description available.";
    for (const source of item.source_urls ?? []) {
      const url = URL.parse(source);
      if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password) continue;
      const link = document.createElement("a");
      link.href = url.href;
      link.textContent = `View on ${url.hostname.replace(/^www\./, "")}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const row = document.createElement("li");
      row.append(link);
      sources.append(row);
    }
    if (!sources.children.length) sources.textContent = "No source links available.";
    syncSavedControls();
    if (!isSavedView()) loadRecommendations(item);
  } catch (error) {
    if (!signal.aborted) description.textContent = error.message || "Series details are unavailable.";
  }
}

async function loadRecommendations(seed) {
  const controller = new AbortController();
  recommendationRequest = controller;
  const { signal } = controller;
  const message = byId("recommendations-status");
  message.textContent = "Finding similar titles…";
  try {
    const response = await fetch(`/api/recommendations?seed_id=${encodeURIComponent(seed.id)}`, { signal });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error ?? "Recommendations are unavailable.");
    if (signal.aborted || detailItem?.id !== seed.id) return;
    const list = byId("recommendations-list");
    list.replaceChildren();
    for (const item of payload.items.slice(0, 3)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "recommendation-title";
      button.textContent = item.title;
      button.addEventListener("click", () => showSeries(item.id));
      const reason = document.createElement("p");
      reason.className = "recommendation-reason";
      reason.textContent = item.reason;
      const row = document.createElement("li");
      row.append(button, reason);
      list.append(row);
    }
    message.textContent = payload.items.length ? "" : "No similar titles found.";
  } catch (error) {
    if (!signal.aborted && detailItem?.id === seed.id) {
      message.textContent = error.message || "Similar titles are unavailable.";
    }
  }
}

byId("detail-save").addEventListener("click", () => {
  if (detailItem) toggleSaved(detailItem);
});
byId("search-form").addEventListener("submit", event => {
  event.preventDefault();
  const url = new URL(location.href);
  const query = searchInput.value.trim();
  if (query) url.searchParams.set("q", query);
  else url.searchParams.delete("q");
  url.searchParams.delete("page");
  url.searchParams.delete("view");
  navigate(url);
});
function applyFilters(event) {
  event.preventDefault();
  const url = new URL(location.href);
  for (const control of filterForm.elements) {
    if (control.name) url.searchParams.delete(control.name);
  }
  for (const [name, value] of new FormData(filterForm)) {
    if (value !== "") url.searchParams.append(name, value);
  }
  url.searchParams.delete("page");
  url.searchParams.delete("view");
  navigate(url);
}
filterForm.addEventListener("change", applyFilters);
filterForm.addEventListener("submit", applyFilters);
for (const [id, offset] of [["previous-page", -1], ["next-page", 1]]) {
  byId(id).addEventListener("click", () => {
    const url = new URL(location.href);
    url.searchParams.set("page", pageNumber(url.searchParams) + offset);
    navigate(url);
  });
}
for (const [id, view] of [["all-series", null], ["saved-series", "saved"]]) {
  byId(id).addEventListener("click", () => {
    const url = new URL(location.href);
    if (view) url.searchParams.set("view", view);
    else url.searchParams.delete("view");
    navigate(url);
  });
}
detail.addEventListener("close", () => {
  detailRequest?.abort();
  recommendationRequest?.abort();
  recommendationRequest = null;
  detailItem = null;
  byId("catalog").insertBefore(byId("storage-status"), results);
  byId("catalog").insertBefore(byId("saved-notice"), results);
  const origin = detailOrigin?.isConnected ? detailOrigin : heading;
  origin.focus({ preventScroll: true });
  window.scrollTo(0, detailScroll);
});
window.addEventListener("popstate", event => {
  const restore = event.state ?? { scrollY: 0 };
  if (detail.open) detail.close();
  loadResults({ restore, focus: true });
});
window.addEventListener("scroll", rememberPosition, { passive: true });
storageMessage(saved.warning ?? "");
syncSavedControls();
loadResults({ restore: history.state });
