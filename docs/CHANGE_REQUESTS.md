# CHANGE REQUESTS

The design in `DECISIONS.md` is frozen. Only the owner approves a change here.

## CR-1 Script security on public pages · APPROVED
- **Problem:** Risk K6 planned a hash-based script policy on pre-rendered pages. Tested in P4a: it does not work. Next.js puts 12 to 13 small inline scripts in each page, and a strict policy blocks all of them, so the page loses its interactive parts. The one-time codes (nonces) that would allow them need the page to be made per request.
- **Proposed change:** Make public pages on the server for each visit, with a nonce, and keep course data in a short cache. The master prompt (N1) allows "server-rendered or pre-rendered". Search engines still get full HTML, and P5 refreshes the data cache instead of the page.
- **Alternative:** Keep pre-rendering and allow inline scripts on public pages. It is a little faster, but the public and signed-in pages share one address, so a script injected on a public page could reach a signed-in user's session (risk K4).
- **Screens and tables affected:** all public pages; no tables. **Migration:** none.
- **Risk:** each visit uses server time, so hosting cost rises with traffic (amount NOT CHECKED), and public pages stop working if the site server or database is down for longer than the cache. The catalogue already works this way and scored 96 to 100 for speed.
- **Owner's reply:** APPROVED, pages made per visit, 26 Dec 2026

## CR-2 Contact form moves to P21a · APPROVED
- **Problem:** The P4a row asks for a rate-limited contact form, but the frozen design has no table or action to receive a message. Email arrives in P17a and tickets in P21a.
- **Proposed change:** Build the form once, in P21a, as the public ticket form. Until then the Help page says the form is coming. The site is not public before then.
- **Screens and tables affected:** `/contact`; no new tables. **Migration:** none.
- **Risk:** none before launch, because P21a comes before P32a.
- **Owner's reply:** APPROVED, build in P21a, 26 Dec 2026

## CR-3 One new profile field for creator page addresses · WAITING FOR OWNER · decide with P5
- **Problem:** The frozen design has the page `/creators/[slug]`, but the `profiles` table has no slug to find a creator by. Using the internal user ID in the address would show it to the public.
- **Change, built in P5 on the working branch only:** add `profiles.creator_slug` (optional, unique, set by the server only). A creator has no public page until it is filled in.
- **Screens and tables affected:** creator page, course page, home, sitemap; `profiles`. **Migration:** one new empty column. No data is changed or removed.
- **Risk:** low. A creator's full name becomes public with their page. The name was already shown on their courses. P9a or P10a must let staff set the address.
- **If refused:** remove the column and the creator pages before P5 is done.
- **Owner's reply:**
