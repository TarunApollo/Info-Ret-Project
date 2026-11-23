const STORAGE_KEY = "panel.saved.v1";
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,127}$/;

function clone(item) {
  return {
    id: item.id,
    title: item.title,
    aliases: [...item.aliases],
    creator: item.creator,
    description: item.description,
    genres: [...item.genres],
    publisher: item.publisher,
    debut_year: item.debut_year,
    source_urls: [...item.source_urls],
  };
}

function text(value, field, { required = false } = {}) {
  if (value == null) {
    if (!required) return "";
    throw new Error(`${field} is required.`);
  }
  if (typeof value !== "string") throw new Error(`${field} must be text.`);
  const result = value.trim();
  if (required && !result) throw new Error(`${field} is required.`);
  return result;
}

function list(value, field) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new Error(`${field} must be an array.`);
  return [...new Set(value.map(entry => {
    if (typeof entry !== "string") throw new Error(`${field} must contain text.`);
    return entry.trim();
  }).filter(Boolean))];
}

function snapshot(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new Error("Saved record must be an object.");
  }
  const id = text(record.id, "id", { required: true });
  if (!ID_PATTERN.test(id)) throw new Error("id must be a lowercase URL slug.");
  const year = record.debut_year == null ? null : record.debut_year;
  if (year !== null && (!Number.isInteger(year) || year < 1000 || year > 9999)) {
    throw new Error("debut_year must be a four-digit integer.");
  }
  const sourceUrls = list(record.source_urls, "source_urls");
  for (const source of sourceUrls) {
    let url;
    try {
      url = new URL(source);
    } catch {
      throw new Error("Sources must be HTTP(S) URLs without credentials.");
    }
    if (!(url.protocol === "http:" || url.protocol === "https:") || url.username || url.password) {
      throw new Error("Sources must be HTTP(S) URLs without credentials.");
    }
  }
  return {
    id,
    title: text(record.title, "title", { required: true }),
    aliases: list(record.aliases, "aliases"),
    creator: text(record.creator, "creator"),
    description: text(record.description, "description"),
    genres: list(record.genres, "genres"),
    publisher: text(record.publisher, "publisher"),
    debut_year: year,
    source_urls: sourceUrls,
  };
}

function readStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function load() {
  const storage = readStorage();
  if (!storage) return { storage: null, records: [], warning: "Saved shortlist storage is unavailable; catalog browsing still works." };
  let raw;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { storage, records: [], warning: "Saved shortlist could not be read; catalog browsing still works." };
  }
  if (raw == null) return { storage, records: [], warning: "" };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { storage, records: [], warning: "Saved shortlist data was corrupt and was ignored." };
  }
  if (!Array.isArray(parsed)) return { storage, records: [], warning: "Saved shortlist data was invalid and was ignored." };
  const records = [];
  const seen = new Set();
  let invalid = false;
  for (const entry of parsed) {
    try {
      const item = snapshot(entry);
      if (!seen.has(item.id)) {
        seen.add(item.id);
        records.push(item);
      }
    } catch {
      invalid = true;
    }
  }
  return {
    storage,
    records,
    warning: invalid ? "Some saved shortlist entries were invalid and were ignored." : "",
  };
}

export function createSavedStore() {
  const loaded = load();
  let records = loaded.records;
  const warning = loaded.warning;

  function persist(next) {
    const storage = readStorage() || loaded.storage;
    if (!storage) throw new Error("Saved shortlist could not be persisted: local storage is unavailable.");
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      const detail = error instanceof Error && error.message ? ` (${error.message})` : "";
      throw new Error(`Saved shortlist could not be persisted${detail}.`);
    }
    records = next;
  }

  return {
    items() {
      return records.map(clone);
    },
    has(id) {
      return typeof id === "string" && records.some(item => item.id === id);
    },
    toggle(item) {
      const candidate = snapshot(item);
      const index = records.findIndex(entry => entry.id === candidate.id);
      const saved = index < 0;
      const removed = saved ? candidate : records[index];
      const changed = saved
        ? [...records, candidate]
        : records.slice(0, index).concat(records.slice(index + 1));
      persist(changed);
      return { saved, item: clone(removed) };
    },
    restore(item) {
      const candidate = snapshot(item);
      if (records.some(entry => entry.id === candidate.id)) return clone(records.find(entry => entry.id === candidate.id));
      persist([...records, candidate]);
      return clone(candidate);
    },
    warning,
  };
}
