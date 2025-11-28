/**
 * Middleware to check if the authenticated user has one of the allowed roles.
 * @param {string|string[]} roles - A single role or an array of roles that are allowed to access the route.
 */
const allowRole = (roles) => {
    // Ensure roles is always an array for consistent checking
    const allowedRoles = Array.isArray(roles) ? roles : [roles];

    return (req, res, next) => {
        // Ensure there is a logged-in user and their role is in the allowed list
        if (req.user && allowedRoles.includes(req.user.role)) {
            next(); // Role is allowed, proceed to the next middleware or route handler
        } else {
            // User's role is not allowed
            res.status(403).json({ message: 'Forbidden: You do not have permission to access this resource.' });
        }
    };
};

module.exports = { allowRole };