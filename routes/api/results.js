const express = require('express');
const router = express.Router();
const resultController = require('../../controllers/resultController');
const verifyToken = require('../../middleware/auth');
const { allowRole } = require('../../middleware/roles');

router.get('/export', verifyToken, allowRole('head'), resultController.exportResults);
router.post('/', verifyToken, allowRole(['instructor','head']), resultController.calculateAndPostResult);
router.get('/:student_id', verifyToken, allowRole(['student','head']), resultController.getResultsByStudent);
router.get('/exam/:exam_id', verifyToken, allowRole(['instructor','head']), resultController.getResultsByExam);

module.exports = router;
