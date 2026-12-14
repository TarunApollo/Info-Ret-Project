# Review — Panel final presentation (live deck)

## Creative calls
- Storyline 1, "Panel by panel", as a live deck. Every slide is a printed manga page: ink panel borders draw on, halftone dots for shade, and focus lines for the big moments. Panel orange is used once per slide.
- One reader's question carries the whole talk: "What do I read next?" after *Frieren*. The final slide answers it: try *Black Clover*, with its real reason.
- Jargon stays in the speaker notes (Scrapy, Solr, MoreLikeThis, tf-idf, Jaccard). On screen it is drawn abstractly: a crawler spider, a gate that normalises records, a card catalogue with one drawer per word, and threads from shared story words.
- No feature names per teammate on the search slide. The repo history does not match the README's planned split (filters were committed by Jeffre), so I made no attribution claims.
- Not built: "Lanterns over the city" (night-city artwork) and "2,610" (kinetic numbers). Both are described in STORYLINES.md.

## Facts on screen and their sources
- 3 publishers, ≈5,300 page visits (≈1,700 + 1,260 + 2,350), robots.txt, one page at a time: ARCHITECTURE.md.
- 2,610 series and 35 merged duplicates (Fullmetal Alchemist, VIZ + Yen Press): ARCHITECTURE.md and .data/merge-report.txt.
- 142 results for "magic": the live app (screenshot).
- 8 of 9 tasks fully completed, ease 5/5, the quote "Making blind Choice is hard", and "finish, but not always decide": progress_report.tex and the usability CSV.
- Genre-only picks vs hybrid picks for Frieren, and the reason strings: retrieval/compare-recommendations.mjs and /api/recommendations, run live.
- 2,604 of 2,610 series get 3 suggestions, slowest ≈40 ms: retrieval/recommendations-evaluation.md.
- Screens are real captures of `origin/main` running locally against the 2,610-series Solr core.

## Live animation
- `hyperframes present` moves between slides by seeking. assets/live-deck.js runs only inside the presenter's /composition/ frame. On a forward click it plays the slide's own timeline from the previous hold to the next one at 1×, so each click animates. Going back jumps.
- Snapshots, `check` and the Studio preview never run it, so every frame there stays deterministic.

## Measured vs looked at
- `check` passes. Every slide was snapshotted at every hold point and looked at.
- A headless click-through of all 20 steps in the real presenter landed on every fragment with no console errors. Mid-click frames show the animation playing.
- Nobody has watched it on a projector. Check the audience tab is shared, not the presenter tab.

## Weakest slide
- 6 · Search: the real screenshot is small and dark inside the panel, and the spotlight carries it. With more time, crop tighter per callout (zoom into the filter row, then a snippet) instead of one wide shot.

## Warnings kept on purpose
- `film_silent`: a live deck presented over speech has no music.
- Missing `sfx/*.mp3` (404s in the presenter console): the presenter looks for optional click sounds; none were added.
