# TASKS

Approved by the owner on 26 Dec 2026. Full requirements for each task are in `docs/TASK_PROMPTS.md` under the P number. A letter marks the release part (P17a, then P17b).

- **Status:** `todo`, `doing`, `review`, `done`, `blocked`. Only the owner moves a task to `done`.
- **Order:** top to bottom. A task starts only when everything in "Depends on" is `done`.
- **Validation rules:** the main rules are here. The full field table (type, required, limits, format, permission, allowed state, error message) is written before each task's code, and enforced in UI, server and database.
- **Tables** are described in `docs/DECISIONS.md` section 4.

## Common rules (apply to every task)
| Field or action | Rule |
| --- | --- |
| IDs | uuid; a record belonging to someone else returns NOT_FOUND |
| Names / titles | trimmed, 2 to 120 characters, no control characters |
| Long text | up to 5,000 characters; HTML sanitised on the server |
| Email / mobile | lower-cased valid email, up to 254 / Indian mobile, stored as +91 and 10 digits |
| Money | integer paise, zero or more, calculated on the server |
| Dates | UTC; end after start |
| Reason (admin actions) | required, 10 to 500 characters |
| Files | allow-listed type checked by content, size limit, not downloadable until scanned clean |
| Lists | page size 20, maximum 100; sort by allow-listed columns |
| Unknown fields | rejected |

## Stage 0
| ID | Release | Module | Task | Depends on | Files/tables | Acceptance check | Validation rules | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| S0 | 0 | planning | Audit and plan | none | docs/*, CLAUDE.md, .env.example | Owner replies APPROVED | Every task row complete; anything unchecked marked | done |

## Release 1
| ID | Release | Module | Task | Depends on | Files/tables | Acceptance check | Validation rules | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P2 | 1 | planning | Confirm release scope, costs, success measures | S0 | docs/RELEASES.md | Scope approved by owner | Each release lists screens, tables, services, cost, measure | done |
| P3 | 1 | foundation | Project skeleton, core database, middleware, test setup | P2 | src/*, supabase/functions/_shared, identity and course tables (4.2) | Migrations run clean on an empty database; a user cannot read another's records | RLS on every table; invalid status changes rejected; seed people are made up | done |
| P4a | 1 | catalogue | Design system and public pages (home, catalogue, course, about, contact, errors) | P3 | src/components/ui, src/app/(public), features/catalogue | No sideways scroll at 360 px; Lighthouse accessibility and SEO 90+ | Filters allow-listed and kept in URL; no invented testimonials | done |
| P5 | 1 | catalogue | Pages made per visit (CR-1), creator pages, sitemap, refresh on publish | P4a | src/app/(public), api/revalidate, sitemap, robots | Raw HTML of a course page holds title, description, syllabus | Refresh request signed and under 5 minutes old; only published courses listed | done |
| P6 | 1 | access | Roles, permission matrix, role assignment | P3 | features/access; assign-role, revoke-role; roles, user_roles | Each role blocked from each forbidden action by direct API call | Reason required; expiry in future; not own role; last super_admin stays; admin cannot touch super_admin | done |
| P7 | 1 | identity | Sign-up, sign-in, two-step, sessions, entitlement, parental consent, creator onboarding | P6 | features/identity; sign-in, revoke-session, consent and creator functions; devices, parental_consents, kyc_documents | Expired access ends at once; lockout tested by calling Auth directly (K1) | Password 10+ characters; 5 failures lock 15 minutes; 2 devices; two-step for admins; date of birth in past; under 18 blocked without consent | done |
| P8 | 1 | security | Threat model, headers, encryption, file scanning, secret and dependency checks | P7 | _shared middleware, next config, CI, scanner adapter | One test per control; no secret in bundle or logs | PAN format checked, encrypted, masked; origin allow-list; body size limit; tokens never logged | review |
| P9 | 1 | learning | Video pipeline; owner chooses provider first | P7, P8 | video adapter; create-upload, get-playback; video_assets | Copied playback link fails outside the site; playback adapts on slow network | can_access before every token; token life 5 minutes or less to start; allow-listed video types; size limit set after provider choice | doing |
| P10a | 1 | authoring | Course builder, admin approval, versions | P9, P5 | features/authoring; save, submit, decide, publish functions; course_versions, sections, lessons, course_reviews_admin | Unapproved course never public, even by direct URL | Title 10 to 120; 1+ section and lesson; thumbnail 1280x720; document 50 MB; price 0 or 100+ paise; validity 1 to 3,650 days or lifetime; creator cannot approve own course | review |
| P20a | 1 | legal | Policy versions, consent, data requests, takedown with clocks, incident log | P7, P8 | features/legal; legal and report pages; policies, consents, data_requests, takedown_reports, incidents | Consent history exports; overdue clock alerts admin and super_admin | Consent unticked and per purpose; withdrawing as easy as giving; published version cannot be edited; clocks from settings | todo |
| P17a | 1 | notifications | In-app and email service, templates, retries, preferences | P7, P20a | features/notifications, email adapter; templates, notifications, notification_preferences | One event never sends twice; no marketing after opt-out | Unique dedupe key; template variables all present; security messages cannot be turned off; quiet hours 21:00 to 08:00 IST | todo |
| P22a | 1 | legal | Course claims and regulated-topic checks | P10a, P20a | features/authoring review; content_checks | Flagged course cannot publish without a named reviewer | Regulated tag required; ownership and AI declarations required; stock price data 30+ days old; testimonial needs stored consent | todo |
| P13a | 1 | commerce | Cart, checkout, one-time payment, invoice, refund request, ledger | P7, P10a, P17a, P20a | features/commerce, features/ledger, payment adapter; order, payment, refund, invoice and ledger tables | Replayed webhook creates no duplicate; altered price rejected; ledger balances to zero | Server prices only; signature checked; idempotency key required; GSTIN format; refund within paid amount; requester cannot approve own refund; invoice numbers without gaps | todo |
| P11 | 1 | learning | Course player, progress, notes, Q&A, reviews | P10a, P13a | features/learning; save-progress, submit-review; enrollments, lesson_progress, notes, reviews | Progress follows the user across devices | Complete at 90% watched; server rejects impossible watch time; review needs enrolment and 30% progress, one per course, rating 1 to 5 | todo |
| P12a | 1 | certificates | Completion certificate, public verify, revoke | P11 | features/certificates; verify, revoke functions; certificates | Revoked certificate shows as revoked | All required lessons complete; unguessable ID; verify shows only name, course, date, grade, status; verify rate limited | todo |
| P21a | 1 | support | Basic tickets, public contact form (CR-2), grievance page, deadlines | P17a, P20a | features/support; ticket functions; tickets, ticket_messages | User sees only own tickets and never internal notes; clocks right over weekends | Category required; public form rate limited; body 20 to 5,000; 5 files at most; acknowledge in 24 hours, resolve in 7 days; reopen within 7 days | todo |
| P23a | 1 | traffic | Route registry and guards, redirects, rate limits, switches | P6, P4a | features/traffic, route registry; redirects, rate_limits, feature_flags | Admin URL denied to a user; limit returns 429 | Redirect internal, 301 or 302, no loops; tighter limits for sign-in, code and verify; switches need reason and two-step | todo |
| P27a | 1 | reports | Learner dashboard | P11, P12a, P13a, P21a | src/app/learn | First lesson two clicks after payment; every menu item works | Own records only; account deletion needs re-sign-in | todo |
| P26a | 1 | reports | Creator dashboard | P10a, P11, P13a | src/app/creator | Changing an ID reveals nothing of another creator | Own courses only; student email and mobile hidden | todo |
| P25a | 1 | reports | Admin dashboard and work queue | P21a, P22a, P13a, P23a | src/app/admin | Every queue item completes without database access; every menu item works | Export needs permission and is audited; bulk action needs preview and confirm; suspend needs reason | todo |
| P24a | 1 | reports | SupAdmin dashboard | P25a | src/app/super | Totals match reports | Read-only views; personal data masked; controls need two-step and reason | todo |
| P28a | 1 | commerce | Difficult cases for R1; rules shown first | P13a, P12a, P20a | commerce, legal, identity modules | Each case has a rule, admin action and test | Owner approves each rule; invoices kept after deletion; first super_admin created once only | todo |
| P29a | 1 | security | Alerts, second approval, incident playbook | P8, P13a, P24a | alerts jobs, docs/runbooks | Practice incident recorded | Large-refund limit from settings; second approver is a different person; re-verify before changing email or bank | todo |
| P30a | 1 | operations | File backup, spend alerts, provider fallback | P9, P17a, P13a | jobs, docs/runbooks | Failure plan and cost limit for every service | Limit is a positive amount; alerts at 50, 80 and 100% | todo |
| P31a | 1 | testing | Security review and full test of R1 | P24a, P25a, P26a, P27a, P28a, P29a, P30a | tests/*, findings report | No open critical or high finding | Every role against every permission; anything not run marked NOT RUN | todo |
| P32a | 1 | operations | Launch R1 | P31a | CI, deployment, handover guides | Restore from backup performed and recorded | Independent penetration test done; legal pages reviewed; test data removed; owner enters live keys | todo |

## Release 2
| ID | Release | Module | Task | Depends on | Files/tables | Acceptance check | Validation rules | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P17b | 2 | notifications | SMS, WhatsApp and web push | P32a | channel adapters; push_tokens, templates | No marketing after opt-out on any channel | DLT template ID required for SMS; separate opt-in per channel | todo |
| P12b | 2 | assessment | Question bank, exams, assignments, graded certificates | P32a, P17b | features/assessment; exam tables (4.3) | Changing the device clock gives no extra time | Server timer; save every 10 seconds; answers never sent before submission; pass mark 0 to 100; attempts 1+; CSV errors listed by row | todo |
| P14a | 2 | commerce | Coupons, creator payouts, reports | P32a | features/commerce; coupons, commission_rules, payouts | Totals reconcile to the paise | Percent 1 to 100; code 4 to 20 characters; limits cannot be passed by parallel use; total never below zero; paid needs a reference | todo |
| P15 | 2 | ledger | Tax and creator settlement; CA confirms | P14a | features/ledger; tax_profiles, settlements | Ledger balances for any date range | Rates and thresholds from settings with dates; PAN and GSTIN checked; negative balance carried forward | todo |
| P18a | 2 | social | Sharing and profile links | P32a | features/social; social_links | Shared course shows right title and image | Allow-listed https networks; no tracking before consent | todo |
| P21b | 2 | support | Full agent desk, escalation, help articles | P32a | features/support; canned_replies, ticket_ratings | Breach escalates agent, admin, super_admin | Merge only same user's tickets; rating 1 to 5, once | todo |
| P24b | 2 | reports | Extend all four dashboards for R2 | P12b, P15, P18a, P21b | dashboard routes | Totals match reports; every menu item works | Same access rules as P24a to P27a | todo |
| P28b | 2 | assessment | Difficult cases: exam outage, wrong answer key, payout after refund | P12b, P15 | assessment and ledger modules | Each case has a rule, admin action and test | Re-grade keeps old result; time credit needs reason; bank change holds payout 72 hours | todo |
| P31b | 2 | testing | Security review and test of R2, 500-student exam load | P24b, P28b | tests/* | No open critical or high finding; load result reported | Same as P31a | todo |
| P32b | 2 | operations | Launch R2 | P31b | deployment, runbooks | Rollback and restore checked | Same as P32a | todo |

## Release 3
| ID | Release | Module | Task | Depends on | Files/tables | Acceptance check | Validation rules | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P13b | 3 | commerce | Subscriptions and Pricing page | P32b | features/commerce; plans, subscriptions, mandates | Expired subscription loses access; cancel takes two clicks | Price change needs notice; reminder before debit; retries and grace from settings | todo |
| P14b | 3 | commerce | Affiliates and bundles | P32b | affiliates, referrals, bundles | Totals reconcile to the paise | No self-referral; 30-day attribution; offer end time real and enforced | todo |
| P16 | 3 | marketing | Banners, leads, campaigns | P32b | features/marketing; campaigns, banners, leads | Expired banner disappears; each sale shows its source | Labelled "Ad"; consent unticked; not targeted under 18; approval needed | todo |
| P17c | 3 | notifications | Broadcasts and moderated messages | P32b | messages, broadcasts | Opted-out users excluded; no duplicate sends | Recipient count confirmed; daily limit; report button | todo |
| P18b | 3 | social | Social planner | P16 | features/social; social_posts | Unapproved post is never published | Future schedule; official APIs only; caption limit per network | todo |
| P19 | 3 | live | Live classes and bulk seats | P17c | features/live; batch, class, attendance and seat tables | Booked class sends reminder and records attendance | Seat limit holds under parallel booking; end after start; learner consents before employer sees progress | todo |
| P23b | 3 | traffic | Consent-based analytics, funnel, caching review | P16 | features/traffic; traffic_events | Nothing recorded before consent | No personal data in events; retention from settings | todo |
| P24c | 3 | reports | Extend all four dashboards for R3 | P13b, P14b, P18b, P19, P23b | dashboard routes | Totals match reports; every menu item works | Same access rules as P24a to P27a | todo |
| P28c | 3 | commerce | Difficult cases: partial bundle refund, subscription price change | P13b, P14b | commerce module | Each case has a rule, admin action and test | Owner approves each rule | todo |
| P31c | 3 | testing | Security review and test of R3 | P24c, P28c | tests/* | No open critical or high finding | Same as P31a | todo |
| P32c | 3 | operations | Launch R3 | P31c | deployment, runbooks | Rollback and restore checked | Same as P32a | todo |
