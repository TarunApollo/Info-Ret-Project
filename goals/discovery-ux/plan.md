# Discovery UX execution plan

## Goal and boundaries

Help readers judge manga in results, keep a device-local shortlist, and return from details without losing their search context. Implement on `tarun/highlighted-snippets`, retaining its highlighting and adapting Jeffre's remote table renderer. Do not switch branches, merge unrelated commits, or change collection, retrieval, API, filter implementation, or deployment configuration. No covers, inferred spoiler safety, completion/translation badges, accounts, recommendation engine, or hosted deployment.

## Acceptance facts

1. Results use a semantic table with Title, Creator, Genres, Publisher and Year columns, plus a shortlist action. Each title opens details. The table caption is attached.
2. Each row shows the existing highlighted snippet when available, otherwise a plain-text description excerpt, clamped to three lines. Full description remains available in details. Missing metadata has an explicit neutral placeholder; unknown year is not zero.
3. A Save/Remove control is available per row and in details. A Saved view shows full locally stored record snapshots without needing Solr, labels storage as device-local, and returns to the original catalog query/page/filters.
4. Removing a saved title offers Undo. Empty shortlist is useful and clear. Reload preserves saved records. Storage errors are visible and do not falsely report persistent success. Corrupt saved data cannot break catalog browsing. No account or sync promises.
5. Details show title, creator/publisher/year, aliases, genres, full description, shortlist action, and named external destinations. HTTP(S) links reject credentials and unsafe protocols; use 'View on [host]' rather than 'Read now'.
6. Opening/closing details preserves results, query, filters, page, and scroll. Escape/Close restores focus to the originating title (or a safe heading if absent).
7. Search, pagination and Saved/All transitions create useful browser history entries; Back/Forward restores controls, results and scroll without inventing filter parameters. Existing named filter controls and URL parameters remain compatible with Ale's future mountFilters implementation.
8. Desktop and 390px mobile remain usable, keyboard-operable, and free of body-wide horizontal overflow. Table overflow is contained and keyboard reachable.

## Ownership and contracts

### Agent A: results markup (`public/results.mjs` only)

Adapt Jeffre's `origin/jeffre/work` table as the base, retaining columns and actionable titles. Add snippet-or-description excerpt and Save/Remove controls. Extend the existing renderer to `renderResults(container, items, openSeries, { isSaved, toggleSaved } = {})`. `isSaved(id)` returns a boolean; `toggleSaved(item)` receives the full record. Set a stable `data-series-id` on title buttons and `data-save-id` on shortlist buttons for focus restoration. Render plain text safely; existing renderSnippet remains the only highlighting renderer. No styling or application-state changes.

### Agent B: local persistence (`public/saved.mjs` only)

Implement `createSavedStore()` returning `{ items(), has(id), toggle(item), restore(item) }`. items returns snapshots; toggle returns `{ saved, item }` (item is the added/removed snapshot); restore re-adds a removed snapshot. Persist to localStorage key `panel.saved.v1`. Mutations only succeed after persistence succeeds; throw an actionable Error if unavailable/full. Invalid stored data loads an empty list with a readable `warning` property, never crashes import. Keep only public record fields, not query-specific snippets; validate shape and stable IDs before accepting snapshots. No UI events; application owns notifications and Undo. No tests/builds mid-flight.

### Integration owner: application, markup, styling and docs

Own `public/app.mjs`, `public/index.html`, `public/styles.css`, README and ARCHITECTURE updates. Wire Saved/All views, store, undo/status messaging, expanded details and history/scroll/focus restoration. Preserve original query/filter params while switching views. Do not narrow saved counts to the current result page. Storage remains local to the browser origin, not per branch.

Agents edit disjoint files concurrently. No build/lint/tests/formatters until integration.

## Execution order

1. Review this plan and acceptance facts.
2. Dispatch Agents A and B in one batch. Integration owner builds application shell/state, details and responsive styles concurrently against contracts above.
3. Integrate completed renderer and store. Check all renderer callsites and remove obsolete list styles.
4. Run actual Node server against the existing live local Solr sample catalog. Browser-smoke browse, magic search/highlighting, title details and aliases/source safety, Save/Remove/Undo, Saved offline/reload, search/history/scroll/focus continuity, empty results, and mobile layout. Exercise storage error/corrupt-data scenarios in an isolated browser origin/session. Run any existing relevant suite once; none is present in current root.
5. Fix observed failures and rerun affected scenarios. Document usage, local-only storage limits and renderer contract in existing docs; leave a running preview and open it for the user.

## Risks and choices

- Current branch has snippets but not Jeffre's table: integrate his renderer rather than switching to a branch that loses highlighting. Fix unattached caption during adaptation.
- Native dialog already preserves DOM/scroll: keep it instead of introducing a routing framework or replacing it with a drawer.
- Saving snapshots enables viewing without Solr but can be stale. Say so; do not silently fetch all saved IDs or imply live availability.
- localStorage can fail or be cleared. No silent persistence fallback; catalog remains usable and an error explains failed save.
- Highlight excerpts can contain plot details. Do not promise spoiler-free content or synthesize summaries.
- Browser-only hiding/filtering cannot correctly filter a paginated catalog. No global exclusion controls in this slice.
- No JavaScript language server is available (reference lookup returned that result); use explicit import/callsite inspection for this small module graph.
