# Panel: presentation script

About 5½ minutes for 10 slides and 20 clicks, at a relaxed pace.

- **▶** means press → (or click). The slide's animation plays, so let it finish before you speak over it.
- *Italics* say what appears on screen.
- Every slide starts with one click that brings it in; the cover is already up when you begin.
- The same text is in the deck's speaker notes, so you see it in the presenter view.

**If you split it three ways**, this follows the README's ownership. Each part ends on a line that hands over naturally.

| Part | Slides | Speaker | Why |
| --- | --- | --- | --- |
| The data | 1–4 | Alessandro | Collection and merging |
| Search | 5–7 | Tarun | Interface and search flows |
| Recommendations | 8–10 | Jeffre | Recommendations API and the close |

You all built recommendations together, so anyone can take part 3. Swap parts as you like.

---

## 1 · The question (≈25 s)

*Panel logo, your names, a reader at a shelf: "What do I read next?"*

> Hi, we're Tarun, Alessandro and Jeffre, and this is **Panel**, a search engine for manga.
>
> It starts with a question every reader knows. You finish a series you loved, say *Frieren*, and you ask yourself: what do I read next?

## 2 · Three sites (≈30 s)

**▶** *Three publisher websites, each laid out differently.*

> The answer is out there, but it's scattered. English manga come from different publishers, and each one has its own website. VIZ Media has a release calendar, Seven Seas has an A-to-Z list, and Yen Press has pages and pages of covers. None of them talk to each other.

**▶** *Frieren gets circled: "Frieren is in here. Somewhere."*

> *Frieren* is in here somewhere, but only if you already know where to look.

## 3 · Collect (≈30 s)

**▶** *A spider walks across the three sites; cards pile up; the counter reaches about 5,300.*

> So step one was to collect everything. We wrote a small program for each site, a crawler, that visits every series page and copies out the essentials: title, author, genres, description and a link back to the source. That's about 5,300 pages.
>
> And we did it politely: one page at a time, following each site's rules, and deliberately slow. VIZ alone took about an hour and a half.

## 4 · Clean and merge (≈40 s)

**▶** *A messy record passes through a gate and comes out clean.*

> Every site describes manga differently, so the raw records were messy. We cleaned each one into the same shape: the same fields, the same genre names, and noise like "Omnibus" or "Anime Tie-in" removed.

**▶** *Two Fullmetal Alchemist cards fuse into one.*

> Sometimes two publishers list the same series. *Fullmetal Alchemist* is on both VIZ and Yen Press. We merged those into one card that keeps both links: 35 titles were merged like this.

**▶** *2,610.*

> The result is 2,610 series, one card each. Now we needed a way to search them.

## 5 · Index (≈35 s)

**▶** *The words of Frieren's description fly into a cabinet of drawers.*

> For that we used Solr, a search engine. The easiest way to picture it is an old library card catalogue: every word gets its own drawer, and each drawer lists the series that use that word.

**▶** *Someone types "magic"; one drawer opens: 142 series.*

> So when you search for "magic", Panel doesn't read through 2,610 descriptions. It opens one drawer and instantly has 142 matching series. Then it ranks them, so a match in the title counts more than one buried in the description.

## 6 · Search (≈35 s)

**▶** *The real Panel, searching for "magic".*

> Here's what that looks like in Panel itself.

**▶** *Spotlight on a highlighted snippet.*

> Each result shows a few lines of its description with your search words highlighted, so you can see why it matched.

**▶** *Spotlight on the filters.*

> You can narrow results down by genre, publisher and creator.

**▶** *Spotlight on a table row.*

> And results come as a table, one series per row, so they're easy to compare side by side, and you can save the ones you like for later.

## 7 · User tests (≈35 s)

**▶** *A 3 × 3 grid gets stamped: 8 out of 9 tasks fully completed, ease 5 out of 5.*

> We tested Panel with three classmates, two manga experts and one beginner, with three tasks each. Eight of the nine tasks were completed fully; the beginner needed one small hint. All three rated it five out of five for ease.

**▶** *A speech bubble: "Making blind choice is hard."*

> But one comment stuck with us: "Making a blind choice is hard." Finding things was easy; *deciding* what to read was not. Search alone doesn't answer our opening question, and that's where recommendations come in.

## 8 · Recommendations (≈50 s)

**▶** *Frieren's genres at the top. Left side, "Genres alone": three titles stamped "A tie, sorted A–Z".*

> The obvious way to recommend is to match genres. *Frieren* is Action, Adventure, Drama and Fantasy, but lots of series share those genres. They all tie, and the tie just gets broken alphabetically. That's not a recommendation; that's an index.

**▶** *Right side, "+ shared story words": threads tie Frieren's words (mage, elf, King, land) to Black Clover, Record of Grancrest War and History of the Kingdom of Orcsen.*

> So our recommender also reads the stories. It picks the most distinctive words in *Frieren*'s description (words like *mage*, *elf*, *king* and *land*) and looks for other series whose descriptions share them. Genres still count, but shared story words count double.

**▶** *A bubble gives the reason for Black Clover.*

> And every suggestion explains itself. *Black Clover* shares three of *Frieren*'s genres, and both descriptions mention a mage and a king. The reason is built only from what actually matched.

## 9 · In Panel (≈35 s)

**▶** *The real series page for Frieren, with "Similar titles" spotlit.*

> In Panel, this shows up as "Similar titles" on every series page, each with its reason underneath.

**▶** *2,604 of 2,610 series get three suggestions; about 40 ms for the slowest.*

> We ran it across the whole catalogue: 2,604 of the 2,610 series get three suggestions, and even the slowest takes about 40 milliseconds on a laptop. It isn't perfect. A shared character name or an author's biography can create a false match, and we documented those cases in our evaluation.

## 10 · The answer (≈20 s)

**▶** *Back at the shelf: "Try Black Clover!"*

> So, back to our reader. After *Frieren*, try *Black Clover*.
>
> That's Panel: collect, clean, index, search, and recommend, with a reason. Thank you! We're happy to take questions.

---

## Backup: likely questions

The talk keeps the technical detail out of the way. These short answers have it if someone asks.

**Why crawl so slowly?**
VIZ starts refusing requests above roughly ten every 30 seconds, so we ask for one page every 3.25 seconds. We also follow each site's robots.txt. The crawlers are Scrapy spiders, one per site.

**How do you know two records are the same series?**
Two records are the same series when their normalized title IDs match and their creators share a name (or one record has no creator). The merged card keeps every source link. If two *different* series share a title, the second one gets its publisher added to its ID instead.

**How is search ranked?**
Solr's edismax parser. A match counts 5× in the title, 3× in alternative titles, 2× in the creator and 1× in the description, and an exact title phrase is boosted further.

**What are "distinctive words", exactly?**
Solr's MoreLikeThis picks up to 25 words from the description, weighted by tf-idf: words frequent in *this* description but rare in the catalogue. Very common words, and store names like "Kindle", are dropped. The score is genre overlap (Jaccard) + 2 × the share of those word weights a candidate's description matches. A word match only counts with at least two shared words, because one shared word is usually a character name.

**Why double, and not more?**
We tried weights 2, 3, 4 and 6. Higher weights changed more lists, but mostly by adding weak matches, for example Haikyu!! → Blue Giant (a jazz manga) through "player" and "need" at weight 6. At weight 2, genres stay in charge unless the descriptions clearly agree.

**Which series don't get three suggestions?**
Six series. The two with none, *Invisible* and *Star Wars Visions: Tsukumo*, have no genres and only share character names with other series.

**How did you evaluate the recommendations?**
We compared the hybrid with genres alone across the whole catalogue and read the results for sample series (`retrieval/recommendations-evaluation.md`). The relevance judgments are ours, not a user study. Example: *Spy x Family* gets Spy Classroom and Marriage Toxin instead of Food Wars! and Kirby.
