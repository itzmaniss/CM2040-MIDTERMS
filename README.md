# Event Manager — CM2040 Database Networks and the Web

A server-rendered Event Manager web application built with Node.js, Express, SQLite3, and EJS. Organisers can manage site settings, create/edit/publish/delete events, and review or cancel attendee bookings; attendees can browse published events and book tickets with atomic seat-availability checks.

## Setup and Running

Prerequisites: Node.js (v16+) and SQLite3.

```bash
npm install
npm run build-db
npm run start
```

On Windows, use `npm run build-db-win` instead of `npm run build-db`.
To reset the database from scratch, run `npm run clean-db` (or `npm run clean-db-win`) followed by `npm run build-db`.

Once running, open [http://localhost:3000](http://localhost:3000).

> Note: The compiled stylesheet (`public/main.css`) is pre-built and included in the repository so no CSS build step is required to run the app.

## Organiser Login Credentials (Extension)

All `/organiser/*` routes are protected by session-based authentication (`middleware/require-login.js`). Attendee routes remain public.

- **Login URL:** `http://localhost:3000/login` (visiting `/organiser` while logged out redirects here automatically)
- **Seeded organiser accounts (`db_schema.sql`):**
  - `admin` / `AdminPass123!`
  - `sarah` / `SarahPass123!`
  - `BIGBAD` / *(custom seeded account)*

Optional environment variable:
- `SESSION_SECRET` — custom secret for signing Express session cookies (defaults to a built-in development fallback in `index.js` so no `.env` file is required to run).

## Seeded Data

Running `npm run build-db` populates `database.db` with:
- **1** site settings record (`My Event Manager`)
- **3** organiser accounts (`admin`, `sarah`, `BIGBAD`)
- **10** sample events (**7** published — including one sold-out workshop and one free community event — and **3** drafts)
- **8** sample bookings across the published events so ticket availability and the Bookings Dashboard are populated immediately

## Key Features and Design Choices

- **Main Home (`/`):** Links directly to Organiser Home (`/organiser`) and Attendee Home (`/attendee`).
- **Organiser Home & Event Lifecycle:** Create drafts, edit details/ticket allocations/prices (updating `modified_at` while keeping `created_at` immutable), publish drafts (requires title and date, stamps `published_at`), and delete events (bookings cascade via `ON DELETE CASCADE`).
- **Site Settings (`/organiser/settings`):** Edits the single `site_settings` row (`id = 1`) with server-side and client-side validation.
- **Attendee Pages & Atomic Booking (`/attendee`):** Displays all published events sorted soonest first (`ORDER BY event_date ASC`). Draft events return HTTP 404 if requested directly. Ticket availability is computed dynamically from `bookings`, and booking uses a single atomic `INSERT ... SELECT ... WHERE` SQL statement to prevent overselling under concurrent requests.
- **Extensions:**
  1. **Organiser Authentication (`/login`, `/logout`, `requireLogin` middleware):** Uses `express-session` with session regeneration on login (mitigating session fixation) and `bcryptjs` salted password hashes stored in the `organisers` table.
  2. **Organiser Bookings Dashboard (`/organiser/events/:id/bookings`):** Lists attendee bookings per event with live ticket and revenue totals, plus one-click booking cancellation (`POST /organiser/bookings/:bookingId/cancel`) that immediately frees up the cancelled tickets.

## Additional Libraries Used

Beyond the course template (`express`, `ejs`, `sqlite3`):

| Package | Purpose |
|---|---|
| `express-session` | Server-side session management and HTTP-only session cookies for organiser authentication |
| `bcryptjs` | Pure-JavaScript bcrypt hashing and verification for organiser passwords (avoids native compilation issues across platforms) |
| `express-validator` | Structured server-side request validation and sanitisation on settings, event, and booking forms |
| `date-fns` | Parsing, validating, and formatting ISO date strings for display |
| `tailwindcss` / `@tailwindcss/cli` *(devDependency)* | Utility-first CSS framework used at development time to generate the static `public/main.css` stylesheet |
