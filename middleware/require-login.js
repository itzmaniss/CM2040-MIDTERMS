/**
 * middleware/require-login.js
 * [EXT] Route protection middleware for organiser pages.
 */

// ===== START: code written by me (Manish) without assistance =====

/**
 * @desc   Block unauthenticated requests to /organiser/* routes
 * @input  req.session.organiserId (set on successful login)
 * @output Calls next() if authenticated, otherwise redirects to /login
 */
function requireLogin(req, res, next) {
    if (!req.session || !req.session.organiserId) {
        return res.redirect('/login');
    }
    return next();
}

module.exports = requireLogin;

// ===== END: code written by me =====
