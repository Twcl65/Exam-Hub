const express = require('express');
const router = express.Router();
const resultController = require('../controllers/resultController');
const verifyToken = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');

// All result routes are protected
router.use(verifyToken);

// Export results to CSV (Admin only)
router.get('/export', allowRole('head'), resultController.exportResults);

// Calculating and posting a result can be initiated by an instructor or admin
router.post('/', allowRole(['instructor', 'head']), resultController.calculateAndPostResult);

// Getting results by student is for the student or an admin
router.get('/:student_id', allowRole(['student', 'head']), resultController.getResultsByStudent);

// Getting all results for a specific exam is for instructors or admins
router.get('/exam/:exam_id', allowRole(['instructor', 'head']), resultController.getResultsByExam);


module.exports = router;
