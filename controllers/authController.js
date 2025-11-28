const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

// Renders the login page (from previous step)
const getLoginPage = (req, res) => {
    res.render('auth/login');
};

// Logs out the user (from previous step)
const logoutUser = (req, res) => {
    res.clearCookie('token');
    res.redirect('/auth/login');
};

// --- API AUTHENTICATION ---

// POST /auth/register
const register = async (req, res) => {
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

// POST /auth/login (for web forms)
const webLogin = async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).send('Username and password are required');
    }

    try {
        const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
        const user = rows[0];

        if (!user) {
            return res.status(401).send('Invalid credentials');
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).send('Invalid credentials');
        }

        const tokenPayload = {
            userId: user.user_id,
            username: user.username,
            role: user.role,
        };

        const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, { expiresIn: '1h' });

        res.cookie('token', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production' });
        
        switch (user.role) {
            case 'head':
                res.redirect('/admin/dashboard');
                break;
            case 'instructor':
                res.redirect('/instructor/dashboard');
                break;
            case 'student':
                res.redirect('/student/dashboard');
                break;
            default:
                res.redirect('/auth/login');
        }

    } catch (error) {
        console.error(error);
        res.status(500).send('Server error during login');
    }
};

// POST /api/auth/login (for API clients)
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

        res.cookie('token', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production' });
        
        res.json({ message: 'Login successful', token });

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error during login' });
    }
};

// GET /auth/verify
const verify = (req, res) => {
    // The verifyToken middleware already handles the check.
    // If it passes, req.user is populated.
    res.status(200).json({ message: 'Token is valid', user: req.user });
};


module.exports = {
    getLoginPage,
    logoutUser,
    register,
    webLogin,
    apiLogin,
    verify,
};
