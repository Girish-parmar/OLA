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
| P5 Search-friendly public pages | Owner approved on 26 Dec 2026, with CR-3 |

## Waiting for approval
| Task | Evidence (run on 26 Dec 2026, local) |
| --- | --- |
| P6 Roles and role assignment | API 28 of 28: every role against every role action, plus writes past the actions. Database 102 of 102: every role against all 42 rights, own role, last super_admin. Browser 80 of 80, unit 73 of 73. Checked once by hand: two super_admins removing each other at the same moment leaves one; the assign-role entry file starts under Deno and refuses a missing session and an unknown website |

## Not finished
- **P6: custom roles and saving the rights grid wait for CR-4.** The grid is read-only.
- Role change notices are queued as `notify_role_changed` jobs. P17a sends them.
- Admins may give ordinary roles through the API, but their screen for it comes with Users (P25a). With today's four roles that is only `user`.
- `refreshCatalogue` is ready but nothing calls it yet. P10a calls it on publish and unpublish.
- No screen sets a creator's page address yet (P9a or P10a).
- Contact form: P21a (CR-2). Testimonials and reviews: P11. Certificate check: P12a. Buy button and refund summary: P13a. Legal links: P20a.

## Not run
- Real phones, Safari and Firefox. Browser tests used Chromium only.
- Screen reader by a person, and Hindi pages.
- Hosted Supabase, deployed Edge Functions (browser tests ran the same handlers in the test process), load tests, hosting cost of pages made per visit.
- Google Search Console and a real search engine visit.
- Refresh with more than one web server. Each server may keep its own cache; check on the chosen host.

## Open issues
- CR-4 (custom roles) needs the owner's decision. See `docs/CHANGE_REQUESTS.md`.
- Page text for home, about and the four questions is a draft for the owner to check.
- Catalogue search scans course titles. Review the index when there are thousands of courses (P23b).
- The IP limit trusts the first `x-forwarded-for` address, which a caller may be able to fake. Check on staging and settle in P8. Per-user limits are not affected.
- **Do not use the role screens with real people before P7.** Two-step sign-in for admins, the sign-in page and session refresh do not exist yet.
- The first super_admin on staging and production must be added by hand in the database. Write the steps in P32a.
- A super_admin can give the creator role without the P7 approval and KYC check. An admin cannot.
- The owner should confirm the default rights in `docs/design/P6.md`: admins have no export rights.
- Owner to answer Q7 (refund rule) before P13a, and Q9 (named people) before P32a. Q11 only if outside creators sell.
- High risks K1 to K5 in `DECISIONS.md` section 1.4.

## Next task
CR-4 if approved (finish P6), then P7 (sign-in, two-step, sessions) after the owner approves P6.
