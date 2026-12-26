/**
 * routes/attendee.js
 * Public attendee pages: published event listing, event detail, and atomic ticket booking.
 */

// ===== START: code written by me (Manish) without assistance =====

const express = require('express');
const { body, validationResult } = require('express-validator');
const { dbAll, dbGet, dbRun } = require('../helpers/db');

const router = express.Router();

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
 * @desc   Fetch all published events ordered soonest first, with remaining ticket counts
 * @input  none
 * @output Promise resolving to an array of published event rows
 */
async function getPublishedEvents() {
    // Purpose: list all published events ordered by event_date ascending with live remaining availability
    // Inputs: none
    // Outputs: array of published event rows with full_remaining and concession_remaining
    return dbAll(
        `SELECT
            e.event_id,
            e.title,
            e.description,
            e.event_date,
            e.full_ticket_total,
            e.full_ticket_price,
            e.concession_ticket_total,
            e.concession_ticket_price,
            e.full_ticket_total - COALESCE(SUM(b.full_qty), 0) AS full_remaining,
            e.concession_ticket_total - COALESCE(SUM(b.concession_qty), 0) AS concession_remaining
         FROM events e
         LEFT JOIN bookings b ON b.event_id = e.event_id
         WHERE e.status = 'published'
         GROUP BY e.event_id
         ORDER BY e.event_date ASC, e.event_id ASC`
    );
}

/**
 * @desc   Fetch one published event with computed remaining ticket counts
 * @input  eventId (integer)
 * @output Promise resolving to the event object, or undefined if missing or not published
 */
async function getEventWithAvailability(eventId) {
    // Purpose: load a single published event and calculate remaining full/concession tickets
    // Inputs: [eventId]
    // Outputs: event row with full_remaining and concession_remaining, or undefined
    return dbGet(
        `SELECT
            e.event_id,
            e.title,
            e.description,
            e.event_date,
            e.full_ticket_total,
            e.full_ticket_price,
            e.concession_ticket_total,
            e.concession_ticket_price,
            e.full_ticket_total - COALESCE(SUM(b.full_qty), 0) AS full_remaining,
            e.concession_ticket_total - COALESCE(SUM(b.concession_qty), 0) AS concession_remaining
         FROM events e
         LEFT JOIN bookings b ON b.event_id = e.event_id
         WHERE e.event_id = ? AND e.status = 'published'
         GROUP BY e.event_id`,
        [eventId]
    );
}

/**
 * @desc   Atomically insert a booking only if the event is published and has enough tickets left
 * @input  eventId (int), attendeeName (string), fullQty (int), concessionQty (int)
 * @output Promise resolving to { ok: true, bookingId, bookedAt } or { ok: false, reason }
 */
async function tryCreateBooking(eventId, attendeeName, fullQty, concessionQty) {
    const bookedAt = new Date().toISOString();

    // Purpose: single-statement atomic insert that checks remaining availability for both ticket types
    // Inputs: [eventId, attendeeName, fullQty, concessionQty, bookedAt, eventId, eventId, fullQty, eventId, eventId, concessionQty]
    // Outputs: { lastID, changes } where changes === 0 means insufficient tickets or unpublished event
    const result = await dbRun(
        `INSERT INTO bookings (event_id, attendee_name, full_qty, concession_qty, booked_at)
         SELECT ?, ?, ?, ?, ?
         WHERE (
             SELECT full_ticket_total - COALESCE((SELECT SUM(full_qty) FROM bookings WHERE event_id = ?), 0)
             FROM events
             WHERE event_id = ? AND status = 'published'
         ) >= ?
         AND (
             SELECT concession_ticket_total - COALESCE((SELECT SUM(concession_qty) FROM bookings WHERE event_id = ?), 0)
             FROM events
             WHERE event_id = ? AND status = 'published'
         ) >= ?`,
        [
            eventId,
            attendeeName,
            fullQty,
            concessionQty,
            bookedAt,
            eventId,
            eventId,
            fullQty,
            eventId,
            eventId,
            concessionQty
        ]
    );

    if (result.changes === 0) {
        return {
            ok: false,
            reason: 'Not enough tickets remaining for your requested quantities. Please check availability and try again.'
        };
    }

    return {
        ok: true,
        bookingId: result.lastID,
        bookedAt
    };
}

/**
 * Validation rules for the Attendee Booking form
 */
const bookingValidationRules = [
    body('attendee_name')
        .trim()
        .notEmpty().withMessage('Please enter your name.')
        .isLength({ max: 100 }).withMessage('Name must be 100 characters or fewer.'),
    body('full_qty')
        .default('0')
        .isInt({ min: 0 }).withMessage('Full-price quantity must be a whole number (0 or more).')
        .toInt(),
    body('concession_qty')
        .default('0')
        .isInt({ min: 0 }).withMessage('Concession quantity must be a whole number (0 or more).')
        .toInt()
];

/**
 * @desc   Render the Attendee Home Page listing published events soonest first
 * @input  none
 * @output Renders views/attendee-home.ejs with events array
 */
router.get('/', async (req, res, next) => {
    try {
        const events = await getPublishedEvents();
        return res.render('attendee-home', { events });
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   Render the Attendee Event Page with ticket prices, remaining availability, and booking form
 * @input  req.params.id (event_id)
 * @output Renders views/attendee-event.ejs, or 404 if event is missing or still a draft
 */
router.get('/events/:id', async (req, res, next) => {
    try {
        const eventId = parsePositiveIntId(req.params.id);
        if (!eventId) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        const event = await getEventWithAvailability(eventId);
        if (!event) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        return res.render('attendee-event', {
            event,
            error: null,
            form: { attendee_name: '', full_qty: 0, concession_qty: 0 }
        });
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   Validate and process an attendee ticket booking atomically
 * @input  req.params.id (event_id), req.body (attendee_name, full_qty, concession_qty)
 * @output Renders views/booking-confirmation.ejs on success, or re-renders views/attendee-event.ejs (400) on error
 */
router.post('/events/:id/book', bookingValidationRules, async (req, res, next) => {
    try {
        const eventId = parsePositiveIntId(req.params.id);
        if (!eventId) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        const event = await getEventWithAvailability(eventId);
        if (!event) {
            return res.status(404).render('error', { status: 404, message: 'Event not found' });
        }

        const form = {
            attendee_name: typeof req.body.attendee_name === 'string' ? req.body.attendee_name.trim() : '',
            full_qty: req.body.full_qty,
            concession_qty: req.body.concession_qty
        };

        const errors = validationResult(req).array().map((e) => e.msg);
        if (errors.length === 0 && (form.full_qty + form.concession_qty) < 1) {
            errors.push('Please select at least one ticket to book.');
        }

        if (errors.length > 0) {
            return res.status(400).render('attendee-event', {
                event,
                error: errors[0],
                form
            });
        }

        const outcome = await tryCreateBooking(
            eventId,
            form.attendee_name,
            form.full_qty,
            form.concession_qty
        );

        if (!outcome.ok) {
            const refreshedEvent = await getEventWithAvailability(eventId);
            return res.status(400).render('attendee-event', {
                event: refreshedEvent || event,
                error: outcome.reason,
                form
            });
        }

        const fullSubtotal = form.full_qty * event.full_ticket_price;
        const concessionSubtotal = form.concession_qty * event.concession_ticket_price;

        return res.status(201).render('booking-confirmation', {
            event,
            booking: {
                booking_id: outcome.bookingId,
                attendee_name: form.attendee_name,
                full_qty: form.full_qty,
                concession_qty: form.concession_qty,
                full_subtotal: fullSubtotal,
                concession_subtotal: concessionSubtotal,
                total_cost: fullSubtotal + concessionSubtotal,
                booked_at: outcome.bookedAt
            }
        });
    } catch (err) {
        return next(err);
    }
});

module.exports = router;

// ===== END: code written by me =====
