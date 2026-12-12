// Each filter maps a URL parameter to one Solr field. Exact-value filters are tagged so the
// facet counts for that field ignore its own selection and keep the other options visible.
const exactFilters = [
  { name: "genre", field: "genres" },
  { name: "publisher", field: "publisher" },
];
const maxValueLength = 120;

function singleValue(params, name) {
  const value = (params.get(name) ?? "").trim();
  if (value.length > maxValueLength) throw new RangeError(`The ${name} filter can have up to ${maxValueLength} characters.`);
  return value;
}

export function creatorWords(value) {
  return value.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)?.join(" ") ?? "";
}

export function buildFilterQueries(params) {
  const queries = [];
  for (const { name, field } of exactFilters) {
    const value = singleValue(params, name);
    // Local parameters end at the first "}", so the value after it is matched literally.
    if (value) queries.push(`{!term tag=${name} f=${field}}${value}`);
  }
  const creator = creatorWords(singleValue(params, "creator"));
  // Match the creator words as a phrase, so "abe" does not match every name containing it.
  if (creator) queries.push(`{!field f=creator}${creator}`);
  return queries;
}

export function facetParams() {
  return {
    facet: "true",
    "facet.field": exactFilters.map(({ name, field }) => `{!ex=${name} key=${name}}${field}`),
    "facet.mincount": "1",
    "facet.limit": "-1",
    "facet.sort": "index",
  };
}

export function readFacets(facetCounts) {
  const facets = {};
  for (const { name } of exactFilters) {
    const flat = facetCounts?.facet_fields?.[name] ?? [];
    facets[name] = [];
    for (let index = 0; index < flat.length; index += 2) facets[name].push({ value: flat[index], count: flat[index + 1] });
  }
  return facets;
}
