# STATE

Read this and `docs/MISTAKES.md` before each task. Update it after each task.

**Stage:** 3, build (Release 1) · **Design:** APPROVED and FROZEN · **Updated:** 26 Dec 2026

## Done
| Task | Evidence |
| --- | --- |
| S0 Audit and plan | Owner replied APPROVED on 26 Dec 2026 |
| P2 Release scope | Owner approved on 26 Dec 2026 |
| P3 Skeleton, database, middleware | Owner approved on 26 Dec 2026 |

## Waiting for approval
| Task | Evidence (run on 26 Dec 2026, local) |
| --- | --- |
| P4a Design system and public pages | Browser tests 51 of 51 at 360 px (light and dark) and 1280 px, including an accessibility scan of 9 pages. Database 55 of 55, unit 60 of 60, API 9 of 9. Lighthouse accessibility 100 and SEO 100 on home, catalogue and course. With the database stopped, the catalogue answers 500 after 8 seconds with the error page |

## Not finished in P4a
- Contact form: waits for CR-2.
- Built later with the data they need: creator spotlight and pages (P5), sitemap (P5), testimonials and reviews (P11), certificate check (P12a), Buy button and refund summary (P13a), legal links (P20a).

## Not run
- Real phones, Safari and Firefox. Browser tests used Chromium only.
- Screen reader by a person, and Hindi pages.
- Hosted Supabase, deployed Edge Functions, load tests.

## Open issues
- CR-1 (script security) must be decided before P5. See `docs/CHANGE_REQUESTS.md`.
- Page text for home, about and the four questions is a draft for the owner to check.
- Catalogue search scans course titles. Review the index when there are thousands of courses (P23b).
- The IP limit trusts the first `x-forwarded-for` address, which a caller may be able to fake. Check on staging and settle in P8. Per-user limits are not affected.
- Two-step sign-in is not enforced yet (P7). The last super_admin and own-role rules are not enforced yet (P6). No browser route can change roles today.
- Owner to answer Q7 (refund rule) before P13a, and Q9 (named people) before P32a. Q11 only if outside creators sell.
- High risks K1 to K5 in `DECISIONS.md` section 1.4.

## Next task
P5 (search-friendly public pages), after the owner approves P4a and decides CR-1.
