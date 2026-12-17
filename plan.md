# Event Manager: Build Plan (CM2040 DNW Midterm)

Stack: Node 16+, Express 4, SQLite3, EJS (server-side rendering). Template project is mandatory.
Run commands graders use: `npm install` -> `npm run build-db` -> `npm run start`. Nothing else.

Legend: **[BASE]** = required by the brief, **[EXT]** = extension (40 marks), **[DOC]** = needed for the report/code PDF.

---

## 0. Ground rules (apply to every file)

- Every route gets a comment block above it: `@desc` (purpose), `@input` (params, query, body), `@output` (render/redirect/json).
- Every DB call gets a comment: purpose, inputs, outputs.
- `const`/`let` only, never implicit globals (template's `query = ...` is sloppy: fix it).
- Always parameterised SQL (`?`), never string-concatenated values.
- Naming: `camelCase` in JS, `snake_case` in SQL, `kebab-case` for view filenames.
- Wrap code you wrote yourself in markers (needed for the code PDF, **zero marks if missing**):
  ```js
  // ===== START: code written by me (Manish) without assistance =====
  ...
  // ===== END: code written by me =====
  ```
- Mutations (delete, publish, create) are `POST`, never `GET`.
- Dates stored as ISO text (`YYYY-MM-DDTHH:MM`) so they sort correctly with `ORDER BY`.

---

## 1. Directory layout

```
project-root/
├── index.js                     # app entry: middleware, session, route mounting, error handler
├── package.json                 # deps + scripts (build-db, start)
├── db_schema.sql                # ALL tables + seed data (never create tables elsewhere)
├── README.md                    # replaced with setup steps + extra library list
├── plan.md                      # this file (delete before submission)
├── helpers/
│   └── db.js                    # promisified wrappers around global.db (run/get/all)
├── middleware/
│   └── require-login.js         # [EXT] blocks /organiser/* unless logged in
├── routes/
│   ├── main.js                  # [BASE] "/"
│   ├── organiser.js             # [BASE] /organiser/*
│   ├── attendee.js              # [BASE] /attendee/*
│   └── auth.js                  # [EXT] /login, /logout
├── views/
│   ├── partials/
│   │   ├── header.ejs           # <head>, nav, site name
│   │   └── footer.ejs           # closing tags
│   ├── main-home.ejs            # [BASE]
│   ├── organiser-home.ejs       # [BASE]
│   ├── organiser-settings.ejs   # [BASE]
│   ├── organiser-edit-event.ejs # [BASE]
│   ├── attendee-home.ejs        # [BASE]
│   ├── attendee-event.ejs       # [BASE]
│   ├── booking-confirmation.ejs # nice-to-have after booking
│   ├── login.ejs                # [EXT]
│   ├── organiser-bookings.ejs   # [EXT]
│   └── error.ejs                # generic error / 404 page
└── public/
    └── main.css                 # styling (or Bootstrap via CDN/npm, list it in README)
```

---

## 2. Database: `db_schema.sql`

Keep `PRAGMA foreign_keys=ON;` and the `BEGIN TRANSACTION; ... COMMIT;` wrapper from the template. Delete the example `users` / `email_accounts` tables.

### Table `site_settings` [BASE]
Single-row table (enforced with `CHECK (id = 1)`).
| column | type | notes |
|---|---|---|
| id | INTEGER PRIMARY KEY CHECK (id = 1) | only one row ever |
| site_name | TEXT NOT NULL | e.g. "Stretch Yoga" |
| site_description | TEXT NOT NULL | e.g. "Yoga classes for all ages and abilities" |

Seed: `INSERT INTO site_settings (id, site_name, site_description) VALUES (1, 'My Event Manager', 'Events for everyone');`

### Table `events` [BASE]
| column | type | notes |
|---|---|---|
| event_id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| title | TEXT NOT NULL DEFAULT 'Untitled event' | |
| description | TEXT NOT NULL DEFAULT '' | |
| event_date | TEXT | ISO datetime; nullable while still a draft |
| status | TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')) | |
| created_at | TEXT NOT NULL | set on creation |
| modified_at | TEXT NOT NULL | updated on every edit |
| published_at | TEXT | NULL until published |
| full_ticket_total | INTEGER NOT NULL DEFAULT 0 CHECK (full_ticket_total >= 0) | tickets for sale |
| full_ticket_price | REAL NOT NULL DEFAULT 0 CHECK (full_ticket_price >= 0) | |
| concession_ticket_total | INTEGER NOT NULL DEFAULT 0 CHECK (concession_ticket_total >= 0) | |
| concession_ticket_price | REAL NOT NULL DEFAULT 0 CHECK (concession_ticket_price >= 0) | |

Note: the brief's edit-form field list omits event date, but events need one (attendee page sorts by it). Add a date/time input.

### Table `bookings` [BASE]
| column | type | notes |
|---|---|---|
| booking_id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| event_id | INTEGER NOT NULL | FK -> events(event_id) **ON DELETE CASCADE** (so deleting an event removes its bookings) |
| attendee_name | TEXT NOT NULL | |
| full_qty | INTEGER NOT NULL DEFAULT 0 CHECK (full_qty >= 0) | |
| concession_qty | INTEGER NOT NULL DEFAULT 0 CHECK (concession_qty >= 0) | |
| booked_at | TEXT NOT NULL | |
| CHECK (full_qty + concession_qty > 0) | | must book at least one ticket |

Remaining tickets are **computed, not stored**:
`full_remaining = full_ticket_total - COALESCE(SUM(full_qty), 0)` (same for concession) via LEFT JOIN + GROUP BY.

### Table `organisers` [EXT]
| column | type | notes |
|---|---|---|
| organiser_id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| username | TEXT NOT NULL UNIQUE | |
| password_hash | TEXT NOT NULL | bcrypt hash, never plaintext |

Seed one organiser (hash generated once with bcryptjs and pasted into the SQL; put the demo username/password in the README so graders can log in).

### Relationships (for the ER diagram, crow's foot)
- `events` 1 ---< `bookings` (one event has many bookings; a booking belongs to exactly one event)
- `site_settings` and `organisers` stand alone (highlight `organisers` as extension)

---

## 3. `index.js`: app entry

Does not contain route logic, only wiring.

| Step / function | What it does |
|---|---|
| Express + EJS setup | `app.set('view engine','ejs')`, `express.urlencoded({extended:true})` (replaces body-parser, which template pulls in implicitly), `express.static('public')` |
| SQLite connection | Keep the template's `global.db` block (opens `database.db`, enables foreign keys) |
| `express-session` [EXT] | `app.use(session({secret, resave:false, saveUninitialized:false}))`; secret from `process.env.SESSION_SECRET` with a dev fallback |
| `res.locals` middleware | Loads `site_settings` once per request into `res.locals.site` so every view/header can show site name; also exposes `res.locals.isLoggedIn` [EXT] |
| Mount routers | `/` -> `routes/main`, `/organiser` -> `requireLogin` + `routes/organiser` [EXT], `/attendee` -> `routes/attendee`, `/` -> `routes/auth` [EXT] |
| 404 handler | Last `app.use` before error handler: renders `error.ejs` with status 404 |
| Error handler | 4-arg `(err, req, res, next)`: logs error, renders `error.ejs` with 500 (hide stack from users) |
| `app.listen(3000)` | Starts server |

---

## 4. `helpers/db.js`: promisified DB wrappers

Lets routes use `async/await` instead of nested callbacks. Note: use `function` callbacks (not arrows) inside `db.run` so `this.lastID` / `this.changes` work.

| Function | Inputs | Output |
|---|---|---|
| `dbAll(sql, params=[])` | SQL string, param array | Promise -> array of row objects |
| `dbGet(sql, params=[])` | SQL string, param array | Promise -> single row object or `undefined` |
| `dbRun(sql, params=[])` | SQL string, param array | Promise -> `{ lastID, changes }` |

---

## 5. Routes

### 5.1 `routes/main.js` [BASE]

| Route | Purpose | Output |
|---|---|---|
| `GET /` | Default landing page | Renders `main-home.ejs` with two links (Organiser Home, Attendee Home) |

### 5.2 `routes/organiser.js` [BASE]

Helper functions at the top of the file:

| Function | What it does |
|---|---|
| `getEventsByStatus(status)` | SELECT events with that status plus per-event ticket counts (and remaining tickets via LEFT JOIN on bookings). Published ordered by `published_at DESC`, drafts by `created_at DESC`. Returns array. |
| `getCurrentTimestamp()` | Returns `new Date().toISOString()`. Single place for timestamps. |
| `validateEventForm(body)` | Checks title non-empty, date valid, ticket counts are integers >= 0, prices >= 0. Returns `{ errors: [], cleaned: {...} }`. |

Routes:

| Route | Purpose | Input | Output |
|---|---|---|---|
| `GET /organiser` | Organiser Home Page | none | Renders `organiser-home.ejs` with site settings, `publishedEvents`, `draftEvents`. Heading: "Organiser Home Page". Share link per published event: `/attendee/events/:id` |
| `POST /organiser/events/new` | "Create New Event" button | none | INSERTs a draft (`status='draft'`, `created_at = modified_at = now`), redirects to `/organiser/events/:newId/edit` |
| `GET /organiser/events/:id/edit` | Edit Event Page | `:id` | Renders `organiser-edit-event.ejs` with the event prefilled and created date shown; 404 if missing |
| `POST /organiser/events/:id/edit` | Save changes | `:id`, form body (title, description, event_date, ticket totals and prices) | Validates; on error re-renders form with messages and entered values; on success UPDATEs row, sets `modified_at = now`, redirects to `/organiser` |
| `POST /organiser/events/:id/publish` | Publish draft | `:id` | UPDATE `status='published'`, `published_at = now`; redirect `/organiser`. Optional guard: refuse to publish if title/date missing |
| `POST /organiser/events/:id/delete` | Delete event | `:id` | DELETE row (bookings cascade); redirect `/organiser` |
| `GET /organiser/settings` | Site Settings Page | none | Renders `organiser-settings.ejs` prefilled with current name/description. Heading: "Site Settings Page" |
| `POST /organiser/settings` | Save settings | body: `site_name`, `site_description` | Server-side validation (both non-empty after trim); on error re-render with message; else UPDATE `site_settings WHERE id=1`, redirect `/organiser`. Also add HTML `required` for client-side check |
| `GET /organiser/events/:id/bookings` [EXT] | See bookings for an event | `:id` | Renders `organiser-bookings.ejs`: attendee list, ticket totals, revenue |
| `POST /organiser/bookings/:bookingId/cancel` [EXT] | Cancel a booking | `:bookingId` | DELETE booking (frees up tickets), redirect back to that event's bookings page |

### 5.3 `routes/attendee.js` [BASE]

| Function | What it does |
|---|---|
| `getPublishedEvents()` | SELECT published events `ORDER BY event_date ASC` (next event first). Consider hiding past events (`WHERE event_date >= now`) or just sorting; decide and mention it in README. |
| `getEventWithAvailability(eventId)` | SELECT one **published** event with `full_remaining` and `concession_remaining` (totals minus SUM of bookings). Returns row or undefined. |
| `tryCreateBooking(eventId, name, fullQty, concessionQty)` | Atomic booking, see below. Returns `{ ok, reason }`. |

**Atomic booking query** (single statement so two people can't oversell at the same time):
```sql
INSERT INTO bookings (event_id, attendee_name, full_qty, concession_qty, booked_at)
SELECT ?, ?, ?, ?, ?
WHERE (SELECT full_ticket_total - COALESCE((SELECT SUM(full_qty) FROM bookings WHERE event_id = ?), 0)
       FROM events WHERE event_id = ? AND status = 'published') >= ?
  AND (SELECT concession_ticket_total - COALESCE((SELECT SUM(concession_qty) FROM bookings WHERE event_id = ?), 0)
       FROM events WHERE event_id = ? AND status = 'published') >= ?;
```
`changes === 0` means not enough tickets (or event not published), so show an error.

| Route | Purpose | Input | Output |
|---|---|---|---|
| `GET /attendee` | Attendee Home Page | none | Renders `attendee-home.ejs`: heading "Attendee Home Page", site name/description, event list (title + date, each links to event page) |
| `GET /attendee/events/:id` | Attendee Event Page | `:id` | Renders `attendee-event.ejs`: title, description, date, both ticket types with price and remaining count, quantity inputs (`min=0`, `max=remaining`), name field, Book button, back button to `/attendee`. 404 if draft/missing |
| `POST /attendee/events/:id/book` | Make a booking | body: `attendee_name`, `full_qty`, `concession_qty` | Validate (name non-empty, qty integers >= 0, total >= 1); call `tryCreateBooking`; on failure re-render event page with error; on success render `booking-confirmation.ejs` |

---

## 6. [EXT] Auth: `routes/auth.js` + `middleware/require-login.js`

Extra libraries: `express-session` (allowed by the brief), `bcryptjs` (pure JS, installs everywhere, unlike native `bcrypt`). Justify both in README and report.

| File / function | What it does |
|---|---|
| `GET /login` | Renders `login.ejs` |
| `POST /login` | Looks up organiser by username, `bcrypt.compare(password, hash)`; on success sets `req.session.organiserId` (call `req.session.regenerate` first to prevent session fixation) and redirects to `/organiser`; on failure re-render with a generic "Invalid username or password" |
| `POST /logout` | `req.session.destroy`, redirect to `/` |
| `requireLogin(req, res, next)` | If `req.session.organiserId` missing, redirect to `/login`; else `next()` |

Attendee routes stay public. The Organiser Home link on the Main Home page just redirects to login if needed.

Report talking points: sessions and cookies (course content), password hashing and why not plaintext (beyond course), middleware chain protecting a whole router prefix.

---

## 7. Views

All views include `partials/header.ejs` / `footer.ejs`. Header shows site name and nav.

| View | Data passed in | Must contain (from the brief) |
|---|---|---|
| `main-home.ejs` | none | Link to Organiser Home, link to Attendee Home, nothing else needed |
| `organiser-home.ejs` | `publishedEvents`, `draftEvents` | `<h1>Organiser Home Page</h1>`; site name + description; link to Settings; "Create New Event" button (POST form); **Published list**: title, event date, created, published, ticket counts, share link, delete button (POST form); **Draft list**: same info, edit link, publish button, delete button |
| `organiser-settings.ejs` | `settings`, `errors` | `<h1>Site Settings Page</h1>`; form with name + description (prefilled, `required`); submit; back button to `/organiser` |
| `organiser-edit-event.ejs` | `event`, `errors` | `<h1>Organiser Edit Event Page</h1>`; created date shown; fields: title, description, date, full qty + price, concession qty + price; submit; back button to `/organiser` |
| `attendee-home.ejs` | `events` | `<h1>Attendee Home Page</h1>`; site name + description; events ordered soonest first, each linking to its page |
| `attendee-event.ejs` | `event`, `error` | `<h1>Attendee Event Page</h1>`; title, description, date, ticket types + prices + remaining; number inputs; name input; Book button; back button to `/attendee` |
| `booking-confirmation.ejs` | `event`, `booking` | Summary of what was booked, link back |
| `login.ejs` [EXT] | `error` | Username + password form |
| `organiser-bookings.ejs` [EXT] | `event`, `bookings`, `totals` | Table of bookings with cancel buttons; tickets sold, revenue |
| `error.ejs` | `status`, `message` | Friendly error page with link home |

EJS reminder: `<%= %>` escapes output (use for all user data, prevents XSS), `<%- %>` is raw (only for including partials).

---

## 8. Styling: `public/main.css`

Minimum: consistent typography, spacing, readable tables/lists, visible buttons, a distinct look for destructive (delete) buttons, responsive layout. Bootstrap is allowed if listed in README, but the built CSS must ship with the submission (CDN link is fine if you accept internet dependence; safer to `npm install bootstrap` and serve from `node_modules` via `express.static`, or copy the CSS into `public/`).

---

## 9. `package.json` changes

- Dependencies to add with `npm install --save`: `express-session`, `bcryptjs` (+ `express-validator` or `joi` if used)
- Scripts: keep `build-db`, `build-db-win`, `clean-db`, `clean-db-win`, `start`
- Rename `name`/`description`/`author`

---

## 10. Build order (stream schedule)

| # | Block | Done when |
|---|---|---|
| 1 | Scaffold: unzip template, `npm install`, create folders, `db_schema.sql` with all tables + seeds, `helpers/db.js`, split routes, header/footer partials | `npm run build-db && npm start` boots clean |
| 2 | Main Home + Settings (GET/POST + validation) | Edit settings, see them in the header |
| 3 | Organiser Home: create draft, list, publish, delete | Full draft -> published -> delete loop works |
| 4 | Edit Event page + validation + modified_at | Values prefill and persist |
| 5 | Attendee Home + Event page | Sorted list, details render |
| 6 | Booking with atomic availability check | Can't exceed remaining; remaining updates after booking |
| 7 | Base styling pass | Everything readable and consistent |
| 8 | [EXT] Login/logout + `requireLogin` | `/organiser/*` redirects when logged out |
| 9 | [EXT] Bookings dashboard + cancel | Organiser sees and cancels bookings; availability recovers |
| 10 | Comment audit + "written by me" markers | Every route/query commented, markers on all own code |
| 11 | Clean-install test | Delete `node_modules` + `database.db`, run the 3 grader commands |
| 12 | [DOC] Architecture diagram, ER diagram, 1000-word report | Extension parts highlighted, snippets with file + line numbers |
| 13 | [DOC] Video (<= 2:30) | Covers every feature + extension, rehearsed |
| 14 | [DOC] Code PDF (text, not screenshots) with markers | Opens, searchable, markers visible |

---

## 11. Test checklist (run before submitting)

- [ ] `/` shows only the two links
- [ ] Organiser and Attendee home URLs are different
- [ ] Settings: empty field blocked; save redirects to Organiser Home; header updates
- [ ] Create Event makes a draft and redirects to its edit page
- [ ] Edit prefills; submit updates `modified_at`; created date unchanged
- [ ] Publish moves event to published list and stamps `published_at`
- [ ] Delete works for drafts and published events (and bookings cascade)
- [ ] Share link opens the right Attendee Event Page
- [ ] Attendee list sorted soonest first; drafts never visible to attendees
- [ ] Draft event URL on attendee side returns 404 (can't book unpublished events)
- [ ] Booking more than remaining is rejected; remaining count drops after booking
- [ ] Zero tickets / empty name rejected
- [ ] HTML in titles/names displays as text (no XSS)
- [ ] [EXT] Logged-out access to `/organiser` redirects to `/login`
- [ ] [EXT] Cancelled booking frees tickets
- [ ] Fresh clone: `npm install`, `npm run build-db`, `npm run start` works with no errors
- [ ] README replaced; extra libraries listed; demo login credentials included

---

## 12. Submission bundle

1. Source zip (no `node_modules`, no `database.db`, README replaced)
2. Report PDF (<= 1000 words): architecture diagram, ER diagram (crow's foot), extension write-up
3. Video (<= 2.5 min, mp4)
4. Code PDF (text, with start/end "written by me" markers)
