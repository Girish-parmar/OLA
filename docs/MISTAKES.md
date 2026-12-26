# MISTAKES

Read before each task. Add one entry per bug. An entry is complete only when its test exists.

| # | Date | Task | What went wrong | Root cause | Fix | Prevention rule | Test added |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 26 Dec 2026 | P3 | A successful action was reported as failed when saving its idempotency key failed | Saving the key was treated as part of the action | Log the problem and keep the action's own result | Once a service has finished, later bookkeeping must never change its answer | `tests/unit/pipeline.test.ts`, "still reports ... when the key cannot be saved" |
| 2 | 26 Dec 2026 | P3 | Seed data failed to load: text used where an enum was needed | `union all` turns plain text into `text`, not the column's enum | Cast the values to the enum | Cast enum values in `select` and `union`; run `pnpm db:reset` after every seed or migration change | `tests/db/security.test.sql` fails without the seed data |
| 3 | 26 Dec 2026 | P4a | The course count was not read as a heading by screen readers | `role="status"` was put on the heading, which replaces its heading role | Use a plain heading | Never put a role on a heading. Run the accessibility scan on every new page | `tests/e2e/public.spec.ts`, accessibility scan and "search and filters work" |
| 4 | 26 Dec 2026 | P4a | The home page showed the same course under Featured and New | The two lists were read separately and never compared | Leave featured courses out of New | When two lists can hold the same record, decide which one shows it | `tests/e2e/public.spec.ts`, "lists a course once" |
| 5 | 26 Dec 2026 | P4a, found in P5 | On phones about 390 to 412 px wide the whole page sometimes jumped while loading | The header chose one or two rows by text width, which changed when the fonts arrived. A low speed score was first treated as noise | Choose the rows by screen width | Never let text width decide the layout above the content. Repeat an odd measurement until it is explained | `tests/e2e/public.spec.ts`, "the header keeps its height while fonts load" |
