import { renderSnippet } from "./snippets.mjs";

const columns = ["Title", "Creator", "Genres", "Publisher", "Year", "Shortlist"];
const missingValue = "—";

function displayValue(value) {
  if (Array.isArray(value)) {
    const values = value.filter(item => item !== null && item !== undefined && String(item).trim() !== "");
    return values.length ? values.join(", ") : missingValue;
  }
  if (value === null || value === undefined || String(value).trim() === "") return missingValue;
  return String(value);
}

function descriptionExcerpt(description) {
  const excerpt = document.createElement("p");
  excerpt.className = "result-snippet";
  excerpt.textContent =
    description !== null && description !== undefined && String(description).trim() !== ""
      ? String(description)
      : "No description available.";
  return excerpt;
}

function cell(text, label) {
  const td = document.createElement("td");
  td.setAttribute("role", "cell");
  td.dataset.label = label;
  td.textContent = text;
  return td;
}

export function renderResults(
  container,
  items,
  openSeries,
  { isSaved = () => false, toggleSaved = () => {} } = {}
) {
  if (!items.length) {
    container.replaceChildren();
    return;
  }

  const table = document.createElement("table");
  table.className = "results";
  table.setAttribute("role", "table");
  const caption = document.createElement("caption");
  caption.className = "sr-only";
  caption.textContent = "Manga series. Select a title to see its details and sources.";
  table.append(caption);

  const headRow = document.createElement("tr");
  headRow.setAttribute("role", "row");
  for (const name of columns) {
    const th = document.createElement("th");
    th.scope = "col";
    th.setAttribute("role", "columnheader");
    th.textContent = name;
    headRow.append(th);
  }
  const head = table.createTHead();
  head.setAttribute("role", "rowgroup");
  head.append(headRow);

  const body = table.createTBody();
  body.setAttribute("role", "rowgroup");
  for (const item of items) {
    const row = body.insertRow();
    row.setAttribute("role", "row");
    const title = displayValue(item.title);
    const titleCell = document.createElement("th");
    titleCell.scope = "row";
    titleCell.setAttribute("role", "rowheader");

    const titleButton = document.createElement("button");
    titleButton.type = "button";
    titleButton.className = "result-title";
    titleButton.dataset.seriesId = String(item.id);
    titleButton.textContent = title;
    titleButton.setAttribute("aria-label", `Open ${title} details`);
    titleButton.addEventListener("click", () => openSeries(item.id));
    titleCell.append(titleButton);

    const snippet = renderSnippet(item.snippet ?? []);
    titleCell.append(snippet || descriptionExcerpt(item.description));

    const saved = Boolean(isSaved(item.id));
    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.className = "save-button";
    saveButton.dataset.saveId = String(item.id);
    saveButton.textContent = `${saved ? "Remove" : "Save"} ${title}`;
    saveButton.setAttribute("aria-label", `${saved ? "Remove" : "Save"} ${title}`);
    saveButton.setAttribute("aria-pressed", String(saved));
    saveButton.addEventListener("click", () => toggleSaved(item));

    const shortlistCell = document.createElement("td");
    shortlistCell.setAttribute("role", "cell");
    shortlistCell.dataset.label = "Shortlist";
    shortlistCell.append(saveButton);
    row.append(
      titleCell,
      cell(displayValue(item.creator), "Creator"),
      cell(displayValue(item.genres), "Genres"),
      cell(displayValue(item.publisher), "Publisher"),
      cell(item.debut_year > 0 ? String(item.debut_year) : missingValue, "Year"),
      shortlistCell
    );
  }

  const scroller = document.createElement("div");
  scroller.className = "results-scroll";
  scroller.setAttribute("role", "region");
  scroller.tabIndex = 0;
  scroller.setAttribute("aria-label", "Search results. Scroll horizontally to see all columns.");
  scroller.append(table);
  container.replaceChildren(scroller);
}
