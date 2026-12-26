# MISTAKES

Read before each task. Add one entry per bug. An entry is complete only when its test exists.

| # | Date | Task | What went wrong | Root cause | Fix | Prevention rule | Test added |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 26 Dec 2026 | P3 | A successful action was reported as failed when saving its idempotency key failed | Saving the key was treated as part of the action | Log the problem and keep the action's own result | Once a service has finished, later bookkeeping must never change its answer | `tests/unit/pipeline.test.ts`, "still reports ... when the key cannot be saved" |
| 2 | 26 Dec 2026 | P3 | Seed data failed to load: text used where an enum was needed | `union all` turns plain text into `text`, not the column's enum | Cast the values to the enum | Cast enum values in `select` and `union`; run `pnpm db:reset` after every seed or migration change | `tests/db/security.test.sql` fails without the seed data |
