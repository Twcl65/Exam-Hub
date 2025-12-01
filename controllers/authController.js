const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

// Renders the login page
const getLoginPage = (req, res) => {
    res.render('auth/login');
};

// Renders the registration page
const getRegisterPage = (req, res) => {
    res.render('auth/register');
};

// Logs out the user
const logoutUser = (req, res) => {
    try {
        // Clear the token cookie which is the primary auth method
        res.clearCookie('token', { 
            httpOnly: true, 
            secure: process.env.NODE_ENV === 'production', 
            path: '/', 
            sameSite: 'Lax',
        });
        
        // Add the flash message to the session
        req.flash('success_msg', 'You have been logged out successfully.');

        // Manually save the session to ensure the flash message is written
        req.session.save((err) => {
            if (err) {
                console.error('Error saving session before logout:', err);
                // If saving fails, still try to redirect
                return res.redirect('/auth/login');
            }

            // After saving, we can redirect. The session will be alive for the next request
            // so the flash message can be displayed. A full destroy is problematic for flashes.
            // We are just clearing the auth token, which effectively logs the user out.
            // The session will eventually expire on its own.
            res.redirect('/auth/login');
        });

    } catch (error) {
        console.error('Logout error:', error);
        // Fallback redirect
        return res.redirect('/auth/login');
    }
};

// --- Web Registration ---
const webRegister = async (req, res) => {
    const { username, password, role } = req.body;

    // detect if caller expects JSON (Postman / API clients)
    const wantsJson = req.get('Accept') && req.get('Accept').toLowerCase().includes('application/json') || req.is('application/json');

    if (!username || !password || !role) {
        if (wantsJson) {
            return res.status(400).json({ message: 'Please fill in all fields' });
        }
        req.flash('error_msg', 'Please fill in all fields');
        return res.status(400).redirect('/auth/register');
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        await pool.query(
            'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
            [username, hashedPassword, role]
        );

        // For API clients return token+json, for web redirect
        const tokenPayload = { userId: result.insertId, username, role };
        const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, { expiresIn: '24h' });
        res.cookie('token', token, { httpOnly: true, secure: req.secure, path: '/', sameSite: 'Lax' });

        if (wantsJson) {
            return res.status(201).json({ message: 'User registered successfully', userId: result.insertId, token });
        }

        req.flash('success_msg', 'You are now registered and can log in');
        res.redirect('/auth/login');

    } catch (error) {
        console.error(error);
        if (error.code === 'ER_DUP_ENTRY') {
            if (wantsJson) return res.status(409).json({ message: 'Username already exists' });
            req.flash('error_msg', 'Username already exists');
            return res.status(409).redirect('/auth/register');
        }
        if (wantsJson) return res.status(500).json({ message: 'An error occurred during registration' });
        req.flash('error_msg', 'An error occurred during registration');
        res.status(500).redirect('/auth/register');
    }
};

// --- API Registration ---
const apiRegister = async (req, res) => {
    const { username, password, role } = req.body;

    if (!username || !password || !role) {
        return res.status(400).json({ message: 'Username, password, and role are required' });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const [result] = await pool.query(
            'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
            [username, hashedPassword, role]
        );

        // Build a token for the newly created user so API clients (Postman) can get it immediately
        const tokenPayload = {
            userId: result.insertId,
            username,
            role
        };

        const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, { expiresIn: '24h' });

        // Set token cookie for convenience
        res.cookie('token', token, { httpOnly: true, secure: req.secure, path: '/', sameSite: 'Lax' });

        res.status(201).json({ message: 'User registered successfully', userId: result.insertId, token });
    } catch (error) {
        console.error(error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Username already exists' });
        }
        res.status(500).json({ message: 'Database error during user registration' });
    }
};

// --- Web Login ---
const webLogin = async (req, res) => {
    const { loginIdentifier, password } = req.body; // Changed from 'username' to 'loginIdentifier'
    const wantsJson = req.get('Accept') && req.get('Accept').toLowerCase().includes('application/json') || req.is('application/json');

    if (!loginIdentifier || !password) {
        if (wantsJson) return res.status(400).json({ message: 'Login identifier and password are required' });
        req.flash('error_msg', 'Login identifier and password are required');
        return res.status(400).redirect('/auth/login');
    }

    try {
        let user = null;
        let userIdFromStudent = null;

        // --- Attempt to find user by student_id_number first ---
        const [studentRows] = await pool.query(
            'SELECT user_id FROM students WHERE student_id_number = ?',
            [loginIdentifier]
        );

        if (studentRows.length > 0) {
            userIdFromStudent = studentRows[0].user_id;
            const [userByStudentId] = await pool.query(
                'SELECT * FROM users WHERE user_id = ? AND role = "student"',
                [userIdFromStudent]
            );
            if (userByStudentId.length > 0) {
                user = userByStudentId[0];
            }
        }

        // --- If not found as a student, attempt to find by username ---
        if (!user) {
            const [userByUsername] = await pool.query(
                'SELECT * FROM users WHERE username = ?',
                [loginIdentifier]
            );
            if (userByUsername.length > 0) {
                user = userByUsername[0];
            }
        }

        if (!user) {
            req.flash('error_msg', 'Invalid credentials');
            return res.status(401).redirect('/auth/login');
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            req.flash('error_msg', 'Invalid credentials');
            return res.status(401).redirect('/auth/login');
        }

        const tokenPayload = {
            userId: user.user_id,
            username: user.username, // Keep username in token, even if student logs in with ID
            role: user.role,
        };

        const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, { expiresIn: '24h' });

        // Set cookie with proper options for both development and production
        res.cookie('token', token, { 
            httpOnly: true, 
            secure: process.env.NODE_ENV === 'production', 
            path: '/', 
            sameSite: 'Lax',
            maxAge: 24 * 60 * 60 * 1000 // 24 hours
        });

        // If caller expects JSON, return token in JSON response instead of redirect
        if (wantsJson) {
            return res.status(200).json({ message: 'Login successful', token });
        }

        // Redirect based on role for web requests
        switch (user.role) {
            case 'head':
                return res.redirect('/admin/dashboard');
            case 'instructor':
                return res.redirect('/instructor/dashboard');
            case 'student':
                return res.redirect('/student/dashboard');
            default:
                req.flash('error_msg', 'Invalid user role');
                return res.redirect('/auth/login');
        }

    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Server error during login');
        res.status(500).redirect('/auth/login');
    }
};

// --- API Login ---
const apiLogin = async (req, res) => {
    const { loginIdentifier, password } = req.body; // Changed from 'username' to 'loginIdentifier'

    if (!loginIdentifier || !password) {
        return res.status(400).json({ message: 'Login identifier and password are required' });
    }

    try {
        let user = null;
        let userIdFromStudent = null;

        // --- Attempt to find user by student_id_number first ---
        const [studentRows] = await pool.query(
            'SELECT user_id FROM students WHERE student_id_number = ?',
            [loginIdentifier]
        );

        if (studentRows.length > 0) {
            userIdFromStudent = studentRows[0].user_id;
            const [userByStudentId] = await pool.query(
                'SELECT * FROM users WHERE user_id = ? AND role = "student"',
                [userIdFromStudent]
            );
            if (userByStudentId.length > 0) {
                user = userByStudentId[0];
            }
        }

        // --- If not found as a student, attempt to find by username ---
        if (!user) {
            const [userByUsername] = await pool.query(
                'SELECT * FROM users WHERE username = ?',
                [loginIdentifier]
            );
            if (userByUsername.length > 0) {
                user = userByUsername[0];
            }
        }

        if (!user) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const tokenPayload = {
            userId: user.user_id,
            username: user.username,
            role: user.role,
        };

        const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, { expiresIn: '1h' });

        res.cookie('token', token, { httpOnly: true, secure: req.secure, path: '/', sameSite: 'Lax' });
        
        res.json({ message: 'Login successful', token });

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error during login' });
    }
};

// GET /auth/verify
const verify = (req, res) => {
    res.status(200).json({ message: 'Token is valid', user: req.user });
};



module.exports = {
    getLoginPage,
    getRegisterPage,
    logoutUser,
    webRegister,
    apiRegister,
    webLogin,
    apiLogin,
    verify,
};