# Development report · prototype + connected pilot

Date: 2026-12-03 · Stack: React 19, TypeScript (strict), Vite 7, React Router 7, CSS motion (no motion library), Vitest 4, Playwright (QA only). This stack is provisional and chosen only for a local prototype.

## 1. Run

```bash
npm install
npm run build && npm run preview     # → http://127.0.0.1:4173
```

To reopen later, run `npm run preview` again from this folder (after a `npm run build` if the code changed). `npm run dev` serves on http://127.0.0.1:5173 with live reload. Both bind to localhost only.

## 2. What works

All four journeys run end to end in the browser.

1. **Receipt request.** Starting from Mi espacio:
   - open the books receipt request and read its linked policy (opened from the request, with a link back);
   - select a local PDF, JPEG or PNG (validated by type, signature and size, with a local preview), or pick a synthetic sample;
   - review the proposed fields, edit them (the proposed value is kept beside the confirmed one), save a draft, confirm review and submit;
   - see the reference (`CMT-2026-####`) and the status.

   Staff then preview the member-facing correction and request a change. The member resubmits from prefilled values. Both revisions, the review and the full transition history are preserved.
2. **Trajectory.** The member adds an experience (a missing start date is refused, never invented). They run the simulated CV extraction and accept or reject 4 proposed changes, each shown as a before/after diff. A rejected change keeps the original. A proposal with no date must be completed before it can be accepted. Confirming then stores an immutable, dated snapshot for "Reporte 2026-2", which completes the request as self-reported.
3. **Mentor and meeting.** The member filters mentors by topic or search, reads why each one is suggested and requests help. They choose participants, duration, buffer and date range, and see common slots in every participant's named zone. The result is a meeting *proposal*. Covered cases:
   - accepted (Lucía);
   - declined (Ana, who has manual availability only);
   - capacity full (Mateo);
   - no common time (Sofía in Tokyo);
   - missing consent, then simulated consent (Diego: disconnected calendar plus manual availability);
   - partial coverage (Lucía) and stale data (Mateo).
4. **Resource maintenance.** Staff edit "Cómo presentar comprobantes de libros", set owner, audience and review date, and publish v2 (a change note is required; v1 is kept). They then attach the resource to another request. The member finds v2 by search and from that request. Submissions record which policy version the person saw.

The other requirements are also in place:

- **Requests**
  - "Response required" is separate from "attendance optional": answering "no" completes the workshop response.
  - Not applicable (with a basis), waived, cancelled, changes requested and completed are distinct states.
  - Opening an external link never completes anything.
  - "Overdue" is derived and never applied while a submission awaits review.
  - Reminders are an in-app preview that checks the current state first.
- **Benefits**
  - Staff create a new category (for example "Congresos", reimbursement) as data, with configurable evidence and fields. The stipend requires no evidence.
  - Awards are explicit per person, and recorded payments are tracked separately.
  - Approving evidence never records a payment.
  - Money is stored as integer minor units with an explicit currency. Totals are grouped by currency, and USD and CLP are never summed.
  - "Por documentar" (still to document) is labelled as not a bank balance.
  - University-aid members (Diego, Sofía) have no Cometa award.
- **Files**
  - Unsupported HEIC/DOCX, mismatched signatures, empty, oversized and damaged files each get a specific message and a manual-entry path.
  - Duplicate checksums raise a "posible duplicado" (possible duplicate) warning that is explicitly not an accusation.
- **Double submission**
  - The button guards against a second activation, and the repository is idempotent per key.
  - A simulated lost response leads to a "No sabemos si llegó" panel ("we don't know if it arrived"). From there, "Revisar estado" (check status) or "Reintentar" (retry) returns the original reference without duplicating the submission.
- **Wellbeing (TTC):** only a restricted booking entry concept, visible only to the member, with no health data. The booking button is disabled.
- **Motion lab:** 8 experiments, each with a stable name, trigger, timing, purpose and reduced alternative. Each has A/B variants, keep/change/remove decisions, notes, slow motion (×5) and a copyable manifest. The chosen variants become app-wide defaults, and "remove" renders the static version. Three settings are available: calm, expressive and reduced (or follow the system setting).

## Simulated

- **Extraction:** deterministic and labelled "Simulación" (simulation). Synthetic sample files have predefined proposals with provenance and confidence. For a real local file the UI says "no leímos tu archivo" ("we did not read your file") and offers manual entry, plus example values marked as not coming from the file.
- **Availability:** synthetic free/busy with coverage and freshness. Calendar connection buttons are visibly disabled.
- **Mentor replies, consent and lost network responses:** triggered by buttons labelled as prototype controls.
- **Latency:** simulated (300–800 ms) so loading states are visible.
- **The Miembro/Staff role switch:** view only.

## 3. Checks

| Check | Result |
| --- | --- |
| `npm run typecheck` (strict TS) | pass |
| `npm run build` | pass |
| `npm test`: 34 tests (interval union/intersection/subtraction, buffers, DST spring-forward, cross-midnight, cross-zone intersection, unknown ≠ free, disconnected/stale/partial sources, consent, no-common-time; transitions; double submission; history kept on resubmission; approval ≠ payment; currency-safe totals and parsing; benefit as data; resource versions; CV rejection) | 34/34 pass (36/36 after 2026-12-11) |
| `npm run qa`: Playwright with local Chrome. Journeys 1–4 plus the extra states, at 1280×900 (normal motion) and 390×844 (`prefers-reduced-motion: reduce`) | 117/117 pass |
| `npm audit` | 0 vulnerabilities (after upgrading Vitest to v4) |
| `npm run db:test`: pgTAP on the local Supabase stack (RLS per role, unlinked and anonymous access, state machine, idempotency, evidence paths, storage folders, currency trigger, approval ≠ payment) | 47/47 pass |
| `npm run qa` again on the Supabase branch (adds the sign-in screen: validation, demo entry, 390 px overflow) | 122/122 pass |
| 2026-12-11, demo build: `npm test` | 36/36 pass (adds off-grid meeting slots) |
| 2026-12-11, demo build: `npm run qa` (adds the staff nav highlight and the waive flow) | 125/125 pass |
| 2026-12-11, demo build: `npm run qa:a11y`: axe-core WCAG 2.1 A/AA on 13 routes at 1280 px and 390 px, plus a keyboard-only receipt journey | 38/38 pass |
| `node qa/remote.mjs`: connected journey on the local stack (unlinked account sees nothing, admin link, private upload, server reference, double click → one revision, reload, profile saved, sign-out, pre-invited staff, signed preview, review) | 25/25 pass |
| `supabase db lint` on the hosted project | no issues |

The QA script covers:

- **Accessibility basics:** the skip link is the first Tab stop and the focus outline is visible.
- **Layout and errors:** no horizontal overflow at 390 px, and no console or HTTP errors.
- **States:** empty states, the 404 page, unreadable and missing-total files, idempotent retry, and motion preferences stored without synthetic state.

I also reviewed screenshots of the home page, meeting finder (mobile) and staff review.

The QA run found and I fixed three real bugs:

- The lost-response recovery panel disappeared once the repository recorded the submission.
- A decorative planet widened the mobile page.
- The header links overflowed at 390 px.

### Unresolved and limits

Updated 2026-12-11. Fixed since the first report:

- **Meeting finder grid.** A common window that starts off the 30-minute grid (for example at :15, or after a buffer) now offers its own start as a slot, then grid-aligned starts. There are tests for both.
- **Staff nav.** «Revisión» stays highlighted on the review detail route.
- **Waiving.** Staff can exonerate any assignment still waiting on the member from «Asignaciones abiertas» in Solicitudes. A reason is required, the person sees it, and the history is kept.
- **Bundle.** Routes are code-split. The main chunk went from about 500 kB to 404 kB (128 kB gzip). Each page loads on its first visit.
- **Automated accessibility.** axe-core found no contrast failures. It found accessible names that did not contain the visible text (wordmark, home community card, «quitar» buttons) and staff tables that scrolled on mobile but could not be focused. All are fixed. A keyboard-only receipt submission now passes from the skip link to the announced reference. «Usar ejemplo» with nothing chosen now explains what to do instead of doing nothing.

Still open:

- **Accessibility.** The checks are automated. Nobody has done a screen-reader pass (VoiceOver/NVDA) or tested on a touch device. The native file picker and `<select>` popups are the browser's own widgets and were not driven by keyboard in the script.
- **Data does not survive a reload by default.** State lives in memory. An opt-in setting in Ajustes persists *synthetic* state (local file names are scrubbed). Motion preferences persist. A reset control is available.
- **File previews.** Local file previews exist only in the current tab. In demo mode originals are never stored, so "originals are kept with each revision" holds as metadata only.
- **Meeting finder.** Working windows are fixed per person. There are no quiet hours and no ranking for time-zone fairness.
- **Bundle.** Most of the remaining main chunk is React and `@supabase/supabase-js`. Loading the Supabase client only in connected mode would shrink demo mode further, but it touches the session and API layers, so it was left for a pass that can rerun the connected QA.
- **Brand.** Licensing for the «Wosker» font is unconfirmed (Anton stands in), and there are no official logo assets.

## 4. Three choices for Alejandro to review (in `/motion`)

1. **Primary button: A "Estela" vs B "Sombra que salta".** In A, a pink/green streak crosses *inside* the button, so the hit area never moves. In B, the button lifts 2 px and a pink offset shadow snaps under it, which is more brutalist but physically moves the button. Default: A.
2. **Successful submission: A "Cometa" vs B "Sello".** In A, a small comet flies (under 700 ms) from the confirmation to the "Historial" marker it points to. B is a "Recibido ✓" stamp that settles in place. A is the more on-brand experiment. B is calmer, and its static form is already the reduced-motion version. Decide whether the comet appears on every submission or only on milestones.
3. **Home composition and display type.** The giant "HOLA, VALERIA" with a tilted pink band, a green next-action card with an offset shadow and planet, and a numbered "Después" list. Check whether this editorial scale is right for weekly use or should shrink after the first visit. Anton stands in for the site's `Wosker`; whether Wosker is licensed for product use is the open question.

## 5. Next smallest production slice (not implemented)

Make **journey 1 (one receipt request) real for an invited pilot of about 5 members and 1 reviewer**:

- invite-only authentication;
- server-side authorization by assignment and reviewer scope;
- durable Postgres records for assignments, submissions, revisions and reviews, with idempotency keys enforced on the server;
- private object storage for originals with server-side type and size validation;
- an audit log;
- one configured benefit (books) and one published policy version;
- no extraction: manual entry only, with the extraction interface kept as a seam.

Everything else stays on synthetic data until staff confirm the operating model for that workflow.

## 6. Connected pilot: Supabase + auth (added 2026-12-03)

### What changed

- **Auth.** The app opens on a sign-in screen: email + password, magic link, or "Explorar la demo". A new account sees **nothing** until an admin links it to a person with `admin_link_user` (SQL editor only; not callable from the app). Pre-invited emails link themselves on sign-up. Staff-only accounts go straight to the staff workspace, and member accounts never see the role switch.
- **Data.** Requests, assignments, transitions, submissions, revisions, reviews, benefits, awards, payments, resources (versions and drafts) and profiles live in Postgres. Every table has RLS: members read their own rows, staff read operational rows, and drafts are staff-only. `anon` has no table access.
- **State changes go through functions.** `save_draft`, `submit_revision`, `mark_not_applicable`, `confirm_profile_snapshot`, `review_submission`, `staff_transition`, `create_request` and `publish_resource` are `SECURITY DEFINER` functions that:
  - check who is calling;
  - mirror the TypeScript state machine;
  - validate fields, money decimals and required evidence;
  - lock the assignment row.

  `submit_revision` is idempotent per (assignment, key). The server issues the `CMT-YYYY-####` reference and records policy versions. Self-review is refused unless `app_config.allow_self_review` is on; the seed turns it on for trying both sides.
- **Evidence files.** Files go to a private `evidence` bucket (10 MB, PDF/JPEG/PNG) under `{person}/{assignment}/{uuid}`, and only when a draft is saved or the request is submitted.
  - Storage policies allow uploads only into your own folder, against your own assignment. There are no update or delete policies.
  - The submit function rejects paths outside your folder or objects that don't exist.
  - Staff previews use 5-minute signed URLs.
- **One async API.** `src/data/api.ts` keeps the repository's method signatures: demo mode calls the in-memory repository, and connected mode calls Supabase and then re-reads the visible state. Nothing is shown as saved until the server confirms it.
- **Env fencing.** Vite reads only `env/` and exposes only the URL and publishable key. The root `.env` is still never read.
- **Hosted project.** The migration and synthetic seed are applied. A signed-out request to the REST API gets `permission denied` for tables and for `admin_link_user`.

### Still simulated in connected mode

- Community, mentoring, meeting proposals and availability: other members are fictional fixtures.
- CV extraction proposals. Accepting one does save the resulting profile.
- Reminder previews.

### Known limits

- Supabase keeps the auth session in `localStorage`, which the magic-link flow needs. App data is never written to browser storage in connected mode.
- If a submit fails after a file has uploaded, the uploaded object stays without a revision pointing to it. A cleanup job is not built.
- Benefit/award/payment and resource-draft writes are direct table writes under staff-only RLS rather than functions. They are validated by the client and by DB constraints, including the currency-match trigger.
- The hosted project's auth URL settings (Site URL, redirect URLs) and email confirmation are dashboard settings. They were not changed from here.
- No audit log beyond assignment transitions and review records.


## 7. Overhaul: sidebar, one task per screen, becario-informed flows (2026-12-18)

### Structure

- **Navigation.** A left sidebar of collapsible groups lists every individual item: each request, each trajectory section, mentoring, each resource; for staff, each submission, request, mentor call, benefit task and resource. On phones it becomes a drawer behind «Menú». Lucide icons mark groups, sections, states and key actions.
- **One task per screen.** Every screen has a compact title with its status and a single task. The home screen is just the next action.
- **Removed:** the big explanatory titles and ledes, the prototype banner and footer, and the «Simulación» provenance labels. Error messages stay.
- **Trade-off:** the earlier brief asked for visible «Simulación» labels and a labelled prototype role switch. You asked to remove disclaimers, so the demo controls now read simply «Simular respuesta…», and the Miembro/Staff switch sits in the sidebar footer.

### Built from becario answers

- **Requests.**
  - Grades every term ask for the period, the GPA and a transcript.
  - Travel evidence asks for an itinerary and proof of purchase.
  - **Book receipts are on demand**: «Subir comprobante de libros» starts a new submission each time you buy books. There's no deadline and they never show as overdue.
  - Requests can define their own fields and evidence. Sample files and simulated reading apply only to receipts.
- **Mentoring.**
  - Cometa opens a call for mentors (**convocatoria**). Becarios sign up with topics and how many people they can take (1 or 2).
  - Staff assign mentees within that limit, so a full mentor is refused with a clear message.
  - Members see «Te acompañan» (their mentors) and «Acompañas» (their mentees), each with «Agendar».
  - Meeting proposals get a reply, accepted or declined. A decline offers «Proponer otro horario».
  - This replaces the open request directory.
- **Wellbeing.** Each becario has an assigned therapist. «Bienestar» opens that therapist's own Google booking page; only the member sees it. Staff assign therapists at `/staff/bienestar`. No session content is stored.
- **Other gaps closed:**
  - education can be edited;
  - staff can change a request's deadline (open assignments follow it) and add people.

### Opportunities (help wanted)

- **Home.** It shows two kinds of need: «Te necesitamos» (the next thing assigned to you) and «Oportunidades» (up to three open ones you haven't joined). The open mentor call appears there as a Mentoría opportunity.
- **Staff.** Staff publish an opportunity with:
  - a title, a description and tags (presets Voluntariado, Eventos, Mentoría, Talleres, Postulantes, plus custom ones);
  - optionally, an event date, a closing date, a spot limit and one question for whoever signs up.
  - They get a link to paste into any email, see the sign-ups with their answers, and can close or reopen.
- **Members.** Members sign up in the platform. A full or closed opportunity refuses new sign-ups, and signing up twice keeps a single entry. Members can cancel while it's open.
- **Shared links and sign-in.** A shared link survives sign-in: the magic link now returns to the page that was opened. In Supabase Auth the redirect allow-list needs `<origin>/**`.

### Wellbeing: a growing therapist list

- **Staff screens.** Bienestar is a staff group with two screens.
  - «Asignaciones»: who sees whom.
  - «Terapeutas»: add a therapist (name + https link to their own booking page), edit, deactivate, or delete when nobody is assigned. Only active therapists can be assigned.
- **Database.** Migration `20261218120000_wellbeing.sql` adds `therapists` and `therapist_assignments`, with a separate `wellbeing` role.
  - Wellbeing staff manage the data.
  - General staff without that role see nothing.
  - A member reads only their own assignment and therapist.
  - pgTAP: 10 new tests (57/57 in total, run on the local stack).
  - Connected mode reads and writes these tables.
- **Real data without committing it.** The repository is public, so real names and links go in `env/seed.local.json`, which git ignores. Demo mode reads it for local testing; see `env/seed.local.example.json`. In production, wellbeing staff enter them in the app.

### Still open

- **Connected mode.** These flows run in demo mode. Opportunities, mentoring, meetings, on-demand starts and request editing aren't in the server schema yet; therapists are. On-demand starts and request editing return «Aún no disponible en modo conectado». Mentoring, meetings and therapist assignment remain synthetic in connected mode, and the server schema doesn't have them yet.
- **Prod Supabase.** It is not connected. The root `.env` only holds a database password (not used), and the CLI login sees only the «La Comunidad» project.
- **Booking links.** Therapist booking links point to example.org placeholders. Real links are personal, so they belong in the database, not in this public repository.
