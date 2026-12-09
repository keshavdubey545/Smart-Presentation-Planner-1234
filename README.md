# Smart Presentation Planner

Smart Presentation Planner helps **anyone who gives a presentation**—students, teachers, professionals, project teams, founders pitching, speakers, trainers, and community groups—create an **editable slide outline and timed speaker plan** before opening slide-design software. Define your topic, audience, and duration, balance seconds across slides, check speaking notes at 130 words per minute, rehearse with a live countdown ring, and export clean handouts.

---

## Architecture

```text
+-----------------------+       httpOnly JWT Cookie        +----------------------------------+
|  Browser (React SPA)  | <------------------------------> |  Express 4 REST API (/api/*)     |
|  - client/api.ts      |       JSON in / JSON out         |  - Auth, ownership & 403 guards  |
|  - shared/validation  |                                  |  - shared/validation & timeUtils |
|  - shared/timeUtils   |                                  |  - rate limiters & helmet/CORS   |
+-----------------------+                                  +----------------+-----------------+
                                                                            |
                                                   +------------------------+------------------------+
                                                   |                                                 |
                                                   v                                                 v
                                   +-------------------------------+                 +-------------------------------+
                                   |  Repositories (SQLite)        |                 |  Suggest Service (Server-only)|
                                   |  - better-sqlite3             |                 |  - @google/genai (15s timeout)|
                                   |  - Parameterized SQL only     |                 |  - Labelled mock fallback     |
                                   +-------------------------------+                 +-------------------------------+
```

The Express server mounts Vite middleware in development and serves the compiled bundle (`dist/`) in production, deploying as **one web service with one public URL**.

---

## Setup & Seed Instructions

1. **Install dependencies** (Node 20+ required):
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   - `DEMO_MODE=true` enables the one-click **Demo user switcher** (`Alex Morgan` / `Priya Shah`) and auto-seeds an empty database on startup.
   - Optionally set `GEMINI_API_KEY` and `GEMINI_MODEL` (pick a current model ID from the Gemini API models page; if unset or if the call returns model-not-found, the app falls back to the labelled mock generator).
3. **Seed the database manually** (optional — idempotent, safe to run repeatedly, never duplicates rows):
   ```bash
   npm run seed
   ```
   Creates:
   - **Alex Morgan** (`alex@example.com` / `Demo@12345`) with 4 general-audience presentations (4–6 slides each):
     1. *Introduction to Time Management* (20 min — exact 20:00)
     2. *Product Launch Plan* (30 min — exact 30:00, multi-presenter totals across Alex Morgan, Jordan Lee, Maya Chen)
     3. *Community Garden Proposal* (5 min — exact 05:00)
     4. *Quarterly Update - over time* (10 min target vs. 12:30 planned — intentionally over time to showcase warnings and fixes)
   - **Priya Shah** (`priya@example.com` / `Demo@12345`) with 1 presentation:
     1. *Weekly Team Sync* (10 min — exact 10:00)

   > **Security warning**: Because these demo accounts use a publicly documented password (`Demo@12345`), set `DEMO_MODE=false` and remove the demo users before using the app for any real or private data.

4. **Run in development**:
   ```bash
   npm run dev
   ```
5. **Run tests & WCAG AA contrast audit**:
   ```bash
   npm test
   npm run check:contrast
   ```
6. **Build & run in production**:
   ```bash
   npm run build
   npm start
   ```

---

## Database Storage, Schema & Constraints

All SQL lives inside `/server/repositories/` using parameterized `better-sqlite3` prepared statements (never string-built SQL), with `PRAGMA foreign_keys = ON` enforced on every connection:

- **`users`**: `(id, name, email UNIQUE, password_hash)` — passwords hashed with `bcryptjs`.
- **`presentations`**: `(id, owner_id, topic, audience, duration_minutes)`
  - `CHECK(typeof(duration_minutes) = 'integer' AND duration_minutes BETWEEN 1 AND 240)`
  - `FOREIGN KEY (owner_id) REFERENCES users(id)`
- **`slides`**: `(id, presentation_id, sequence, title, bullets, notes, seconds, presenter)`
  - `bullets` stores a JSON array string (`DEFAULT '[]'`)
  - `CHECK(typeof(seconds) = 'integer' AND seconds >= 5)`
  - `FOREIGN KEY (presentation_id) REFERENCES presentations(id) ON DELETE CASCADE`
  - `UNIQUE (presentation_id, sequence)`

**Limits & Renumbering**:
- Max **100** presentations per user.
- Max slides per presentation = `min(60, floor(duration_minutes * 60 / 5))`.
- Any insert, delete, duplicate, or reorder executes in a single SQLite transaction using two-step UNIQUE-safe renumbering (`sequence = sequence + 100000`, then `1..N`).

---

## Permissions Model (401 / 403 / 404 Semantics)

- Authentication uses a signed JWT stored in an `httpOnly` cookie (`SameSite=Lax` on HTTP/localhost, `SameSite=None; Secure` on HTTPS iframes, 7-day expiry).
- **401 Unauthorized**: Returned on any protected `/api/*` route when the auth cookie is missing, invalid, or expired; the frontend redirects to the Welcome / Login screen.
- **403 Forbidden**: Returned when an authenticated user requests or mutates a presentation or slide belonging to another user (server-enforced via `owner_id`, not just hidden in the UI). The UI renders an **Access denied** illustration screen.
- **404 Not Found**: Returned when the target presentation or slide ID does not exist.

---

## Validation Rules

Shared validation lives once in `/shared/validation.ts` and runs on both client forms and every server write route:
- **Registration**: `name` 1–60 chars; valid email format; `password` >= 8 chars.
- **Presentation**: `topic` 3–120 chars; `audience` 1–120 chars; `duration_minutes` validated on the raw JSON value (accepts only a JSON integer or digits-only string `"1"`–`"240"`, rejecting `0`, negatives, `2.5`, `""`, `"abc"`, `"1e2"`, `null`, whitespace).
- **Slide**: `title` 1–120 chars; `bullets` <= 12 items (1–200 chars each); `notes` <= 2000 chars; `presenter` <= 60 chars; `seconds` whole number >= 5; slide-count cap respected.
- **Text safety**: Raw text is trimmed and stripped of control characters without pre-HTML-escaping; the UI relies on React escaping (zero `dangerouslySetInnerHTML`) and plain text in exports.

---

## Rate Limits & Security

- General `/api` routes: **600 requests / 15 minutes** per IP (generous enough not to interrupt debounced autosave and undo/redo).
- `/api/auth/login`, `/api/auth/register`, and `/api/auth/demo-login`: **20 requests / 15 minutes** per IP.
- `/api/presentations/:id/suggest`: **15 requests / 15 minutes** per IP.
- `helmet`, strict origin-checked CORS (`credentials: true`, no wildcard `*`), and origin validation on cookie-authenticated mutations are active.

---

## Assistive Outline Feature (AI vs. Labelled Mock)

`POST /api/presentations/:id/suggest` runs strictly on the server and never writes directly to SQLite:
- **Live AI (Gemini)**: When `GEMINI_API_KEY` is configured, calls `@google/genai` with a 15-second timeout, validates the returned slides with `/shared/validation.ts`, and scales seconds with `scaleSeconds()` so total planned time equals `duration_minutes * 60` exactly.
- **Labelled Mock**: When `GEMINI_API_KEY` is missing, or if the API fails, times out, returns model-not-found, or produces invalid JSON, falls back to a deterministic general-audience template scaled with `scaleSeconds()`.
- The preview modal always labels the output `"Live AI (Gemini)"` or `"Mock suggestion - not from a live AI"`, allowing edits before saving.

---

## Light-Shaded Pastel Palette & Contrast (`npm run check:contrast`)

All 42 token pairs across Light and Dark modes passed WCAG AA (`>= 4.5:1`) with zero `#000` or near-black colors:
- **Light mode (default)**: Airy canvas `#F7F9FE`, `#FFFFFF` cards, slate-indigo ink `#1E2642` (`14.88:1`), and light-shaded pastel step accents (`Setup #FFCDBE`, `Outline #C5D7FF`, `Notes #B3ECE0`, `Export #E5CCFF`) paired with deep ink (`#1E2642` `>= 10.21:1` on buttons; `#A23E24`, `#2D4CB8`, `#116D5B`, `#6C39A6` `>= 5.78:1` on soft cards).
- **Dark mode**: Soft medium-dark indigo `#23273F` / `#2C314E` with `#F3F5FC` ink (`11.64:1`) and light pastel accents.

---

## Deployment on Render (Single Node Web Service)

- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm start`
- **Env vars**: `NODE_ENV=production`, `JWT_SECRET=<strong random string>`, `DEMO_MODE=true` (or `false` for private use), optional `GEMINI_API_KEY` & `GEMINI_MODEL`.
- **Persistence**:
  - **Render Free tier**: Ephemeral filesystem loses SQLite edits on redeploy, restart, or idle spin-down; with `DEMO_MODE=true`, the server auto-seeds Alex Morgan and Priya Shah on an empty DB so the demo works out of the box (user-created changes do not persist across restarts).
  - **Render Paid tier**: Attach a Persistent Disk at `/var/data` and set `DATABASE_PATH=/var/data/app.db`.

### Public URL & Smoke-Test Checklist

- **Public URL**: `https://<your-render-service>.onrender.com`
- [ ] `GET /api/health` returns `{ "ok": true, "demoMode": true }`
- [ ] Demo login as **Alex Morgan** loads 4 starter presentations
- [ ] Submitting `duration_minutes = 0` shows `"Duration must be a whole number from 1 to 240 minutes."` and writes nothing
- [ ] Opening Alex's presentation while signed in as **Priya Shah** returns HTTP `403` and displays the **Access denied** screen

---

## Assumptions

- TypeScript is used across `/client`, `/server`, `/shared`, and `/tests` (`client/api.ts` serves as the single typed API client).
- In `npm run dev`, `DEMO_MODE` defaults to `true` unless explicitly set to `false` (`DEMO_MODE=false npm run dev`).
- Changing `duration_minutes` on Presentation Setup preserves existing slides untouched; users apply one-click fixes (`Trim proportionally`, `Auto-distribute time`, `Increase duration`) inside Outline Editor.

## Not Completed / Not Verified

- Live Gemini AI responses with an active funded `GEMINI_API_KEY` were not exercised in automated tests (tests unset `GEMINI_API_KEY` to test the deterministic mock fallback path).
- Production hosting on a public Render URL and the manual screenshots/demo video listed in `DELIVERABLES_CHECKLIST.md` remain for the project owner.

---

## Viva Notes

- **Achieving the core purpose**: Users configure goal, audience, and target duration on Step 1 (*Setup*), structure and time-balance slides with drag/reorder/undo/paste-split/auto-distribute on Step 2 (*Outline*), verify spoken length against 130 WPM and practice with an auto-advancing countdown ring on Step 3 (*Notes*), and generate printable handouts or Markdown/JSON/text files on Step 4 (*Export*)—all before styling slides.
- **Validation & ownership architecture**: All inputs pass through shared `/shared/validation.ts` rules on both browser and Express write handlers, while `requireAuth` and `requirePresentationOwner`/`requireSlideOwner` enforce `owner_id` server-side on SQLite.

### Likely Q&As

1. **Why SQLite with a repository layer?** SQLite (`better-sqlite3`) gives single-service synchronous transactions, strict `CHECK` and `FOREIGN KEY` constraints, and zero external DB overhead on Render; keeping all SQL inside `/server/repositories/` makes swapping to PostgreSQL straightforward later.
2. **Why validate on both client and server?** Client validation gives instant inline feedback, while server validation guarantees malicious or scripted API requests (`0`, `2.5`, `"abc"`) can never bypass rules or corrupt the database.
3. **Why 401 vs 403 vs 404?** `401` means unauthenticated (no valid session cookie -> redirect to login); `403` means authenticated user lacks ownership of an existing record -> Access denied screen; `404` means the ID does not exist.
4. **How does UNIQUE-safe renumbering work?** Inside a single SQLite transaction, existing sequences are first shifted by `+100000` so no intermediate `UNIQUE(presentation_id, sequence)` collision occurs, then reassigned continuously `1..N`.
5. **How does scaling guarantee exact total seconds?** `scaleSeconds()` computes proportional targets floored with a `>= 5s` floor, then distributes/removes any 1-second remainder across slides sorted by fractional part until `sum === duration_minutes * 60` exactly.
6. **Why does the Gemini API key stay server-side?** Calling `@google/genai` inside Express keeps `GEMINI_API_KEY` out of client JS bundles, allows rate limiting (`15 / 15 min`), enforces a 15-second timeout, and validates/scales model output cleanly before previewing.
7. **Why are demo accounts gated by `DEMO_MODE`?** Documented credentials (`Demo@12345`) are great for live grading and viva ownership demos (`Alex` vs `Priya`), but setting `DEMO_MODE=false` hides the switcher, disables `/api/auth/demo-login` (`403`), and stops auto-seeding for real deployments.
