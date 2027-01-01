# DECISIONS

**Status: APPROVED and FROZEN** · approved by the owner on 26 Dec 2026
Changes need a Change Request (section 14). Approved so far: CR-1 to CR-4, in `CHANGE_REQUESTS.md`.

Approval accepted the defaults in section 15 for Q1 to Q6, Q8 and Q10. Q7 was answered on 1 Jan 2027. Still open: Q9 (named people) and Q11 (creator share, only if outside creators sell).

Sources: `docs/Academy-Master-Prompt.md` (the contract, "MP") and `docs/TASK_PROMPTS.md` (details, "TP").
R1, R2 and R3 are the releases defined in TP P2.

## 1. Audit

### 1.1 Repository and tools (checked 26 Dec 2026)
| Item | Result |
| --- | --- |
| Existing code | None. The repository held only the two prompt files |
| Default branch | No `main` yet. All work is on `claude/affectionate-cori-2wawpq` |
| Node / npm / pnpm / git / psql | 22.24.0 / 10.9.9 / 10.28.0 / 2.43.0 / 16.16 |
| Supabase CLI, Deno | Not installed. Needed from P3 |
| Docker | Installed, daemon not running. The local Supabase stack needs it |
| Build, tests, migrations, load, accessibility, security | NOT RUN (no app exists) |

### 1.2 Conflicts and proposed fixes
| # | Conflict | Proposed fix |
| --- | --- | --- |
| C1 | TP P3 puts `hooks`, `types` at the top of `src`; MP 5 keeps them inside features | Follow MP 5 |
| C2 | TP P3 creates every table at once; TP P2 says do not build ahead | Design all tables now, create each in the task that first uses it |
| C3 | TP says run in number order; MP 14 dependencies cross releases (P21 needs all of P17) | Split tasks by release (P17a, P17b) and build in dependency order |
| C4 | TP P19 acceptance needs P24 to P27, which come later | P19 uses the MP 14 check; the menu check moves to the P27 tasks |
| C5 | TP P1 fixes Vite and React Router; MP N1 and TP P5 need rendered HTML | MP replaces P1. See D1 |
| C6 | MP 8 puts rate limiting (3) before authentication (4); TP P23 wants limits per IP and per user | Step 3 limits by IP. The per-user limit runs at the start of step 5. Order unchanged |
| C7 | MP 8 puts the audit log (9) after the service (8), but a crash between them loses the record | The audit row is written in the same database transaction as the change. Step 9 records denied and failed attempts |
| C8 | MP is "Hindi-ready"; TP P30 adds Gujarati | Locale files accept any language. Only English is written until you ask |
| C9 | TP P2 puts exams in R2 but completion certificates in R1; both sit in P12 | P12a certificates (R1), P12b exams (R2) |
| C10 | TP P10 lists quiz, live-class and subscription options, which are R2 and R3 features | Hidden behind feature flags until their release |

Rule for anything found later: MP wins over TP, and the conflict is reported.

### 1.3 Gaps
| # | Gap | Proposed handling |
| --- | --- | --- |
| G1 | The ledger arrives in P15, but R1 already takes money | Create the ledger in P13a and post every sale from the first one |
| G2 | Creator payouts are R2. How R1 creators are paid is unstated | Earnings are recorded in R1 and stay unpaid until P14a. See Q1 |
| G3 | TP P2 places no release on P15, P18 sharing, P20, P22, P23, dashboards or hardening | Allocation proposed in TASKS.md |
| G4 | The Supabase hook that can lock out password sign-ins needs a Team or Enterprise plan ([docs](https://supabase.com/docs/guides/auth/auth-hooks)) | See risk K1 |
| G5 | Malware scanning is required but no service is named | Scanner adapter; files stay quarantined until clean. Provider chosen in P8 |
| G6 | "Verifiable" parental consent has no stated method | See Q2 |
| G7 | Penetration test, lawyer and CA reviews have no owner or budget | See Q9 |
| G8 | No target for learners, sales or course hours | Costs use the assumptions in section 11. See Q4 |
| G9 | Uploaded files may not be in database backups ([third-party source](https://simplebackups.com/blog/what-supabase-native-backup-doesnt-cover), not confirmed in official docs) | Separate file backup job in P30a |

### 1.4 Risks
| # | Severity | Risk | Control |
| --- | --- | --- | --- |
| K1 | High | Sign-in lockout can be bypassed by calling Supabase Auth directly, since its key is public | Test in P7: CAPTCHA and built-in limits on Auth, plus sign-in through our function. If bypass remains, choose the Team plan or accept the risk in writing |
| K2 | High | Tax treatment of creator sales is undecided, and TDS may arise when the creator is credited, before any payout | CA answers Q1 before P13a |
| K3 | High | Children's data without lawful parental consent | Under-18 sign-up stays blocked until the flow passes legal review |
| K4 | High | Session tokens readable by page scripts could be stolen through XSS | Strict content policy, sanitised HTML, short token life, two-step re-check for admin actions. Prove in P8 |
| K5 | High | Webhook replay or lost webhook | Unique event ID, idempotent handler, reconciliation every 15 minutes |
| K6 | Medium | Strict per-request content policy can conflict with pre-rendered pages | Nonce-based policy on every page, made per visit (CR-1) |
| K7 | Medium | Video cost grows with viewing | Adapter, spend alert, cost per learner report |
| K8 | Medium | SMS sender registration (DLT) and Razorpay account checks take outside time | Owner starts both during P3 to P8 |
| K9 | Medium | Screen recording cannot be fully prevented | Moving watermark; say so plainly to creators |
| K10 | Medium | Deletion requests conflict with invoice retention | Erase or anonymise the profile, keep the invoice for the legal period. Rule in P28a |

### 1.5 Assumptions (tell me if any is wrong)
- A1 "Traffic and routes" means website traffic and page routes, not vehicles. TP P23 asks for this check: Q8.
- A2 INR only. Prices shown include GST. The rate is a setting, not code.
- A3 Buyers are in India in R1. No international cards.
- A4 One academy, not a white-label product for several academies.
- A5 Complaint clocks run in real time, through weekends and holidays, and do not pause while waiting for the user.
- A6 A completion certificate needs every required lesson complete. A completed refund revokes it (owner, 1 Jan 2027).
- A7 super_admin can view everything but does not do daily admin work.
- A8 Legal documents are drafts marked "needs lawyer review".

## 2. Stack

| # | Decision | Reason |
| --- | --- | --- |
| D1 | **Next.js 16, App Router**, React, TypeScript strict | Renders public pages on the server for each visit, with course data in a short cache that is refreshed when a course changes (CR-1). `src/app` matches MP 5. 16.x is the line in active support ([policy](https://nextjs.org/support-policy)) |
| D2 | Tailwind, shadcn/ui, TanStack Query, React Hook Form, Zod | Set by MP |
| D3 | Supabase: Postgres, Auth, Storage, Edge Functions, in the Mumbai region | Set by MP; region is close to users. Availability to confirm when creating the project |
| D4 | Next.js only renders pages. **No business logic in Next.js** server actions or routes, except one signed "refresh this page" route | Keeps a single backend, as MP 7 and 8 require |
| D5 | Edge Functions call **one Postgres function per write** | A Postgres function is one transaction: change, ledger and audit row succeed or fail together |
| D6 | Host the site on Vercel Pro | Direct Next.js support. The free plan is non-commercial |
| D7 | pnpm, Vitest, Playwright, pgTAP; exact versions locked in P3 | One tool per test type |
| D8 | pg_cron for scheduled jobs, with a `jobs` table for retries | No extra service. Confirm on the chosen plan in P3 |

Alternatives considered: **Vite with a pre-render step** needs a custom rebuild for every course change; **React Router framework mode** is sound, but page refresh on publish would be ours to build; **Astro** would split the app into two systems.

## 3. Folder structure
```
src/app/(public) (auth) learn creator admin super    routes and guards only
src/app/api/revalidate                               signed page refresh
src/features/<module>/{components,hooks,services,schemas,types}
src/components/ui   src/lib   src/locales/{en,hi}
supabase/functions/_shared      middleware, adapters
supabase/functions/<action>     one per business action
supabase/migrations   supabase/seed   (seed: development only, made-up people)
tests/{unit,integration,e2e,db}
docs/
```
Modules: `identity, access, catalogue, authoring, learning, assessment, certificates, commerce, ledger, marketing, notifications, social, live, legal, support, traffic, reports`.

Direction is UI, hook, service, data access. Modules never import another module's tables or components, only its service. Lint rules enforce this from P3.

## 4. Data model

### 4.1 Rules for every table
- `id uuid`, `created_at`, `updated_at` (UTC). `deleted_at` where records matter.
- RLS enabled and default deny. A migration test fails if any table lacks it.
- Money is `bigint` paise, named `*_paise`. Rates are integer basis points, named `*_bps`.
- Foreign keys are indexed. Statuses are enums, and a trigger rejects invalid transitions.
- Browser clients may write directly only to: own notes, bookmarks, wishlist, notification preferences and basic profile fields. Every other write goes through an Edge Function.
- `audit_logs` and `ledger_entries` are insert-only. Corrections are new entries.
- PAN and bank details are encrypted in the Edge Function; the table holds ciphertext and the last 4 characters.

### 4.2 Release 1 tables
| Table | Main columns beyond the standard ones | Created in |
| --- | --- | --- |
| profiles | user_id, full_name, dob, state, locale, is_minor, creator_slug (CR-3) | P3 |
| roles, permissions, role_permissions | key, name, is_system; key `module.action`; pair | P3 |
| user_roles | user_id, role_id, expires_at, reason, granted_by | P3 |
| audit_logs | actor_id, action, entity, entity_id, before, after, ip, request_id | P3 |
| settings, feature_flags, jobs | key, value; key, enabled; kind, payload, run_at, attempts, status | P3 |
| idempotency_keys, rate_limits | key, user_id, action, request_hash, response; bucket, window_start, count | P3 |
| categories, courses | slug, name; creator_id, slug, category_id, status, published_version_id, regulated_topic, rating_avg | P3 |
| course_versions, sections, lessons, lesson_assets | version_no, title, outcomes, price_paise, validity_days, status; position; type, is_preview, required; kind, storage_key, scan_status | P3 |
| devices, sessions_log | user_id, label, last_seen_at, revoked_at; event, ip | P7 |
| parental_consents | child_id, guardian_contact, method, verified_at, withdrawn_at | P7 |
| creator_applications, kyc_documents | status, reason; kind, storage_key, status | P7 |
| video_assets | lesson_id, provider, provider_id, status, duration_s | P9 |
| course_reviews_admin | version_id, reviewer_id, decision, checklist, comments | P10a |
| enrollments, lesson_progress | user_id, course_id, version_id, source_order_item_id, expires_at, status; position_s, watched, watched_pct, completed_at; `lessons.origin_id` keeps progress when a new version is published | P11 |
| notes, bookmarks, wishlists, qa_threads, qa_posts, reviews | own-user records; lesson threads and replies; rating, body, status | P11; `wishlists` comes with the learner dashboard (P27a), which has its page |
| certificates | public_id, enrollment_id, user_id, course_id (one valid for each person and course), name_snapshot, course_snapshot, issued_at, revoked_at, revoke_reason, refunded (revoked by a refund, P27a) | P12a |
| orders, order_items | number, status, subtotal, discount, tax, total (paise), buyer_gstin; course, version, amounts | P13a |
| payments, payment_events | order_id, provider_id, status, amount; provider_event_id unique, payload_hash | P13a |
| refunds, invoices, credit_notes | order_id, amount, status, approver_id; sequential number, tax lines. Number counters are in `number_series`. No `storage_key`: the invoice is a page to print (CR-12) | P13a |
| ledger_accounts, ledger_transactions, ledger_entries, creator_earnings | code, kind; ref_type, ref_id; debit, credit (paise); shares, hold_until, status | P13a; `creator_earnings` waits for Q11 |
| templates, notifications, notification_preferences | event, channel, locale, body; dedupe_key unique, status, attempts; category, channel, enabled | P17a |
| policies, policy_acceptances, consents | kind, version, effective_at, body; user, version, ip; purpose, granted_at, withdrawn_at | P20a |
| data_requests, takedown_reports, incidents | kind, status, due_at; category, clock_due_at, status; severity, timeline | P20a |
| tickets, ticket_messages, ticket_files | number, category, priority, status, ack_due_at, resolve_due_at; body, is_internal; name, storage_key, scan_status (keeps the files that `create-ticket` takes) | P21a |
| content_checks | version_id, rule, result, reviewer_id | P22a |
| redirects | from_path, to_path, code | P23a |
| broken_links (CR-11) | path, count, last_seen_at | P23a |

### 4.3 Later tables
- **R2:** question_banks, questions, exams, exam_questions, attempts, answers, assignments, submissions (P12b); coupons, coupon_redemptions, commission_rules, payouts (P14a); tax_profiles, settlements (P15); push_tokens (P17b); social_links (P18a); ticket_ratings, canned_replies (P21b).
- **R3:** plans, subscriptions, mandates (P13b); affiliates, referrals, bundles, bundle_items (P14b); campaigns, banners, leads (P16); messages, broadcasts (P17c); social_posts (P18b); batches, batch_members, live_classes, attendance, organisations, seat_packs (P19); traffic_events (P23b).

Answer keys live in a separate table that no browser role can read. Full column definitions are written in each task's low-level design (MP 10).

### 4.4 State machines
| Record | Allowed transitions |
| --- | --- |
| User | pending > active; active <> suspended; active, suspended > banned; active > deletion_requested > active (cancelled) or deleted |
| Course version | draft > submitted > changes_requested > submitted; submitted > approved > published > unpublished > published; unpublished > archived |
| Order | created > pending > paid, failed, expired; failed > pending; expired > paid (late capture); paid > part_refunded > refunded; paid > refunded, disputed; disputed > paid, refunded |
| Refund | requested > approved, rejected; approved > processing > completed, failed; failed > processing |
| Ticket | new > acknowledged > assigned > in_progress <> waiting_user; in_progress > resolved > closed; resolved, closed > in_progress within 7 days |
| Attempt (R2) | in_progress > submitted, auto_submitted > graded > regraded |
| Payout (R2) | held > due > approved > paid, failed; failed > due |

## 5. Access rules
- `has_permission(user, permission)` is the only permission check, used by RLS and Edge Functions. Roles are data, never compared by name in code.
- `can_access(user, lesson)` checks free preview, enrolment, expiry and user state on every playback or file request. It reads live data, so suspension and expiry apply at once.
- Admin and super_admin need two-step sign-in. The database checks the session level, not only the screen.
- Nobody changes their own role. The last super_admin cannot be removed; a database trigger enforces both.

## 6. API contract
- `POST /functions/v1/<action>`, action names `verb-noun`, body JSON, versioned by a `v` field.
- Response: `{ok, data, error:{code,message}, requestId}`. Money actions need an `Idempotency-Key` header.
- Middleware order is MP 8, with C6 and C7.

Error codes:
| HTTP | Codes |
| --- | --- |
| 400 / 422 | BAD_REQUEST / VALIDATION_FAILED |
| 401 / 403 | UNAUTHENTICATED / FORBIDDEN, MFA_REQUIRED, CONSENT_REQUIRED |
| 404 | NOT_FOUND (also used when the record belongs to someone else) |
| 409 | INVALID_STATE, IDEMPOTENCY_CONFLICT, ALREADY_OWNED |
| 429 / 500 / 502 / 503 | RATE_LIMITED / INTERNAL / PROVIDER_ERROR / FEATURE_DISABLED |

Release 1 actions (every action can also return the common codes above):
| Action | Input | Output | Specific errors |
| --- | --- | --- | --- |
| sign-in | email, password, captchaToken? | session or MFA step | RATE_LIMITED (locked), UNAUTHENTICATED, FORBIDDEN (email not confirmed) |
| revoke-session | deviceId or all | count | NOT_FOUND |
| request-parental-consent / verify-parental-consent | guardian contact / token | status | INVALID_STATE |
| apply-creator / decide-creator | details, documents / id, decision, reason | status | INVALID_STATE |
| assign-role / revoke-role | userId, roleId, expiresAt?, reason | assignment | FORBIDDEN (own role, last super_admin) |
| create-role / update-role (CR-4) | name, cloneRoleId, reason / roleId, add, remove, reason | role / rights | FORBIDDEN (a held or owner role) |
| set-user-state | userId, state, reason | state | INVALID_STATE |
| save-course-draft / submit-course | version fields / versionId, and the creator's answers (P22a) | version | INVALID_STATE |
| decide-course / publish-course | versionId, decision, comments, content checks (P22a) / versionId | status | INVALID_STATE |
| unpublish-course (CR-8) | versionId, reason | status | INVALID_STATE |
| create-upload / complete-upload | lessonId, kind, name, size (for a support message: kind, name, size) / assetId | upload target / status | VALIDATION_FAILED |
| get-playback / get-file | lessonId / assetId, or versionId for a thumbnail (CR-7) | short-lived URL or token | FORBIDDEN |
| get-video-usage (CR-6) | none | stored, delivered, estimated cost, warning | FORBIDDEN |
| save-progress | lessonId, positionS, watched ranges, complete | progress | FORBIDDEN, INVALID_STATE (faster than time allows) |
| submit-review / post-question | courseId, rating, body / lessonId, body, threadId for an answer | record | FORBIDDEN (under 30% progress) |
| create-order | courseIds, billing, total shown (checked, never used as the price) | orderId, price lines, provider order | ALREADY_OWNED |
| verify-payment | orderId, provider ids, signature | order status | PROVIDER_ERROR |
| reconcile-payments | signed call from the database | counts | UNAUTHENTICATED |
| webhook-razorpay | signed provider event | acknowledged | UNAUTHENTICATED (bad signature) |
| request-refund / decide-refund | orderId, itemId, reason / refundId, decision, reason | refund | INVALID_STATE |
| verify-certificate | public_id | name, course, date, grade, status | NOT_FOUND |
| revoke-certificate | public_id, reason | status | INVALID_STATE |
| moderate-post (CR-13) | kind (review, question, answer), id, hide, reason | status | INVALID_STATE |
| set-consent / accept-policy | purpose, granted / policyId | record | NOT_FOUND |
| create-data-request / export-consents | kind / userId | request / file. Kind `erase` needs a sign-in of the last 15 minutes (P27a) | FORBIDDEN, UNAUTHENTICATED |
| save-policy / publish-policy (CR-8) | kind, body, material, start date / policyId | policy | INVALID_STATE |
| decide-report / decide-data-request (CR-8) | id, decision, reason | status | INVALID_STATE |
| save-incident (CR-8) | title, severity, status, time, details, checklist, note | incident | NOT_FOUND |
| send-emails (CR-9) | signed call from the database | counts | UNAUTHENTICATED, FEATURE_DISABLED |
| mark-read / unsubscribe (CR-9) | notificationId, or null for all / signed token | count / consent | NOT_FOUND |
| save-template / send-test (CR-9) | templateId, title, body / templateId | template / channel | INVALID_STATE |
| report-content | category, url, details, contact | reference, due time | RATE_LIMITED |
| create-ticket / reply-ticket / set-ticket-state | category, body, files / id, body / id, state | ticket | INVALID_STATE |
| set-flag / set-setting | key, value, reason | value | MFA_REQUIRED |
| save-redirect / delete-redirect (CR-11) | old and new address, 301 or 302, reason / id, reason | id | INVALID_STATE, NOT_FOUND |

Main purchase flow: `create-order` (server prices it) > Razorpay checkout > `verify-payment` checks the signature > the verified capture event marks the order paid > in one transaction: enrolment, ledger, invoice number, notification > course opens. If the event never arrives, reconciliation runs the same step.

## 7. Design tokens
Contrast was calculated, not judged by eye. Text pairs need 4.5:1 and input borders 3:1.

| Token | Light | Ratio on background | Dark | Ratio on background |
| --- | --- | --- | --- | --- |
| background / surface | #FBFCFB / #FFFFFF | n/a | #0F1716 / #172220 | n/a |
| foreground | #16211F | 16.06 | #E8EFED | 15.59 |
| muted text | #55625F | 6.19 | #A3B1AE | 8.19 |
| primary (teal) | #0F5C5C | 7.55 | #5CC4BE | 8.74 |
| text on primary | #FFFFFF | 7.76 on primary | #06201F | 8.18 on primary |
| accent (saffron) | #B45309 | 4.88 | #F5A95B | 9.28 |
| danger | #B3261E | 6.36 | #FF9A8F | 8.90 |
| success | #1B6E3C | 6.11 | #7BD39B | 10.08 |
| warning | #8A5A00 | 5.76 | #F0BE62 | 10.61 |
| input border | #7C8A87 | 3.50 | #7A8A87 | 5.04 |

- **Fonts:** Mukta for headings, Noto Sans with Noto Sans Devanagari for body. Self-hosted.
- **Type:** 14, 16 (body), 18, 20, 24, 30, 36 px. Line height 1.5 body, 1.25 headings.
- **Space:** 4, 8, 12, 16, 24, 32, 48, 64 px. **Radius:** 6 controls, 10 cards, full for badges.
- **Breakpoints:** 360 base, 640, 768, 1024, 1280 px. **Touch target:** 44 px minimum.
- **Focus:** 2 px primary ring with 2 px offset. Motion 150 to 200 ms, off when reduced motion is set.

## 8. Layouts and navigation
| Area | Path | Layout | Release 1 menu |
| --- | --- | --- | --- |
| Public | `/`, `/courses`, `/courses/[slug]`, `/creators/[slug]`, `/about`, `/contact`, `/verify` (form for a code), `/verify/[publicId]`, `/legal/[kind]`, `/grievance`, `/report`, `/unsubscribe` (CR-9) | Header, footer | Courses, Verify certificate, Help, Sign in |
| Sign-in | `/sign-in`, `/sign-up`, `/reset`, `/two-step`, `/parental-consent` | Single column | none |
| Buying | `/cart`, `/checkout`, `/orders/[id]/result` | Minimal header | none |
| Learner | `/learn` | Bottom tabs on phone, sidebar on desktop | Home, My courses, Certificates, Orders, Support, Settings |
| Player | `/learn/[course]/[lesson]` | Video first; curriculum as a sheet on phone | Lessons, Notes, Q&A, Files |
| Creator | `/creator` | Sidebar | Home, My courses, Students, Earnings, Profile and KYC (R1: without Earnings and KYC, see RELEASES.md) |
| Admin | `/admin` | Sidebar | Work queue, Users, Creators, Courses, Orders, Refunds, Tickets, Legal, Settings |
| SupAdmin | `/super` | Sidebar | Overview, Admins and roles, Audit log, Security, Switches |

Menus show only what the user may open. Later items are absent, not greyed out. Every path is in one typed registry with permission, flag, title and indexable. The Pricing page waits for subscriptions (R3).

## 9. Naming
| Thing | Rule | Example |
| --- | --- | --- |
| Tables / columns | plural snake_case / snake_case | `order_items.total_paise` |
| Files / components / hooks | kebab-case / PascalCase / `use` | `course-card.tsx`, `CourseCard`, `useCourse` |
| Permissions | `module.action` | `course.approve` |
| Edge Functions | verb-noun | `create-order` |
| Migrations | `YYYYMMDDHHMMSS_task_what.sql` | `..._p13a_orders.sql` |
| Translation keys | `module.screen.item` | `commerce.checkout.pay` |
| Numbers | order `OLA-O-`, ticket `OLA-T-`; invoice format from settings | `OLA-T-000123` |

API JSON uses camelCase, converted in the service layer.

## 10. Environments
Local (made-up data), staging and production are separate Supabase projects with separate keys. Production deploys need owner approval. Variables are listed in `.env.example`.

Where you enter values, never in chat or git:
- Site: Vercel, Project, Settings, Environment Variables.
- Edge Functions: Supabase, Project, Edge Functions, Secrets.
- Local: copy `.env.example` to `.env.local`, which git ignores.

## 11. Third-party services and monthly cost

**Estimates, not quotes.** Prices came from web searches on 26 Dec 2026 and must be rechecked before purchase. Exchange rate assumed at ₹90 per US dollar (not checked). Foreign suppliers' GST is excluded.

| Service | Proposed | Price found |
| --- | --- | --- |
| Backend | Supabase Pro, 2 projects | $25 with $10 compute credit, extra project $10: about $35 ([pricing](https://supabase.com/pricing.md), [example](https://supabase.com/docs/guides/platform/billing-on-supabase.md)) |
| Site hosting | Vercel Pro, 1 seat | $20, includes $20 usage credit ([docs](https://vercel.com/docs/plans/pro)) |
| Video | Bunny Stream without DRM (owner's choice, P9) | Asia delivery $0.03/GB, storage $0.03/GB used (the page is unclear), DRM $0.005 per licence ([docs](https://docs.bunny.net/stream/pricing.md)) |
| Email | Resend Pro | $20 for 50,000, then $0.90 per 1,000 ([docs](https://resend.com/pricing.md)) |
| SMS sign-in codes | MSG91 or similar | ₹0.25 plus 18% GST ([third party](https://echai.ventures/d2c/r/msg91-sms-pricing--t5-d2c-r063)) |
| Payments | Razorpay | 2% plus GST on the fee, 2.36% of domestic sales ([Razorpay](https://razorpay.com/pricing)). Marketplace split fee not found |
| CAPTCHA, error and uptime monitoring, malware scan, domain | Chosen in P7, P8, P30a | NOT CHECKED, excluded from totals |

Assumptions: 5 viewing hours per active learner per month, 0.675 GB per hour watched, 5 GB stored per course hour, 20 DRM licences per learner per month.

| Monthly | R1 | R2 | R3 |
| --- | --- | --- | --- |
| Active learners / course hours | 500 / 100 | 1,500 / 300 | 5,000 / 800 |
| Supabase and Vercel | $55 | $55 | $55 |
| Video delivery and storage | $66 | $197 | $626 |
| Email (50k / 50k / 250k) | $20 | $20 | $200 |
| **Subtotal in rupees** | **₹12,690** | **₹24,480** | **₹79,290** |
| SMS (2k / 10k / 30k) | ₹590 | ₹2,950 | ₹8,850 |
| **Total without DRM** | **about ₹13,300** | **about ₹27,400** | **about ₹88,100** |
| DRM, if wanted | + ₹4,500 | + ₹13,500 | + ₹45,000 |
| Payment fee on a ₹999 sale | ₹23.58 | ₹23.58 | ₹23.58 |

Excluded: extra database compute as load grows, WhatsApp, live-class provider, lawyer, CA, penetration test.

Video alternatives: **Cloudflare Stream** at $1 per 1,000 minutes delivered and $5 per 1,000 stored ([docs](https://developers.cloudflare.com/stream/pricing)) would be about $180 in R1; DRM support not confirmed. **VdoCipher** offers DRM and watermarking from India; pricing needs a quote.

## 12. Success measures (targets proposed, owner to set)
| Release | Measure |
| --- | --- |
| R1 | A learner signs up, pays, learns and verifies a certificate on a 360 px phone. Every payment matches an order, enrolment and invoice. No open critical or high finding |
| R2 | An exam finishes correctly through a disconnect. Payouts reconcile to the paise |
| R3 | A renewal and a cancellation both work unaided. Each sale shows its source |

## 13. Legal points used in the design (search results, not legal advice)
| Point | Used for | Still to confirm |
| --- | --- | --- |
| Main data-protection duties start mid-May 2027 ([13 May per one guide](https://chambers.com/articles/schools-coaching-centres-platforms-processing-children-s-data-are-you-compliant); TP says 14 May) | Build consent now, not later | Exact date; whether any education exemption covers us |
| Takedown: 3 hours for orders, 2 hours for intimate imagery, 36 hours for other urgent, 7 days for grievances ([summary](https://www.amsshardul.com/wp-content/uploads/2026/02/Legislative-Update-IT-Rules-Amendment.pdf)) | Clock settings in P20a | Whether we count as an intermediary |
| Stock price data must be at least 30 days old, from 1 July 2026 ([NSE copy](https://nsearchives.nseindia.com/content/circulars/COMP74156.pdf)) | P22a check | Wording of the circular |
| 0.1% TDS on platform sales, deducted at credit ([tax department slides](https://www.incometaxindia.gov.in/documents/d/guest/tds-tcs-recent-reforms-provisions-pdf)) | Ledger design, P15 | Sources disagree on the threshold (₹5 lakh or ₹50 lakh). CA to confirm |

## 14. Change Request template
Problem · Proposed change · Screens and tables affected · Migration · Risk · Owner's reply (APPROVED or REJECTED, date)

## 15. Open questions (most important first)
| # | Question | Default if you simply approve |
| --- | --- | --- |
| Q1 | Who sells in R1: only the academy, or outside creators too? In whose name is the invoice, and do you have a business entity and GSTIN? | Academy-owned courses only until a CA confirms; creators still work on their own courses |
| Q2 | Should under-18s join in R1? If yes, how is a parent verified? | Adults only in R1. The consent flow is built, but stays off until legal review |
| Q3 | Approve splitting P-tasks by release, with the ledger moved into R1? | Yes, as in TASKS.md |
| Q4 | Expected learners, course hours and monthly budget at launch? | The R1 column in section 11 |
| Q5 | Is mobile sign-in by SMS needed at launch? It needs DLT registration | Built in P7 behind a flag, on when registration is ready |
| Q6 | Is DRM needed, or are signed links and a moving watermark enough? | No DRM in R1; you decide in P9 |
| Q7 | Refund rules: how many days, and any progress limit? | Answered on 1 Jan 2027: within 30 days of paying and up to 30% watched |
| Q8 | Does "traffic and routes" mean the website only? | Yes |
| Q9 | Who are the grievance officer, lawyer, CA and penetration tester? | Needed before P32a |
| Q10 | Brand name, logo, colours and domain? | Name as given, tokens in section 7, no logo |
| Q11 | Creator's share of each sale? | None assumed. Needed before P13a if outside creators sell |
