# STATE

Read this and `docs/MISTAKES.md` before each task. Update it after each task.

**Stage:** 3, build (Release 1) · **Design:** APPROVED and FROZEN · **Updated:** 1 Jan 2027

## Done
| Task | Evidence |
| --- | --- |
| S0 Audit and plan | Owner replied APPROVED on 26 Dec 2026 |
| P2 Release scope | Owner approved on 26 Dec 2026 |
| P3 Skeleton, database, middleware | Owner approved on 26 Dec 2026 |
| P4a Design system and public pages | Owner approved on 26 Dec 2026, with CR-1 and CR-2 |
| P5 Search-friendly public pages | Owner approved on 26 Dec 2026, with CR-3 |
| P6 Roles and role assignment, with custom roles (CR-4) | Owner approved on 26 Dec 2026 |
| P7 Sign-in, sessions, access, for Release 1 | Owner approved on 26 Dec 2026 |
| P8 Security hardening (scanning moved to P9, CR-5) | Owner approved on 1 Jan 2027. Hosting: NOT RUN |
| P17a Notifications | Owner approved on 1 Jan 2027. Real email: NOT RUN |
| P21a Support tickets, Help form, complaints page | Owner approved on 1 Jan 2027, with the extra table `ticket_files`. Gaps listed below |
| P22a Course claims and regulated topics, with the AI line on course pages (CR-10) | Owner approved on 1 Jan 2027. Gaps listed below |
| P23a Page access, redirects, limits, switches, with the Settings page for redirects (CR-11) | Owner approved P23a and CR-11 on 1 Jan 2027. Gaps listed below |
| P13a Cart, checkout, payment, invoice, refunds, ledger, with the invoice as a page to print (CR-12) | Owner approved on 1 Jan 2027. Real Razorpay: NOT RUN. Gaps listed below |
| P10a Course builder, review and publishing | Owner approved on 1 Jan 2027. Gaps listed below |

## Not finished
- **P9 is in progress** (Bunny Stream, no DRM). Built: video records, the three server actions, player page with free previews and email watermark, creator upload screen with resume, usage and cost page with a warning (CR-6). Run on 26 Dec 2026, local, against a stand-in for Bunny: browser 125 of 125, database 175 of 175, API 53 of 53, unit 104 of 104. Not built: captions (owner's yes), document uploads with scanning (needs a scanner), email alerts (P17a).
- P9 NOT RUN: anything against a real Bunny account. No account exists yet. See `docs/design/P9.md` for the set-up and tests.
- The repository is public; the owner confirmed it on 1 Jan 2027. Dependabot alerts: the owner still has to turn them on.
- P7 left out, per the release plan and your answers: under-18 sign-up and parental consent, creator application and KYC, SMS codes, Google sign-in (needs your key). CAPTCHA is asked on every attempt, not only after failures.
- Hosted Supabase must have TOTP and recovery codes switched on. Before the first real admin signs in, they must set up two-step at once.
- On hosted Supabase, check after the first migration that an ended session is refused: it relies on the `db_pre_request` setting.
- P7 NOT RUN: a real authenticator app scanning the picture, recovery codes on hosted Supabase, the CAPTCHA widget and its content policy (no key yet), hosted Supabase settings, real email delivery, an expired session being renewed.
- Custom roles cannot be renamed or deleted. Say if you need that (a new change request).
- Admins may give ordinary roles through the API, but their screen for it comes with Users (P25a). With today's four roles that is only `user`.
- `refreshCatalogue` is ready but nothing calls it yet. P10a calls it on publish and unpublish.
- Certificate check: P12a. Testimonials on other pages need a written consent that does not exist yet.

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
- **Do not use the role screens with real people before P7 is finished.** The content access check does not exist yet and nothing is deployed.
- The first super_admin on staging and production must be added by hand in the database. Write the steps in P32a.
- A super_admin can give the creator role without the P7 approval and KYC check. An admin cannot.
- The owner should confirm the default rights in `docs/design/P6.md`: admins have no export rights.
- Owner to answer Q9 (named people) before P32a. Q11 only if outside creators sell.
- High risks K1 to K5 in `DECISIONS.md` section 1.4.
- **K1 stays open until CAPTCHA is switched on in hosted Supabase Auth.** The owner accepted on 26 Dec 2026 that direct calls are then slowed, not locked.
- Do not open sign-up to real people before the privacy notice and consent (P20a).
- K1 tested on 26 Dec 2026 (local): 12 wrong passwords sent straight to Supabase Auth, then the right one signed in. There is no lockout there.

## P10a (course builder), done with these gaps
All four parts are built: rules and actions, uploads, creator builder, and the admin review screens (`/admin/courses`).
- No malware scanner is chosen, so a course with a PDF or slides cannot be submitted.
- The outdated-copy check is made by the screen, not by the database. A direct API call could still approve a copy sent seconds earlier.
- Run `pnpm db:reset` before `pnpm test:db` if browser or API tests ran first: two database tests count the sample courses, and made-up courses stay hidden in the table.
- The hosted site needs `SITE_URL` set for Edge Functions. Hosted run: NOT RUN.

## P20a (legal), done with these gaps
Built: versioned policies with acceptance, consents, data requests, consent export and the public report form with clocks; the staff page `/admin/legal` for reports, data requests, documents and incidents; taking a course down; and `get-file`, so reviewers see thumbnails and open files (CR-7, CR-8). Run on 1 Jan 2027, local: browser 159 of 159, database 217 of 217, API 65 of 65, unit 139 of 139. Safari, Firefox, real phones and the hosted site: NOT RUN. Design: `docs/design/P20a.md`.
- **Do not open the report form to the public before email sending is switched on (steps in `docs/design/P17a.md`).** Until then staff see alerts only inside the site, and the legal clocks start when a report is sent in.
- No real policy texts exist. A lawyer must write or approve them (Q9).
- The owner must give retention periods (sign-in log, reports, consents). Until then an "erase" request is recorded and done by hand.
- The safety check still has no scanner, so on a hosted site no PDF or slides file is marked clean, and none opens.
- After a course is taken down, saved public pages may show its details for about 5 more minutes if the site cannot be told. Its videos and files stop at once.

## P17a (notifications), done with these gaps
Built: templates, messages made from every queued event each minute, no duplicates, retries, quiet hours, consent and preference checks, message choices in Settings, sending on a schedule, the message page with an unread count, one-click unsubscribe, and the staff page `/admin/messages` with template editing, tests and the email log (CR-9). Run on 1 Jan 2027, local: browser 171 of 171, database 277 of 277, API 70 of 70, unit 162 of 162. Design: `docs/design/P17a.md`.
- **Real sending is NOT RUN.** No Resend account, key or verified domain exists. The set-up steps are in the design file. The call from the database was checked by hand against a small local server, which accepted its signature; the sender itself runs against a stand-in.
- The owner must say how long messages are kept. Nothing is deleted now.
- Nothing sends marketing yet (P17c), so the unsubscribe link is tested but not in use.
- Templates are in English only, and new ones come with their own task.

## P22a (course claims and regulated topics), done with these gaps
Built: the questions a creator answers when submitting, the content checks a reviewer signs by name, a database rule that no course becomes public without them, and a list of words to look at twice. Run on 1 Jan 2027, local: browser 174 of 174, database 288 of 288, API 71 of 71, unit 171 of 171. Design: `docs/design/P22a.md`.
- Student testimonials are not allowed inside courses, because there is nowhere to store the student's written consent. Real reviews (P11) are shown on the course page only.
- Videos, PDFs and slides are checked by the reviewer only. Nothing searches them.
- Any reviewer may sign finance, health and law courses. The owner should confirm that no special qualification is needed.
- A course approved before this change has no checks and cannot be published. None exists outside test data.

## P21a (support tickets), done with these gaps
Built: the form on the Help page for visitors and signed-in people (CR-2), `/learn/support` with replies and reopening, `/admin/tickets` with staff notes and steps, the complaints page `/grievance`, files on messages, clocks that alert staff once when missed, and messages to both sides. Run on 1 Jan 2027, local: browser 189 of 189, database 340 of 340, API 74 of 74, unit 191 of 191. Design: `docs/design/P21a.md`.
- **No grievance officer is named (Q9).** The page says so. The owner must give a name and contact before launch. The screen to enter it comes with P25a; until then it is a setting in the database.
- **Visitors get our answers only by email, so the public form needs email sending switched on first** (steps in `docs/design/P17a.md`).
- There is no malware scanner, so on a hosted site no file on a ticket can be opened yet.
- One table was added to the frozen list, `ticket_files`, because the frozen action takes files but no table kept them. The owner confirmed it on 1 Jan 2027.
- The owner must say how long tickets and their files are kept. Nothing is deleted now.
- Every admin gets a message for each new ticket.
- Safari, Firefox, real phones, real email and the hosted site: NOT RUN.

## P23a (page access, redirects, limits, switches), done with these gaps
Built: one list of every page with its title, right, menu and search rule; sign-in and two-step lead back to the page asked for; redirects with loop protection; `/super/switches` with maintenance mode and new accounts, each change needing a reason and a fresh code. Run on 1 Jan 2027, local: with CR-11: browser 218 of 218, database 415 of 415, API 86 of 86, unit 233 of 233. Design: `docs/design/P23a.md`.
- **Two-step codes have no limit for each account.** They go straight to Supabase, and its hook for this needs the Team plan. Locally, 60 wrong codes in a row were not limited. Check the hosted limit for each address on staging. The owner has not yet said whether to accept this or take the Team plan.
- CR-11 is built: `/admin/settings` adds and removes redirects and lists pages people could not find. Anyone can send made-up addresses to that list, but it holds no more than 1,000.
- The certificate check limit comes with P12a.
- Switches on more than one web server, Safari, Firefox, real phones and the hosted site: NOT RUN.

## P13a (cart, checkout, payment, invoice, refunds, ledger), done with these gaps
Built: cart, checkout with Razorpay, free courses, the result page, orders with invoice and credit notes, refund requests, `/admin/refunds`, the ledger, the 15-minute payment check and the `payments` switch. Run on 1 Jan 2027, local, against a stand-in for Razorpay: browser 227 of 227, database 526 of 526, API 100 of 100, unit 250 of 250. Design: `docs/design/P13a.md`.
- **Real Razorpay is NOT RUN, not even in test mode.** No account or keys exist. The set-up steps are in the design file.
- Paid courses stay closed until the seller's details and the tax rate are saved and a CA has confirmed them.
- Invoices are pages to print, not stored files (CR-12).
- If one order is paid twice, staff are alerted and refund the second payment in the Razorpay dashboard.
- There is no screen to see all orders yet (P25a), and no creator share (Q11).
- An unpublished course is closed for its buyers too. The rule for this is decided in P28a.
- Safari, Firefox, real phones and the hosted site: NOT RUN.

## P11 (course player, progress, notes, questions, reviews), accepted by the owner on 1 Jan 2027
Built: the lesson page for videos, articles, PDFs and slides, with the lesson list, our own video buttons and keys, resume on any device, progress that the server checks, private notes and bookmarks, questions with answers from the course team, reviews on the course page with a Report link, and the 30% watch limit for refunds. Run on 1 Jan 2027, local: browser 233 of 233, database 619 of 619, API 106 of 106, unit 258 of 258. Design: `docs/design/P11.md`.
- **Real Bunny video is NOT RUN.** The player's messages follow a standard that Bunny names but does not print in full. Check play, resume, speed and progress with a real video before launch.
- "Mark as complete" works without watching, as P11 asks. It counts for the course percentage, and so for certificates (P12a), but not as watching for refunds.
- Videos without a known length cannot reach 90% by themselves.
- Creators cannot add extra download files yet: only PDF and slides lessons have files.
- Answers are found through the message or the lesson page. The creator's home page lists open questions (P26a).
- Captions: P9, part 3c. Wishlist: P27a.
- Safari, Firefox, real phones and the hosted site: NOT RUN.

## P12a (certificates) and CR-13 (hiding posts), accepted by the owner on 1 Jan 2027
Built: a certificate when every required lesson is complete, "My certificates", a page to print or save as PDF with a code and QR code, the public check at `/verify`, revoking with a reason (button on the check page, for staff with `certificate.edit`), and hiding or showing reviews, questions and answers. Run on 1 Jan 2027, local: browser 239 of 239, database 672 of 672, API 109 of 109, unit 260 of 260. Design: `docs/design/P12a.md`. New library: `qrcode-generator` 2.0.4 (MIT, no dependencies of its own), for the QR code.
- A completed refund revokes the certificate (owner's rule of 1 Jan 2027, built with P27a).
- Revoking by staff is final. There is no way back in the site, and no new certificate for that person and course. After a refund, a person who buys the course again gets a new one.
- The QR code holds the site's address, so the real domain must be set before the first real certificate.
- Grades come with exams (P12b). Until then every certificate says "Completed".
- Hindi names print with the site's own font. A very long name was not tried on paper.
- Safari, Firefox, real phones, a real printer and the hosted site: NOT RUN.

## P27a (learner dashboard), accepted by the owner on 1 Jan 2027
Built: `/learn` with the lesson to go on with, progress and newest certificates; `/learn/courses`; `/learn/wishlist` with a "Save for later" button on course pages; one menu for all learner pages (sidebar, or tabs on a phone); the name in Settings; asking to delete the account, which the server allows only within 15 minutes of signing in. Also the rule that a refund revokes the certificate. Run on 1 Jan 2027, local: browser 251 of 251 (one test needed a clearer selector; it and the 5 tests after it were run again separately), database 703 of 703, API 111 of 111, unit 272 of 272. Design: `docs/design/P27a.md`.
- **Deleting an account sends a request to staff.** Nothing is erased by itself. What is erased and kept is decided in P28a, with the retention periods the owner still has to give.
- "Choose interests and goal" on the first visit is left out: the frozen design has no table for it. It needs a change request if wanted.
- People with an account can still save a course they already own. It does no harm.
- The header now says "Learning" instead of "Settings"; Settings is in the learner's menu.
- Safari, Firefox, real phones and the hosted site: NOT RUN.

## P26a (creator dashboard), waiting for the owner's review
Built: `/creator` with learners, completion, rating, courses a reviewer sent back, and questions waiting for an answer, which can be answered there; `/creator/students`; `/creator/profile` with the name and the address of the public page. Run on 1 Jan 2027, local: browser 257 of 257, database 739 of 739, API 111 of 111, unit 282 of 282. A fault in older pages was found and fixed on the way (MISTAKES #34). Design: `docs/design/P26a.md`.
- Creators see first names only. Two learners with the same first name look the same in the list.
- The address of the public page can be chosen once. Staff have no screen to change it yet.
- No earnings and no KYC page: they wait for the CA and the creator's share (Q11).
- A new name or address can take 5 minutes to show on public pages.
- Safari, Firefox, real phones and the hosted site: NOT RUN.

## Next task
P25a: the admin dashboard and work queue. It starts when the owner has accepted P26a.
