# Panel architecture and handoff

Panel has a collection job, a search service, and a web interface. Collection runs whenever we refresh the catalog. A reader's search goes through the existing index, so it can return results while the collector is idle.

## Framework and hierarchy

| Layer | Tool | Responsibility |
| --- | --- | --- |
| Collection | Python and Scrapy | Visit publisher pages, extract metadata, and export a JSON array of normalized manga records per source. A merge step combines them into one catalog. |
| Index | Apache Solr | Store the records, tokenize searchable fields, rank matches, and return a page of results. |
| API | Node.js | Validate browser requests, translate them to Solr queries, and return the JSON contract below. |
| Interface | HTML, CSS, and browser JavaScript | Render Panel's search, browse, and series detail flows. |

```mermaid
flowchart LR
  Pages["Publisher sites"] --> Spider["Scrapy spiders"]
  Spider --> Records["Normalized JSON records"]
  Records --> Merge["Catalog merge"]
  Merge --> Importer["Index importer"]
  Importer --> Solr["Solr core: panel"]
  Browser["Panel interface"] <-->|"Series API"| API["Node.js handler"]
  API <-->|"Query or look up records"| Solr
```

The component diagram maps the actual code. The framework subclasses we define are the four spiders, which extend Scrapy's `Spider`. Scrapy calls their callbacks with each downloaded page and writes the records they yield. The rest of Panel uses modules and passes plain JSON records between them.

```text
Info-Ret-Project/
├── collection/
│   ├── scrapy.cfg, requirements.txt
│   ├── fixtures/manga.html             Hand-written, local catalog for development
│   ├── data/catalog.json               Merged catalog snapshot, one record per line
│   └── panel_collection/
│       ├── settings.py                Shared crawl defaults
│       ├── records.py                 Build one normalized series record
│       ├── merge.py                   Merge source exports and report on coverage
│       └── spiders/
│           ├── sample.py              Reads the fixture
│           ├── viz.py                 VIZ Media
│           ├── sevenseas.py           Seven Seas Entertainment
│           └── yenpress.py            Yen Press
├── retrieval/
│   ├── index.mjs                      Validate JSON and upsert records into Solr
│   ├── solr.mjs                       HTTP client and catalog record mapping
│   ├── filters.mjs                    Translate filter selections to Solr queries
│   ├── snippets.mjs                   Request highlighting and map excerpts
│   ├── recommend.mjs                  Serve the earlier similar-series API
│   ├── recommendations.mjs            Rank similar series for a seed and explain each
│   ├── compare-recommendations.mjs    Print hybrid and genre-only suggestions side by side
│   └── dev-server.mjs                 Serve the frontend and API on localhost
├── api/
│   ├── series.mjs                     Search, browse, and detail handler
│   └── recommendations.mjs            Similar-series handler around the ranker
├── tests/                              Node test runner suites (`node --test 'tests/*.test.mjs'`)
├── public/
│   ├── index.html, styles.css, assets/ Panel theme and page structure
│   ├── app.mjs                        Fetch records and handle user actions
│   ├── filters.mjs                    Mount the filter controls
│   ├── snippets.mjs                   Render the highlighted excerpt
│   ├── saved.mjs                      Persist device-local record snapshots
│   └── results.mjs                    Render the results table and excerpts
├── compose.yaml                        Run a local Solr core
└── vercel.json                         Vercel frontend output configuration
```

## Run it locally

Use Node.js 22 or newer and a running Docker engine with Compose. Run the commands below from the repo root. They load the committed catalog snapshot, so the team works on the same records without crawling.

```sh
docker compose up -d solr
```

Once Solr reports that its `panel` core is ready, import the records and start Panel.

```sh
node retrieval/index.mjs collection/data/catalog.json
node retrieval/dev-server.mjs
```

Open [Panel on localhost](http://127.0.0.1:4173). Browse the catalog, search for **Frieren**, and open the result to see its source link. Repeating the import updates records by ID. It never removes records, so empty a core that still holds the five-title sample before you import the catalog.

```sh
curl 'http://127.0.0.1:8983/solr/panel/update?commit=true' -H 'Content-Type: application/json' -d '{"delete":{"query":"*:*"}}'
```

For a local setup using Java, download the official Solr 10.1.0 release and use Java 21 or newer. From the unpacked Solr directory, run `bin/solr start --user-managed` and `bin/solr create -c panel --solr-url http://127.0.0.1:8983`. Then use the same import and Panel commands. If Solr is elsewhere, set `SOLR_URL` to its full core URL for both commands. [Apache Solr downloads](https://solr.apache.org/downloads)

## Collect the catalog

The catalog comes from three publisher sites. Each has its own spider, and every spider obeys the site's `robots.txt` and identifies itself as the course project.

| Spider | Site | How it finds series | Requests |
| --- | --- | --- | --- |
| `viz` | [VIZ Media](https://www.viz.com/manga-books) | `robots.txt` disallows the paged series lists, so the spider reads the monthly release calendar from 2002 on, opens one volume per series, and follows its link to the series page. | About 1,700, one every 3.25 seconds. The site answers 429 above roughly ten requests in 30 seconds. |
| `sevenseas` | [Seven Seas Entertainment](https://sevenseasentertainment.com/series-list/) | One alphabetical list links every series page. | About 1,260 |
| `yenpress` | [Yen Press](https://yenpress.com/category/manga) | The paged manga and comics lists link every series page. The first volume's page supplies the genres and the description. | About 2,350 |

A refresh needs Python 3.11 or newer. The VIZ crawl takes about an hour and a half, Yen Press about 50 minutes, and Seven Seas about 25 minutes. The three can run at the same time.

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

The merge prints the record count per source, the duplicate titles it merged, and how many records have a creator, description, genre, and publisher. Read that report before you commit a new `data/catalog.json`. The per-source exports in `.data/` and the local Python environment are ignored by Git.

While you change a spider, add `-s HTTPCACHE_ENABLED=1` to its crawl. Scrapy then keeps each downloaded page in `collection/.scrapy/`, and the next run parses the stored copies without contacting the site. `python -m scrapy crawl panel_sample -O ../.data/sample.json` still exports the five hand-written fixture records for work without a network.

### How records are normalized

- **Scope.** The catalog targets manga, manhwa, and other comics. Spiders apply source-specific exclusions for non-comic formats. Seven Seas filters novels, audiobooks, and guides, but does not explicitly exclude art books; the current snapshot has no title explicitly labeled “Art Book.” Scope and edition grouping still need semantic review.
- **Title and ID.** A trailing edition marker such as `(Manga)`, `(Omnibus)`, or `(v-scroll)` is dropped from the title. The ID is the title as a lowercase slug, so `Frieren: Beyond Journey’s End` becomes `frieren-beyond-journeys-end` on every crawl.
- **Merging.** Records with the same ID are one series when their creators share a name or one of them names no creator. The merged record keeps the first source's title, creator, description, and publisher, the union of aliases and genres, and every source URL. Sources merge in the order VIZ, Seven Seas, Yen Press. If two different series share a title, the later one gets the publisher appended to its ID.
- **Genres.** Publisher spellings map to one vocabulary in `records.py`, where `Action-Adventure` becomes `Action` and `Adventure`. Tags for format, audience, or licence, such as `Color` or `Anime Tie-in`, are dropped.
- **Publisher.** The English-language publisher whose site lists the series.

### Catalog validation at integration

The committed snapshot has **2,610 unique series IDs** and passes the existing `retrieval/index.mjs` contract. All records contain the eight documented fields with the expected types; all 2,646 source links are HTTPS without credentials. No duplicate IDs or duplicate NFKC/lowercase-normalized titles were found. The snapshot imported successfully into an empty Solr core; importing it again kept the count at 2,610.

| Metadata | Present | Missing / unknown |
| --- | ---: | ---: |
| Creator | 2,601 | 9 |
| Description | 2,609 | 1 |
| Genres | 2,565 | 45 |
| Publisher | 2,610 | 0 |
| Aliases | 933 | 1,677 |

Valid formatting is not complete metadata: the missing description is `the-devil-is-a-part-timer`. Some titles retain edition, omnibus, box-set, or chapter/part labels; their bibliographic grouping has not been manually verified. Crawl freshness and every source page were not rechecked during integration.

To inspect this catalog without deleting the existing sample index, use a separate Solr core and set `SOLR_URL` for both the importer and server. The combined local preview uses `http://127.0.0.1:8983/solr/panel_combined`, with the web server on port 4190:

```sh
SOLR_URL=http://127.0.0.1:8983/solr/panel_combined node retrieval/index.mjs collection/data/catalog.json
PORT=4190 SOLR_URL=http://127.0.0.1:8983/solr/panel_combined node retrieval/dev-server.mjs
```

The core must already exist. Browser-local saved snapshots are intentionally not migrated: old sample saves can coexist with real-catalog records whose IDs differ.

## The contracts everyone builds against

### One series record

The spiders and the merge output a JSON array with one record per series. Here is the record for Frieren.

```json
{
  "id": "frieren-beyond-journeys-end",
  "title": "Frieren: Beyond Journey’s End",
  "aliases": [],
  "creator": "Kanehito Yamada and Tsukasa Abe",
  "description": "The adventure is over but new life lessons await this young elf mage. Elf mage Frieren and her courageous fellow adventurers have defeated the Demon King and brought peace to the land. But Frieren will long outlive the rest of her former party. How will she come to understand what life means to the people around her?",
  "genres": ["Action", "Adventure", "Drama", "Fantasy"],
  "publisher": "VIZ Media",
  "source_urls": ["https://www.viz.com/frieren-beyond-journeys-end"]
}
```

`id`, `title`, and at least one source link are required. Keep IDs stable across imports and use the same ID when merging records for the same series. Preserve all source URLs when merging. Optional text defaults to an empty string and optional arrays default to an empty array.

### Search response

| Request | Response |
| --- | --- |
| `GET /api/series` | `{ items, total, page, page_size, facets }` with titles in alphabetical order |
| `GET /api/series?q=Frieren&page=1` | Same shape, ranked by relevance. Title matches receive the highest weight. |
| `GET /api/series?q=magic&genre=Fantasy&publisher=Yen%20Press&creator=abe` | Same shape, narrowed by every given filter |
| `GET /api/series?id=frieren-beyond-journeys-end` | `{ item }` with the full series record, or a 404 if the ID is missing from the index |
| `GET /api/series?similar=frieren-beyond-journeys-end` | `{ items }` with up to six other series, each with a `reason` string, or a 404 if the ID is missing |
| `GET /api/recommendations?seed_id=frieren-beyond-journeys-end` | `{ items }` with up to three `{ id, title, reason }` suggestions, best first; an empty array if none match. 400 for a missing or invalid ID, 404 for an unknown ID, 503 if the ranker fails, 405 for other methods |

`facets` lists `{ value, count }` choices for `genre` and `publisher` within the current query and the other filters, in alphabetical order.

`items` contains up to 12 series per page. A successful query can return an empty array. If Solr is unavailable, the API returns 503 and the page shows a message. The server owns the Solr URL and credentials. A future Vercel deployment connects its API to a separately hosted Solr core through server-side configuration.

### Follow one query

1. The browser sends `GET /api/series?q=Frieren&page=1`.
2. `api/series.mjs` validates the query and asks Solr to search title, aliases, creator, and description.
3. Solr ranks matching records and returns a page. The API maps those records to the series format above.
4. `public/app.mjs` renders the items. Clicking one asks the same API for its details by ID.

## Where each feature goes

Everyone builds on the catalog in `collection/data/catalog.json`. The baseline already calls each feature module, so each person can build in their own files. The catalog provides many genres, three publishers, creators, and descriptions.

| Owner | Feature | Start here |
| --- | --- | --- |
| Ale | Filtering | `public/filters.mjs` mounts the genre, publisher, and creator controls; `retrieval/filters.mjs` turns them into Solr filter queries and facet counts. |
| Tarun | Snippets and UI/UX lead | Use `retrieval/snippets.mjs` to request and read highlighting, and `public/snippets.mjs` to render it. Try searching for **magic**, which appears in multiple sample descriptions. |
| Jeffre | Tabular results | `public/results.mjs` integrates the table from `jeffre/work`, with actionable titles, snippet/description excerpts, and shortlist controls. Narrow screens stack the same rows with metadata labels. |
| All three | Automatic recommendations | `retrieval/recommendations.mjs` ranks similar series; `public/app.mjs` displays them alongside search results and in series details. |

### Feature interfaces

- **Filtering.** `mountFilters(form, params)` adds a `genre` select, a `publisher` select, a `creator` text field, and a Clear button. The browser sends those values on search, browse, and page changes. `buildFilterQueries(params)` returns one Solr filter clause per filter, which the API forwards as repeated `fq` parameters: genre and publisher must match exactly, and the creator words must appear as a phrase in the creator field. A value over 120 characters returns 400. The API also returns facet counts, and `updateFilters(form, facets, params)` lists each genre and publisher with its count. Each field's counts ignore that field's own selection, so you can switch genre without clearing it first.
- **Recommendations.** `recommend(record)` is content-based and uses no reading history. It picks the source description's words by TF-IDF: word frequency in the description times `log(N / df)` over the catalog, skipping stopwords and words no other series uses. Solr then ranks other series by an OR query over the top 12 words, the source's genres (boost 1.5), and each creator name as a phrase (boost 3). Each result carries a `reason` naming what it shares: the creator, genres, and up to four of the query words that its description also contains. `renderRecommendations(container, items, openSeries)` shows them. A search shows suggestions for its top result below page 1; details show suggestions for that series, and choosing one opens it in the same dialog.
- **Snippets.** `highlightParams(query)` supplies Solr highlighting options. `resultSnippet(highlighting, id)` maps the result to an array of `{ text, match }` segments for that series. The browser passes the array to `renderSnippet(segments)`, which returns an element or `null`. The default array is empty. Render the segments as text and wrap matching segments in `<mark>`.
- **Table.** `renderResults(container, items, openSeries, { isSaved, toggleSaved } = {})` owns the markup inside the results container. `openSeries(item.id)` opens details, `isSaved(item.id)` reads shortlist state, and `toggleSaved(item)` receives the full record. The renderer calls `renderSnippet(item.snippet ?? [])`, falling back to a plain description excerpt when it returns `null`. The application owns state updates. Title buttons expose `data-series-id`; shortlist buttons expose `data-save-id` for state/focus updates.
- **Shortlist.** `createSavedStore()` in `public/saved.mjs` exposes `items()`, `has(id)`, `toggle(item)`, `restore(item)`, and an initial `warning`. It stores public record snapshots without query-specific snippets under `panel.saved.v1` in localStorage. `toggle` returns `{ saved, item }`; `restore` re-adds the removed snapshot for Undo. Writes finish before in-memory state changes; failed writes throw and leave prior state intact. Invalid persisted entries are ignored with a warning. No server, account, or synchronization is involved.
- **Browser state.** `public/app.mjs` owns URL/history, named filter control restoration, and scroll/focus restoration. `view=saved` selects the local shortlist while retaining catalog query/filter/page parameters; it is stripped before API requests. The shortlist shows snapshots without Solr requests. Catalog details still fetch by ID; saved details use the stored snapshot. This does not cache the site for offline loading.
- **Details and sources.** Details show aliases, genres, full description, and shortlist controls. Source links permit HTTP(S) without credentials, open with `noopener noreferrer`, and use `View on [host]` labels. Do not infer language, completion, free access, or regional availability from a source URL.
- **Recommendations.** `recommendSeries(seedId)` in `retrieval/recommendations.mjs` resolves to `null` for an unknown seed, `[]` when nothing shares a genre or a description match, or up to three `{ id, title, reason }` objects, best first. It rejects when Solr fails. It ranks a Solr MoreLikeThis pool on `description` by shared genres and description terms, and falls back to exact shared genres. Each reason names only the shared genres and description terms that ranked the suggestion. `tests/recommendations-ranking.test.mjs` runs against the Solr core at `SOLR_URL` and skips when it is unreachable. See [the ranking evaluation](retrieval/recommendations-evaluation.md) for the method and a comparison with genres alone.

Restart the local Node server after changing a retrieval or API module. Reload the page after changing browser code.

## Remaining baseline work for the submission

- Repeat the browse, title-search, and details checks on the real catalog after each catalog refresh. Run the usability sessions on that version with three classmates.
