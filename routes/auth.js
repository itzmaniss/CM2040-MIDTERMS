/**
 * routes/auth.js
 * [EXT] Organiser authentication routes (/login, /logout).
 */

// ===== START: code written by me (Manish) without assistance =====

const express = require('express');
const bcrypt = require('bcryptjs');
const { dbGet } = require('../helpers/db');

const router = express.Router();

/**
 * @desc   Render the organiser login page (or redirect if already logged in)
 * @input  req.session.organiserId
 * @output Renders views/login.ejs or redirects to /organiser
 */
router.get('/login', (req, res) => {
    if (req.session && req.session.organiserId) {
        return res.redirect('/organiser');
    }
    return res.render('login', { error: null, username: '' });
});

/**
 * @desc   Authenticate an organiser using bcrypt password verification and start a session
 * @input  req.body.username (string), req.body.password (string)
 * @output Redirects to /organiser on success; re-renders views/login.ejs (401) on failure
 */
router.post('/login', async (req, res, next) => {
    try {
        const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
        const password = typeof req.body.password === 'string' ? req.body.password : '';

        if (!username || !password) {
            return res.status(401).render('login', {
                error: 'Invalid username or password.',
                username
            });
        }

        // Purpose: look up organiser credentials by username
        // Inputs: [username]
        // Outputs: { organiser_id, username, password_hash } or undefined
        const organiser = await dbGet(
            'SELECT organiser_id, username, password_hash FROM organisers WHERE username = ?',
            [username]
        );

        const passwordMatches = organiser
            ? await bcrypt.compare(password, organiser.password_hash)
            : false;

        if (!passwordMatches) {
            return res.status(401).render('login', {
                error: 'Invalid username or password.',
                username
            });
        }

        // Regenerate session ID on login to prevent session fixation attacks
        return req.session.regenerate((regenErr) => {
            if (regenErr) return next(regenErr);
            req.session.organiserId = organiser.organiser_id;
            req.session.username = organiser.username;
            return req.session.save((saveErr) => {
                if (saveErr) return next(saveErr);
                return res.redirect('/organiser');
            });
        });
    } catch (err) {
        return next(err);
    }
});

/**
 * @desc   Log out the current organiser and destroy their session
 * @input  req.session
 * @output Clears session cookie and redirects to /
 */
router.post('/logout', (req, res, next) => {
    req.session.destroy((err) => {
        if (err) return next(err);
        res.clearCookie('connect.sid');
        return res.redirect('/');
    });
});

module.exports = router;

// ===== END: code written by me =====
