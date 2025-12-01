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
        // Determine if this is an API request. Treat any request where the path starts
        // with /api or contains /api- (e.g. /auth/api-login) or client explicitly
        // requests JSON via Accept header as an API request.
        const isApi = req.originalUrl && (req.originalUrl.startsWith('/api') || req.originalUrl.includes('/api-'))
          || (req.get('Accept') && req.get('Accept').toLowerCase().includes('application/json'));

        if (!isApi && req.accepts('html')) {
            return res.redirect('/auth/login');
        }

        // API-style response
        return res.status(401).json({ message: 'Access Token Not Found' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded; // Attach user data to the request object
        next();
    } catch (err) {
        // Handle invalid token - always return JSON for API requests
        return res.status(401).json({ message: 'Invalid Access Token' });
    }
};

module.exports = verifyToken;