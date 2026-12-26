# STATE

Read this and `docs/MISTAKES.md` before each task. Update it after each task.

**Stage:** 3, build (Release 1) · **Design:** APPROVED and FROZEN · **Updated:** 26 Dec 2026

## Done
| Task | Evidence |
| --- | --- |
| S0 Audit and plan | Owner replied APPROVED on 26 Dec 2026 |
| P2 Release scope | Owner approved on 26 Dec 2026 |

## Waiting for approval
| Task | Evidence (run on 26 Dec 2026, local database) |
| --- | --- |
| P3 Skeleton, database, middleware | Migrations and seed load on an empty database. Database tests 37 of 37, unit 38 of 38, API 9 of 9. Type checks, lint and build pass. Security test fails, as it should, when an unprotected table is added. `pnpm audit --prod`: no known vulnerabilities |

## Not run
- Migrations on a hosted Supabase project (staging does not exist yet).
- Middleware inside a deployed Edge Function. It was tested in Node with the real local database, and type-checked with Deno.
- Browser, mobile, accessibility and load tests. There are no real screens yet.

## Open issues
- The IP limit trusts the first `x-forwarded-for` address, which a caller may be able to fake. Check on staging and settle in P8. Per-user limits are not affected.
- Two-step sign-in is not enforced yet (P7). The last super_admin and own-role rules are not enforced yet (P6). No browser route can change roles today.
- Owner to answer Q7 (refund rule) before P13a, and Q9 (named people) before P32a. Q11 only if outside creators sell.
- High risks K1 to K5 in `DECISIONS.md` section 1.4.

## Next task
P4a (design system and public pages), after the owner approves P3.
