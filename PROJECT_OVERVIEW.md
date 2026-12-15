# Panel: Manga Search and Discovery

Panel is an information-retrieval prototype for finding manga and discovering related series. It collects catalog records from publisher sites, indexes them for search, and presents results in a browser-based interface.

## Technology stack

- **Python and Scrapy** collect records from VIZ, Seven Seas Entertainment, and Yen Press. Normalization and merge code standardize fields and combine records across sources.
- **JSON** is the interchange format. `collection/data/catalog.json` is the committed merged catalog snapshot.
- **Apache Solr 10.1** indexes records and serves search, filters, and recommendation candidates.
- **Node.js** imports the catalog, calls Solr, validates API requests, and serves the local development site.
- **HTML, CSS, and browser JavaScript** implement the interface. There is no frontend framework or user account system.
- **Docker Compose** runs Solr for local development.

## How a search works

1. The browser submits a query, page, and optional genre, publisher, or creator filters to `GET /api/series`.
2. `api/series.mjs` validates the request, constructs a Solr query, and requests a page of records with highlighted snippets.
3. Solr ranks matching titles, aliases, creators, and descriptions. The API returns JSON; browser modules render the results table, metadata, and short highlighted excerpts.
4. Selecting a title requests its full record by ID and opens the details dialog. Search state and filters remain in the URL, so Back and Forward restore them.

The catalog importer is `retrieval/index.mjs`; shared Solr HTTP and record mapping live in `retrieval/solr.mjs`. API routes are in `api/`.

## Features

- **Search and browse:** title, aliases, creator, and description search; paginated catalog browsing.
- **Table:** results display title, creator, genres, publisher, and save action.
- **Snippets:** short result excerpts highlight query terms when available.
- **Filters:** genre, publisher, and creator filters can be combined and are reflected in the URL.
- **Automatic recommendations:** an exact-title search can show similar titles alongside results. For broader searches, readers choose a result with **Find similar**. Opening a series also loads recommendations in its details dialog.
- **Saved list:** save or remove series and return to the catalog. Saved records are snapshots stored in this browser's local storage; they are not synced between devices.

## How recommendations work

`retrieval/recommendations.mjs` loads the selected series as a seed. Solr MoreLikeThis selects distinctive description terms and finds a bounded pool of candidates. The ranker combines description-word overlap with exact genre overlap, excludes the seed, and returns up to three suggestions. Reasons name the shared genres and/or description words that contributed to each suggestion. This is lexical matching, not an embedding model or user-personalized ranking.

The endpoint is `GET /api/recommendations?seed_id=<series-id>`. The UI treats it as optional: unavailable recommendations should not block search or series details.

## Data flow

```mermaid
flowchart LR
  Sites[Publisher sites] --> Spiders[Python Scrapy spiders]
  Spiders --> Normalize[Normalize and merge records]
  Normalize --> Catalog[collection/data/catalog.json]
  Catalog --> Importer[Node catalog importer]
  Importer --> Solr[Apache Solr]
  Browser[Browser UI] --> API[Node API]
  API <--> Solr
```

## Run locally

Requirements: Node.js 22 or newer and Docker with Compose.

From the repository root:

```sh
docker compose up -d solr
node retrieval/index.mjs collection/data/catalog.json
node retrieval/dev-server.mjs
```

Open <http://127.0.0.1:4173>. The catalog import is repeatable. To stop the web server, press `Ctrl+C` in its terminal; stop Solr with `docker compose down` when finished.

## Main code locations

- `collection/panel_collection/` — spiders, record normalization, catalog merge.
- `collection/data/catalog.json` — shared catalog snapshot.
- `retrieval/index.mjs` — Solr schema checks and catalog import.
- `retrieval/solr.mjs` — Solr client and public record mapping.
- `retrieval/recommendations.mjs` — similarity ranking and reasons.
- `api/series.mjs`, `api/recommendations.mjs` — search/detail and recommendation APIs.
- `public/app.mjs` — browser requests, navigation, details, and saved-list behavior.
- `public/results.mjs` and `public/filters.mjs` — result-table and filter rendering; `public/app.mjs` coordinates recommendation requests and UI.
- `tests/` — Node test-runner tests; run with `node --test 'tests/*.test.mjs'`.
