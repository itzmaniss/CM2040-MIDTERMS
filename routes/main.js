/**
 * routes/main.js
 * Landing page route ("/").
 */

// ===== START: code written by me (Manish) without assistance =====

const express = require('express');
const router = express.Router();

/**
 * @desc   Render the Main Home Page with links to Organiser Home and Attendee Home
 * @input  none
 * @output Renders views/main-home.ejs
 */
router.get('/', (req, res) => {
    res.render('main-home');
});

module.exports = router;

// ===== END: code written by me =====
