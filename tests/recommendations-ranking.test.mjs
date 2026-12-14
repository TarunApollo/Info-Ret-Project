import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { describe, test } from "node:test";
import { promisify } from "node:util";
import { recommendByGenres, recommendSeries } from "../retrieval/recommendations.mjs";
import { recordFields, solrBase, solrRequest } from "../retrieval/solr.mjs";

// These tests query the Solr core at SOLR_URL, which must hold the committed catalog
// (collection/data/catalog.json). They skip when Solr is unreachable.
const catalogSize = await solrRequest("select", { q: "*:*", rows: 0 }).then(
  ({ response }) => response.numFound,
  () => 0
);
const skip = catalogSize ? false : `Solr is not reachable at ${solrBase}; start it and import the catalog`;

const solrTest = (name, fn) => test(name, { skip }, fn);
const frieren = "frieren-beyond-journeys-end";

async function record(id) {
  const { doc } = await solrRequest("get", { id, fl: recordFields });
  assert.ok(doc, `${id} should be in the catalog`);
  return { ...doc, genres: doc.genres ?? [], description: doc.description ?? "" };
}

let genreVocabulary;
async function allGenres() {
  genreVocabulary ??= solrRequest("select", { q: "*:*", rows: 0, facet: "true", "facet.field": "genres", "facet.limit": -1, "facet.mincount": 1 })
    .then(({ facet_counts }) => facet_counts.facet_fields.genres.filter((_, index) => index % 2 === 0));
  return genreVocabulary;
}

function mentions(text, term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escaped}(?![\\p{L}\\p{M}\\p{N}])`, "iu").test(text.normalize("NFKC"));
}

// Checks every claim in a reason against the two Solr records, and returns what it claimed.
async function assertReasonIsBacked(seed, item) {
  const candidate = await record(item.id);
  assert.equal(item.title, candidate.title);
  assert.ok(item.reason.length <= 160, `reason is concise: ${item.reason}`);
  const match = item.reason.match(/^(?:Shares (?<genres>[^;]+?))?(?:(?:; b|B)oth descriptions mention (?<terms>.+?))?\.$/);
  assert.ok(match && (match.groups.genres || match.groups.terms), `reason has a known shape: ${item.reason}`);

  const shared = seed.genres.filter(genre => candidate.genres.includes(genre));
  const claimedGenres = [];
  if (match.groups.genres) {
    for (const genre of await allGenres()) {
      const escaped = genre.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`(?:^|, |and )${escaped}(?=$|,| and )`).test(match.groups.genres)) claimedGenres.push(genre);
    }
    assert.ok(claimedGenres.length, `names at least one genre: ${item.reason}`);
    for (const genre of claimedGenres) assert.ok(shared.includes(genre), `${seed.id} and ${item.id} share ${genre}`);
    const more = Number(match.groups.genres.match(/(\d+) more genres$/)?.[1] ?? 0);
    assert.equal(claimedGenres.length + more, shared.length, `counts every shared genre: ${item.reason}`);
  } else {
    assert.deepEqual(shared, [], `mentions shared genres when there are any: ${item.id}`);
  }

  const claimedTerms = [...(match.groups.terms ?? "").matchAll(/“([^”]+)”/g)].map(([, term]) => term);
  if (match.groups.terms) assert.ok(claimedTerms.length >= 2, `cites at least two terms: ${item.reason}`);
  for (const term of claimedTerms) {
    assert.ok(mentions(seed.description, term), `${seed.id} description mentions ${term}`);
    assert.ok(mentions(candidate.description, term), `${item.id} description mentions ${term}`);
  }
  return { claimedGenres, claimedTerms };
}

async function assertValidSuggestions(seedId, items) {
  assert.ok(Array.isArray(items), `${seedId} returns an array`);
  assert.ok(items.length <= 3);
  for (const item of items) assert.deepEqual(Object.keys(item).sort(), ["id", "reason", "title"]);
  const ids = items.map(item => item.id);
  assert.ok(!ids.includes(seedId), `${seedId} is not recommended to itself`);
  assert.equal(new Set(ids).size, ids.length, `${seedId} has no duplicate suggestions`);
  const seed = await record(seedId);
  return Promise.all(items.map(item => assertReasonIsBacked(seed, item)));
}

describe("recommendSeries against Solr", () => {
  solrTest("suggests three fantasy adventures for Frieren, explained by shared genres and description terms", async () => {
    const items = await recommendSeries(frieren);
    assert.equal(items.length, 3);
    const claims = await assertValidSuggestions(frieren, items);
    for (const { claimedGenres } of claims) assert.ok(claimedGenres.includes("Fantasy"), "every suggestion shares Fantasy");
    assert.ok(claims.every(({ claimedTerms }) => claimedTerms.length), "every suggestion also has a description match");
    assert.ok(claims.some(({ claimedTerms }) => claimedTerms.some(term => /^(mage|elf)$/i.test(term))), "a match cites mage or elf");
  });

  solrTest("takes description matches from Solr MoreLikeThis on the description field", async () => {
    // The ranker's MoreLikeThis settings: one occurrence suffices, terms in over 5% of descriptions are skipped.
    const settings = { mintf: 1, mindf: 2, minwl: 3, maxqt: 25, boost: "true", maxdf: Math.floor(catalogSize * 0.05) };
    for (const seedId of [frieren, "spy-x-family", "lagoon-engine", "delicious-in-dungeon"]) {
      const localParams = Object.entries(settings).map(([key, value]) => `${key}=${value}`).join(" ");
      const { response } = await solrRequest("select", { q: `{!mlt qf=description ${localParams}}${seedId}`, fl: "id", sort: "score desc,id asc", rows: 40 });
      const pool = response.docs.map(doc => doc.id);
      const { interestingTerms } = await solrRequest("select", {
        q: `{!term f=id}${seedId}`, fl: "id", rows: 1, mlt: "true", "mlt.fl": "description", "mlt.count": 0, "mlt.interestingTerms": "details",
        ...Object.fromEntries(Object.entries(settings).map(([key, value]) => [`mlt.${key}`, value]))
      });
      const terms = Object.keys(interestingTerms[seedId]).map(term => term.replace(/^description:/, ""));

      const items = await recommendSeries(seedId);
      const claims = await assertValidSuggestions(seedId, items);
      items.forEach((item, index) => {
        assert.ok(claims[index].claimedTerms.length, `${seedId} → ${item.id} has a description match`);
        assert.ok(pool.includes(item.id), `${item.id} is among MoreLikeThis's 40 best for ${seedId}`);
        for (const term of claims[index].claimedTerms) assert.ok(terms.includes(term.toLowerCase()), `${term} is a MoreLikeThis term for ${seedId}`);
      });
    }
  });

  solrTest("never explains a match with the storefront list some descriptions end with", async () => {
    const { response } = await solrRequest("select", { q: 'description:"available on digital platforms"', fl: "id", sort: "id asc", rows: 100 });
    assert.ok(response.docs.length >= 10, "precondition: several descriptions carry the storefront list");
    for (const { id } of response.docs) {
      for (const item of await recommendSeries(id)) {
        assert.doesNotMatch(item.reason, /“(Kindle|BookWalker|comiXology|NOOK|Kobo|iBooks|Google|digital|platforms)”/i, `${id} → ${item.id}`);
      }
    }
  });

  solrTest("returns null for an unknown or malformed seed", async () => {
    assert.equal(await recommendSeries("not-in-the-catalog"), null);
    for (const seedId of [undefined, "", "Frieren", "-frieren", "frieren beyond", "{!mlt qf=description}frieren", "a".repeat(129)]) {
      assert.equal(await recommendSeries(seedId), null, String(seedId));
    }
  });

  solrTest("falls back to exact shared genres when the seed has no description", async () => {
    const seedId = "the-devil-is-a-part-timer";
    const seed = await record(seedId);
    assert.equal(seed.description, "", "precondition: the catalog has no description for this seed");
    const items = await recommendSeries(seedId);
    assert.equal(items.length, 3);
    for (const { claimedGenres, claimedTerms } of await assertValidSuggestions(seedId, items)) {
      assert.ok(claimedGenres.length);
      assert.deepEqual(claimedTerms, []);
    }
    assert.deepEqual(items, await recommendByGenres(seedId), "without a description the hybrid is the genre ranking");
  });

  solrTest("returns an empty list when Solr finds only unrelated titles", async () => {
    for (const seedId of ["star-wars-visions-tsukumo", "invisible"]) {
      const seed = await record(seedId);
      assert.deepEqual(seed.genres, [], `precondition: ${seedId} has no genres`);
      const { response } = await solrRequest("select", { q: `{!mlt qf=description mintf=1 mindf=2}${seedId}`, rows: 0 });
      assert.ok(response.numFound > 0, `precondition: MoreLikeThis still finds candidates for ${seedId}`);
      assert.deepEqual(await recommendSeries(seedId), [], seedId);
    }
  });

  solrTest("returns fewer than three rather than filling with unrelated titles", async () => {
    const items = await recommendSeries("rizelmine");
    assert.equal(items.length, 1);
    await assertValidSuggestions("rizelmine", items);
  });

  solrTest("orders suggestions deterministically, with stable ID as the final tie-breaker", async () => {
    const seeds = [frieren, "one-piece", "lagoon-engine", "the-devil-is-a-part-timer", "beast-master"];
    const first = await Promise.all(seeds.map(seedId => recommendSeries(seedId)));
    const again = await Promise.all(seeds.map(seedId => recommendSeries(seedId)));
    const sequential = [];
    for (const seedId of seeds) sequential.push(await recommendSeries(seedId));
    assert.deepEqual(again, first);
    assert.deepEqual(sequential, first);

    // Every candidate for this seed that shares all its genres and nothing else ties on score.
    const seedId = "the-devil-is-a-part-timer";
    const seed = await record(seedId);
    const items = await recommendSeries(seedId);
    const candidates = await Promise.all(items.map(item => record(item.id)));
    for (const candidate of candidates) assert.deepEqual([...candidate.genres].sort(), [...seed.genres].sort());
    assert.deepEqual(items.map(item => item.id), items.map(item => item.id).sort());
  });

  solrTest("keeps every suggestion for a sample of the catalog valid and explained", async () => {
    const { response } = await solrRequest("select", { q: "*:*", fl: "id", sort: "id asc", rows: catalogSize });
    const sample = response.docs.filter((_, index) => index % 97 === 0).map(doc => doc.id);
    for (const seedId of sample) await assertValidSuggestions(seedId, await recommendSeries(seedId));
  });

  solrTest("genre-only baseline ranks by genre overlap alone", async () => {
    const items = await recommendByGenres(frieren);
    assert.equal(items.length, 3);
    for (const { claimedTerms } of await assertValidSuggestions(frieren, items)) assert.deepEqual(claimedTerms, []);
    assert.notDeepEqual(items, await recommendSeries(frieren), "the hybrid changes Frieren's suggestions");
    assert.equal(await recommendByGenres("not-in-the-catalog"), null);
  });
});

test("rejects when Solr cannot answer", async () => {
  const script = `import(${JSON.stringify(new URL("../retrieval/recommendations.mjs", import.meta.url).href)})
    .then(({ recommendSeries }) => recommendSeries(${JSON.stringify(frieren)}))
    .then(() => console.log("resolved"), error => console.log("rejected:", error.message));`;
  // An unreachable server, and a missing core when a Solr server is running.
  const solrUrls = ["http://127.0.0.1:9/solr/panel"];
  if (catalogSize) solrUrls.push(`${new URL(solrBase).origin}/solr/no-such-core`);
  for (const solrUrl of solrUrls) {
    const { stdout } = await promisify(execFile)(process.execPath, ["--input-type=module", "--eval", script], {
      env: { ...process.env, SOLR_URL: solrUrl }
    });
    assert.match(stdout, /^rejected:/, solrUrl);
  }
});
