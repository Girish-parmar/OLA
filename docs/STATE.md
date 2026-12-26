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
| P6 Roles and role assignment, with custom roles (CR-4) | API 37 of 37: every role against every role action, plus writes past the actions. Database 123 of 123. Browser 83 of 83, unit 73 of 73. Checked once by hand earlier: two super_admins removing each other at the same moment leaves one |

## Not finished
- **P7 is in progress.** Part 1 is built: sign-up, email check, sign-in with lockout, password reset, sign-out, age check, session refresh. Run on 26 Dec 2026, local: browser 89 of 89, database 135 of 135, API 44 of 44, unit 83 of 83.
- P7 NOT RUN: the CAPTCHA widget and its content policy (no key yet), hosted Supabase settings, real email delivery, an expired session being renewed.
- Custom roles cannot be renamed or deleted. Say if you need that (a new change request).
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
- Page text for home, about and the four questions is a draft for the owner to check.
- Catalogue search scans course titles. Review the index when there are thousands of courses (P23b).
- The IP limit trusts the first `x-forwarded-for` address, which a caller may be able to fake. Check on staging and settle in P8. Per-user limits are not affected.
- **Do not use the role screens with real people before P7.** Two-step sign-in for admins, the sign-in page and session refresh do not exist yet.
- The first super_admin on staging and production must be added by hand in the database. Write the steps in P32a.
- A super_admin can give the creator role without the P7 approval and KYC check. An admin cannot.
- The owner should confirm the default rights in `docs/design/P6.md`: admins have no export rights.
- Owner to answer Q7 (refund rule) before P13a, and Q9 (named people) before P32a. Q11 only if outside creators sell.
- High risks K1 to K5 in `DECISIONS.md` section 1.4.
- **K1 stays open until CAPTCHA is switched on in hosted Supabase Auth.** The owner accepted on 26 Dec 2026 that direct calls are then slowed, not locked.
- Do not open sign-up to real people before the privacy notice and consent (P20a).
- K1 tested on 26 Dec 2026 (local): 12 wrong passwords sent straight to Supabase Auth, then the right one signed in. There is no lockout there.

## Next task
P7 part 2 (two-step sign-in). Parts 3 (devices) and 4 (`can_access`) follow. See `docs/design/P7.md`.
