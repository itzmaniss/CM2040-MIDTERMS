/**
 * helpers/db.js
 * Promise wrappers around the shared SQLite connection (global.db, opened in index.js)
 * so routes can use async/await instead of nested callbacks.
 */

// ===== START: code written by me (Manish) without assistance =====

/**
 * @desc   Run a SELECT and return every matching row
 * @input  sql (string), params (array of values for the ? placeholders)
 * @output Promise resolving to an array of row objects (empty array if none)
 */
function dbAll(sql, params = []) {
    return new Promise((resolve, reject) => {
        global.db.all(sql, params, function (err, rows) {
            if (err) return reject(err);
            resolve(rows);
        });
    });
}

/**
 * @desc   Run a SELECT and return only the first matching row
 * @input  sql (string), params (array)
 * @output Promise resolving to one row object, or undefined if nothing matched
 */
function dbGet(sql, params = []) {
    return new Promise((resolve, reject) => {
        global.db.get(sql, params, function (err, row) {
            if (err) return reject(err);
            resolve(row);
        });
    });
}

/**
 * @desc   Run an INSERT, UPDATE or DELETE
 * @input  sql (string), params (array)
 * @output Promise resolving to { lastID, changes }
 *         lastID  = id of the inserted row (INSERT only)
 *         changes = number of rows affected
 */
function dbRun(sql, params = []) {
    return new Promise((resolve, reject) => {
        // must be a regular function (not an arrow) so `this` holds lastID and changes
        global.db.run(sql, params, function (err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

module.exports = { dbAll, dbGet, dbRun };

// ===== END: code written by me =====
