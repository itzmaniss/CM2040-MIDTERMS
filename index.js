/**
* index.js
* This is the main app entry point
*/

// Set up express, bodyparser and EJS
const express = require('express');

// ===== START: code written by me (Manish) without assistance =====
const session = require('express-session');
const { format, parseISO, isValid } = require('date-fns');
// ===== END: code written by me =====

const app = express();
const port = 3000;

// ===== START: code written by me (Manish) without assistance =====
app.use(express.urlencoded({ extended: true }));
// ===== END: code written by me =====

app.set('view engine', 'ejs'); // set the app to use ejs for rendering
app.use(express.static(__dirname + '/public')); // set location of static files

// Set up SQLite
// Items in the global namespace are accessible throught out the node application
const sqlite3 = require('sqlite3').verbose();
global.db = new sqlite3.Database('./database.db',function(err){
    if(err){
        console.error(err);
        process.exit(1); // bail out we can't connect to the DB
    } else {
        console.log("Database connected");
        global.db.run("PRAGMA foreign_keys=ON"); // tell SQLite to pay attention to foreign key constraints
    }
});


// ===== START: code written by me (Manish) without assistance =====

app.use(session(
  {
    secret:process.env.SESSION_SECRET || '375db968a9b928e03557a8dcc0f2a3879c80f2803a1383b862950415c276e5e6',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60
    }
  }));

// Make site settings, login state and formatting helpers available to every view
app.use((req, res, next) => {
    res.locals.isLoggedIn = Boolean(req.session && req.session.organiserId);
    res.locals.site = { site_name: 'Event Manager', site_description: '' }; // fallback
    res.locals.formatDate = (isoString) => {
        if (!isoString) return 'Not set';
        const parsed = parseISO(isoString);
        return isValid(parsed) ? format(parsed, 'dd MMM yyyy, HH:mm') : isoString;
    };
    res.locals.formatPrice = (amount) => {
        const num = Number(amount);
        return Number.isFinite(num) ? `$${num.toFixed(2)}` : '$0.00';
    };

    // Purpose: load the single site_settings row for shared header/footer branding
    // Inputs: none (id = 1)
    // Outputs: { site_name, site_description } stored on res.locals.site
    global.db.get(
        "SELECT site_name, site_description FROM site_settings WHERE id = 1",
        [],
        function (err, row) {
            if (err) return next(err);
            if (row) res.locals.site = row;
            next();
        }
    );
});

const mainRoutes = require('./routes/main');
const attendeeRoutes = require('./routes/attendee');
const organiserRoutes = require('./routes/organiser');
const authRoutes = require('./routes/auth');
const requireLogin = require('./middleware/require-login');

app.use('/', mainRoutes);
app.use('/attendee', attendeeRoutes);
app.use('/organiser', requireLogin, organiserRoutes); // extension--> compulsory login for organisers
app.use('/', authRoutes);
app.use((req, res) => {
    res.status(404).render('error', { status: 404, message: 'Page not found' });
});
app.use((err, req, res, next) => {
    console.error(err);
    if (res.headersSent) return next(err);
    res.status(500).render('error', { status: 500, message: 'Something went wrong' });
});


// ===== END: code written by me =====


// Make the web application listen for HTTP requests
app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
});
