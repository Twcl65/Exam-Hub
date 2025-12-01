const express = require('express');
const router = express.Router();
const questionController = require('../../controllers/questionController');
const verifyToken = require('../../middleware/auth');
const { allowRole } = require('../../middleware/roles');

router.get('/exam/:exam_id', questionController.getQuestionsByExam);
router.get('/:id', questionController.getQuestionById);

router.post('/', verifyToken, allowRole(['instructor','admin']), questionController.createQuestion);
router.put('/:id', verifyToken, allowRole(['instructor','admin']), questionController.updateQuestion);
router.delete('/:id', verifyToken, allowRole(['instructor','admin']), questionController.deleteQuestion);

module.exports = router;
