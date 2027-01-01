# CHANGE REQUESTS

The design in `DECISIONS.md` is frozen. Only the owner approves a change here.

## CR-1 Script security on public pages · APPROVED
- **Problem:** Risk K6 planned a hash-based script policy on pre-rendered pages. Tested in P4a: it does not work. Next.js puts 12 to 13 small inline scripts in each page, and a strict policy blocks all of them, so the page loses its interactive parts. The one-time codes (nonces) that would allow them need the page to be made per request.
- **Proposed change:** Make public pages on the server for each visit, with a nonce, and keep course data in a short cache. The master prompt (N1) allows "server-rendered or pre-rendered". Search engines still get full HTML, and P5 refreshes the data cache instead of the page.
- **Alternative:** Keep pre-rendering and allow inline scripts on public pages. It is a little faster, but the public and signed-in pages share one address, so a script injected on a public page could reach a signed-in user's session (risk K4).
- **Screens and tables affected:** all public pages; no tables. **Migration:** none.
- **Risk:** each visit uses server time, so hosting cost rises with traffic (amount NOT CHECKED), and public pages stop working if the site server or database is down for longer than the cache. The catalogue already works this way and scored 96 to 100 for speed.
- **Owner's reply:** APPROVED, pages made per visit, 26 Dec 2026

## CR-2 Contact form moves to P21a · APPROVED
- **Problem:** The P4a row asks for a rate-limited contact form, but the frozen design has no table or action to receive a message. Email arrives in P17a and tickets in P21a.
- **Proposed change:** Build the form once, in P21a, as the public ticket form. Until then the Help page says the form is coming. The site is not public before then.
- **Screens and tables affected:** `/contact`; no new tables. **Migration:** none.
- **Risk:** none before launch, because P21a comes before P32a.
- **Owner's reply:** APPROVED, build in P21a, 26 Dec 2026

## CR-3 One new profile field for creator page addresses · APPROVED
- **Problem:** The frozen design has the page `/creators/[slug]`, but the `profiles` table has no slug to find a creator by. Using the internal user ID in the address would show it to the public.
- **Change, built in P5 on the working branch only:** add `profiles.creator_slug` (optional, unique, set by the server only). A creator has no public page until it is filled in.
- **Screens and tables affected:** creator page, course page, home, sitemap; `profiles`. **Migration:** one new empty column. No data is changed or removed.
- **Risk:** low. A creator's full name becomes public with their page. The name was already shown on their courses. P9a or P10a must let staff set the address.
- **If refused:** remove the column and the creator pages before P5 is done.
- **Owner's reply:** APPROVED, 26 Dec 2026

## CR-4 Two new actions for custom roles · APPROVED
- **Problem:** The task prompt for P6 asks for custom roles, made by cloning one, and a permission grid that can be saved. The frozen API list (`DECISIONS.md` section 6) has only `assign-role` and `revoke-role`, so nothing could save those two screens.
- **Proposed change:** add two server actions.
  - `create-role`: name, role to clone, reason. Returns the new role.
  - `update-role`: role, rights to add, rights to remove, reason. Returns the new rights.
- **Safety rules:** only super_admin may use them by default. Nobody can change a role they hold themselves, so the super_admin role cannot be changed by anyone. Every change needs a reason and is saved in the audit log.
- **Alternative:** build only role assignment and a read-only grid now. New roles such as Support Agent would then need a developer and a migration each time.
- **Screens and tables affected:** `/super` roles screens; existing tables `roles` and `role_permissions`. **Migration:** no new tables or columns for this change.
- **Risk:** a wrong change to a role affects everyone who holds it at once. The preview shows how many people that is before saving.
- **Owner's reply:** APPROVED, 26 Dec 2026

## CR-5 Malware scanning moves from P8 to P9 · APPROVED
- **Problem:** `DECISIONS.md` (G5) says the scanner provider is chosen in P8, but nothing can be uploaded yet.
- **Proposed change:** choose the scanner and build quarantine and file checks with the first uploads in P9. No file is downloadable until clean.
- **Screens and tables affected:** none now. **Migration:** none.
- **Risk:** none while there are no uploads.
- **Owner's reply:** APPROVED, 26 Dec 2026

## CR-6 Video usage and cost figures · APPROVED
- **Problem:** The P9 task asks for a usage and cost dashboard with alerts. The frozen API list and page map have no action or page for it, and the Bunny keys exist only in Supabase.
- **Proposed change:** one server action `get-video-usage` (right: `setting.view`) and one page `/super/video` showing minutes stored, data delivered this month from Bunny, an estimated cost, and a warning when it passes a limit. Prices and the limit are settings, not code. Email alerts follow with notifications (P17a).
- **Screens and tables affected:** `/super`; `settings` rows. **Migration:** new settings rows only.
- **Risk:** low. The estimate can differ from Bunny's bill.
- **Alternative:** use Bunny's own dashboard for usage for now.
- **Owner's reply:** APPROVED, 26 Dec 2026

## CR-7 Show thumbnails and files to reviewers · APPROVED
- **Problem:** a reviewer must check quality and copyright but cannot see the thumbnail, PDFs or slides. The frozen `get-file` action takes an assetId, and a thumbnail has none. The content policy also blocks images from file storage.
- **Proposed change:** build `get-file` so it takes either an assetId or the versionId of a thumbnail, and returns a link that works for 5 minutes. Only the course's creator, people with `course.approve`, and (for files) people who pass `can_access` get one. Only files that are checked clean are opened. Allow images from our own Supabase address in the content policy.
- **Screens and tables affected:** course review and builder; no tables. **Migration:** one new database function.
- **Risk:** low. Anyone holding a link can use it until it expires.
- **Alternative:** approve without seeing these files.
- **Owner's reply:** APPROVED, 1 Jan 2027

## CR-8 Staff actions for legal work · APPROVED
- **Problem:** the frozen API list lets people accept policies, report content and ask for their data, but has no action for staff to publish a policy, answer a report or request, or log an incident. P20a and its clocks cannot be finished without them.
- **Proposed change:** five server actions, used on the Legal page already in the admin menu.
  - `save-policy` and `publish-policy`: a draft's text, material change or not, and the date it starts (`policy.edit`, `policy.publish`).
  - `decide-report`: start, remove, reject, or record an appeal, with a reason (`moderation.edit`).
  - `decide-data-request`: start, complete or reject, with a reason (new right `consent.edit`).
  - `save-incident`: title, severity, what happened and when, and the CERT-In 6-hour checklist (new rights `incident.view`, `incident.edit`).
- **Who gets the new rights:** admin gets all three; super_admin gets `incident.view`. Every action is audit-logged.
- **Limit:** "remove" on a report records the decision. Hiding a course still has no action in the frozen list; I suggest adding `unpublish-course` (version, reason; right `course.publish`) here, so a 2-hour removal is possible.
- **Screens and tables affected:** `/admin/legal`; the planned `incidents` table. **Migration:** that table and three rights.
- **Risk:** medium. A wrongly published policy cannot be edited, only replaced by a new version.
- **Owner's reply:** APPROVED, 1 Jan 2027

## CR-9 Send, read and manage messages · APPROVED
- **Problem:** the frozen design has the three message tables, but no action that sends email on a schedule, marks a message as read, unsubscribes, or edits a template, and no page to read messages. P17a cannot be finished without them.
- **Proposed change:**
  - `send-emails`: called every minute by the database itself, signed with a secret. People cannot call it. Needs the Supabase extension `pg_net`, which lets the database call our own server.
  - `mark-read` and the page `/learn/notifications`, with a "Messages" link and an unread count in the header for signed-in people.
  - `unsubscribe` and the page `/unsubscribe`: one click from a marketing email, without signing in, through a signed link that can only withdraw that one consent.
  - `save-template` and `send-test` (right `notification.edit`) and the page `/admin/messages` (right `notification.view`): edit a template with a preview, send a test to yourself only, and see which emails were sent, failed or skipped, with addresses masked. "Messages" joins the admin menu.
- **Screens and tables affected:** site header, admin menu, three new pages. No new tables. **Migration:** the extension, one schedule, database functions and read access for `notification.view`.
- **Risk:** medium. A bad template reaches many people, so a test send and the variable check come first. Every template change is audit-logged.
- **Alternative:** in-app messages only, with no email. Legal alerts could then be missed.
- **Owner's reply:** APPROVED, 1 Jan 2027

## CR-10 Say on the course page that material was made with AI · APPROVED
- **Problem:** P22 asks creators to label AI-generated material. The answer is now stored and checked by a reviewer, but learners cannot see it, because the public course page is frozen.
- **Proposed change:** one line in the course facts on `/courses/[slug]`, shown only when the answer is yes: "Some material in this course was made with AI."
- **Screens and tables affected:** the public course page. No tables. **Migration:** one field added to the answer of `course_detail`.
- **Risk:** low.
- **Alternative:** keep the answer for staff only. Learners are then not told.
- **Owner's reply:** APPROVED, 1 Jan 2027

## CR-11 Add and remove redirects, and see broken links · APPROVED
- **Problem:** the frozen design has the `redirects` table, and P23 asks for an admin table of redirects and a broken-link report. But there is no action to add or remove a redirect, and no page or table for broken links. Redirects already work, but only someone with database access can add one.
- **Proposed change:**
  - `save-redirect` (old address, new address, 301 or 302, reason) and `delete-redirect` (reason), right `traffic.edit`, which admin already holds. Each is audit-logged. The database already refuses loops, other websites and protected pages.
  - The page `/admin/settings` ("Settings" is already in the admin menu) with the list of redirects. P25a adds the other settings there.
  - A table `broken_links` (path, count, last seen): addresses on our site that gave "page not found", without who asked or the query text. Deleted after 30 days. At most 1,000 addresses are kept, so nobody can fill the database.
- **Screens and tables affected:** one page; one new table. **Migration:** the table and three database functions.
- **Risk:** low. A wrong 301 is remembered by browsers even after it is removed, so the form starts at 302.
- **Alternative:** leave out the broken-link report, or wait with all of it until P25a.
- **Owner's reply:** APPROVED, 1 Jan 2027

## CR-12 Show invoices as a page to print instead of stored PDF files · APPROVED
- **Problem:** the frozen design stores each invoice as a file (`storage_key`). That needs a PDF library, which is not in the approved list, and a file store for papers with names and addresses.
- **Proposed change:** the invoice page is the invoice. Its contents are fixed in the database when the payment arrives and can never change. The "Print or save as PDF" button makes the file on the learner's own device. This is how P13a is built now.
- **Screens and tables affected:** `/learn/orders/[id]`; `invoices` and `credit_notes` have no `storage_key`. **Migration:** none.
- **Risk:** low. Emails link to the page instead of carrying a file. Your CA should confirm that this is enough.
- **Alternative:** approve a PDF library, and files are added in a later task from the same saved contents.
- **Owner's reply:** APPROVED, 1 Jan 2027

## CR-13 Hide a review, question or answer · APPROVED
- **Problem:** P11 asks for admin moderation of reviews, but the frozen design has no action for it. Anyone can report a review, and staff can decide the report, but nothing takes the text off the page. Only someone with database access could.
- **Proposed change:** the action `moderate-post` (review, question or answer; hide or show again; reason of 10 to 500 characters), right `moderation.edit`, which admin already holds. Each use is audit-logged. Staff with that right see a "Hide" button next to questions and answers on the lesson page, and a list of reviews on `/admin/legal`. A hidden review no longer counts in the average.
- **Screens and tables affected:** lesson page for staff, one tab on `/admin/legal`; no new tables (the `status` columns exist). **Migration:** one function to decide and one to list.
- **Risk:** low. Hiding honest criticism would mislead buyers, so the reason is required and kept, and staff cannot edit a text or write one.
- **Alternative:** reviews wait for approval before anyone sees them. That is safer, but means work for every review.
- **Owner's reply:** APPROVED, 1 Jan 2027
