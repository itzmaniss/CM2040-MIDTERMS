/**
 * routes/organiser.js
 * Organiser dashboard, event management, site settings, and [EXT] bookings management.
 */

// ===== START: code written by me (Manish) without assistance =====

const express = require('express');
const { body, validationResult } = require('express-validator');
const { parseISO, isValid } = require('date-fns');
const { dbAll, dbGet, dbRun } = require('../helpers/db');

const router = express.Router();

/**
 * @desc   Return the current UTC timestamp as an ISO-8601 string
 * @input  none
 * @output ISO timestamp string (e.g. "2026-12-26T07:00:00.000Z")
 */
function getCurrentTimestamp() {
    return new Date().toISOString();
}

/**
 * @desc   Parse a route parameter as a strictly positive integer ID
 * @input  raw (string)
 * @output Positive integer, or null if invalid
 */
function parsePositiveIntId(raw) {
    if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null;
    const id = Number.parseInt(raw, 10);
    return id > 0 ? id : null;
}

/**
 * @desc   Fetch all events for a given status along with sold and remaining ticket counts
 * @input  status ('published' | 'draft')
 * @output Promise resolving to an array of event rows with availability fields
 */
async function getEventsByStatus(status) {
    const orderClause = status === 'published'
        ? 'ORDER BY e.published_at DESC, e.event_id DESC'
        : 'ORDER BY e.created_at DESC, e.event_id DESC';

    // Purpose: load events by status with aggregated booking totals and remaining ticket counts
    // Inputs: [status]
    // Outputs: array of event objects including full_sold, concession_sold, full_remaining, concession_remaining
    return dbAll(
        `SELECT
            e.event_id,
            e.title,
            e.description,
            e.event_date,
            e.status,
            e.created_at,
            e.modified_at,
            e.published_at,
            e.full_ticket_total,
            e.full_ticket_price,
            e.concession_ticket_total,
            e.concession_ticket_price,
            COALESCE(SUM(b.full_qty), 0) AS full_sold,
            COALESCE(SUM(b.concession_qty), 0) AS concession_sold,
            e.full_ticket_total - COALESCE(SUM(b.full_qty), 0) AS full_remaining,
            e.concession_ticket_total - COALESCE(SUM(b.concession_qty), 0) AS concession_remaining
         FROM events e
         LEFT JOIN bookings b ON b.event_id = e.event_id
         WHERE e.status = ?
         GROUP BY e.event_id
         ${orderClause}`,
        [status]
    );
}

/**
 * Validation rules for the Edit Event form
 */
const eventValidationRules = [
    body('title')
        .trim()
        .notEmpty().withMessage('Event title is required.')
        .isLength({ max: 120 }).withMessage('Event title must be 120 characters or fewer.'),
    body('description')
        .trim()
        .isLength({ max: 2000 }).withMessage('Event description must be 2000 characters or fewer.'),
    body('event_date')
        .trim()
        .notEmpty().withMessage('Event date and time is required.')
        .custom((value) => {
            if (!isValid(parseISO(value))) {
                throw new Error('Please enter a valid event date and time.');
            }
            return true;
        }),
    body('full_ticket_total')
        .isInt({ min: 0 }).withMessage('Full-price ticket count must be a whole number (0 or more).')
        .toInt(),
    body('full_ticket_price')
        .isFloat({ min: 0 }).withMessage('Full-price ticket price must be 0 or more.')
        .toFloat(),
    body('concession_ticket_total')
        .isInt({ min: 0 }).withMessage('Concession ticket count must be a whole number (0 or more).')
        .toInt(),
    body('concession_ticket_price')
        .isFloat({ min: 0 }).withMessage('Concession ticket price must be 0 or more.')
        .toFloat()
];

/**
 * Validation rules for the Site Settings form
 */
const settingsValidationRules = [
    body('site_name')
        .trim()
        .notEmpty().withMessage('Site name is required.')
        .isLength({ max: 100 }).withMessage('Site name must be 100 characters or fewer.'),
    body('site_description')
        .trim()
        .notEmpty().withMessage('Site description is required.')
        .isLength({ max: 500 }).withMessage('Site description must be 500 characters or fewer.')
];

/**
 * @desc   Render the Organiser Home Page listing published and draft events
 * @input  none
 * @output Renders views/organiser-home.ejs with publishedEvents and draftEvents
 */
router.get('/', async (req, res, next) => {
    try {
        const [publishedEvents, draftEvents] = await Promise.all([
            getEventsByStatus('published'),
            getEventsByStatus('draft')
        ]);

        return res.render('organiser-home', {
            publishedEvents,
            draftEvents
        });
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   Create a new blank draft event and redirect to its edit page
 * @input  none
 * @output Inserts draft row in events table and redirects to /organiser/events/:newId/edit
 */
router.post('/events/new', async (req, res, next) => {
    try {
        const now = getCurrentTimestamp();

        // Purpose: insert a new draft event with default values and current timestamps
        // Inputs: [created_at, modified_at]
        // Outputs: { lastID, changes } where lastID is the new event_id
        const result = await dbRun(
            `INSERT INTO events (title, description, status, created_at, modified_at)
             VALUES ('Untitled Event', '', 'draft', ?, ?)`,
            [now, now]
        );

        return res.redirect(`/organiser/events/${result.lastID}/edit`);
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   Render the Edit Event Page prefilled with an existing event's data
 * @input  req.params.id (event_id)
 * @output Renders views/organiser-edit-event.ejs, or 404 if event does not exist
 */
router.get('/events/:id/edit', async (req, res, next) => {
    try {
        const eventId = parsePositiveIntId(req.params.id);
        if (!eventId) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        // Purpose: fetch the event record to prefill the edit form
        // Inputs: [eventId]
        // Outputs: single event row or undefined
        const event = await dbGet(
            'SELECT * FROM events WHERE event_id = ?',
            [eventId]
        );

        if (!event) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        return res.render('organiser-edit-event', {
            event,
            errors: []
        });
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   Validate and save changes to an existing event
 * @input  req.params.id (event_id), req.body (title, description, event_date, ticket totals & prices)
 * @output Updates event and redirects to /organiser, or re-renders form (400) with errors
 */
router.post('/events/:id/edit', eventValidationRules, async (req, res, next) => {
    try {
        const eventId = parsePositiveIntId(req.params.id);
        if (!eventId) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        // Purpose: verify the event exists and get its immutable metadata + sold ticket totals
        // Inputs: [eventId]
        // Outputs: event row with full_sold and concession_sold, or undefined
        const existing = await dbGet(
            `SELECT
                e.*,
                COALESCE(SUM(b.full_qty), 0) AS full_sold,
                COALESCE(SUM(b.concession_qty), 0) AS concession_sold
             FROM events e
             LEFT JOIN bookings b ON b.event_id = e.event_id
             WHERE e.event_id = ?
             GROUP BY e.event_id`,
            [eventId]
        );

        if (!existing) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        const errors = validationResult(req).array().map((e) => e.msg);

        if (errors.length === 0) {
            if (req.body.full_ticket_total < existing.full_sold) {
                errors.push(`Full-price ticket total cannot be lower than the ${existing.full_sold} already booked.`);
            }
            if (req.body.concession_ticket_total < existing.concession_sold) {
                errors.push(`Concession ticket total cannot be lower than the ${existing.concession_sold} already booked.`);
            }
        }

        if (errors.length > 0) {
            return res.status(400).render('organiser-edit-event', {
                event: {
                    ...existing,
                    title: req.body.title,
                    description: req.body.description,
                    event_date: req.body.event_date,
                    full_ticket_total: req.body.full_ticket_total,
                    full_ticket_price: req.body.full_ticket_price,
                    concession_ticket_total: req.body.concession_ticket_total,
                    concession_ticket_price: req.body.concession_ticket_price
                },
                errors
            });
        }

        const now = getCurrentTimestamp();

        // Purpose: persist edited event details and refresh modified_at timestamp
        // Inputs: [title, description, event_date, full_ticket_total, full_ticket_price, concession_ticket_total, concession_ticket_price, modified_at, eventId]
        // Outputs: { lastID, changes }
        await dbRun(
            `UPDATE events
             SET title = ?,
                 description = ?,
                 event_date = ?,
                 full_ticket_total = ?,
                 full_ticket_price = ?,
                 concession_ticket_total = ?,
                 concession_ticket_price = ?,
                 modified_at = ?
             WHERE event_id = ?`,
            [
                req.body.title,
                req.body.description,
                req.body.event_date,
                req.body.full_ticket_total,
                req.body.full_ticket_price,
                req.body.concession_ticket_total,
                req.body.concession_ticket_price,
                now,
                eventId
            ]
        );

        return res.redirect('/organiser');
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   Publish a draft event so it becomes visible and bookable by attendees
 * @input  req.params.id (event_id)
 * @output Updates status='published' and published_at, then redirects to /organiser (or 400 edit view if incomplete)
 */
router.post('/events/:id/publish', async (req, res, next) => {
    try {
        const eventId = parsePositiveIntId(req.params.id);
        if (!eventId) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        // Purpose: load the event to ensure it exists and has a title and date before publishing
        // Inputs: [eventId]
        // Outputs: event row or undefined
        const event = await dbGet('SELECT * FROM events WHERE event_id = ?', [eventId]);

        if (!event) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        if (!event.title || !event.title.trim() || !event.event_date) {
            return res.status(400).render('organiser-edit-event', {
                event,
                errors: ['Please add an event title and date before publishing.']
            });
        }

        const now = getCurrentTimestamp();

        // Purpose: mark draft event as published and stamp published_at / modified_at
        // Inputs: [published_at, modified_at, eventId]
        // Outputs: { lastID, changes }
        await dbRun(
            `UPDATE events
             SET status = 'published',
                 published_at = ?,
                 modified_at = ?
             WHERE event_id = ? AND status = 'draft'`,
            [now, now, eventId]
        );

        return res.redirect('/organiser');
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   Delete a draft or published event (cascades to delete its bookings)
 * @input  req.params.id (event_id)
 * @output Deletes event row and redirects to /organiser
 */
router.post('/events/:id/delete', async (req, res, next) => {
    try {
        const eventId = parsePositiveIntId(req.params.id);
        if (!eventId) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        // Purpose: delete an event by ID (ON DELETE CASCADE removes its bookings)
        // Inputs: [eventId]
        // Outputs: { lastID, changes }
        await dbRun('DELETE FROM events WHERE event_id = ?', [eventId]);

        return res.redirect('/organiser');
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   Render the Site Settings Page prefilled with current site name and description
 * @input  none
 * @output Renders views/organiser-settings.ejs
 */
router.get('/settings', async (req, res, next) => {
    try {
        // Purpose: retrieve current site settings row (id = 1)
        // Inputs: none
        // Outputs: { site_name, site_description } or undefined
        const settings = await dbGet(
            'SELECT site_name, site_description FROM site_settings WHERE id = 1'
        );

        return res.render('organiser-settings', {
            settings: settings || { site_name: '', site_description: '' },
            errors: []
        });
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   Validate and save updated site name and description
 * @input  req.body.site_name (string), req.body.site_description (string)
 * @output Updates site_settings and redirects to /organiser, or re-renders form (400) on error
 */
router.post('/settings', settingsValidationRules, async (req, res, next) => {
    try {
        const errors = validationResult(req).array().map((e) => e.msg);

        if (errors.length > 0) {
            return res.status(400).render('organiser-settings', {
                settings: {
                    site_name: req.body.site_name,
                    site_description: req.body.site_description
                },
                errors
            });
        }

        // Purpose: update the single site_settings row (id = 1)
        // Inputs: [site_name, site_description]
        // Outputs: { lastID, changes }
        await dbRun(
            'UPDATE site_settings SET site_name = ?, site_description = ? WHERE id = 1',
            [req.body.site_name, req.body.site_description]
        );

        return res.redirect('/organiser');
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   [EXT] Render the Bookings Dashboard for a specific event with attendee list and revenue totals
 * @input  req.params.id (event_id)
 * @output Renders views/organiser-bookings.ejs, or 404 if event does not exist
 */
router.get('/events/:id/bookings', async (req, res, next) => {
    try {
        const eventId = parsePositiveIntId(req.params.id);
        if (!eventId) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        // Purpose: fetch the target event record for the bookings dashboard
        // Inputs: [eventId]
        // Outputs: single event row or undefined
        const event = await dbGet('SELECT * FROM events WHERE event_id = ?', [eventId]);

        if (!event) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        // Purpose: fetch all bookings for this event ordered newest first
        // Inputs: [eventId]
        // Outputs: array of booking rows
        const bookings = await dbAll(
            `SELECT booking_id, event_id, attendee_name, full_qty, concession_qty, booked_at
             FROM bookings
             WHERE event_id = ?
             ORDER BY booked_at DESC, booking_id DESC`,
            [eventId]
        );

        const totals = bookings.reduce(
            (acc, booking) => {
                acc.fullSold += booking.full_qty;
                acc.concessionSold += booking.concession_qty;
                return acc;
            },
            { fullSold: 0, concessionSold: 0 }
        );

        totals.totalTicketsSold = totals.fullSold + totals.concessionSold;
        totals.fullRemaining = event.full_ticket_total - totals.fullSold;
        totals.concessionRemaining = event.concession_ticket_total - totals.concessionSold;
        totals.fullRevenue = totals.fullSold * event.full_ticket_price;
        totals.concessionRevenue = totals.concessionSold * event.concession_ticket_price;
        totals.totalRevenue = totals.fullRevenue + totals.concessionRevenue;

        return res.render('organiser-bookings', {
            event,
            bookings,
            totals
        });
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   [EXT] Cancel an individual booking, automatically freeing its tickets
 * @input  req.params.bookingId (booking_id)
 * @output Deletes booking row and redirects back to that event's bookings page (or 404 if missing)
 */
router.post('/bookings/:bookingId/cancel', async (req, res, next) => {
    try {
        const bookingId = parsePositiveIntId(req.params.bookingId);
        if (!bookingId) {
            return res.status(404).render('error', { status: 404, message: 'Booking not found' });
        }

        // Purpose: look up the booking's parent event_id before deleting so we can redirect back
        // Inputs: [bookingId]
        // Outputs: { booking_id, event_id } or undefined
        const booking = await dbGet(
            'SELECT booking_id, event_id FROM bookings WHERE booking_id = ?',
            [bookingId]
        );

        if (!booking) {
            return res.status(404).render('error', { status: 404, message: 'Booking not found' });
        }

        // Purpose: delete the booking row to cancel it and restore ticket availability
        // Inputs: [bookingId]
        // Outputs: { lastID, changes }
        await dbRun('DELETE FROM bookings WHERE booking_id = ?', [bookingId]);

        return res.redirect(`/organiser/events/${booking.event_id}/bookings`);
    } catch (err) {
        return next(err);
    }
});

module.exports = router;

// ===== END: code written by me =====
