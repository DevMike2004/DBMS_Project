-- Michael Allen
-- DBMS
-- Final project
-- December 3, 2027
-- Purpose: create the users table for login process
USE kitchen;

CREATE TABLE IF NOT EXISTS users (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    username       VARCHAR(50)  NOT NULL UNIQUE,
    password_hash  VARCHAR(255) NOT NULL,          -- never the plain password; see auth.js
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Demo account for testing:   username: demo   password: kitchen123
-- The hash was made by auth.js's hashPassword(). Add more users through
-- the "Create account" form or POST /api/register, not by typing them here,
-- because a plain password typed into this table would not work.
INSERT IGNORE INTO users (username, password_hash) VALUES
 ('demo', 'e8043591dcc70e34653735d4f9a8a960:f166f0fb7ce2411efbc1ee6dd3c78345680b2bcc87dd04e91a14bf26e5f49c92836125ba3ca65a915d8972b4d783b20b71a5bd409293828b5341b1b840769dc6');
