const express = require('express');
const router = express.Router();
const answerController = require('../../controllers/answerController');
const verifyToken = require('../../middleware/auth');
const { allowRole } = require('../../middleware/roles');

router.post('/', verifyToken, allowRole('student'), answerController.submitAnswer);
router.post('/submit_bulk', verifyToken, allowRole('student'), answerController.submitBulkAnswers);
router.post('/autosave', verifyToken, allowRole('student'), answerController.autoSaveAnswers);
router.get('/:student_id', verifyToken, allowRole(['student','admin']), answerController.getAnswersByStudent);

module.exports = router;
