
-- This makes sure that foreign_key constraints are observed and that errors will be thrown for violations
PRAGMA foreign_keys=ON;

BEGIN TRANSACTION;

-- Create your tables with SQL commands here (watch out for slight syntactical differences with SQLite vs MySQL)
--
-- // ===== START: code written by me (Manish) without assistance =====

CREATE TABLE IF NOT EXISTS site_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    site_name TEXT NOT NULL,
    site_description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
    event_id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT 'Untitled Event',
    description TEXT NOT NULL DEFAULT '',
    event_date TEXT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    created_at TEXT NOT NULL,
    published_at TEXT,
    modified_at TEXT,
    full_ticket_total INTEGER NOT NULL DEFAULT 0 CHECK (full_ticket_total >= 0),
    full_ticket_price REAL NOT NULL DEFAULT 0 CHECK (full_ticket_price >= 0),
    concession_ticket_total INTEGER NOT NULL DEFAULT 0 CHECK (concession_ticket_total >= 0),
    concession_ticket_price REAL NOT NULL DEFAULT 0 CHECK (concession_ticket_price >= 0)
);

CREATE TABLE IF NOT EXISTS bookings (
    booking_id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
    attendee_name TEXT NOT NULL,
    full_qty INTEGER NOT NULL DEFAULT 0 CHECK (full_qty >= 0),
    concession_qty INTEGER NOT NULL DEFAULT 0 CHECK (concession_qty >= 0),
    booked_at TEXT NOT NULL,
    CHECK(full_qty + concession_qty > 0)
);

CREATE INDEX IF NOT EXISTS idx_bookings_event_id ON bookings(event_id);

CREATE TABLE IF NOT EXISTS organisers (
    organiser_id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL
);


INSERT INTO organisers ('username', 'password_hash') VALUES ('BIGBAD', '$2b$10$Tmj/Z3/RaIck8ea3WSKvyuk4lITEcGEzxTPWO8z74I/M9oOLjn7Qa');

-- ===== END: code written by me =====

-- Default site settings: the single row (id = 1) that the Site Settings page edits
INSERT INTO site_settings (id, site_name, site_description) VALUES (1, 'My Event Manager', 'Events for everyone');

COMMIT;
