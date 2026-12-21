# Saakshi, design brief

## Design read

Saakshi is a voice and camera copilot for smart meter and rooftop solar crews in India. The site has two jobs. It has to make one claim believable in ten seconds: every value a worker speaks is checked against a photo before the job closes. Then it has to let a judge, a utility operations head or a vendor prove that claim on their own: run the stress test, type a phrase into the live parser, open the measured results, start a visit.

The audience reads quickly and distrusts AI claims, so the page shows evidence before adjectives. Every number on it comes from the prototype's own evaluation or a cited public source.

The material world is the meter board: LCD digits, nameplate barcodes, seals, printed job cards, a supervisor's approval stamp, and the hash chain that holds the visit together. It is not "AI startup": no gradients, no glow, no robot.

## Concept spine: the witness

A fact counts only when two independent sources agree. Every device on the site restates that idea:

- the hero lens sets the spoken value beside the photo that has to agree with it;
- the ledger table has four columns: what happened, the worker said, the second witness, the outcome;
- the proof line counts planted faults caught against a well-built form;
- the dossier carries a hash chain, and the server keeps only checkpoints, so a rewritten answer is caught.

## Delivery tier

Tier 1, a product site with a working app behind it. The landing page and the results page render on the server. The copilot, the stress test player, Studio, the review queue and the dossier run in the browser after mount.

## Locked palette

| Role | Hex | Use |
| --- | --- | --- |
| Paper | #f2f5f1 | page ground, cool survey paper |
| Ink | #14201b | text, the CTA slab |
| Jade | #17795e | the approved stamp, primary action, focus |
| Jade ink | #0d5944 | jade text on light grounds |
| Jade wash | #d9eee5 | proof chips, agreed facts |
| Alert | #b4232c | witnesses disagree (always with icon and label) |
| Caution | #845400 | one shaky witness (always with icon and label) |

Defense: the green of a utility approval stamp on cool survey paper, taken from the field forms and meter boards the product works on. It is in none of the banned families: no beige, brass or espresso; no near-black with orange, amber or neon; no purple glow. This is the first build in this chat, so there is no earlier palette to move away from. Status colors are reserved for status and never decorate.

## Locked type

- Outfit Variable: display and interface. Geometric and plain, close to the lettering on a meter nameplate.
- Noto Sans Devanagari Variable: Hindi, matched in weight to Outfit.
- IBM Plex Mono: readings, serials, hashes and anything a worker reads digit by digit.

Animation mode: non-animated. The user picked Non-animated at intake (no credits for a generated film); mid-build the user asked for a livelier, "life breathing" page, delivered with code-driven motion (see Motion below)

## Tier-1 technique

Wow catalog **B2, grade-shift pair**, built as the witness lens in the hero. Two real photos of the same meter display are stacked: a motion-blurred frame and the sharp retake. The sharp frame shows only inside a circular lens that follows the pointer on desktop and follows a drag on touch; arrow keys move it in steps of 6% for keyboard users. The first render is a static, composed frame (lens centred on the digits, "photo reads 04527 kWh" chip visible), so a server render or a screenshot is already complete. It is interactive, not a passive loop, and it carries the concept: the photo is a witness only where it can be read.

Left alone, the lens now reads the display by itself: it glides across the five digits, each digit lights as the lens passes, and the stress-test exchange plays out beside it (the misread, the red "Witnesses disagree" chip, the correction, the green "Two witnesses agree" chip). Any pointer move, drag or arrow key hands the lens to the visitor for five seconds. The page opens on the complete exchange exactly as the server rendered it, replays it from the reading after two seconds, and pauses the loop while the figure is off screen.

## Motion

Asked for by the user mid-build ("keep everything life breathing"). All of it is code-driven (no generated media), and every effect has a still fallback under `prefers-reduced-motion: reduce`.

- Hero: headline words rise into place with a short blur on load; a single jade underline draws under "witness"; two soft jade light fields drift behind the hero; the lens ring breathes while it reads.
- Stress strip: a slow marquee of the fourteen conditions the stress test throws at the copilot; pauses on hover, becomes a static wrapped list under reduced motion.
- Sections below the fold rise into place the first time they are seen (position and focus only, never opacity), fact figures and result numbers roll up to their value, chart bars grow, the rollout rail draws itself phase by phase, and the closing band carries a slow sheen.
- Working screens: chat bubbles pop in (a mismatch shakes, an agreement glows), each photo gets one scan-line pass while it is read, values flash as they land in the evidence ledger, captions slide in per step, meters ease to their new value, and a live dot pulses in the top bar.

Nothing waits on a viewport trigger to become visible: numbers render at their value and rows render in place, so a server render or a full-page screenshot is complete.

## Section plan

| # | Section | Family | Notes |
| --- | --- | --- | --- |
| 1 | Hero | split hero with interactive figure | h1, two CTAs, proof line; the lens plus the conflict thread |
| 1b | Stress strip | marquee band | the fourteen stress conditions, full bleed, no headline |
| 2 | The office cannot see the meter board | statement with numbered fact strip | three sourced figures and a source line |
| 3 | Four things can happen to a fact | ledger table | four rows, status by icon and label |
| 4 | Type what a crew member would say | live tool | the real parser running in the browser (eyebrow: Try it) |
| 5 | Tested on faults we planted | proof and metrics | hero figure, three stats, link to results (eyebrow: Measured, not claimed) |
| 6 | Cheaper than one wasted trip | calculation rows | cost per job against the cost of a repeat visit |
| 7 | From one subdivision to every vendor | timeline rail | four phases |
| 8 | Watch it catch a bad visit | closing CTA band | ink slab |

No family repeats back to back. Eyebrows: two, within the ration of ceil(9 / 3) = 3.

## Asset plan

- Real product photos from the prototype's own sample set (meter display sharp and blurred, labels, seals, roof, bill), used in the lens, in the capture sheet and on the results page. They are the evidence the product reads, so they beat any illustration.
- No generated imagery: the account has no generation credits, and a site about evidence should show the real photos.
- Icons: Phosphor, the documented library fallback, in one weight family.
- Head kit: og.png (1200 x 630) and cover.png (1536 x 1024), composed from the real lens photo and the real conflict thread; favicon.svg, favicon.ico, favicon-32.png, apple-touch-icon.png, icon-192.png, icon-512.png and icon-maskable-512.png from the two-circle witness mark; site.webmanifest.
- Recorded street-noise samples on the results page (clean, 10 dB, 5 dB, 0 dB).

## CTA inventory

| Intent | Label | Component | Garment |
| --- | --- | --- | --- |
| See it catch faults | Run the stress test | StressTestLink (`sk-cta-run`) | jade pill; the arrow steps forward on hover |
| See it catch faults, at a page's close | Run the stress test | StressTestSlab (`sk-cta-slab`) | ink slab with a jade play square |
| Use it | Start a visit | VisitLink (`sk-cta-visit`) | outlined, microphone icon |

One label per intent. Inline text links (Open a pack in Studio, See every number) are links, not buttons.

## Anti-convergence ledger

This is the first build in this chat, so there is no earlier build to differ from. The axes are recorded for the next one:

| Axis | This build |
| --- | --- |
| Palette family | jade stamp on cool survey paper |
| Type pairing | Outfit, Noto Sans Devanagari, IBM Plex Mono |
| Hero architecture | split: copy left, photo lens and chat thread right |
| Tier-1 technique | B2 grade-shift pair (witness lens) |
| CTA garments | jade pill with stepping arrow, ink slab with play square, outlined mic |
| Corner language | 12 px panels, full-round pills and chips, a near-square 4 px play mark |

Rationed garments (drawing underline, hover flood fill, framed block): one used, the drawing underline under "witness" in the hero headline.
