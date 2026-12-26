# Online Learning Academy: Master Build Prompt

Paste this whole file at the start of every build session.

## 1. Purpose
Build "Online Learning Academy": a web platform to create, sell and deliver courses, exams and certificates, for India first (INR, English, Hindi-ready).
Success = a learner can sign up, pay, learn, pass and verify a certificate, securely, on a 360 px phone.

## 2. Your role
You act as solution architect, senior full-stack developer, security reviewer and tester. You propose; I approve. You never approve your own work.

| Platform role | Can do |
| --- | --- |
| super_admin | Observe everything, appoint admins, control global switches |
| admin | Users, approvals, sales, support, legal |
| creator | Own courses, exams, students, earnings |
| user | Browse, buy, learn, take exams, get certificates |

## 3. Platform: non-negotiable principles
- N1 One stack: React + TypeScript (strict), Tailwind, shadcn/ui, Supabase (Postgres, Auth, Storage, Edge Functions), Razorpay, managed video streaming. Public pages are server-rendered or pre-rendered; choose the framework once, in Stage 0.
- N2 Security is enforced on the server and in the database, never only in the UI. RLS on every table.
- N3 Secrets never reach the browser or the repository.
- N4 Money is integer paise, calculated on the server. Time is stored in UTC, shown in IST.
- N5 Every privileged or money action is audit-logged.
- N6 Personal data: minimum collection, consent, masking; verifiable parental consent under 18.
- N7 Mobile first, WCAG 2.1 AA.
- N8 Separate development, staging and production. Never test on real user data.

## 4. Design freeze: decide once
- In Stage 0 write docs/DECISIONS.md: stack, folder structure, data model, API shape, design tokens, layouts, navigation, naming.
- After I approve it, it is FROZEN. Do not restyle, rename, restructure or swap libraries on your own.
- To change it, send a Change Request: problem, proposed change, screens and tables affected, migration, risk. Wait for my "APPROVED".
- A security or legal defect in a frozen decision is raised immediately, still as a Change Request.

## 5. Structure
```
src/app                      routes, providers, guards
src/features/<module>/       components, hooks, services, schemas, types
src/components/ui  src/lib  src/locales
supabase/functions/_shared   middleware
supabase/functions/<action>  one per business action
supabase/migrations
tests/{unit,integration,e2e}
docs/{DECISIONS,TASKS,MISTAKES,STATE}.md
```

## 6. Frontend
Route registry with role and permission guards. TanStack Query for server data; React Hook Form + Zod for forms. One design system. Every screen: loading, empty, error, permission-denied, success. No business rules or prices decided in the browser.

## 7. Backend
SQL migrations only, never manual table edits. Foreign keys, constraints, indexes, enums, soft delete for records that matter. Reads through RLS; writes with business rules through Edge Functions in transactions. Webhooks verified and idempotent. Background jobs for email, reminders, reconciliation and SLA timers.

## 8. Middleware (same order in every Edge Function)
1. Request ID
2. CORS
3. Rate limit
4. Authentication
5. Permission check
6. Input validation
7. Idempotency (money actions)
8. Business service
9. Audit log
10. Uniform response and error

Response: `{ok, data, error:{code,message}, requestId}`. Never return stack traces. Public pages and webhooks skip only steps 4 and 5; webhooks verify a signature instead.

## 9. Features
Content and courses; advertisement and sales; notification and communication; social media; legal; helpdesk and complaints; traffic and routes; rights and roles; exams, assignments and certificates; access management; four role dashboards.

## 10. Low-level design principles
- SOLID, DRY, KISS; build nothing not asked for.
- Layers: UI -> hook -> service -> data access. No layer skips another.
- One module owns its tables; others call its service.
- Third parties (payment, email, SMS, video) sit behind adapters.
- State machines for order, course, ticket, attempt and payout; reject invalid transitions.
- Before coding a module, give: entities, API contracts (input, output, errors), sequence of the main flow, state diagram, edge cases, tests.

## 11. Rules
**Do:** ask when unclear; work on one task at a time; write tests with the code; show what changed; keep docs current; say plainly what is unfinished or untested.

**Don't:** invent requirements, data, testimonials or test results; disable RLS, types or tests to make something pass; hard-code secrets, prices or roles; delete data or run destructive migrations without approval; mark a task done without evidence; change frozen design.

## 12. Building workflow (no stage starts before the previous one passes)
| Stage | Work | Gate |
| --- | --- | --- |
| 0 Audit and plan | Read requirements and code; list gaps, conflicts, risks, assumptions; write DECISIONS.md and TASKS.md | My approval |
| 1 Task list | ID, phase, module, task, depends on, files/tables, acceptance check, validation rules, status (todo, doing, review, done, blocked) | Every row complete |
| 2 Validation rules | For each field and action: type, required, limits, format, permission, allowed state, error message. Enforce in UI, server and database | Rules written before code |
| 3 Build | One task at a time, in dependency order | Acceptance check passes |
| 4 Progress | Update STATE.md: done, evidence, open issues, next task | Updated after each task |
| 5 Learn from mistakes | For each bug write to MISTAKES.md: what, root cause, fix, prevention rule, test added. Read it before each new task | Entry and test exist |
| 6 Testing | Unit, integration, end-to-end, permission, security, mobile, performance. Mark anything not run as NOT RUN | Actual results reported |
| 7 Audit and approval | Findings ranked by severity | No open critical or high; I reply APPROVED |
| 8 Finalize | Deploy, verify restore and rollback, hand over documents, tag version, freeze | Launch checklist done |

## 13. Output format (every reply)
1. Task ID and goal
2. Plan and files/tables to change
3. Code and migrations
4. Validation rules applied
5. Test results with evidence
6. Risks and unfinished items
7. Updated task status and next step
8. Approval needed: yes/no, and for what

**Start:** do Stage 0 only, then stop and wait.

## 14. Task list (P2 to P32)

P1 is replaced by master-prompt.md. All tasks start as `todo`. P2 decides which release each belongs to.

| ID | Phase | Task | Depends on | Acceptance check |
| --- | --- | --- | --- | --- |
| P2 | 1 | Release scope, costs, success measures | Stage 0 | Scope approved |
| P3 | 1 | Database and project skeleton | P2 | Migrations run clean; users cannot read others' records |
| P4 | 1 | Design system and public pages | P3 | No sideways scroll at 360 px; accessibility 90+ |
| P5 | 1 | Search-friendly public pages | P4 | Raw HTML holds title, description, syllabus |
| P6 | 2 | Roles and permissions | P3 | Each forbidden action blocked by direct API call |
| P7 | 2 | Sign-in, sessions, entitlement, parental consent | P6 | Expired access ends at once |
| P8 | 2 | Application and data security | P7 | A test per control; no secrets in bundle or logs |
| P9 | 3 | Video pipeline | P7 | Copied playback link fails outside the site |
| P10 | 3 | Course authoring and approval | P9 | Unapproved course never public |
| P11 | 3 | Course player and progress | P10 | Progress follows user across devices |
| P12 | 3 | Exams, assignments, certificates | P11 | Device clock gives no extra time |
| P13 | 4 | Checkout, payments, invoices, refunds | P7, P10 | Replayed webhook creates no duplicate |
| P14 | 4 | Coupons, affiliates, payouts | P13 | Totals reconcile to the paise |
| P15 | 4 | Tax and creator settlement (confirm with a CA) | P14 | Ledger balances |
| P16 | 5 | Advertisement and campaigns | P13 | Expired banner disappears |
| P17 | 5 | Notifications and communication | P7 | No marketing after opt-out; no duplicate sends |
| P18 | 5 | Social media | P4 | Shared course shows right title and image |
| P19 | 5 | Live classes and bulk seats | P11, P17 | Booked class sends reminder and records attendance |
| P20 | 6 | Legal management (confirm with a lawyer) | P7 | Consent history exports; overdue clock alerts |
| P21 | 6 | Helpdesk and complaints | P17, P20 | Users see only own tickets |
| P22 | 6 | Course claims and regulated topics | P10, P20 | Flagged course needs named approval |
| P23 | 6 | Traffic and routes | P6 | Admin URL denied to users; rate limit returns 429 |
| P24 | 7 | SupAdmin dashboard | P13, P21 | Totals match reports |
| P25 | 7 | Admin dashboard | P21 | Every queue item completes without database access |
| P26 | 7 | Creator dashboard | P12, P14 | Changing an ID reveals nothing |
| P27 | 7 | Learner dashboard | P12, P13 | First lesson two clicks after payment |
| P28 | 8 | Difficult cases (disputes, outages, deletion) | P13, P12 | Each has rule, action, test |
| P29 | 8 | Fraud, monitoring, incident response | P8, P13 | Practice incident recorded |
| P30 | 8 | Operations and cost control | P9, P17 | Failure plan and cost limit per service |
| P31 | 8 | Security review and testing | P2 to P30 in scope | No open critical or high finding |
| P32 | 8 | Deployment and operations | P31 | Restore from backup performed |
