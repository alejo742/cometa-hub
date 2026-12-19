# Cometa Hub · prototype

A reviewable prototype of a personal space for the Cometa community. Members see what needs attention, keep their trajectory current and find people to talk to. Staff get a review workspace. The interface is in Spanish.

It runs in two modes:

- **Demo** (no account): everything is synthetic and in memory. Nothing is uploaded, sent, booked or paid.
- **Connected pilot** (signed in): requests, submissions, reviews, benefits, resources and trajectory are stored in Supabase behind Row Level Security, and evidence files go to a private bucket. Community, mentoring and meetings stay simulated.

All seeded people, amounts and documents are fictional. The proposed product details are a prototype for review, not approved Cometa policy.

## Run

```bash
npm install
cp env/.env.example env/.env.local   # then fill in the project URL and publishable key (or leave empty for demo only)
npm run dev                          # http://127.0.0.1:5173
# or a production build:
npm run build && npm run preview     # http://127.0.0.1:4173
```

Vite reads environment files **only from `env/`** and exposes only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Both are public by design. The root `.env` is never read. Never put a secret or service-role key in `env/`.

## Supabase

| Path | What |
| --- | --- |
| `supabase/migrations/` | Schema, RLS policies, the state-machine functions and the private `evidence` bucket |
| `supabase/seed.sql` | Synthetic data, generated from `src/data/fixtures.ts` by `npm run seed:gen` |
| `supabase/tests/database/` | pgTAP tests for RLS, the functions and storage (`npm run db:test`) |
| `supabase/config.toml` | Local stack on ports 55420–55429, so it can run beside other projects |

### Local stack

```bash
supabase start          # Docker; applies migrations + seed
npm run db:test         # 47 pgTAP checks
supabase db reset       # back to the seed
```

### Hosted project

```bash
supabase link --project-ref <ref>
supabase db push --include-seed   # first time; later just `supabase db push`
```

### Accounts

Anyone can create an account, but a new account sees **nothing** until an admin links it to a person. Run this in the SQL editor (it cannot be called from the app):

```sql
-- link an existing account, or pre-invite an email (it links itself on sign-up)
select public.admin_link_user('someone@example.com', 'p-valeria', false);
-- true as the third argument also grants the staff role
select public.admin_link_user('reviewer@example.com', 'p-carmen', true);
```

The seed sets `allow_self_review = true` so one person can try both sides. Turn it off for a real pilot:

```sql
update public.app_config set value = 'false' where key = 'allow_self_review';
```

In the dashboard under **Authentication → URL Configuration**, set the Site URL and redirect URLs to where the app runs (for example `http://127.0.0.1:5173`), or magic links will open the wrong address.

## Checks

```bash
npm run typecheck   # TypeScript, strict
npm test            # Vitest: meeting intervals, request transitions, idempotency, money
npm run db:test     # pgTAP against the local stack
npm run qa          # Playwright + local Chrome: demo journeys at 1280px and 390px (needs a preview running; QA_BASE overrides the URL)
npm run qa:a11y     # axe-core WCAG 2.1 A/AA on every route at both widths, plus a keyboard-only receipt journey
npm run qa:layout   # 21 screens/states at 320, 390, 768, 1024 and 1440px: overflow detection + full-page screenshots
node qa/remote.mjs  # connected journey against the LOCAL stack only (see the header of the file)
```

QA screenshots are written to `qa-screenshots/`, which git ignores.

## Local real data

This repository is public. To try real data locally, such as a therapist's booking link, copy `env/seed.local.example.json` to `env/seed.local.json`, which git ignores. Demo mode loads it. In production, staff enter that data in the app.

## Map

| Path | What |
| --- | --- |
| `src/domain/` | Pure typed logic: `meetings.ts` (free/busy intervals), `money.ts`, `requests.ts` (state machine), `extraction.ts` (mock), `time.ts` (IANA zones) |
| `src/data/` | Synthetic `fixtures.ts`, the in-memory `repository.ts`, `api.ts` (one async facade: demo or Supabase), `remote.ts` (row mapping) |
| `src/app/Session.tsx` | Sign-in, "not linked" screen, demo choice |
| `src/lib/` | Supabase client and generated database types |
| `src/motion/experiments.ts` | Motion manifest: experiments, variants and review states |
| `src/styles/tokens.css` | Design and motion tokens. Provenance is in `src/design/BRAND_PROVENANCE.md` |
| `src/pages/` | Member pages, `staff/` workspace, `MotionLab.tsx`, `Settings.tsx` |
| `qa/` | Browser journey scripts and synthetic test files |

## Routes

Navigation is a left sidebar with collapsible groups (a drawer on phones). Each screen does one thing.

- **Member:**
  - `/`: «Te necesitamos» (the next thing assigned to you) and «Oportunidades» (help wanted you can join);
  - `/oportunidades`, `/oportunidades/:id`: browse by tag and sign up (this is the shareable link);
  - `/gestiones/:id`: one request; `/gestiones/nuevo/:requestId` starts an on-demand one, such as a book receipt;
  - `/trayectoria/{sobre-ti,educacion,experiencia,cv,reporte}`;
  - `/comunidad`: my mentors, my mentees and meetings;
  - `/comunidad/convocatoria`: sign up as a mentor;
  - `/comunidad/reunion`: the meeting finder;
  - `/recursos`, `/recursos/:id`;
  - `/bienestar`: the assigned therapist's booking page.
- **Staff:**
  - `/staff`: to review; `/staff/revision/:id`; `/staff/esperando`: remind or exonerate;
  - `/staff/solicitudes/:id` (edit the due date and add people), `/staff/solicitudes/nueva`;
  - `/staff/oportunidades/:id` (sign-ups, copy link, close), `/staff/oportunidades/nueva` (title, tags, date, spots, question);
  - `/staff/mentorias/:callId` (assign mentees, 1–2 per mentor), `/staff/mentorias/nueva`;
  - `/staff/beneficios/{asignaciones,categorias,asignar,pago,nueva}`;
  - `/staff/recursos/:id`;
  - `/staff/bienestar`: therapist assignment; `/staff/bienestar/terapeutas`: add, edit or deactivate therapists.
- **Both:** `/motion` (motion lab) · `/ajustes`

In demo mode the **Miembro / Staff** switch is a view control only. In connected mode it appears only for accounts with the staff role, and the database enforces access whatever the UI shows.

See `DEVELOPMENT_REPORT.md` for what is simulated, the known limitations and the open review choices.
