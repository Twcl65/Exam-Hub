const pool = require('../config/db');

// Helper to get student_id from user_id
const getStudentId = async (userId) => {
    const [students] = await pool.query('SELECT student_id FROM students WHERE user_id = ?', [userId]);
    if (students.length > 0) {
        return students[0].student_id;
    }
    return null;
};

// POST /answers
const submitAnswer = async (req, res) => {
    const student_id = await getStudentId(req.user.userId);
    if (!student_id) {
        return res.status(403).json({ message: 'You are not registered as a student.' });
    }
    const { question_id, selected_answer } = req.body;

    if (!question_id || !selected_answer) {
        return res.status(400).json({ message: 'question_id and selected_answer are required' });
    }

    try {
        // Optional: Check if the student is taking a valid exam associated with the question
        // Optional: Check if the student has already answered this question

        const [result] = await pool.query(
            'INSERT INTO student_answers (student_id, question_id, selected_answer) VALUES (?, ?, ?)',
            [student_id, question_id, selected_answer]
        );
        res.status(201).json({ message: 'Answer submitted successfully', answerId: result.insertId });
    } catch (error) {
        console.error(error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'You have already answered this question.' });
        }
        res.status(500).json({ message: 'Server error' });
    }
};

// GET /answers/:student_id
const getAnswersByStudent = async (req, res) => {
    const { student_id } = req.params;

    // Security check: an admin can see any student's answers, 
    // but a student can only see their own.
    if (req.user.role !== 'head') {
        const currentStudentId = await getStudentId(req.user.userId);
        if (currentStudentId !== parseInt(student_id)) {
            return res.status(403).json({ message: 'Access Denied' });
        }
    }

    try {
        const [rows] = await pool.query(
            `SELECT sa.answer_id, sa.question_id, q.question_text, sa.selected_answer, q.correct_answer 
             FROM student_answers sa
             JOIN questions q ON sa.question_id = q.question_id
             WHERE sa.student_id = ?`,
            [student_id]
        );
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

const submitBulkAnswers = async (req, res) => {
    const student_id = await getStudentId(req.user.userId);
    if (!student_id) {
        return res.status(403).json({ message: 'You are not registered as a student.' });
    }
    const { answers } = req.body; // Expect an array of { question_id, selected_answer }

    if (!Array.isArray(answers) || answers.length === 0) {
        return res.status(400).json({ message: 'A valid array of answers is required.' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const insertPromises = answers.map(answer => {
            return connection.query(
                'INSERT INTO student_answers (student_id, question_id, selected_answer) VALUES (?, ?, ?)',
                [student_id, answer.question_id, answer.selected_answer]
            );
        });

        await Promise.all(insertPromises);

        await connection.commit();
        res.status(201).json({ message: 'All answers submitted successfully.' });

    } catch (error) {
        await connection.rollback();
        console.error(error);
        if (error.code === 'ER_DUP_ENTRY') {
            // This is more complex to handle in bulk. A simple message is provided.
            return res.status(409).json({ message: 'One or more questions have already been answered.' });
        }
        res.status(500).json({ message: 'Server error during bulk answer submission.' });
    } finally {
        connection.release();
    }
};

const autoSaveAnswers = async (req, res) => {
    const student_id = await getStudentId(req.user.userId);
    if (!student_id) {
        return res.status(403).json({ message: 'You are not registered as a student.' });
    }
    const { answers } = req.body; // Expect an array of { question_id, selected_answer }

    if (!Array.isArray(answers) || answers.length === 0) {
        return res.status(400).json({ message: 'A valid array of answers is required.' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const query = `
            INSERT INTO student_answers (student_id, question_id, selected_answer) 
            VALUES ? 
            ON DUPLICATE KEY UPDATE selected_answer = VALUES(selected_answer)
        `;

        const values = answers.map(a => [student_id, a.question_id, a.selected_answer]);

        await connection.query(query, [values]);

        await connection.commit();
        res.status(200).json({ message: 'Answers auto-saved successfully.' });

    } catch (error) {
        await connection.rollback();
        console.error('Auto-save error:', error);
        res.status(500).json({ message: 'Server error during auto-save.' });
    } finally {
        connection.release();
    }
};

module.exports = {
    submitAnswer,
    getAnswersByStudent,
    submitBulkAnswers,
    autoSaveAnswers
};
