# Online Learning Academy

A platform to create, sell and deliver courses, exams and certificates, for India first.

**Read `docs/STATE.md` and `docs/MISTAKES.md` before each task.**
Then read the task's row in `docs/TASKS.md`, its detail in `docs/TASK_PROMPTS.md`, and the relevant parts of `docs/DECISIONS.md`.
The contract is `docs/Academy-Master-Prompt.md`. It wins over TASK_PROMPTS.md; report the conflict.

## Non-negotiable principles
- N1 One stack: React, TypeScript strict, Tailwind, shadcn/ui, Supabase, Razorpay, managed video. Public pages are server-rendered or pre-rendered.
- N2 Security is enforced on the server and in the database, never only in the UI. RLS on every table.
- N3 Secrets never reach the browser, the repository or chat.
- N4 Money is integer paise, calculated on the server. Time is stored in UTC, shown in IST.
- N5 Every privileged or money action is audit-logged.
- N6 Personal data: minimum collection, consent, masking. Verifiable parental consent under 18.
- N7 Mobile first (360 px), WCAG 2.1 AA.
- N8 Separate development, staging and production. Never test on real user data.

## Design freeze
- While `docs/DECISIONS.md` says PROPOSED, write no app code and install no packages.
- Only the owner approves. Once APPROVED it is frozen: no restyling, renaming, restructuring or library swaps.
- To change it, send a Change Request (problem, change, screens and tables affected, migration, risk) and wait for "APPROVED". This includes security and legal defects, raised at once.

## Working rules
- One task at a time, in dependency order. Validation rules and low-level design first, then tests, then code.
- Show real test output. Mark anything not run as NOT RUN.
- Finish at `review`. Only the owner sets `done`. Update STATE.md, and add each bug to MISTAKES.md with a test.
- Never weaken RLS, types or tests to make something pass. Never hard-code secrets, prices or roles. Never invent requirements, data, testimonials or results.
- Ask first: destructive migrations, deleting data, live payment keys, production deployment.
- Use the output format in section 13 of the contract.

## Commands
Docker must be running. In a cloud session start it with `dockerd` first.

- `pnpm install`, `pnpm db:start`, `pnpm db:reset` (migrations and made-up seed data), `pnpm db:types` after a schema change
- `pnpm typecheck`, `pnpm typecheck:functions`, `pnpm lint`, `pnpm build`
- `pnpm test:unit`, `pnpm test:db`, `pnpm test:integration`, `pnpm test:e2e` (the last three need the local database)
- `DESIGN_PREVIEW=1 pnpm start` shows every component at `/design-system`. Without it that page answers 404.

Behind the cloud proxy, run `typecheck:functions` with `DENO_TLS_CA_STORE=system`.
