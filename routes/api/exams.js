const express = require('express');
const router = express.Router();
const examController = require('../../controllers/examController');
const verifyToken = require('../../middleware/auth');
const { allowRole } = require('../../middleware/roles');

router.get('/', examController.getAllExams);
router.get('/:id', examController.getExamById);

// Protected create/update/delete
router.post('/', verifyToken, allowRole('instructor'), examController.createExam);
router.put('/:id', verifyToken, allowRole(['instructor','head']), examController.updateExam);
router.delete('/:id', verifyToken, allowRole(['instructor','head']), examController.deleteExam);

module.exports = router;
