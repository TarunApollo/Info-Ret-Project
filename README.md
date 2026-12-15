# Panel: Manga Search and Discovery

Panel is an information-retrieval system for searching a merged manga catalog and discovering related series. The catalog contains 2,610 records from VIZ Media, Seven Seas Entertainment, and Yen Press.

## What Panel does

- Searches by title, aliases, creator, and description; supports paginated browsing.
- Presents results in a responsive table with creator, genres, publisher, save action, and short query-highlighted excerpts.
- Filters by genre, publisher, and creator. Filters combine and are preserved in the URL for Back/Forward navigation and shareable searches.
- Recommends similar titles for an exact-title query, when a reader selects **Find similar** on a result in a broader search, and from series details. Suggestions show the shared genres and/or description terms that contributed to the ranking.
- Saves a device-local shortlist. Save, remove, and undo are supported; saved entries are browser-local snapshots and do not sync between devices.

## Technology and data flow

Python and Scrapy crawl publisher pages. Publisher-specific parsers normalize their data into JSON records. A merge step combines records for the same series while retaining source links. The committed snapshot is `collection/data/catalog.json`.

Node.js validates and imports the records into Apache Solr 10.1, which powers search, filters, facets, highlighting, and recommendation candidate retrieval. Node.js API handlers return JSON to the browser interface, implemented with HTML, CSS, and JavaScript. Docker Compose runs Solr locally.

```mermaid
flowchart LR
  Sites[Publisher sites] --> Spiders[Python Scrapy spiders]
  Spiders --> Merge[Normalize and merge JSON]
  Merge --> Catalog[collection/data/catalog.json]
  Catalog --> Importer[Node catalog importer]
  Importer --> Solr[Apache Solr]
  Browser[Browser interface] <--> API[Node.js API]
  API <--> Solr
```

Each catalog record has a stable slug ID, title, aliases, creator, description, genres, publisher, and source URLs. Missing optional values remain empty. The index contains 2,610 unique series IDs. Descriptions are present for 2,609 records, creators for 2,601, genres for 2,565, publishers for all 2,610, and aliases for 933. Edition and spin-off grouping still needs review.

## Recommendation method

`retrieval/recommendations.mjs` uses a selected series as its seed. Solr MoreLikeThis extracts distinctive words from the seed description and retrieves a bounded candidate pool. The ranker combines weighted description-word overlap with exact genre overlap, excludes the seed, deduplicates by ID, and returns up to three suggestions. Explanations state the shared genres or description words supporting each suggestion. When description data is unavailable or does not supply enough candidates, exact shared genres provide a fallback. This is lexical content matching, with no personal reading history or embedding model.

For a clear exact-title search, Panel automatically shows suggestions for that title. Broad searches can have several possible seeds, so readers select a result and choose **Find similar**. The same suggestions also appear in the selected series' details. Recommendation failures do not block search or details.

The recommendation comparison and catalog-wide evaluation are documented in [`retrieval/recommendations-evaluation.md`](retrieval/recommendations-evaluation.md). The comparison is based on catalog text and manual inspection, not a user relevance study.

## Run locally

Requirements: Node.js 22 or newer and Docker with Docker Compose. From the repository root:

```sh
docker compose up -d solr
node retrieval/index.mjs collection/data/catalog.json
node retrieval/dev-server.mjs
```

Open <http://127.0.0.1:4173>. Keep the web-server terminal running while using Panel. Stop it with `Ctrl+C`; when finished, stop Solr with `docker compose down`. The committed catalog import is repeatable and does not require crawling.

## Refresh the catalog

Crawling requires Python 3.11 or newer. Install the collector dependencies and run the three publisher spiders, then merge their output:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r collection/requirements.txt
cd collection
python -m scrapy crawl viz -O ../.data/viz.json
python -m scrapy crawl sevenseas -O ../.data/sevenseas.json
python -m scrapy crawl yenpress -O ../.data/yenpress.json
python -m panel_collection.merge -o data/catalog.json ../.data/viz.json ../.data/sevenseas.json ../.data/yenpress.json
```

The spiders follow publisher-specific access rules and request delays. Crawls can take tens of minutes to over an hour. Review the merge report and metadata coverage before replacing the committed catalog; the existing snapshot is sufficient for local startup and grading.

## API and code map

- `GET /api/series?q=<query>&page=<n>` searches or browses and returns `{ items, total, page, page_size, facets }`.
- `GET /api/series?id=<slug>` returns `{ item }` for series details.
- `GET /api/recommendations?seed_id=<slug>` returns `{ items }` with up to three `{ id, title, reason }` suggestions.
- `collection/panel_collection/` contains spiders, record normalization, and catalog merging.
- `retrieval/index.mjs` imports the catalog; `retrieval/solr.mjs` provides the Solr client and public record mapping.
- `retrieval/recommendations.mjs` ranks suggestions; `api/` contains the HTTP handlers.
- `public/app.mjs` handles browser requests, navigation, details, recommendations, and the saved list. `public/results.mjs` renders the results table; `public/filters.mjs` renders filter controls.
- `tests/` contains the Node test-runner tests.

Run tests with Solr available and the catalog imported:

```sh
node --test 'tests/*.test.mjs'
```

## Evaluation and report

Three participants completed moderated tasks: find *Frieren* and open details; search for `magic`, choose a series, and explain the choice; save two series, open Saved, and return to the catalog. Eight of nine attempts fully succeeded and one partially succeeded. Overall ease was rated 5/5 by all three participants. Task times were not recorded. The strongest feedback concerned weak result differentiation and excerpts, including one participant's comment that choosing felt like a "blind choice". The anonymized response export is `Panel — Moderated Usability Session Log.csv`.

The final course report is available as [`final_report.pdf`](final_report.pdf), with its LaTeX source in [`final_report.tex`](final_report.tex).
