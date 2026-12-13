import { seriesIdPattern } from "../retrieval/solr.mjs";

function reply(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

// The ranker is injected so tests can exercise the HTTP contract without Solr.
export function createRecommendationsHandler(recommendSeries) {
  return {
    async fetch(request) {
      if (request.method !== "GET") return reply({ error: "Use GET." }, 405, { Allow: "GET" });

      const seedId = new URL(request.url).searchParams.get("seed_id");
      if (seedId === null || !seriesIdPattern.test(seedId)) return reply({ error: "Invalid series ID." }, 400);

      try {
        const items = await recommendSeries(seedId);
        return items === null ? reply({ error: "Series not found." }, 404) : reply({ items });
      } catch (error) {
        console.error(`Recommendations failed: ${error.message}`);
        return reply({ error: "Recommendations are unavailable. Try again shortly." }, 503);
      }
    }
  };
}

// Imported on first request, so this module loads before the ranker exists.
export default createRecommendationsHandler(async seedId => {
  const { recommendSeries } = await import("../retrieval/recommendations.mjs");
  return recommendSeries(seedId);
});
