const express = require('express');
const router = express.Router();
const examController = require('../controllers/examController');
const verifyToken = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');

// All exam routes are protected
router.use(verifyToken);

// Creating an exam is for instructors
router.post('/', allowRole('instructor'), examController.createExam);

// Getting exams is for all authenticated users (students, instructors, admins)
router.get('/', examController.getAllExams);
router.get('/:id', examController.getExamById);

// Updating and deleting is for instructors (who own the exam) and admins
router.put('/:id', allowRole(['instructor', 'head']), examController.updateExam);
router.delete('/:id', allowRole(['instructor', 'head']), examController.deleteExam);

module.exports = router;
