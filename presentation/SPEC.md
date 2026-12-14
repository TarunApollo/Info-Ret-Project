# Panel — final presentation (live deck)

GOAL:    classmates and the professor leave knowing how Panel turns three publisher sites into
         one search engine that answers "what do I read next?" and says why, without any jargon on screen.
OUTPUT:  HyperFrames slideshow, 1920 x 1080, served by `hyperframes present`. Never rendered to MP4.
TIME:    10 slides x 10 s on one clock (0-100 s). Each slide's entrance lands by local 2.6 s;
         later reveals are fragments. Under `present`, assets/live-deck.js plays the slide's own
         timeline from the previous hold to the next one at 1x, so every click animates; snapshots
         and seeks stay deterministic.
LOOK:    the rules of a printed manga page, nothing else:
         - paper #fff8f1 for the page and gutters (26 px gutters, 56 px page margin);
         - ink #141318 for every panel border (7 px, mitred), every word, every drawing;
           a black panel (ink fill, paper type) for each slide's dramatic beat;
         - screentone: ink dots 2 px on a 9 px grid for shade, 1.4 px on 7 px for light shade;
           a gradient is always dots, never a colour ramp;
         - focus lines: 70-110 ink wedges converging on the subject of a black or paper panel;
         - accent #ff906f: one focus per slide (the Frieren spine, the answer, the open drawer);
         - display Space Grotesk 700, tracking -0.04 em (Panel's brand face); captions 46-56 px;
           hero numbers 220-300 px; body DM Sans 600 at 40 px minimum;
         - speech bubbles: paper ellipse, 6 px ink outline, a tail to the speaker; text in caps.
         - real Panel screens (dark UI) sit inside black panels at object-fit: contain.
OBJECTS: book spines (ink outline, tone fill, vertical title); series record cards (ink border,
         title, field lines); a crawler spider (ink body, eight jointed legs, a thread);
         a card-catalogue cabinet (drawers with word labels and pulls); tags (square, ink border).
MOTION:  ink is drawn: panel borders stroke on in 0.55 s power2.inOut;
         panels are cut: clip wipes 0.5 s power3.out; tone prints: dots scale 0 -> 1 in 0.4 s;
         arrivals expo.out 0.6-0.8 s; bubbles and stamps back.out(1.7) 0.35 s;
         staggers: letters 0.04 s, items 0.06 s; nothing moves once it has landed.
SHOTS:   cover: page draws, volumes drop, the question pops.
         scatter: three site panels, three different shapes; Frieren's spine glows orange.
         crawl: the spider walks the three sites; pages fly into a card stack; ~5,300 counts up.
         merge: messy records pass a gate and leave identical; Fullmetal Alchemist x2 fuse; 2,610.
         words: Frieren's words fly into labelled drawers; "magic" opens one drawer: 142 series.
         search: the real results screen; three ink callouts, one per click.
         tested: a 3 x 3 grid of attempts stamps 8 checks and 1 half; "Making blind choice is hard".
         recs: genres alone (A-Z tie) vs genres + story words; the reason bubble.
         proof: the real "Similar titles" dialog; 2,604 of 2,610 series get three picks.
         answer: the cover again, the bubble answered: "Try Black Clover." Thank you.
BANNED:  dark void with floating UI; glow, neon, particles; purple/blue gradients; glass cards;
         italic accent words, numbered labels, mono caps labels, pill chips; everything fading up;
         titles that drift after landing; three equal cards in a row as a layout;
         bullet lists; jargon on screen (tf-idf, Jaccard, MoreLikeThis, Solr live in notes only);
         the logo docked in a corner.
QA:      each slide at its hold (fragment) times: no clipped text, every word >= 40 px except
         tags in drawings, one orange focus, real numbers match README / evaluation / report.
