// Prints hybrid and genre-only suggestions side by side, so ranking changes can be judged.
// Usage: node retrieval/compare-recommendations.mjs [seed-id ...]
//        node retrieval/compare-recommendations.mjs --summary
import { recommendByGenres, recommendSeries } from "./recommendations.mjs";
import { solrRequest } from "./solr.mjs";

// The seeds discussed in retrieval/recommendations-evaluation.md.
const defaultSeeds = [
  "frieren-beyond-journeys-end",
  "delicious-in-dungeon",
  "spy-x-family",
  "lagoon-engine",
  "death-note",
  "the-apothecary-diaries",
  "bloom-into-you",
  "the-kingdom-of-the-gods",
  "monster",
  "yona-of-the-dawn",
  "the-saga-of-tanya-the-evil",
  "goblin-slayer",
  "toilet-bound-hanako-kun",
  "haikyu",
  "dandadan",
  "solo-leveling",
  "dragon-goes-house-hunting",
  "the-devil-is-a-part-timer",
  "star-wars-visions-tsukumo"
];

async function compare(seedId) {
  const [hybrid, genres] = await Promise.all([recommendSeries(seedId), recommendByGenres(seedId)]);
  if (hybrid === null) return console.log(`\n${seedId}: not in the catalog`);
  const { doc } = await solrRequest("get", { id: seedId, fl: "title,genres" });
  const overlap = hybrid.filter(item => genres.some(other => other.id === item.id)).length;
  console.log(`\n${doc.title} [${(doc.genres ?? []).join(", ")}] (${overlap} of ${hybrid.length} also in genre-only)`);
  for (const [label, items] of [["hybrid", hybrid], ["genres", genres]]) {
    if (!items.length) console.log(`  ${label}  (none)`);
    items.forEach((item, index) => console.log(`  ${index ? "      " : label}  ${index + 1}. ${item.title} | ${item.reason}`));
  }
}

async function summary() {
  const { response } = await solrRequest("select", { q: "*:*", fl: "id", sort: "id asc", rows: 100000 });
  const counts = [0, 0, 0, 0];
  let identical = 0, shared = 0, suggestions = 0, described = 0;
  for (const { id } of response.docs) {
    const [hybrid, genres] = await Promise.all([recommendSeries(id), recommendByGenres(id)]);
    counts[hybrid.length]++;
    if (JSON.stringify(hybrid.map(item => item.id)) === JSON.stringify(genres.map(item => item.id))) identical++;
    shared += hybrid.filter(item => genres.some(other => other.id === item.id)).length;
    suggestions += hybrid.length;
    described += hybrid.filter(item => item.reason.includes("descriptions mention")).length;
  }
  const seeds = response.docs.length;
  console.log(`Seeds: ${seeds}`);
  console.log(`Hybrid suggestions per seed, 0 to 3: ${counts.join(", ")}`);
  console.log(`Suggestions citing description terms: ${described} of ${suggestions}`);
  console.log(`Seeds whose hybrid list equals the genre-only list: ${identical}`);
  console.log(`Hybrid suggestions also in the genre-only top three: ${shared} of ${suggestions}`);
}

try {
  const args = process.argv.slice(2);
  if (args.includes("--summary")) await summary();
  else for (const seedId of args.length ? args : defaultSeeds) await compare(seedId);
} catch (error) {
  console.error(`Comparison failed: ${error.message}`);
  process.exitCode = 1;
}
