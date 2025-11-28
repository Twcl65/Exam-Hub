const express = require('express');
const router = express.Router();
const pool = require('../config/db');

// @desc    Get all subjects (for API)
// @route   GET /api/subjects
router.get('/', async (req, res) => {
    try {
        const [subjects] = await pool.query('SELECT * FROM subjects');
        res.json(subjects);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
});

module.exports = router;