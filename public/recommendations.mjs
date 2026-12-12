// Renders similar series as a list. Each title opens its details; the reason says why it was chosen.
export function renderRecommendations(container, items, openSeries) {
  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "catalog-note";
    empty.textContent = "No similar series found.";
    container.replaceChildren(empty);
    return;
  }

  const list = document.createElement("ul");
  list.className = "recommendations";
  for (const item of items) {
    const title = document.createElement("button");
    title.type = "button";
    title.className = "result-title";
    title.dataset.seriesId = item.id;
    title.textContent = item.title;
    title.addEventListener("click", () => openSeries(item.id));

    const meta = document.createElement("p");
    meta.className = "recommendation-meta";
    meta.textContent = [item.creator, item.publisher].filter(Boolean).join(" · ");

    const reason = document.createElement("p");
    reason.className = "recommendation-reason";
    reason.textContent = item.reason;

    const row = document.createElement("li");
    row.append(title, meta, reason);
    list.append(row);
  }
  container.replaceChildren(list);
}
