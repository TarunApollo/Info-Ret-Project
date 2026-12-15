# Manga Search

Information Retrieval course project by Tarun, Ale, and Jeffre. See [the project overview](PROJECT_OVERVIEW.md) and [architecture guide](ARCHITECTURE.md) for the implementation and local setup.

## Shared baseline

The baseline runs from Scrapy spiders through Solr to Panel. It supports browsing, title search, and opening series details and source links. The catalog is crawled from three publisher sites: VIZ Media, Seven Seas Entertainment, and Yen Press. A merged snapshot lives in `collection/data/catalog.json`.

Agree on the manga record format and the search response before building the three parts. At minimum, the interface needs a stable ID, title, creator, description, and source links. Include genres and publisher for filtering.

### Proposed baseline work split

| Person | Baseline work |
| --- | --- |
| Ale | `collection/` · Lead the Scrapy collection and normalize manga records with source links. |
| Tarun | `public/` · Lead UI and UX decisions, including the Panel theme and the search, browse, and series detail flows. |
| Jeffre | `retrieval/` · Set up the Solr index and search response with Tarun, and coordinate usability testing with three classmates. |

## Feature plan

We will build four features. Each teammate owns one simple feature, and all three teammates build automatic recommendations together.

### Three simple features

| Person | Feature |
| --- | --- |
| Ale | **Filtering.** Let readers narrow title-search results by at least three attributes. Start with genre, publisher, and creator and verify coverage in the collected records. |
| Tarun | **Result snippets.** Show up to three lines from each result with matching query terms highlighted. |
| Jeffre | **Tabular results.** Show one manga series per row with columns for title, creator, and genre. |

### One shared complex feature

**Automatic recommendations.** Suggest similar manga alongside search results and explain why the system selected them.

## Discovery interface

Results keep the tabular view with title, creator, genres, and publisher. Each title includes a three-line highlighted excerpt when search highlighting is available, or a description excerpt otherwise. These excerpts are not guaranteed spoiler-free. On narrow screens, rows stack with visible metadata labels and a Save action.

- Narrow any search or browse by **Genre**, **Publisher**, and **Creator**. Each genre and publisher choice shows how many series match. Filters stay in the URL, so Back/Forward and shared links keep them.
- An exact-title search shows **Similar to** that title on the first page. For broader searches, use **Find similar** on a result. Catalog details also show **Similar titles**. Suggestions explain shared genres or distinctive description words.
- Choose **Save for later** from a result or its details. **Saved** opens your shortlist; **All manga** returns to the same catalog query, filters, and page.
- Remove an item and choose **Undo** to restore it. Details include alternative titles, genres, the full description, and named external source links.
- The shortlist is saved only in this browser on this device and site origin. It stores record snapshots, not live catalog updates; clearing browser data removes it. There are no accounts or cross-device sync.
- Once the page is loaded, viewing saved records and their details does not require Solr. This is not an offline-installed app: loading the site still requires its files.
- If browser storage is blocked or full, saving reports an error without claiming success. Corrupt saved entries are ignored with a warning so catalog browsing still works.

Search, page, and view changes support browser Back/Forward. Closing details with Close or Escape restores focus and scroll position. External sources open in a new tab; a link does not guarantee free chapters, a complete translation, or availability in your region.


## Run locally

Requirements: Node.js 22 or newer and Docker with Docker Compose. From the repository root, start Solr, import the committed catalog, and launch the web server:

```sh
docker compose up -d solr
node retrieval/index.mjs collection/data/catalog.json
node retrieval/dev-server.mjs
```

Open <http://127.0.0.1:4173>. Keep the server terminal running while using Panel. Stop it with `Ctrl+C`; when finished, stop Solr with `docker compose down`.

For architecture details, publisher collection, and the record and API contracts, see the [architecture guide](ARCHITECTURE.md).
