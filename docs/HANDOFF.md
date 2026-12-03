# Handoff: where The Secret Cloud stands (2026-12-03)

This file is for whoever picks the project up next, person or AI. Read it, then `README.md`, then `docs/REVIEW-GUIDE.md`.

## What this is

**The Secret Cloud** is an app idea from Israel Hindman and his bandmate **Kellen**, from a brainstorm call in October 2026:
- **Drops:** audio placed at a GPS point, with a radius and inner and outer loudness. You walk into the sound and follow your ears through a park.
- **Easter eggs:** tight-radius verses or prophetic words.
- **Secret shows:** band accounts that invite people with a QR code.
- **Monthly drops** in the same park, plus replies and testimonies.

Nothing of the app has been built yet. What exists is the **plan site**: a zine-style page laying out the vision, side ideas ("rabbit trails"), phases and open questions. Israel and Kellen read it, highlight lines to leave notes, vote on each idea, and vote on design options. Their input then drives the next plan revision and, after that, the build.

- **Live site:** https://nocodeuser1.github.io/secret-cloud/ (GitHub Pages, noindex)
- **Repo:** https://github.com/nocodeuser1/secret-cloud. It is public, because Pages was not available on a private repo for this account. Branch `main`; Pages serves the repo root.
- **Local folder:** `/Users/soundship/Developer/secret-cloud`
- **Latest commit:** `46753e7`, "Turn the design calls into collage pinboards and add Copy shop and Cut and paste looks". The live build stamp is `c5f41b0e64` and matches local. The working tree was clean before this file was added.

## Standing rules from Israel

1. **Always call the bandmate Kellen.** Never write "his bandmate" or "the bandmate" in copy.
2. **Never mention Claude, AI assistants or Anthropic on the page.** The byline reads "Drafted October 26, 2026" (`meta.writtenBy` is empty in `plan.json`). Commit messages are not the page and may carry attribution.
3. **Never change an existing block `id` or stance id.** Notes are anchored to block ids and votes are stored by stance id. New content gets new ids.
4. Use cheaper models for easy work, run independent work in parallel, and act as co-lead with Israel.
5. **Supabase deletes:** Israel runs cleanup SQL himself in the dashboard SQL editor (https://supabase.com/dashboard/project/odcgntoecxmihaovxazf/sql/new). Deletes from the agent tooling were declined. Recently, even SELECT through the Supabase MCP returned "You do not have permission". Reading through the REST API with the publishable key works (see below).

## How the site is built

The page is static. `index.html` is **generated**, so never hand-edit it.

```bash
node dev/build-page.mjs && node dev/render-check.mjs
```

- **`content/plan.json`** is the source of truth for copy, block by block, with stable ids. Mirror copy changes in `content/PLAN.md`.
- **`dev/build-page.mjs`** renders `index.html`, `version.json` and `dev/phone-gallery.html` (a dev aid the page never links to).
  - It owns layout, microcopy, the design calls, the phone mockups, the mood list (`MOODS`) and the floating contents nav.
  - It stamps a build hash (the first 10 hex characters of sha256 over plan.json, build-page.mjs, site.css, review.css, review.js and config.js). The hash goes into `<meta name="sc-build">`, into `?v=` on every asset URL, and into `version.json`.
- **`dev/render-check.mjs`** verifies the page against plan.json and the review-layer contract. It fails on a stale build stamp, so always rebuild after editing any stamped file.
- **`assets/site.css`** holds the design: tokens, the moods, the pinboard design calls (section 15), the moods (section 16) and the phone palettes (section 17). The palettes are `--pal-<look>-<l|d>-<role>` in section 1.
- **`assets/review.js` and `assets/review.css`** are the review layer:
  - the name gate, highlight-to-note, section notes and replies, votes, the Notes drawer and the how-to animation
  - image uploads (an Images strip on each design call, plus a Moodboard in "Your turn")
  - **auto-update:** open pages poll `version.json` every 60 seconds and reload to the new build, keeping scroll position, unless a draft is open
- **`assets/config.js`** holds the Supabase URL, the publishable key, table names and the storage bucket name.
- **`dev/phone/`** holds the SVG iPhone mockups (`frame`, `kit`, `screens-look`, `screens-map`, `screens-social`). The rules are in `dev/phone/CONTRACT.md`.
- **Local preview:** run `python3 -m http.server 4173 --bind 127.0.0.1` in the repo and open http://127.0.0.1:4173/. The name gate writes a visit row to the real database, so for visual checks hide `.sc-gate` with devtools instead of signing in.
- **Deploying:** commit and push to `main`. Pages updates in about a minute; poll `https://nocodeuser1.github.io/secret-cloud/version.json` until it matches local.

### Page structure

The sections are, in order: `origin`, `vision`, `trails`, `steer`, `grounded`, `questions` and `marks` ("Your turn").

**Vision pillars:**

| id | pillar |
|---|---|
| pillar-1 | Drops and soundscapes |
| pillar-2 | Easter eggs |
| pillar-3 | Secret shows from a band account |
| pillar-4 | Replies and testimonies |
| pillar-5 | Monthly drops and the archive |

**Rabbit trails:** `trail-a` to `trail-l`, plus `trail-x/y/z`, which are parked ideas.

**Phases:** `phase-0` to `phase-3`.

**Open questions:** `q-1` to `q-10`.

**Five design calls**, each an `<aside class="design">` pinboard. Each option shows a light and a dark phone and has its own vote. Votes on design calls read Love it / Maybe / Not this, stored as `yes` / `maybe` / `cut`.
- `look`: six moods, riso, night-walk, field-kit, kingdom-glass, copy-shop and cut-paste. "Try it on the page" sets `html[data-mood]`, and a chip offers Light, Dark and "Back to the original".
- `drop`: rings, glow, hidden, inked
- `invite`: stub, note, black, photo
- `first`: ring, map, words, dark
- `mark`: rings, rabbit, keyhole, wordmark

## The database (Supabase)

The project is **ad-labs** (`odcgntoecxmihaovxazf`, org RIVR, Pro plan). The migrations are in `supabase/migrations/` (0001 for the review tables, 0002 for design images).

| table | holds |
|---|---|
| `secret_cloud_visits` | who opened the page |
| `secret_cloud_notes` | highlight notes and section notes. `block_id` and `section_id` say where; `deleted_at` marks a soft delete |
| `secret_cloud_stances` | votes, one row per click. Keep only the **latest** row per `target_id` and `reviewer_key`. Values are `yes`, `maybe` and `cut` |
| `secret_cloud_images` | uploaded images. Files are in the public bucket `secret-cloud-design` under `uploads/` |

- Each table is append-only under RLS, and soft delete is guarded by a trigger.
- **Reviewer keys:** Israel is `israel hindman` (also `israel h`). **Kellen is `ke11en >|<`.** `qa tester` and `test reviewer` are test identities.

To read without dashboard access, use REST with the publishable key from `assets/config.js`:

```bash
K=<supabaseKey from assets/config.js>
curl -s "https://odcgntoecxmihaovxazf.supabase.co/rest/v1/secret_cloud_stances?select=*&order=created_at" -H "apikey: $K" -H "Authorization: Bearer $K"
```

`docs/REVIEW-GUIDE.md` has the SQL versions, including "latest stance per person per idea".

## Feedback collected so far (as of 2026-12-03)

Kellen visited on Oct 27, Oct 29 and Nov 2, and voted on nearly everything on Oct 29. Israel voted Oct 28 to 29. Neither has written anything since Nov 2.

### Notes (not deleted)

| who | where | note |
|---|---|---|
| Israel | `vision-pillar-3-p-2` (crowd-controlled effects, AI visuals, a reward for coming to the show, follow the band) | "None of this for now." |
| Israel | `vision-pillar-3-p-1` (the band account, its code and the secret-show invite) | "Set this band-type account thing up." |
| Kellen | section `origin` | "I concur" |

### Votes: latest per person (blank means no vote)

| id | item | Israel | Kellen |
|---|---|---|---|
| pillar-1 | Drops and soundscapes | yes | maybe |
| pillar-2 | Easter eggs | **cut** | **yes** |
| pillar-3 | Secret shows from a band account | yes | maybe |
| pillar-4 | Replies and testimonies | | yes |
| pillar-5 | Monthly drops and the archive | | yes |
| design-look-riso | Riso zine | | maybe |
| design-look-night-walk | Night walk | | not this |
| design-look-field-kit | Field kit | | not this |
| design-look-kingdom-glass | Kingdom glass | | not this |
| design-look-copy-shop | Copy shop | | not this |
| design-look-cut-paste | Cut and paste | | maybe |
| design-drop-rings | Rings | maybe | maybe |
| design-drop-glow | Soft glow | | maybe |
| design-drop-hidden | Nothing until you hear it | maybe | **love it** |
| design-drop-inked | Hand-inked mark | not this | not this |
| design-invite-stub | Ticket stub | | maybe |
| design-invite-note | Handwritten note | | maybe |
| design-invite-black | Plain black card | maybe | **love it** |
| design-invite-photo | Photo print | | maybe |
| design-first-ring | Sound first | | maybe |
| design-first-map | Map first | | maybe |
| design-first-words | Words first | maybe | maybe |
| design-first-dark | Near-black | maybe | maybe |
| design-mark-rings | Rings cloud | | maybe |
| design-mark-rabbit | White rabbit | | not this |
| design-mark-keyhole | Keyhole | | maybe |
| design-mark-wordmark | Wordmark only | | maybe |
| trail-a | Walk with your ears | | yes |
| trail-b | The violin at the rock | | maybe |
| trail-c | Dusk version, rain version | | maybe |
| trail-d | Leave a stone | | maybe |
| trail-e | Breadcrumbs through the park | | cut |
| trail-f | Paper first, then phone | | yes |
| trail-g | The park never repeats | | yes |
| trail-h to trail-l | A living map, The show without screens, One iPad in the woods, Trusted friends run clouds, The only number we track | | maybe (all five) |
| phase-0 | Prove the feeling | | maybe |
| phase-1 | The real walk | | yes |
| phase-2 | Secret shows | | maybe |
| phase-3 | The cloud grows | | maybe |
| q-1 | Show who made it, or only the name? | | yes |
| q-2 | Drops on a map, or hidden so you follow your ears? | | maybe |
| q-3 | Show reward: a recording or something physical? | | maybe |
| q-4 | Monthly drop dated and announced, or silent? | | yes |
| q-5 | Heat map of where shows happen, with no counts? | | maybe |
| q-6 | Replies to every curator, or only the one who placed it? | | yes |
| q-7 | In-show screen: visuals on loop, or quieter? | | maybe |
| q-8 | Walkers need an account before Phase 2? | | maybe |
| q-9 | First easter egg heard in a voice, or read as text? | | maybe |
| q-10 | Free always, no way to pay? | | cut |

Yes/no questions were voted with the same three buttons, so "yes" and "cut" there are best read as leaning toward or away from what the question proposes. Confirm with Kellen before treating them as decisions.

### What the feedback points to

- **Agreed:** the band account and secret shows (Israel wants it set up; Kellen is at maybe); Phase 1, "The real walk"; the hidden drop that you hear before you see; the plain black invite card; no hand-inked drop mark.
- **Disagreement to settle:** **Easter eggs** (pillar-2). Israel voted cut and Kellen voted yes.
- **Look:** Kellen ruled out four of the six moods and kept **Riso zine** and **Cut and paste** at maybe. He also ruled out the White rabbit mark. No look has a "love it" yet, so the art direction is still open between those two.
- **Out for now** (Israel's note): crowd-controlled show effects, AI visuals, a show reward, follow-the-band.

## Open items and next steps

1. **Revise the plan from both people's feedback.** Israel asked to wait until Kellen had weighed in, and Kellen now has. The suggested order:
   - Apply Israel's two notes: park the crowd-effects, AI-visuals, reward and follow paragraph, and make the band account a priority.
   - Bring the Easter eggs disagreement to Israel; don't decide it alone.
   - Narrow the look call to Riso zine and Cut and paste, and the drop and invite calls to their favourites. Ask Kellen what would make one of the looks a "love it".
   - Reflect the trail, phase and question votes.
   - Keep every existing id. Add a short "what changed" note so they can see their votes were heard.
   - Rebuild, run render-check, push, and confirm the live `version.json`.
2. **Test-data cleanup**, which Israel runs in the SQL editor. The `qa tester` image row "QA art" still shows on the look board's Images strip, a "probe" row sits on the Moodboard, and there is a `qa tester` visit:
   ```sql
   delete from public.secret_cloud_images where reviewer_key in ('qa tester','test reviewer') or site_version='test';
   delete from public.secret_cloud_visits where reviewer_key in ('qa tester','test reviewer');
   ```
   Then, in Storage, open the `secret-cloud-design` bucket and delete `uploads/test/` plus these four files in `uploads/2026-10/`:
   - `8d0bcf8dd5d373d2-393730d1.webp`
   - `8d0bcf8dd5d373d2-3ace2f7b.webp`
   - `8d0bcf8dd5d373d2-ceb80478.webp`
   - `b4e838c05dbd9c1c-db655356.webp`
3. **Not yet checked by hand:** highlight-to-comment inside the new pinboard design calls. The title text and text nodes were kept identical, so it should work. Try one highlight on a design intro and on an option description.
4. **Known minor polish:**
   - "+ Add an image" is 32px tall on phones.
   - The empty Moodboard is very quiet.
   - The phone composer grows when a file is picked.
   - Thumbnails load the full-size image.
   - The mood chip can wrap at 375px and covers cards while it is open.
   - The scribble on the invite and mark boards is mirrored but stays on the right side.
5. **Then the build itself.** Once the plan settles, start from the phases in `plan.json`. Phase 0 is "Prove the feeling" and Phase 1 is "The real walk".

## Other context files in the repo

- `GEMINI.md`: a short context note for another assistant (Antigravity/Gemini). It is git-ignored, so it exists only locally.
- `docs/BRAINSTORM-DIGEST.md`: what was said on the original call.
- `docs/DESIGN-BRIEF.md`: the visual direction.
- `docs/REVIEW-LAYER-SPEC.md`: how the review layer works and the page contract.
- `content/drafts/`: the three angle drafts the plan was synthesized from.
