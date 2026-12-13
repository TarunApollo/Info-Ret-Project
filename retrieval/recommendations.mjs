import { recordFields, seriesIdPattern, solrRequest } from "./solr.mjs";

const resultLimit = 3;
// Each retrieval path asks Solr for at most this many candidates to rerank.
const poolSize = 40;
// MoreLikeThis settings for short publisher blurbs. One occurrence in the seed is enough. The
// core has no stop-word list, so terms in more than 5% of descriptions are ignored instead: that
// band is mostly function words and publisher boilerplate such as "anime" or "available".
const mltSettings = { mintf: 1, mindf: 2, minwl: 3, maxqt: 25, boost: true };
const maxDocFrequencyShare = 0.05;
// Seven Seas ends about 40 descriptions with "Also available on digital platforms: Kindle |
// BookWalker | comiXology | NOOK | Kobo | iBooks (app) | Google Play". Being rare, the store
// names look telling to MoreLikeThis, so they are dropped before matching.
const storefrontTerms = new Set(["bookwalker", "comixology", "digital", "google", "ibooks", "kindle", "kobo", "nook", "platforms"]);
// A description match counts only when the candidate shares at least two of the seed's
// MoreLikeThis terms carrying at least a tenth of their combined weight. One shared term is
// usually a character name.
const minSharedTerms = 2;
const minDescriptionScore = 0.1;
// Hybrid score: genre Jaccard (0 to 1) plus twice the description score (rarely above 0.4).
const genreWeight = 1;
const descriptionWeight = 2;
const candidateFields = "id,title,genres,description";
const reasonItems = 3;

const listFormat = new Intl.ListFormat("en", { style: "long", type: "conjunction" });
// Approximates Solr's standard tokenizer, which keeps apostrophes and dots inside words.
const wordPattern = /[\p{L}\p{M}\p{N}]+(?:['’.][\p{L}\p{M}\p{N}]+)*/gu;

function words(text) {
  return text?.normalize("NFKC").match(wordPattern) ?? [];
}

function genreSet(doc) {
  return new Set((doc.genres ?? []).map(genre => genre.trim()).filter(Boolean));
}

function quoteTerm(value) {
  return `"${value.replace(/[\\"]/g, "\\$&")}"`;
}

function byScoreThenId(a, b) {
  return b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

async function loadSeed(seedId) {
  if (typeof seedId !== "string" || !seriesIdPattern.test(seedId)) return null;
  const { doc } = await solrRequest("get", { id: seedId, fl: `${recordFields},catalog_size:numdocs()` });
  return doc ?? null;
}

// The seed's MoreLikeThis terms with their tf-idf weights, heaviest first. Each term keeps the
// spelling it has in the seed description, lowercase unless it only appears capitalized.
async function interestingTerms(seed) {
  const maxdf = Math.max(mltSettings.mindf, Math.floor(seed.catalog_size * maxDocFrequencyShare));
  const settings = { ...mltSettings, maxdf };
  const payload = await solrRequest("select", {
    q: `{!term f=id}${seed.id}`,
    fl: "id",
    rows: 1,
    mlt: "true",
    "mlt.fl": "description",
    "mlt.count": 0,
    "mlt.interestingTerms": "details",
    ...Object.fromEntries(Object.entries(settings).map(([key, value]) => [`mlt.${key}`, value]))
  });
  const spelling = new Map();
  for (const word of words(seed.description)) {
    const term = word.toLowerCase();
    if (!spelling.has(term) || word === term) spelling.set(term, word);
  }
  return Object.entries(payload.interestingTerms?.[seed.id] ?? {})
    .map(([fieldTerm, weight]) => {
      const term = fieldTerm.replace(/^description:/, "");
      return { term, label: spelling.get(term) ?? term, weight };
    })
    .filter(({ term, weight }) => term && !storefrontTerms.has(term) && Number.isFinite(weight) && weight > 0)
    .sort((a, b) => b.weight - a.weight || (a.term < b.term ? -1 : 1));
}

// Runs the query Solr's MoreLikeThis parser would build from these terms: a raw term query per
// term (no query-time synonyms) boosted by its weight, any of them matching, the seed excluded.
// Sorting by ID after score keeps the pool boundary stable when scores tie.
async function descriptionCandidates(seed, terms) {
  const { response } = await solrRequest("select", {
    q: terms.map(({ weight }, index) => `({!term f=description v=$term${index}})^${weight}`).join(" OR "),
    ...Object.fromEntries(terms.map(({ term }, index) => [`term${index}`, term])),
    fq: `-id:${quoteTerm(seed.id)}`,
    fl: candidateFields,
    sort: "score desc,id asc",
    rows: poolSize
  });
  return response.docs;
}

// Candidates sharing the most exact genre values, each shared genre scoring 1, then by ID.
async function genreCandidates(seed, genres) {
  if (!genres.size) return [];
  const { response } = await solrRequest("select", {
    q: [...genres].map(genre => `genres:${quoteTerm(genre)}^=1`).join(" OR "),
    fq: `-id:${quoteTerm(seed.id)}`,
    fl: candidateFields,
    sort: "score desc,id asc",
    rows: poolSize
  });
  return response.docs;
}

function createScorer(seed, terms) {
  const seedGenres = genreSet(seed);
  const totalWeight = terms.reduce((sum, { weight }) => sum + weight, 0);
  return doc => {
    const genres = genreSet(doc);
    const sharedGenres = [...seedGenres].filter(genre => genres.has(genre)).sort();
    const genreUnion = seedGenres.size + genres.size - sharedGenres.length;
    const genreScore = genreUnion ? sharedGenres.length / genreUnion : 0;

    const candidateWords = new Set(words(doc.description).map(word => word.toLowerCase()));
    const sharedTerms = terms.filter(({ term }) => candidateWords.has(term));
    const coverage = totalWeight ? sharedTerms.reduce((sum, { weight }) => sum + weight, 0) / totalWeight : 0;
    const descriptionMatch = sharedTerms.length >= minSharedTerms && coverage >= minDescriptionScore;
    const descriptionScore = descriptionMatch ? coverage : 0;

    return {
      id: doc.id,
      title: doc.title,
      sharedGenres,
      sharedTerms: descriptionMatch ? sharedTerms.map(({ label }) => label) : [],
      score: genreWeight * genreScore + descriptionWeight * descriptionScore
    };
  };
}

function nameList(values, noun) {
  if (values.length <= reasonItems + 1) return listFormat.format(values);
  const extra = values.length - reasonItems;
  return listFormat.format([...values.slice(0, reasonItems), `${extra} more ${noun}s`]);
}

// Builds the explanation from the signals that ranked the candidate, and nothing else.
function explain({ sharedGenres, sharedTerms }) {
  const parts = [];
  if (sharedGenres.length) parts.push(`Shares ${nameList(sharedGenres, "genre")}`);
  if (sharedTerms.length) {
    const quoted = listFormat.format(sharedTerms.slice(0, reasonItems).map(term => `“${term}”`));
    parts.push(`${parts.length ? "both" : "Both"} descriptions mention ${quoted}`);
  }
  return `${parts.join("; ")}.`;
}

// Drops the seed, duplicates and candidates without a signal, then keeps the best three.
function best(seed, candidates) {
  const unique = new Map();
  for (const candidate of candidates) {
    if (candidate.id === seed.id || unique.has(candidate.id)) continue;
    if (candidate.sharedGenres.length || candidate.sharedTerms.length) unique.set(candidate.id, candidate);
  }
  return [...unique.values()].sort(byScoreThenId).slice(0, resultLimit);
}

function suggestions(candidates) {
  return candidates.map(candidate => ({ id: candidate.id, title: candidate.title, reason: explain(candidate) }));
}

/**
 * Suggests up to three series similar to the seed, best first.
 * Resolves to null for an unknown seed and to [] when no candidate shares a genre or a
 * description match. Rejects when Solr fails.
 */
export async function recommendSeries(seedId) {
  const seed = await loadSeed(seedId);
  if (!seed) return null;

  let terms = [];
  let docs = [];
  if (seed.description?.trim()) {
    terms = await interestingTerms(seed);
    if (terms.length) docs = await descriptionCandidates(seed, terms);
  }

  // When description matching cannot fill all three places, any place left to genres alone
  // goes to the best genre match in the catalog, not only among the MoreLikeThis pool.
  const score = createScorer(seed, terms);
  const candidates = docs.map(score);
  const top = best(seed, candidates);
  if (top.length < resultLimit || top.some(candidate => !candidate.sharedTerms.length)) {
    candidates.push(...(await genreCandidates(seed, genreSet(seed))).map(score));
  }
  return suggestions(best(seed, candidates));
}

/**
 * Genre-only baseline for evaluation: Jaccard overlap of exact genres, then stable ID.
 * Same contract as recommendSeries.
 */
export async function recommendByGenres(seedId) {
  const seed = await loadSeed(seedId);
  if (!seed) return null;
  const score = createScorer(seed, []);
  return suggestions(best(seed, (await genreCandidates(seed, genreSet(seed))).map(score)));
}
