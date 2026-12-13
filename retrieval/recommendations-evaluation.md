# Recommendation ranking: method and evaluation

`retrieval/recommendations.mjs` ranks similar series for one seed. This note explains how it ranks, how its MoreLikeThis settings were checked against the local `panel` core, and where the hybrid helps or hurts compared with genres alone. All numbers come from the committed catalog (2,610 series) in Solr 10.1.0. Relevance judgments are ours, made by reading the catalog descriptions. They are not a user study.

## How a seed is ranked

1. **Seed.** Load the record by stable ID with Solr's realtime `get`. An unknown or malformed ID returns `null`.
2. **Description terms.** Solr's MoreLikeThis component picks up to 25 terms from the seed's `description`, weighted by tf-idf (`mintf=1 mindf=2 minwl=3 maxqt=25 boost=true`, `maxdf` = 5% of the catalog, which is 130 descriptions). Storefront names are dropped (see below).
3. **Description pool.** Retrieve the 40 best matches for the boosted term query that MoreLikeThis builds, sorted by score and then ID. For seeds without storefront terms, the pool is identical to Solr's `{!mlt}` parser: same IDs in the same order for 514 of 514 sampled seeds.
4. **Score.** `genre Jaccard + 2 × description score`. Genre Jaccard compares exact genre values. The description score is the share of the seed's term weight that appears in the candidate's description. It counts only when at least two terms are shared and the share is at least 0.10. A single shared term is usually a character name.
5. **Genre fallback.** If the description is missing, or description matches cannot fill all three places, fetch the 40 candidates sharing the most exact genres (ties by ID) and rerank them with the pool. A place filled on genres alone then goes to the best genre match in the catalog, not just the best one in the MoreLikeThis pool.
6. **Selection.** Keep candidates with at least one shared genre or a description match. Exclude the seed, deduplicate by ID, sort by score and then by ascending ID, and return at most three. Fewer than three is a valid result.
7. **Reason.** Built only from the signals that scored, for example: “Shares Action, Adventure, and Fantasy; both descriptions mention “mage” and “land”.” Genres are listed alphabetically: up to four by name, or three and “N more genres”. Up to three terms are listed, heaviest first, in the spelling the seed uses.

`recommendByGenres(seedId)` is the genre-only baseline: the same genre pool ranked by Jaccard, then by ID.

## Checking MoreLikeThis against the core

- **Default settings pick stop words.** The core's `text_general` field has no stop-word list, and the default `mintf=2` keeps only repeated words in blurbs of about 93 words (median). For Frieren the defaults choose nine terms, six of them stop words: “and”, “but”, “to”, “will”, “the”, and “her”. With `mintf=1` and the cap below, the chosen terms carry meaning: “elf”, “mage”, “adventurers”, “party”, “defeated”.
- **5% document-frequency cap.** 117 terms of three or more letters occur in 5% to 10% of descriptions. Nearly all are function words or publisher copy: “it’s”, “how”, “own”, “become”, “anime”, “creator”, “seven”, “seas”, “available”, “popular”. About ten are topical, such as “romance”, “family”, “demon”, “magic”, and “death”. The cap drops all 117. Frequency cannot separate the two groups: “demon” appears in 138 descriptions and “around” in 142.
- **Storefront line.** 41 Seven Seas descriptions end with “Also available on digital platforms: Kindle | BookWalker | comiXology | NOOK | Kobo | iBooks (app) | Google Play”. MoreLikeThis rates these rare words highly. Before filtering, 34 suggestions for those seeds cited store names, and 21 cited nothing else, for example Dragon Goes House-Hunting → My Little Pony via “Kindle”, “comiXology”, and “Google”. After filtering, no suggestion relies on store names. “Play” stays in, because it is also an ordinary story word.
- **No query-time synonyms.** The `_default` configuration expands “television” to “TV” at query time. MoreLikeThis uses raw term queries, so the ranker runs `{!term}` queries too. An analyzed query had matched Pokémon (“a TV show”) for Thunderbolt Fantasy (“television phenomenon”).

## Results across the catalog

| Measure | Value |
| --- | ---: |
| Seeds with 3 / 2 / 1 / 0 suggestions | 2,604 / 2 / 2 / 2 |
| Suggestions citing description terms | 3,623 of 7,818 (46%) |
| Seeds whose list equals the genre-only list | 1,080 (41%) |
| Hybrid suggestions also in the genre-only top three | 4,443 of 7,818 (57%) |
| Slowest seed on a laptop, local Solr | about 40 ms |

The two seeds with no suggestions, `invisible` and `star-wars-visions-tsukumo`, have no genres. MoreLikeThis matches them to other titles only through a character name (“Kay”, “Nagi”), which the two-term rule rejects.

### Description weight

| Weight | Same as genre-only | Description-backed suggestions | Suggestions with no shared genre |
| ---: | ---: | ---: | ---: |
| **2 (chosen)** | 1,080 seeds | 46% | 179 |
| 3 | 708 | 61% | 275 |
| 4 | 464 | 72% | 407 |
| 6 | 206 | 84% | 733 |

Higher weights make more lists differ from the genre baseline, but the extra suggestions are mostly weak description-only matches. At weight 3, Bloom Into You gets Captive Hearts of Oz and Alice in the Country of Clover through “shoujo” and “hearts”, and Dandadan gets Tied to You through “believe” and “universe”. At weight 6, Haikyu!! gets Blue Giant, a jazz manga, through “player” and “need”. Weight 2 keeps genres in charge unless descriptions agree clearly.

## Where the hybrid improves on genres alone

Genre ties are broken by ID, so the baseline usually returns the alphabetically first titles with the same genre set.

| Seed | Hybrid | Genres alone |
| --- | --- | --- |
| Frieren: Beyond Journey’s End | Black Clover, Record of Grancrest War, History of the Kingdom of Orcsen (“mage”, “elf”, “King”, “land”) | Agents of the Four Seasons, BEASTARS, Brunhild the Dragonslayer |
| Delicious in Dungeon | I May Be a Guild Receptionist…, Is It Wrong to Try to Pick Up Girls in a Dungeon? (“dungeon”, “adventurer”, “party”) | Akira Toriyama’s Manga Theater, Apparently, Disillusioned Adventurers Will Save the World, Bloody Brat |
| Spy x Family | Spy Classroom, Spy Classroom 4th Period, Marriage Toxin (“spy”, “missions”, “assassin”) | Food Wars!, Kill Blue, Kirby |
| Lagoon Engine | The Uncanny Counter, JoJo’s Bizarre Adventure, Bleach (“ghosts”, “spirits”) | 07-GHOST, 7FATES: CHAKHO, A Cave King’s Road to Paradise |
| Death Note (first place) | Platinum End, whose description says “From the creators of Death Note” | Black Torch |
| The Apothecary Diaries (no genres in the catalog) | Three palace or apothecary stories, for example 7th Time Loop (“apothecary”, “maid”) | Nothing |
| Bloom Into You | Bloom Into You Anthology, then A White Rose in Bloom and Chasing Spica | The same three titles, in a different order |

Bloom Into You exposed a flaw in the first version. That version fetched genre candidates only when the MoreLikeThis pool held fewer than three description matches. It returned Alice 19th and Ceres, which share only Drama, ahead of two Drama and Yuri titles outside the pool. Genre candidates now join whenever a top-three place lacks a description match.

## Where it is worse or no better

| Seed | Hybrid | Genres alone | Cause |
| --- | --- | --- | --- |
| Death Note (second place) | So What's Wrong with Getting Reborn as a Goblin? (“Yagami”, “use”) | Gangsta. | Character names collide: Light Yagami and Akira Yagami. |
| The Kingdom of the Gods | Demon from Afar and Spy x Family (“includes”, “Master”); Reborn Rich (“Korean”, “South”, “manhwa”) | Black Lagoon, Maoh: Juvenile Remix, Alice in Borderland | Creator biographies (“His work includes … Blade of the Phantom Master”) and the manhwa format, not the story. |
| Monster | Tonight, I Have a Date with a Serial Killer; Orb; Sneeze: Naoki Urasawa Story Collection (“suspense”, “brilliant”) | The Comiq, 20th Century Boys, Banana Fish | Blurb vocabulary beats a strong genre match: genres find 20th Century Boys and Banana Fish. |
| Yona of the Dawn | Super Mario Adventures (“princess”, “king”) first | 7thGARDEN, Akame ga KILL! | Common fairy-tale words. |
| The Saga of Tanya the Evil | Three salaryman-isekai titles | Includes The Reformation of the World as Overseen by a Realist Demon King, which shares Military | The premise matches, but the military story is lost. |
| Goblin Slayer, Toilet-bound Hanako-kun | Spin-offs and a boxed edition of the same series, ranked first because names match | Mostly the same titles | The catalog stores editions and spin-offs under separate IDs. |
| Haikyu!!, Dandadan, Solo Leveling, Dragon Goes House-Hunting | Identical to genres alone | Identical | Description matches are missing or score below exact genre matches, so genres decide and ties fall to ID order, for example Solo Leveling → BEASTARS. |

## Limitations and next steps

- Rare but generic words below the cap still count, such as “they're”, “use”, “means”, and “better”.
- Character names, creator biographies, and franchise entries produce matches that are accurate but not useful. Stripping biographies and storefront lines during collection, and grouping editions under one series, would help every retrieval feature, not only recommendations.
- Ties among exact genre matches are alphabetical. A popularity or recency signal would make them more useful, but the catalog does not have one.
- These judgments should be checked with the usability participants before the final report.

## Reproduce

Run these from the repo root with Solr up and the catalog imported:

```sh
node retrieval/compare-recommendations.mjs              # side by side for the seeds above
node retrieval/compare-recommendations.mjs one-piece    # any seed
node retrieval/compare-recommendations.mjs --summary    # catalog-wide counts, about 30 seconds
node --test tests/recommendations-ranking.test.mjs
```
