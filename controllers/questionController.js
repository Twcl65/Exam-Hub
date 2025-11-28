const pool = require('../config/db');

// POST /questions
const createQuestion = async (req, res) => {
    const { exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer } = req.body;
    const instructor_id = req.user.userId;

    if (!exam_id || !question_text || !choice_a || !choice_b || !choice_c || !choice_d || !correct_answer) {
        return res.status(400).json({ message: 'All fields are required' });
    }

    try {
        // Verify the instructor owns the exam before adding a question
        const [examRows] = await pool.query('SELECT instructor_id FROM exam_sets WHERE exam_id = ?', [exam_id]);
        if (examRows.length === 0) {
            return res.status(404).json({ message: 'Exam not found' });
        }
        if (examRows[0].instructor_id !== instructor_id && req.user.role !== 'admin') {
             return res.status(403).json({ message: 'You are not authorized to add questions to this exam' });
        }

        const [result] = await pool.query(
            'INSERT INTO questions (exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer]
        );
        res.status(201).json({ message: 'Question created successfully', questionId: result.insertId });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// GET /questions/exam/:exam_id
const getQuestionsByExam = async (req, res) => {
    const { exam_id } = req.params;
    try {
        const [rows] = await pool.query('SELECT * FROM questions WHERE exam_id = ?', [exam_id]);
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// GET /questions/:id
const getQuestionById = async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await pool.query('SELECT * FROM questions WHERE question_id = ?', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Question not found' });
        }
        res.json(rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// PUT /questions/:id
const updateQuestion = async (req, res) => {
    const { id } = req.params;
    const { question_text, choice_a, choice_b, choice_c, choice_d, correct_answer } = req.body;
    const instructor_id = req.user.userId;

    if (!question_text || !choice_a || !choice_b || !choice_c || !choice_d || !correct_answer) {
        return res.status(400).json({ message: 'All fields are required' });
    }

    try {
        // Verify ownership before update
        const [questionRows] = await pool.query(
            `SELECT e.instructor_id 
             FROM questions q
             JOIN exam_sets e ON q.exam_id = e.exam_id
             WHERE q.question_id = ?`,
            [id]
        );
         if (questionRows.length === 0) {
            return res.status(404).json({ message: 'Question not found' });
        }
        if (questionRows[0].instructor_id !== instructor_id && req.user.role !== 'admin') {
             return res.status(403).json({ message: 'You are not authorized to update this question' });
        }

        const [result] = await pool.query(
            'UPDATE questions SET question_text=?, choice_a=?, choice_b=?, choice_c=?, choice_d=?, correct_answer=? WHERE question_id = ?',
            [question_text, choice_a, choice_b, choice_c, choice_d, correct_answer, id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Question not found' });
        }
        res.json({ message: 'Question updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// DELETE /questions/:id
const deleteQuestion = async (req, res) => {
    const { id } = req.params;
    const instructor_id = req.user.userId;

     try {
        // Verify ownership before delete
        const [questionRows] = await pool.query(
            `SELECT e.instructor_id 
             FROM questions q
             JOIN exam_sets e ON q.exam_id = e.exam_id
             WHERE q.question_id = ?`,
            [id]
        );
         if (questionRows.length === 0) {
            return res.status(404).json({ message: 'Question not found' });
        }
        if (questionRows[0].instructor_id !== instructor_id && req.user.role !== 'admin') {
             return res.status(403).json({ message: 'You are not authorized to delete this question' });
        }

        const [result] = await pool.query('DELETE FROM questions WHERE question_id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Question not found' });
        }
        res.json({ message: 'Question deleted successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

module.exports = {
    createQuestion,
    getQuestionsByExam,
    getQuestionById,
    updateQuestion,
    deleteQuestion,
};
