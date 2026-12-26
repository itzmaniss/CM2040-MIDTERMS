
-- This makes sure that foreign_key constraints are observed and that errors will be thrown for violations
PRAGMA foreign_keys=ON;

BEGIN TRANSACTION;

-- Create your tables with SQL commands here (watch out for slight syntactical differences with SQLite vs MySQL)
--
-- // ===== START: code written by me (Manish) without assistance =====

CREATE TABLE IF NOT EXISTS site_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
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
    modified_at TEXT NOT NULL,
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


-- Seed 3 organisers (passwords stored strictly as bcrypt hashes)
INSERT INTO organisers (username, password_hash) VALUES
    ('BIGBAD', '$2b$10$Tmj/Z3/RaIck8ea3WSKvyuk4lITEcGEzxTPWO8z74I/M9oOLjn7Qa'),
    ('admin', '$2b$10$k8ov55mIxYHlSHZjqHeRBeKSYuaf.a2dbMSSnJGwbS1vqJdjuOhxe'),
    ('sarah', '$2b$10$LDjZjQn8rGubocEt.S1hTO3YWg1qRk3ifEqE.83Cv3d/j489g1vaa');

-- Default site settings: the single row (id = 1) that the Site Settings page edits
INSERT INTO site_settings (id, site_name, site_description) VALUES (1, 'My Event Manager', 'Events for everyone');

-- Seed 10 events (7 published + 3 drafts) with varied dates, prices, and capacities
INSERT INTO events (
    title, description, event_date, status, created_at, published_at, modified_at,
    full_ticket_total, full_ticket_price, concession_ticket_total, concession_ticket_price
) VALUES
    (
        'Sunrise Vinyasa Yoga',
        'An energising morning flow session open to all experience levels. Mats and blocks are provided at the studio.',
        '2027-01-18T07:30',
        'published',
        '2026-12-01T09:00:00.000Z',
        '2026-12-02T10:00:00.000Z',
        '2026-12-02T10:00:00.000Z',
        20, 18.00, 10, 10.00
    ),
    (
        'Acoustic Jazz Night',
        'Intimate live quartet performance featuring classic standards and original compositions in the main hall.',
        '2027-02-14T19:30',
        'published',
        '2026-12-03T11:15:00.000Z',
        '2026-12-04T14:30:00.000Z',
        '2026-12-04T14:30:00.000Z',
        40, 32.00, 15, 20.00
    ),
    (
        'Beginner Pottery Wheel Workshop',
        'Hands-on two-hour introduction to wheel throwing. Clay, firing, and glazing for one piece are included.',
        '2027-01-25T14:00',
        'published',
        '2026-12-05T08:45:00.000Z',
        '2026-12-06T09:00:00.000Z',
        '2026-12-06T09:00:00.000Z',
        4, 45.00, 2, 30.00
    ),
    (
        'Community Book Swap & Coffee',
        'Bring up to three pre-loved books to trade with neighbours over freshly brewed filter coffee and pastries.',
        '2027-01-12T10:00',
        'published',
        '2026-12-07T13:00:00.000Z',
        '2026-12-08T12:00:00.000Z',
        '2026-12-08T12:00:00.000Z',
        30, 0.00, 15, 0.00
    ),
    (
        'Street Photography Walk',
        'Guided golden-hour walk through the heritage district focusing on composition, candid framing, and natural light.',
        '2027-02-06T16:30',
        'published',
        '2026-12-09T15:20:00.000Z',
        '2026-12-10T09:30:00.000Z',
        '2026-12-10T09:30:00.000Z',
        12, 25.00, 6, 15.00
    ),
    (
        'Sourdough Baking Masterclass',
        'Learn fermentation, folding, shaping, and scoring techniques. Take home your own active starter and proofed loaf.',
        '2027-03-01T10:30',
        'published',
        '2026-12-11T10:00:00.000Z',
        '2026-12-12T11:00:00.000Z',
        '2026-12-12T11:00:00.000Z',
        16, 55.00, 4, 38.00
    ),
    (
        'Indie Short Film Screening',
        'Curated showcase of six regional short films followed by a live Q&A panel with the directors.',
        '2027-03-19T19:00',
        'published',
        '2026-12-13T16:00:00.000Z',
        '2026-12-14T18:00:00.000Z',
        '2026-12-14T18:00:00.000Z',
        50, 14.00, 25, 8.50
    ),
    (
        'Spring Botanical Watercolour',
        'Draft workshop exploring wet-on-wet washes and botanical illustration for beginners.',
        '2027-04-04T13:30',
        'draft',
        '2026-12-16T09:15:00.000Z',
        NULL,
        '2026-12-17T10:40:00.000Z',
        15, 35.00, 5, 22.00
    ),
    (
        'Intro to Urban Gardening',
        'Draft session covering balcony herb planters, composting basics, and low-maintenance indoor greens.',
        '2027-04-18T09:30',
        'draft',
        '2026-12-18T14:00:00.000Z',
        NULL,
        '2026-12-18T14:00:00.000Z',
        25, 12.00, 10, 6.00
    ),
    (
        'Summer Charity Fun Run (TBC)',
        'Draft placeholder for the annual 5km charity run; route and start time to be confirmed.',
        NULL,
        'draft',
        '2026-12-20T17:30:00.000Z',
        NULL,
        '2026-12-20T17:30:00.000Z',
        100, 20.00, 50, 10.00
    );

-- Seed sample bookings (event 3 "Beginner Pottery Wheel Workshop" is fully booked to demonstrate sold-out state)
INSERT INTO bookings (event_id, attendee_name, full_qty, concession_qty, booked_at) VALUES
    (1, 'Mei Lin Tan', 2, 1, '2026-12-15T08:12:00.000Z'),
    (1, 'Daniel Lim', 1, 0, '2026-12-16T09:45:00.000Z'),
    (2, 'Priya Nair', 2, 2, '2026-12-17T18:20:00.000Z'),
    (2, 'Marcus Chua', 4, 0, '2026-12-18T20:05:00.000Z'),
    (3, 'Hannah Koh', 2, 1, '2026-12-15T11:00:00.000Z'),
    (3, 'Ryan Ong', 2, 1, '2026-12-16T14:30:00.000Z'),
    (4, 'Aisha Rahman', 1, 1, '2026-12-19T07:50:00.000Z'),
    (5, 'Lucas Wong', 3, 1, '2026-12-20T12:15:00.000Z');

-- ===== END: code written by me =====

COMMIT;
