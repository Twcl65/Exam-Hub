const jwt = require('jsonwebtoken');

/**
 * Verifies the JWT token from either cookies or the Authorization header.
 * If valid, it attaches the decoded user payload to `req.user`.
 * If invalid or missing, it redirects to login for web pages or sends a 401 for API requests.
 */
const verifyToken = (req, res, next) => {
    // Skip token verification for the password reset route
    if (req.path === '/reset-password') {
        return next();
    }
    const token = req.cookies.token || req.headers['authorization']?.split(' ')[1];

    if (!token) {
        // For web routes that accept HTML, redirect to the login page.
        if (req.accepts('html')) {
            return res.redirect('/auth/login');
        }
        // For API routes, send a JSON error response.
        return res.status(401).json({ message: 'Access Token Not Found' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded; // Attach user data to the request object
        next();
    } catch (err) {
        // Handle invalid token
        return res.status(401).json({ message: 'Invalid Access Token' });
    }
};

module.exports = verifyToken;