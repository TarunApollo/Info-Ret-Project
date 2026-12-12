import { creatorWords } from "./filters.mjs";
import { publicRecord, recordFields, solrRequest } from "./solr.mjs";

// Content-based recommendations: weigh the source description's words by TF-IDF over the
// catalog, then let Solr rank other series that share those words, genres, or a creator.
const maxCandidateTerms = 60;
const maxQueryTerms = 12;
const maxReasonTerms = 4;

const stopwords = new Set(`
a about above after again against all almost also although always am among an and another any are
around as at away back be became because become becomes been before being below between both but by
can cannot could did do does doing down during each either even ever every few for from further get
gets getting go goes going had has have having he her here hers herself him himself his how however
i if in into is it its itself just know known like made make makes many may me more most much must my
myself never new next no nor not now of off on once one only or other others our ours ourselves out
over own part same see seems she should since so some something soon still such take takes than that
the their theirs them themselves then there these they this those though through thus to too toward
under until up upon us very was way we well were what whatever when where whether which while who
whom whose why will with within without would yet you your yours yourself yourselves
also anything everything nothing someone something everyone anyone himself herself first last two three
day days time times year years life world people man men woman women girl girls boy boys find finds
found must ever begin begins began start starts started turn turns turned left right long little big
rest else lot lots kind sort thing things
manga series volume volumes vol story stories tale tales chapter chapters book books edition editions
collection collected comic comics omnibus complete original english translated read reader readers
`.split(/\s+/).filter(Boolean));

// The same word boundaries as Solr's standard tokenizer for the words we keep.
function words(text) {
  return text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu) ?? [];
}

function candidateTerms(description) {
  const counts = new Map();
  for (const word of words(description)) {
    if (word.length < 3 || /['’]/.test(word) || /^\p{N}+$/u.test(word) || stopwords.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts].slice(0, maxCandidateTerms);
}

function creatorNames(creator) {
  return [...new Set(creator.split(/,|;|&|\band\b|\//i).map(creatorWords).filter(name => name.length > 1))];
}

function quote(value) {
  return `"${value.replace(/["\\]/g, "\\$&")}"`;
}

async function weightedTerms(description) {
  const candidates = candidateTerms(description);
  if (!candidates.length) return [];
  const queries = candidates.map(([term]) => `{!field f=description}${term}`);
  const { response, facet_counts } = await solrRequest("select", {
    q: "*:*", rows: "0", facet: "true", "facet.query": queries
  });
  const total = response.numFound;
  return candidates
    .map(([term, frequency], index) => {
      const documents = facet_counts.facet_queries[queries[index]] ?? 0;
      // A word only this series uses cannot connect it to another series.
      return { term, weight: documents > 1 ? frequency * Math.log(total / documents) : 0 };
    })
    .filter(({ weight }) => weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, maxQueryTerms);
}

function explain(source, hit, terms, names) {
  const reasons = [];
  const hitCreator = ` ${creatorWords(hit.creator)} `;
  const sharedNames = names.filter(name => hitCreator.includes(` ${name} `));
  if (sharedNames.length) reasons.push("Same creator");
  const sharedGenres = hit.genres.filter(genre => source.genres.includes(genre));
  if (sharedGenres.length) reasons.push(`Shared genres: ${sharedGenres.join(", ")}`);
  const hitWords = new Set(words(hit.description));
  const sharedTerms = terms.filter(({ term }) => hitWords.has(term)).slice(0, maxReasonTerms);
  if (sharedTerms.length) reasons.push(`Both descriptions mention ${sharedTerms.map(({ term }) => term).join(", ")}`);
  return reasons.join(" · ") || "Similar description";
}

export async function recommend(source, limit = 6) {
  const terms = await weightedTerms(source.description);
  const names = creatorNames(source.creator);
  const topWeight = terms[0]?.weight ?? 1;
  const clauses = [
    ...terms.map(({ term, weight }) => `description:${term}^${(2 * weight / topWeight).toFixed(2)}`),
    ...source.genres.map(genre => `genres:${quote(genre)}^1.5`),
    ...names.map(name => `creator:${quote(name)}^3`),
  ];
  if (!clauses.length) return [];

  const { response } = await solrRequest("select", {
    q: clauses.join(" "),
    defType: "lucene",
    "q.op": "OR",
    fq: `-id:${source.id}`,
    fl: recordFields,
    rows: String(limit)
  });
  return response.docs.map(doc => {
    const hit = publicRecord(doc);
    return { ...hit, reason: explain(source, hit, terms, names) };
  });
}
