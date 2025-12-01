const getTokenFromRequest = (req) => {
  // 1. Authorization header "Bearer <token>"
  const auth = req.headers && (req.headers.authorization || req.headers.Authorization);
  if (auth && typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    return auth.split(' ')[1];
  }

  // 2. Cookie named `token`
  if (req.cookies && req.cookies.token) return req.cookies.token;

  // 3. Query string ?token=...
  if (req.query && req.query.token) return req.query.token;

  // None found
  return null;
};

// Middleware that wraps res.json so API responses are consistent and include token when available
module.exports = function apiResponseMiddleware(req, res, next) {
  // Keep original json fn
  const originalJson = res.json && res.json.bind(res);

  res.json = function (payload) {
    try {
      // If payload explicitly already follows our format, send through unchanged
      if (payload && typeof payload === 'object' && (payload.success !== undefined && payload.data !== undefined)) {
        // Ensure a token property exists if we can find one
        if (!payload.token) payload.token = getTokenFromRequest(req) || null;
        return originalJson(payload);
      }

      // If payload is a plain object with `token`, promote token to top-level and remove from payload
      let tokenFromPayload = null;
      if (payload && typeof payload === 'object' && payload.token) {
        tokenFromPayload = payload.token;
        payload = { ...payload };
        delete payload.token;
      }

      // Create a standard response envelope
      const token = tokenFromPayload || getTokenFromRequest(req) || null;

      // Extract a friendly message if the controller provided one and keep remaining keys in data
      let message = null;
      let data = null;
      if (payload && typeof payload === 'object') {
        if (typeof payload.message === 'string') {
          message = payload.message;
          // copy payload without `message` (it will be moved to top-level)
          const { message: _m, token: _t, ...rest } = payload;
          data = Object.keys(rest).length ? rest : null;
        } else {
          data = payload === undefined ? null : payload;
        }
      } else {
        data = payload === undefined ? null : payload;
      }

      const success = (res.statusCode >= 200 && res.statusCode < 300);

      return originalJson({ success, message, data, token });
    } catch (err) {
      // Fallback - if anything goes wrong just call the original json
      return originalJson(payload);
    }
  };

  next();
};
