const express = require('express');
const router = express.Router();
const answerController = require('../controllers/answerController');
const verifyToken = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');

// All answer routes are protected
router.use(verifyToken);

// Submitting a single answer
router.post('/', allowRole('student'), answerController.submitAnswer);

// Submitting all answers at once
router.post('/submit_bulk', allowRole('student'), answerController.submitBulkAnswers);

// Auto-saving answers periodically
router.post('/autosave', allowRole('student'), answerController.autoSaveAnswers);

// Getting answers is for the student who owns them or an admin
router.get('/:student_id', allowRole(['student', 'admin']), answerController.getAnswersByStudent);


module.exports = router;