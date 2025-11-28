const pool = require('../config/db');

// POST /exams
const createExam = async (req, res) => {
    // The instructor_id should come from the logged-in user's token
    const instructor_id = req.user.userId; 
    const { title, description } = req.body;

    if (!title) {
        return res.status(400).json({ message: 'Title is required' });
    }

    try {
        const [result] = await pool.query(
            'INSERT INTO exam_sets (instructor_id, title, description) VALUES (?, ?, ?)',
            [instructor_id, title, description]
        );
        res.status(201).json({ message: 'Exam created successfully', examId: result.insertId });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// GET /exams
const getAllExams = async (req, res) => {
    try {
        let query = `SELECT e.*, u.username as instructor_name 
                     FROM exam_sets e
                     JOIN instructors i ON e.instructor_id = i.instructor_id
                     JOIN users u ON i.user_id = u.user_id`;
        const params = [];

        // If the user is an instructor, only show their exams
        if (req.user.role === 'instructor') {
            // We need to get the instructor_id from the user_id
            const [instructorRows] = await pool.query('SELECT instructor_id FROM instructors WHERE user_id = ?', [req.user.userId]);
            if(instructorRows.length > 0) {
                query += ' WHERE e.instructor_id = ?';
                params.push(instructorRows[0].instructor_id);
            } else {
                // This instructor has no entry in the instructors table, so they have no exams
                return res.json([]);
            }
        }
        // For admin and students, the query fetches all exams.
        
        const [rows] = await pool.query(query, params);
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// GET /exams/:id
const getExamById = async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await pool.query('SELECT * FROM exam_sets WHERE exam_id = ?', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Exam not found' });
        }
        res.json(rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// PUT /exams/:id
const updateExam = async (req, res) => {
    const { id } = req.params;
    const { title, description } = req.body;
    const instructor_id = req.user.userId;

    if (!title) {
        return res.status(400).json({ message: 'Title is required' });
    }

    try {
        // Ensure the instructor owns this exam
        const [examRows] = await pool.query('SELECT instructor_id FROM exam_sets WHERE exam_id = ?', [id]);
        if (examRows.length === 0) {
            return res.status(404).json({ message: 'Exam not found' });
        }
        if (examRows[0].instructor_id !== instructor_id && req.user.role !== 'admin') {
             return res.status(403).json({ message: 'You are not authorized to update this exam' });
        }

        const [result] = await pool.query(
            'UPDATE exam_sets SET title = ?, description = ? WHERE exam_id = ?',
            [title, description, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Exam not found' });
        }

        res.json({ message: 'Exam updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// DELETE /exams/:id
const deleteExam = async (req, res) => {
    const { id } = req.params;
    const instructor_id = req.user.userId;

    try {
        // Ensure the instructor owns this exam
        const [examRows] = await pool.query('SELECT instructor_id FROM exam_sets WHERE exam_id = ?', [id]);
        if (examRows.length === 0) {
            return res.status(404).json({ message: 'Exam not found' });
        }
        if (examRows[0].instructor_id !== instructor_id && req.user.role !== 'admin') {
             return res.status(403).json({ message: 'You are not authorized to delete this exam' });
        }
        
        const [result] = await pool.query('DELETE FROM exam_sets WHERE exam_id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Exam not found' });
        }
        res.json({ message: 'Exam deleted successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

module.exports = {
    createExam,
    getAllExams,
    getExamById,
    updateExam,
    deleteExam,
};
