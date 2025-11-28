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
        // Clear the token cookie with all possible options
        res.clearCookie('token', { 
            httpOnly: true, 
            secure: process.env.NODE_ENV === 'production', 
            path: '/', 
            sameSite: 'Lax',
            maxAge: 0
        });
        
        // Also try clearing with different path options
        res.clearCookie('token', { path: '/' });
        
        // Clear any session data
        if (req.session) {
            req.session.destroy((err) => {
                if (err) {
                    console.error('Error destroying session:', err);
                }
            });
        }
        
        // Set success message and redirect to login page
        req.flash('success_msg', 'You have been logged out successfully.');
        return res.redirect('/auth/login');
    } catch (error) {
        console.error('Logout error:', error);
        // Even if there's an error, redirect to login
        return res.redirect('/auth/login');
    }
};

// --- Web Registration ---
const webRegister = async (req, res) => {
    const { username, password, role } = req.body;

    if (!username || !password || !role) {
        req.flash('error_msg', 'Please fill in all fields');
        return res.status(400).redirect('/auth/register');
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        await pool.query(
            'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
            [username, hashedPassword, role]
        );

        req.flash('success_msg', 'You are now registered and can log in');
        res.redirect('/auth/login');

    } catch (error) {
        console.error(error);
        if (error.code === 'ER_DUP_ENTRY') {
            req.flash('error_msg', 'Username already exists');
            return res.status(409).redirect('/auth/register');
        }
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

        res.status(201).json({ message: 'User registered successfully', userId: result.insertId });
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
    const { username, password } = req.body;

    if (!username || !password) {
        req.flash('error_msg', 'Username and password are required');
        return res.status(400).redirect('/auth/login');
    }

    try {
        const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
        const user = rows[0];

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
            username: user.username,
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
        
        // Redirect based on role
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
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ message: 'Username and password are required' });
    }

    try {
        const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
        const user = rows[0];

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

// Password Reset
const resetPassword = async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ message: 'Username and password are required' });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const [result] = await pool.query(
            'UPDATE users SET password = ? WHERE username = ?',
            [hashedPassword, username]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found' });
        }

        res.json({ message: 'Password updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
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
    resetPassword,
};