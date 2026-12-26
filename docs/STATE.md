# STATE

Read this and `docs/MISTAKES.md` before each task. Update it after each task.

**Stage:** 3, build (Release 1) · **Design:** APPROVED and FROZEN · **Updated:** 26 Dec 2026

## Done
| Task | Evidence |
| --- | --- |
| S0 Audit and plan | Owner replied APPROVED on 26 Dec 2026 |
| P2 Release scope | Owner approved on 26 Dec 2026 |
| P3 Skeleton, database, middleware | Owner approved on 26 Dec 2026 |
| P4a Design system and public pages | Owner approved on 26 Dec 2026, with CR-1 and CR-2 |

## Waiting for approval
| Task | Evidence (run on 26 Dec 2026, local) |
| --- | --- |
| P5 Search-friendly public pages | Browser tests 68 of 68, including publish and unpublish showing at once after a signed refresh, and an injected script that runs without the policy and is blocked with it. Database 64 of 64, unit 66 of 66, API 9 of 9. Accessibility and SEO 100 on home, catalogue, course and creator pages. With the database stopped and the cache expired, home, course, creator and sitemap still answer 200; search answers 500 |

## Not finished
- `refreshCatalogue` is ready but nothing calls it yet. P10a calls it on publish and unpublish.
- No screen sets a creator's page address yet (CR-3).
- Contact form: P21a (CR-2). Testimonials and reviews: P11. Certificate check: P12a. Buy button and refund summary: P13a. Legal links: P20a.

## Not run
- Real phones, Safari and Firefox. Browser tests used Chromium only.
- Screen reader by a person, and Hindi pages.
- Hosted Supabase, deployed Edge Functions, load tests, hosting cost of pages made per visit.
- Google Search Console and a real search engine visit.
- Refresh with more than one web server. Each server may keep its own cache; check on the chosen host.

## Open issues
- CR-3 (creator page address) needs the owner's decision. See `docs/CHANGE_REQUESTS.md`.
- Page text for home, about and the four questions is a draft for the owner to check.
- Catalogue search scans course titles. Review the index when there are thousands of courses (P23b).
- The IP limit trusts the first `x-forwarded-for` address, which a caller may be able to fake. Check on staging and settle in P8. Per-user limits are not affected.
- Two-step sign-in is not enforced yet (P7). The last super_admin and own-role rules are not enforced yet (P6). No browser route can change roles today.
- Owner to answer Q7 (refund rule) before P13a, and Q9 (named people) before P32a. Q11 only if outside creators sell.
- High risks K1 to K5 in `DECISIONS.md` section 1.4.

## Next task
P6 (roles and permissions), after the owner approves P5.
