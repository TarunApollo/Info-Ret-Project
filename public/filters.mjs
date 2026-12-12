const choiceFilters = [
  { name: "genre", label: "Genre", any: "Any genre" },
  { name: "publisher", label: "Publisher", any: "Any publisher" },
];

function option(value, text) {
  const element = document.createElement("option");
  element.value = value;
  element.textContent = text;
  return element;
}

function field(labelText, control) {
  const label = document.createElement("label");
  label.className = "filter-field";
  const caption = document.createElement("span");
  caption.textContent = labelText;
  label.append(caption, control);
  return label;
}

export function mountFilters(form, params) {
  for (const { name, label, any } of choiceFilters) {
    const select = document.createElement("select");
    select.name = name;
    select.append(option("", any));
    // Options arrive with the first results; keep the URL's selection selectable until then.
    const selected = params.get(name);
    if (selected) select.append(option(selected, selected));
    form.append(field(label, select));
  }

  const creator = document.createElement("input");
  creator.type = "search";
  creator.name = "creator";
  creator.maxLength = 120;
  creator.placeholder = "Name, then Enter";
  form.append(field("Creator", creator));

  const clear = document.createElement("button");
  clear.type = "button";
  clear.textContent = "Clear filters";
  clear.addEventListener("click", () => {
    for (const control of form.elements) if (control.name) control.value = "";
    form.requestSubmit();
  });
  form.append(clear);
}

// Rebuild the choices from the result counts. A selected value stays listed even at zero.
export function updateFilters(form, facets, params) {
  for (const { name, any } of choiceFilters) {
    const select = form.elements.namedItem(name);
    const selected = params.get(name) ?? "";
    const choices = facets?.[name] ?? [];
    const options = [option("", any), ...choices.map(({ value, count }) => option(value, `${value} (${count})`))];
    if (selected && !choices.some(({ value }) => value === selected)) options.push(option(selected, `${selected} (0)`));
    select.replaceChildren(...options);
    select.value = selected;
  }
}
