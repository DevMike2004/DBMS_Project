// Michael Allen
// DBMS
// December 3, 2027
// Final Project
// Purpose: Create the backend for the authentication of user logins
//*** auth.js — login, logout and account routes
//***
//*** Mounted in server.js (BEFORE the login check, so these work while logged out):
//***   app.use('/api', require('./auth'));
//***
//***   POST /api/login       check a username and password; if correct, log in and go to the homepage
//***   POST /api/register    create a new account
//***   GET  /api/logout      log out and go back to the login page
//***
//*** Login and register take form fields (or JSON):   username, password
//*** Problems are sent back to the login page as  /?error=...  or  /?message=...
const express = require('express');
const crypto = require('crypto');   // built into Node
const router = express.Router();

const pool = require('./mysql');


//*** Password hashing
//***
//*** SECURITY: the database never stores the real password. It stores a
//*** "hash": a scrambled version that can't be turned back into the password.
//*** To check a login, we hash what the user typed the same way and compare.
//*** A random "salt" is mixed in so two users with the same password still
//*** get different hashes. Stored format:  salt:hash  (both in hex)
function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const hash = crypto.scryptSync(password, salt, 64);
    return salt.toString('hex') + ':' + hash.toString('hex');
}

function checkPassword(password, stored) {
    const [saltHex, hashHex] = String(stored).split(':');
    if (!saltHex || !hashHex) return false;

    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
    // timingSafeEqual takes the same time whether the hashes match early or late,
    // so response time doesn't hint at how close a guess was
    return crypto.timingSafeEqual(actual, expected);
}

// Read and check the two fields. Returns { username, password } or { error }
function readLogin(body) {
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || !password) return { error: "Enter a username and a password." };
    return { username, password };
}

// Send the browser back to the login page with a message to show
function backToLogin(res, kind, text) {
    res.redirect('/?' + kind + '=' + encodeURIComponent(text));
}


//*** POST /api/login
router.post("/login", async (req, res) => {
    const { username, password, error } = readLogin(req.body);
    if (error) return backToLogin(res, 'error', error);

    try {
        // SECURITY: prepared statement (the '?' placeholder)
        const [rows] = await pool.execute(
            "SELECT id, username, password_hash FROM users WHERE username = ?", [username]);

        // Same message whether the username or the password was wrong,
        // so the page doesn't reveal which usernames exist
        if (rows.length === 0 || !checkPassword(password, rows[0].password_hash)) {
            console.log("Failed login for:", username);
            return backToLogin(res, 'error', "Incorrect username or password.");
        }

        // SECURITY: start a fresh session on login so an old session id can't be reused
        req.session.regenerate(err => {
            if (err) {
                console.error("Session error in POST /login:", err);
                return backToLogin(res, 'error', "Something went wrong while logging in.");
            }
            req.session.userId = rows[0].id;
            req.session.username = rows[0].username;
            console.log("User logged in:", rows[0].username);
            res.redirect('/');                       // "/" now shows the homepage
        });
    } catch (err) {
        console.error("SQL Error in POST /login:", err);
        backToLogin(res, 'error', "Something went wrong while logging in.");
    }
});


//*** POST /api/register
router.post("/register", async (req, res) => {
    const { username, password, error } = readLogin(req.body);
    if (error) return backToLogin(res, 'error', error);

    if (!/^[A-Za-z0-9_]{3,50}$/.test(username)) {
        return backToLogin(res, 'error', "Usernames must be 3 to 50 letters, numbers or underscores.");
    }
    if (password.length < 8) {
        return backToLogin(res, 'error', "Passwords must be at least 8 characters.");
    }

    try {
        await pool.execute(
            "INSERT INTO users (username, password_hash) VALUES (?, ?)",
            [username, hashPassword(password)]);

        console.log("Account created:", username);
        backToLogin(res, 'message', "Account created. You can log in now.");
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return backToLogin(res, 'error', "That username is already taken.");
        }
        console.error("SQL Error in POST /register:", err);
        backToLogin(res, 'error', "Something went wrong while creating the account.");
    }
});


//*** GET /api/logout   (a plain link works:  <a href="/api/logout">Log out</a>)
router.get("/logout", (req, res) => {
    const username = req.session.username;
    req.session.destroy(() => {
        res.clearCookie('connect.sid');
        if (username) console.log("User logged out:", username);
        backToLogin(res, 'message', "You have been logged out.");
    });
});

module.exports = router;
