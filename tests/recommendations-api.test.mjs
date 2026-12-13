import assert from "node:assert/strict";
import { test } from "node:test";
import { createRecommendationsHandler } from "../api/recommendations.mjs";

const base = "http://panel.test/api/recommendations";

function handlerReturning(result) {
  const calls = [];
  const handler = createRecommendationsHandler(async seedId => {
    calls.push(seedId);
    if (result instanceof Error) throw result;
    return result;
  });
  return { calls, handler };
}

async function send(handler, query, method = "GET") {
  const response = await handler.fetch(new Request(`${base}${query}`, { method }));
  return { status: response.status, headers: response.headers, body: await response.json() };
}

test("returns the ranker's items in order for a known seed", async () => {
  const items = [
    { id: "dungeon-meshi", title: "Delicious in Dungeon", reason: "Shares Adventure and Fantasy." },
    { id: "goblin-slayer", title: "Goblin Slayer", reason: "Shares Fantasy." },
  ];
  const { calls, handler } = handlerReturning(items);
  const { status, body } = await send(handler, "?seed_id=frieren-beyond-journeys-end");
  assert.equal(status, 200);
  assert.deepEqual(body, { items });
  assert.deepEqual(calls, ["frieren-beyond-journeys-end"]);
});

test("returns an empty list when a known seed has no matches", async () => {
  const { status, body } = await send(handlerReturning([]).handler, "?seed_id=lonely-series");
  assert.equal(status, 200);
  assert.deepEqual(body, { items: [] });
});

test("rejects a missing or malformed seed without calling the ranker", async () => {
  for (const query of ["", "?seed_id=", "?seed_id=Frieren", "?seed_id=-leading-dash", "?seed_id=a%20b", `?seed_id=${"a".repeat(129)}`]) {
    const { calls, handler } = handlerReturning([]);
    const { status, body } = await send(handler, query);
    assert.equal(status, 400, query);
    assert.equal(typeof body.error, "string", query);
    assert.deepEqual(calls, [], query);
  }
});

test("returns 404 for an unknown seed", async () => {
  const { status, body } = await send(handlerReturning(null).handler, "?seed_id=not-in-catalog");
  assert.equal(status, 404);
  assert.equal(typeof body.error, "string");
});

test("returns 503 when the ranker's backend fails", async t => {
  t.mock.method(console, "error", () => {});
  const { status, body } = await send(handlerReturning(new Error("Solr select returned HTTP 500")).handler, "?seed_id=frieren-beyond-journeys-end");
  assert.equal(status, 503);
  assert.equal(typeof body.error, "string");
  assert.doesNotMatch(body.error, /Solr/);
});

test("rejects non-GET methods without calling the ranker", async () => {
  for (const method of ["POST", "PUT", "DELETE"]) {
    const { calls, handler } = handlerReturning([]);
    const { status, headers, body } = await send(handler, "?seed_id=frieren-beyond-journeys-end", method);
    assert.equal(status, 405, method);
    assert.equal(headers.get("Allow"), "GET", method);
    assert.equal(typeof body.error, "string", method);
    assert.deepEqual(calls, [], method);
  }
});
