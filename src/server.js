// Michael Allen
// DBMS
// December 3, 2026
// Final Project
//*** Purpose: Creates server backend for node and initializes sql pool
//*** server.js — main entry point. Run with:  node server.js   (from the src folder or anywhere)
//***
//***   /                 -> login.html, or homepage.html once logged in
//***   /<page>.html      -> that page from src/ (placeholder.html if it isn't built yet)   [login required]
//***   /css/...          -> stylesheets
//***   /api/...          -> API routes (recipe.js; add pantry/shopping routes the same way) [login required,
//***                        except /api/login, /api/register and /api/logout]

const express = require('express');
const session = require('express-session');   // npm install express-session
const path = require('path');
const fsp = require("fs").promises; // Use fs/promises for async/await file operations

const app = express();
const PORT = 3000;

// Requires the exported pool object from the local 'mysql.js' file
// (requiring it here also runs the connection check at startup)
const pool = require('./mysql');
const { errorPage } = require('./helper');

//*** create form parser
// Using express's built-in body parser for simplicity and consistency
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Lets HTML forms send PUT/DELETE: <form method="POST" action="/api/recipes/3?_method=DELETE">
app.use((req, res, next) => {
    const override = (req.query._method || '').toUpperCase();
    if (req.method === 'POST' && (override === 'PUT' || override === 'DELETE')) {
        req.method = override;
    }
    next();
});

//*** SESSIONS
// Remembers who is logged in. The browser gets a cookie holding only a random
// session id; the username stays on the server in req.session.
app.use(session({
    secret: process.env.SESSION_SECRET || require('crypto').randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,                         // no cookie until someone logs in
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 8 }   // logged out after 8 hours
}));

//*** STATIC FILES
// Only the css and js folders are served as-is, so server code (mysql.js has the DB password) is never sent to the browser
app.use('/css', express.static(path.join(__dirname, 'css')));
app.use('/js', express.static(path.join(__dirname, 'js')));      // browser scripts shared by the pages

async function readAndServe(filePath, res) {
    try {
        const data = await fsp.readFile(filePath);
        res.setHeader('Content-Type', 'text/html');
        res.end(data);
    } catch (err) {
        console.error("File Read Error:", err);
        res.status(404).send("<html><body><h1>404 Not Found</h1><p>The page could not be served.</p></body></html>");
    }
}

//*** FIRST PAGE: the login page, or the homepage if already logged in
app.get("/", async (req, res) => {
    const page = req.session.userId ? "homepage.html" : "login.html";
    await readAndServe(path.join(__dirname, page), res);
});

//*** LOGIN ROUTES (open to everyone)
app.use('/api', require('./auth'));          // login, logout and account creation

//*** LOGIN REQUIRED for everything below this point
app.use((req, res, next) => {
    if (req.session.userId) return next();
    if (req.path.startsWith('/api/')) return errorPage(res, 401, "Please log in first.");
    res.redirect('/');                       // pages go back to the login page
});

//*** PAGES
// Any page in the nav bar; pages not built yet show the placeholder
app.get("/:page.html", async (req, res) => {
    const page = req.params.page;
    if (page === "login") return res.redirect('/');                         // already logged in
    if (!/^[\w-]+$/.test(page)) return res.status(404).send("Not found");   
    // regex operators to only allow certain values in the address bar
    // stops things like running scripts via address bar and accessing certain file paths we don't allow them to access

    const file = path.join(__dirname, page + ".html");
    try {
        await fsp.access(file);
        await readAndServe(file, res);
    } catch {
        await readAndServe(path.join(__dirname, "placeholder.html"), res);
    }
});

//*** API ROUTES
app.use('/api', require('./recipe'));        // Backend B: tags and recipes
app.use('/api', require('./cooking'));       // Backend B: cooking and cook log
app.use('/api', require('./reports'));       // Backend B: reports

// Backend A: pantry lookups, ingredients, inventory, and shopping (these return JSON)
app.use('/api', require('./routes/lookups'));
app.use('/api/ingredients', require('./routes/ingredients'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/shopping-list', require('./routes/shopping'));

// Unknown API route
app.use('/api', (req, res) => errorPage(res, 404, "No such API route: " + req.method + " " + req.originalUrl));

// Anything else
app.use((req, res) => res.status(404).send("<html><body><h1>404 Not Found</h1><a href=/>Main Menu</a></body></html>"));

// Errors passed on with next(err) by the Backend A routes, as JSON { "error": "message" }
app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'Invalid JSON body' });
    }
    if (err.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: 'A value already exists' });
    }
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
        return res.status(400).json({ error: 'Referenced record does not exist' });
    }
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
        return res.status(409).json({ error: 'Cannot delete a referenced record' });
    }
    if (err.code === 'ER_CHECK_CONSTRAINT_VIOLATED' || err.code === 'ER_DATA_TOO_LONG') {
        return res.status(400).json({ error: 'Value violates database constraints' });
    }

    console.error('API error:', err);
    res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});

// Close the database pool cleanly on Ctrl+C
process.on('SIGINT', async () => {
    await pool.end();
    process.exit(0);
});
