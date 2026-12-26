# Online Learning Academy: build prompt series

Dec 26, 2026 · @Girish

## How to use this series

Run these 32 prompts in number order, one at a time, in Lovable, Claude Code or a similar AI builder. Paste the prompt from the Master prompt tab first (it replaces P1), and again whenever you start a new session. P2 splits the work into releases, so where a prompt covers a later release, build only the current part. Test each prompt’s acceptance checks before moving on.

Assumptions to change if needed: India first, prices in INR, Razorpay payments, English with Hindi-ready text, and a React + Supabase stack. SupAdmin is treated as the platform owner who observes everything and appoints Admins.

| Phase | Prompts | Your modules and roles |
| --- | --- | --- |
| 1. Plan and foundation | P1 to P5 | Base for all modules |
| 2. Access and security | P6 to P8 | Rights and roles (8), access (10) |
| 3. Learning core | P9 to P12 | Content and course (1), exams and certificates (9) |
| 4. Payments and settlement | P13 to P15 | Sales (2) |
| 5. Marketing, communication, live classes | P16 to P19 | Advertisement (2), notification (3), social media (4) |
| 6. Legal, support and traffic | P20 to P23 | Legal (5), helpdesk (6), traffic and routes (7) |
| 7. Role dashboards | P24 to P27 | SupAdmin, Admin, Creator, User |
| 8. Hardening and launch | P28 to P32 | All modules |

## Phase 1: Plan and foundation

### P1. Master context

```text
You are a senior full-stack architect. We are building "Online Learning Academy", a multi-role web platform to create, sell and deliver courses, exams and certificates.

ROLES
- super_admin: platform owner; observes everything, appoints admins, controls global switches.
- admin: daily management of users, content approval, sales, support, legal.
- creator: builds courses, exams and assignments; sees own students and earnings.
- user: browses, buys or subscribes, learns, takes exams, gets certificates.

STACK
React + TypeScript + Vite, Tailwind, shadcn/ui, React Router, TanStack Query, React Hook Form + Zod. Supabase (Postgres, Auth, Storage, Edge Functions, Realtime). Razorpay for payments. Transactional email provider behind one adapter.

RULES FOR EVERY TASK
1. Row Level Security on every table. Never rely on hiding UI for security.
2. Secrets only in Edge Function environment variables, never in frontend code.
3. Money is stored as integer paise. Times are stored in UTC and shown in Asia/Kolkata.
4. Every table has id (uuid), created_at, updated_at; soft delete with deleted_at where records matter.
5. Every admin or money action writes to audit_logs (actor, action, entity, before, after, ip, time).
6. Every screen has loading, empty, error and permission-denied states.
7. Mobile first from 360 px; keyboard accessible; WCAG 2.1 AA contrast.
8. All UI text goes through a translation file (en now, hi later).

WORKING STYLE
Before coding, list the files and tables you will change. Build only what the current task asks. After coding, give the migration SQL, the manual test steps and anything left unfinished. Ask if a requirement is unclear.

Reply "Context loaded" and wait for the next task.
```

### P2. First release scope

```text
TASK: Split the build into releases and do not build ahead.

RELEASE 1: sign-in and roles, course builder, player, one-time purchase, invoice, refund request, completion certificate, basic tickets, legal pages and consent.
RELEASE 2: exams and assignments, coupons, notifications on more channels, creator payouts.
RELEASE 3: subscriptions, affiliates, campaigns, social planner, live classes.

For each release list screens, tables, third-party services, monthly cost estimate with assumptions, and the success measure. Ask me to confirm before starting.
```

### P3. Database and project skeleton

```text
TASK: Create the project skeleton and core database.

FOLDERS: src/{app,features/<module>,components/ui,lib,hooks,types,locales}; supabase/{migrations,functions}.

TABLES (with keys, indexes, enums and RLS enabled):
- Identity: profiles, roles, permissions, role_permissions, user_roles, sessions_log, audit_logs
- Learning: categories, courses, course_versions, sections, lessons, lesson_assets, enrollments, lesson_progress, reviews
- Assessment: question_banks, questions, exams, exam_questions, attempts, answers, assignments, submissions, certificates
- Commerce: plans, subscriptions, orders, order_items, payments, refunds, coupons, invoices, creator_earnings, payouts
- Outreach: campaigns, banners, leads, affiliates, referrals, notifications, notification_preferences, templates, messages, social_links
- Governance: policies, policy_acceptances, consents, data_requests, takedown_reports, tickets, ticket_messages, redirects, traffic_events, feature_flags, settings, incidents
- Extras: batches, batch_members, live_classes, attendance, wishlists, notes, bookmarks, qa_threads, kyc_documents, devices, bundles, commission_rules

Also create: generated TypeScript types, seed data (1 super_admin, 1 admin, 2 creators, 5 users, 3 courses), and .env.example.

ACCEPTANCE: migrations run on an empty database; a user cannot read another user's orders, attempts or tickets through the API.
```

### P4. Design system and public pages

```text
TASK: Build the design system and public website.

DESIGN: tokens for colour, type, spacing and radius; light and dark themes; components for button, input, table with sort/filter/pagination, modal, toast, tabs, badge, stepper, file uploader, chart card.

PUBLIC PAGES
- Home: hero with search, categories, featured and new courses, creator spotlight, testimonials from real approved reviews only, FAQ, footer with legal links.
- Catalogue: filters (category, level, language, price, rating), sort, pagination; filters kept in the URL.
- Course detail: title, outcomes, syllabus with free-preview lessons, creator, price, validity, refund summary, reviews, sticky Buy button.
- About, Contact, Pricing, Verify Certificate, 404, 500, maintenance.

SEO: per-page title and description, Open Graph, sitemap.xml, robots.txt, Course structured data, readable slugs.

ACCEPTANCE: no horizontal scroll at 360 px; Lighthouse accessibility and SEO 90 or above.
```

### P5. Search-friendly public pages

```text
TASK: Make home, catalogue, course and creator pages readable by search engines without running client JavaScript.

Use server rendering or pre-rendering supported by this stack; if this builder cannot do it, explain the options and costs before changing anything. Regenerate a page and the sitemap when a course is published or unpublished.

ACCEPTANCE: the raw HTML of a course page contains its title, description and syllabus.
```

## Phase 2: Access and security

### P6. Rights and role assignment (module 8)

```text
TASK: Build role-based access control.

PERMISSION NAMES: module.action, e.g. course.create, course.approve, order.refund, user.suspend, ticket.assign, policy.publish. Actions: view, create, edit, delete, approve, export, assign.

DEFAULT RIGHTS
- super_admin: all view and export rights; assign/revoke admin; feature flags; emergency switches.
- admin: manage users, creators, courses, sales, tickets, notifications, legal drafts. Cannot create or edit a super_admin.
- creator: create/edit own courses, exams, assignments; view own students and earnings.
- user: view catalogue, buy, learn, attempt, raise tickets, manage own profile.

SCREENS
- Role list; create custom role (e.g. Support Agent, Finance, Moderator) by cloning one.
- Permission matrix grid (roles x permissions) with search and a change preview before save.
- Assign role to a user with optional expiry date and a required reason.

RULES: enforce with a has_permission(user, permission) SQL function used by RLS and Edge Functions; nobody changes their own role; the last super_admin cannot be removed; every change is audited and notified.

ACCEPTANCE: a test proves each role is blocked from each forbidden action by direct API call.
```

### P7. Access management (module 10)

```text
TASK: Build authentication, sessions and content entitlement.

SIGN-UP AND SIGN-IN: email + password with verification, mobile OTP, Google sign-in; forgot password; CAPTCHA after repeated failures; lockout after 5 failures for 15 minutes.
2-STEP VERIFICATION: required for super_admin and admin (authenticator app), optional for others; recovery codes.
AGE: collect date of birth; under 18 goes to a parental-consent flow before any personal processing beyond sign-up, with no behavioural tracking or targeted ads.
CREATOR ONBOARDING: application, KYC document upload to a private bucket, admin approve/reject with reason.
SESSIONS: device list, sign out one or all; limit a user to 2 active devices; idle timeout for admins 30 minutes.
ENTITLEMENT: one function can_access(user, lesson) checking free preview, purchase, subscription status, expiry, batch dates and suspension. Videos (P9 playback tokens) and files (short-lived signed URLs) are served only after this check.
USER STATES: pending, active, suspended, banned, deletion_requested; each with an allowed-actions table.

ACCEPTANCE: an expired subscription loses access immediately; a copied video link stops working after expiry.
```

### P8. Application and data security

```text
TASK: Harden the platform and keep these rules for all later work.

THREAT MODEL first: list assets (personal data, KYC, payments, videos, exam answers, admin accounts), attackers and controls. Show it to me.
BROWSER: Content Security Policy, HSTS, secure headers, sanitise all user-written HTML, protect session tokens from script theft, CSRF protection wherever cookies are used.
SERVER: validate every input with a schema; service-role key only in server functions; CORS allowlist; block server-side requests to internal addresses.
DATA: encrypt PAN, KYC and bank fields; private buckets; mask in screens and logs; never log passwords, OTPs or tokens; no card data stored.
FILES: allow-list types, check real content, size limits, malware scan before anyone can download.
SECRETS: separate per environment, rotation steps, secret scanning in CI.
SUPPLY CHAIN: lock dependency versions, automatic vulnerability alerts.

ACCEPTANCE: a test for each control; nothing secret appears in the browser bundle or logs.
```

## Phase 3: Learning core

### P9. Video pipeline

```text
TASK: Set up managed video streaming.

Compare two or three video hosting services on current price, India delivery, signed playback and DRM. After I choose: resumable upload, automatic transcoding to adaptive HLS, thumbnails, captions, short-lived playback tokens issued only after can_access, domain restriction, moving email watermark, usage and cost dashboard with alerts.
State honestly that screen recording cannot be fully prevented.

ACCEPTANCE: playback adapts on a slow connection; a copied playback link fails outside the site.
```

### P10. Course authoring (module 1)

```text
TASK: Build the creator course builder and approval workflow.

STEPS (autosave on each): 1 Basics (title, subtitle, category, level, language, outcomes, prerequisites, thumbnail 1280x720). 2 Curriculum (sections and lessons, drag to reorder). 3 Lessons (video, PDF, article, slides, quiz, live-class link). 4 Price and validity (free, one-time, subscription; lifetime or N days). 5 Preview and submit.
UPLOADS: resumable; video through the P9 pipeline, documents up to 50 MB; check file type by content; virus scan hook; progress bar and retry.
WORKFLOW: draft > submitted > changes_requested or approved > published > unpublished > archived. Admin review screen with checklist (quality, copyright declaration, pricing) and line comments.
VERSIONING: edits to a published course create a new version; students keep the current one until approval.

ACCEPTANCE: an unapproved course never appears publicly or by direct URL.
```

### P11. Learning experience (module 1)

```text
TASK: Build the student course player.

PLAYER: curriculum sidebar, resume from last second, speed 0.75x to 2x, captions, keyboard shortcuts, next lesson.
PROGRESS: a lesson completes at 90% watched or on "mark complete"; course percentage updates live.
TOOLS: timestamped private notes, bookmarks, resource downloads, Q&A thread per lesson with creator replies.
PROTECTION: P9 playback tokens and moving email watermark, download off unless the creator allows it.
REVIEWS: only enrolled users with 30% progress; one per course; report button; admin moderation.

ACCEPTANCE: progress follows the user from phone to laptop.
```

### P12. Exams, assignments, certification (module 9)

```text
TASK: Build assessment and certification.

QUESTION BANK: single choice, multiple choice, true/false, numeric, short and long answer; difficulty, topic, marks, explanation; CSV import with an error report.
EXAM SETTINGS: duration, pass mark, attempts allowed, negative marking, random selection by difficulty, shuffle, start/end window, result visibility.
TAKING: server-side timer; autosave every 10 seconds; resume after disconnect; auto-submit at time end; question palette; tab-switch count logged and shown to the student as a rule beforehand.
GRADING: objective auto-graded on the server; answer keys never sent to the browser before submission; written answers and assignments graded by rubric with feedback; re-check request.
ASSIGNMENTS: due date, file types, late policy, resubmission.
CERTIFICATE: issued when completion and pass rules are met; PDF with name, course, date, grade, unique ID and QR; public verify page showing only those fields; revoke with reason.

ACCEPTANCE: changing the device clock gives no extra time; a revoked certificate shows as revoked.
```

## Phase 4: Payments and settlement

### P13. Checkout and payments (module 2)

```text
TASK: Build cart, checkout and Razorpay payments (test mode).

FLOW: cart > coupon > billing details (GSTIN optional) > price breakdown with tax > pay > success or failure page.
SERVER: create the order and calculate price in an Edge Function; never trust browser amounts; verify the payment signature; handle webhooks idempotently; enrol only after a verified capture; reconcile pending orders every 15 minutes.
SUBSCRIPTIONS: monthly, quarterly, yearly plans; gateway mandate flow for renewals; pre-debit reminder, failed-payment retries, grace period, cancel at period end in two clicks.
INVOICES AND REFUNDS: sequential GST invoice PDF, credit note on refund; refund request > finance approval > gateway refund > access removed. Tax rates come from settings.

ACCEPTANCE: a replayed webhook creates no duplicate enrolment or invoice; a tampered price is rejected.
```

### P14. Coupons, affiliates and creator payouts (module 2)

```text
TASK: Build sales tools.

COUPONS: flat or percent, cap, minimum order, date window, total and per-user limits, course/category scope, first purchase only.
BUNDLES AND OFFERS: bundle pricing, time-limited offer with a real end time (no fake countdowns).
AFFILIATES: referral link, 30-day attribution, commission rules, fraud flags for self-referral.
EARNINGS: per sale show gross, tax, gateway fee, platform share, creator share; refund window hold; monthly payout statement; admin marks paid with reference.
REPORTS: revenue by day, course, creator, coupon; CSV export.

ACCEPTANCE: order totals, earnings and payouts reconcile to the paise.
```

### P15. Tax and creator settlement

Confirm these with a chartered accountant. E-commerce operators deduct income-tax TDS at [0.1% on participants’ sales](https://www.taxaj.com/learn/tds-on-ecommerce-payments-194o/), with a ₹5 lakh exemption for some individual sellers, now under section 393 of the 2025 Act. GST tax collected at source [may also apply at 0.5%](https://clevercoins.org/?p=16513).

```text
TASK: Add tax-ready creator settlement.

Collect creator PAN and GSTIN securely; configurable TDS and TCS rates, thresholds and exemptions; a double-entry ledger for every sale, fee, tax, refund and payout; split settlement through the payment gateway's marketplace product; hold period; negative balance carried forward after a refund; monthly statements and accountant exports.

ACCEPTANCE: the ledger balances to zero difference for any date range.
```

## Phase 5: Marketing, communication and live classes

### P16. Advertisement and campaigns (module 2)

```text
TASK: Build advertisement management.

BANNERS: slot (home hero, catalogue, player sidebar), image desktop/mobile, link, schedule, priority, audience, cap per user per day.
LEADS: landing page builder with form, consent checkbox (unticked), UTM capture, lead status pipeline and owner.
CAMPAIGNS: goal, budget, channel, UTM set, dates; report impressions, clicks, leads, sales, revenue.
RULES: label sponsored items "Ad"; no targeted ads to under-18s; admin approval before anything goes live; no guaranteed-result claims.

ACCEPTANCE: an expired banner disappears automatically; each sale shows its campaign source.
```

### P17. Notification and communication (module 3)

```text
TASK: Build one notification service for in-app, email, SMS, WhatsApp and web push.

EVENTS: sign-up, OTP, purchase, invoice, refund, renewal due, new lesson, live class, assignment due, result, certificate, ticket update, policy change, security alert.
TEMPLATES: per event, channel and language, with variables, preview and test send; DLT template ID field for SMS.
DELIVERY: queue, retry with backoff, status log, quiet hours 21:00-08:00 for non-urgent messages.
PREFERENCES: user chooses channels per category; marketing needs separate opt-in and one-click unsubscribe; security messages always send.
COMMUNICATION: admin broadcast by role, course or segment with recipient count and confirmation; course announcements; moderated creator-student messaging.

ACCEPTANCE: an opted-out user gets no marketing on any channel; one event never sends twice.
```

### P18. Social media (module 4)

```text
TASK: Add social features.

SHARING: WhatsApp, LinkedIn, X, Facebook, copy link for courses and certificates, with Open Graph preview images.
PROFILE LINKS: academy and creator social links, validated.
PLANNER: content calendar with draft, approval, scheduled, published states; caption, media, UTM link; publish only through official platform APIs where connected, otherwise a reminder with copy-ready text.
TRACKING: clicks and sales by network.
PRIVACY: no third-party pixel loads before cookie consent; nothing is posted on a user's behalf without their action.

ACCEPTANCE: a shared course shows the right title and image.
```

### P19. Live classes and bulk seats

```text
TASK: Add what earlier prompts mention but never build.

LIVE CLASSES: batches, timetable, seat limit, meeting link from a provider, reminders, attendance, recording added as a lesson.
TABLES: use the ones created in P3.
BULK SEATS: an organisation buys seats, invites learners and sees their progress with their consent.

ACCEPTANCE: every menu item in P24 to P27 opens a working screen.
```

## Phase 6: Legal, support and traffic

P20 and P21 use Indian rules current in December 2026; have a lawyer confirm which apply to your business. The core DPDP duties become enforceable on [14 May 2027](https://it.delhi.gov.in/sites/default/files/IT/generic_multiple_files/annexure-i.pdf). Since 20 February 2026, the [amended IT Rules](https://www.amsshardul.com/wp-content/uploads/2026/02/Legislative-Update-IT-Rules-Amendment.pdf) set much shorter complaint deadlines.

### P20. Legal management (module 5)

```text
TASK: Build legal and compliance management for India.

DOCUMENTS: Terms, Privacy Notice, Cookie, Refund, Creator Agreement, Copyright, Community Guidelines. Versioned, with effective date; re-acceptance on material change; store who accepted which version, when and from which IP. Draft text marked "needs lawyer review".
DPDP: itemised consent per purpose, withdraw as easily as give, verifiable parental consent for children, requests to access, correct, erase and nominate, retention schedule, breach register and notification workflow.
TAKEDOWN: public report form (copyright, impersonation, intimate imagery, unlawful content). Configurable countdown clocks: court or government order 3 hours; intimate imagery 2 hours; other urgent removal 36 hours. Escalation alerts, action log, appeal.
RECORDS: creator KYC and agreements, invoices, incident log including a CERT-In 6-hour reporting checklist.

ACCEPTANCE: every user's consent history can be exported; an overdue legal clock alerts admin and super_admin.
```

### P21. Helpdesk and complaints (module 6)

```text
TASK: Build helpdesk and grievance management.

RAISE: logged-in form and public form; category (payment, access, content, exam, certificate, privacy, abuse, other), priority, attachments, auto ticket number.
WORKFLOW: new > acknowledged > assigned > in_progress > waiting_user > resolved > closed; reopen within 7 days.
SLA: grievances acknowledged within 24 hours and resolved within 7 days; urgent categories follow the P20 clocks; breach escalates from agent to admin to super_admin.
GRIEVANCE OFFICER: name and contact published on a public page, editable in settings.
AGENT DESK: queues, filters, internal notes, canned replies, merge, linked order/course, rating after closure.
SELF-HELP: searchable FAQ with suggested articles while typing.

ACCEPTANCE: timers run correctly across holidays and weekends; users see only their own tickets and never internal notes.
```

### P22. Course claims and regulated topics

Coaching advertisements need [written consent for student testimonials](https://taxguru.in/corporate-law/guidelines-misleading-ads-coaching-sector.html) and must avoid guaranteed-result claims. Stock-market courses may use only [price data at least 30 days old](https://taxguru.in/?p=1043626), a SEBI rule in force from July 2026.

```text
TASK: Add content compliance checks.

Tag courses in regulated topics (finance, health, law) for extra review. For stock-market content: no live prices, buy or sell calls, or return promises; only price data 30 or more days old. Testimonials need stored written consent. No fake reviews, fake scarcity, pre-ticked boxes or hidden charges. Certificates must not imply government or university recognition unless documented. Creators declare ownership of content and label AI-generated material.

ACCEPTANCE: a flagged course cannot be published without a named reviewer's approval.
```

### P23. Traffic and route management (module 7)

```text
TASK: Build route control and traffic monitoring.

ROUTES: one typed route registry (path, roles, permission, feature flag, title, indexable); guards redirect to sign-in and return to the requested page; lazy loading per module.
REDIRECTS: admin table for 301/302 with loop detection; broken-link report.
API PROTECTION: rate limits per IP and user (tighter for sign-in, OTP, coupon, verify certificate), request size limits, CORS allowlist.
SWITCHES: maintenance mode, disable sign-ups or payments, per-feature flags.
ANALYTICS (after consent): visits, sources, funnel visit > course view > checkout > paid, errors, slow pages, uptime alerts.
SCALE: CDN for static files and video, caching for catalogue, database index review.

If by traffic and route you meant vehicles or physical delivery, stop and ask me.

ACCEPTANCE: typing an admin URL as a user shows permission denied; rate limits return 429.
```

## Phase 7: Role dashboards

### P24. SupAdmin: overall observation

```text
TASK: Build /super dashboard.

CARDS: active users, new sign-ups, revenue (today, month, year), refunds, active subscriptions, courses awaiting approval, open and overdue tickets, legal clocks running, error rate, uptime.
VIEWS: trend charts with date range and compare; top courses and creators; admin activity; searchable audit log; security alerts (failed logins, role changes, large refunds, mass exports).
CONTROLS: invite/remove admins, feature flags, emergency switches, each requiring 2-step re-check and a reason.
RULE: observation screens are read-only; every figure links to its records; mask PAN, bank and contact data by default.

ACCEPTANCE: dashboard totals match the underlying reports.
```

### P25. Admin: management

```text
TASK: Build /admin dashboard.

MENU: Users, Creators, Courses, Exams, Orders, Refunds, Coupons, Campaigns, Notifications, Tickets, Legal, Social, Reports, Settings. Show only permitted items.
WORK QUEUE on home: approvals, KYC, refunds, tickets and takedowns sorted by deadline.
LISTS: search, filters, saved views, bulk actions with preview and confirmation, CSV export (permission-checked and audited).
USER 360 PAGE: profile, enrolments, orders, attempts, tickets, consents, devices, audit trail; suspend with reason.

ACCEPTANCE: an admin completes each queue item without database access.
```

### P26. Creator: content studio

```text
TASK: Build /creator dashboard.

HOME: students, completion rate, rating, earnings this month, unanswered questions, ungraded submissions, review comments.
MENU: My courses, Question bank, Exams, Assignments, Students, Announcements, Earnings, Profile and KYC.
RULE: a creator sees only their own courses and students; student email and phone are hidden.

ACCEPTANCE: changing an ID in the URL never reveals another creator's data.
```

### P27. User: subscriber or buyer

```text
TASK: Build /learn dashboard.

HOME: continue learning, due assignments, upcoming exams and live classes, progress, certificates.
MENU: My courses, Exams, Certificates, Wishlist, Orders and invoices, Subscription, Referrals, Support, Settings (profile, devices, notifications, privacy and consent, delete account).
FIRST VISIT: choose interests and goal; skippable.

ACCEPTANCE: a new buyer reaches the first lesson in two clicks after payment.
```

## Phase 8: Hardening and launch

### P28. Difficult cases

```text
TASK: Design, then build, handling for these cases. Show me the rule for each first.

Chargeback and payment dispute; money debited but order failed; partial bundle refund; creator leaves or course is removed (buyers keep access as the Creator Agreement says); account deletion while invoices must be retained; duplicate accounts; subscription price change with notice; exam interrupted by outage; wrong answer key and re-grading; creation of the first super_admin and recovery if their device is lost.

ACCEPTANCE: each case has a documented rule, an admin action and a test.
```

### P29. Fraud, monitoring and incident response

```text
TASK: Detect abuse and be ready for a breach.

ACCOUNTS: alert on new device, impossible travel and credential stuffing; re-verify before changing email, mobile or payout bank; hold payouts for 72 hours after a bank change.
ADMINS: alert on role changes, bulk export, large refunds; a second person approves large refunds and payouts; quarterly access review.
ABUSE: limits on OTP sending, coupon guessing and fake sign-ups; flag exam account sharing.
INCIDENTS: written playbook with owner and steps to contain, preserve logs, notify CERT-In, the Data Protection Board and affected users within legal time limits, recover and review. Keep tamper-resistant logs.
BEFORE LAUNCH: an independent penetration test.

ACCEPTANCE: a practice incident has been run and recorded.
```

### P30. Operations and cost control

```text
TASK: Prepare for failure and growth.

Backup of uploaded files as well as the database; spending alerts for video, SMS, email and storage; fallback when payment, OTP or email provider is down; email bounce handling; status banner; installable mobile web app; Hindi and Gujarati readiness; data export so we can leave any vendor; learner drop-off report.

ACCEPTANCE: each outside service has a written failure plan and a monthly cost limit.
```

### P31. Security review and testing

```text
TASK: Audit and test the whole platform before launch. Report findings first, ranked by severity, then fix after I approve.

CHECK: RLS on every table and storage bucket; each role against each permission; broken object access by changing IDs; injection and XSS; upload abuse; secrets in the frontend bundle; webhook verification; rate limits; dependency vulnerabilities.
TESTS: unit tests for pricing, entitlement, grading and SLA timers; end-to-end tests for sign-up > buy > learn > exam > certificate, refund, ticket, course approval.
LOAD: 500 students in one exam with autosave.

ACCEPTANCE: no critical or high findings open; all tests pass.
```

### P32. Deployment and operations

```text
TASK: Prepare production launch.

SET UP: separate dev, staging and production; CI for type-check, tests and migrations; custom domain with SSL; SPF, DKIM, DMARC for email; live payment keys added by me.
OPERATE: daily database backup with a tested restore, error and uptime monitoring, rollback steps, incident runbook.
HANDOVER: admin manual, creator guide, student FAQ, architecture and environment document.
LAUNCH CHECKLIST: legal pages reviewed, grievance officer published, invoices checked by accountant, test data removed.

ACCEPTANCE: a restore from backup has been performed and recorded.
```
