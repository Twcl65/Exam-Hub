const pool = require('../config/db');

// POST /exams
const createExam = async (req, res) => {
    const userId = req.user.userId; 
    const { title, description, year_level, total_questions } = req.body;

    if (!title || !year_level || total_questions === undefined || total_questions < 0) {
        return res.status(400).json({ message: 'Title, Year Level, and Total Questions (non-negative) are required' });
    }

    try {
        const [instructorRows] = await pool.query('SELECT instructor_id, department_id FROM instructors WHERE user_id = ?', [userId]);
        if (instructorRows.length === 0) {
            return res.status(403).json({ message: 'User is not a registered instructor.' });
        }
        const instructor_id = instructorRows[0].instructor_id;
        const department_id = instructorRows[0].department_id;

        const [result] = await pool.query(
            'INSERT INTO exam_sets (instructor_id, title, description, department_id, year_level, total_questions) VALUES (?, ?, ?, ?, ?, ?)',
            [instructor_id, title, description, department_id, year_level, total_questions]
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
        let query = `SELECT e.*, u.username as instructor_name, d.department_name
                     FROM exam_sets e
                     JOIN instructors i ON e.instructor_id = i.instructor_id
                     JOIN users u ON i.user_id = u.user_id
                     LEFT JOIN departments d ON e.department_id = d.department_id`;
        const params = [];
        const conditions = [];

        // If the user is an instructor, only show their exams
        if (req.user.role === 'instructor') {
            const [instructorRows] = await pool.query('SELECT instructor_id FROM instructors WHERE user_id = ?', [req.user.userId]);
            if(instructorRows.length > 0) {
                conditions.push('e.instructor_id = ?');
                params.push(instructorRows[0].instructor_id);
            } else {
                return res.json([]);
            }
        // If the user is a student, show exams for their department, year level, and section
        } else if (req.user.role === 'student') {
            const [studentRows] = await pool.query('SELECT department_id, year_level, IFNULL(section, \'\') AS section FROM students WHERE user_id = ?', [req.user.userId]);
            if (studentRows.length > 0) {
                conditions.push('e.department_id = ?');
                params.push(studentRows[0].department_id);
                conditions.push('e.year_level = ?');
                params.push(studentRows[0].year_level);
                // Filter by exam section matching student's section, or if the exam section is 'ALL'
                conditions.push('(IFNULL(e.section, ?) = ? OR IFNULL(e.section, ?) = "ALL")');
                params.push(''); // for IFNULL(e.section, ?)
                params.push(studentRows[0].section);
                params.push(''); // for IFNULL(e.section, ?)
            } else {
                // Student has no entry in the students table, so they have no exams
                return res.json([]);
            }
        }
        
        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }
        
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
        const [rows] = await pool.query('SELECT e.*, d.department_name FROM exam_sets e LEFT JOIN departments d ON e.department_id = d.department_id WHERE exam_id = ?', [id]);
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
    const { title, description, year_level, total_questions } = req.body;
    const userId = req.user.userId;

    if (!title || !year_level || total_questions === undefined || total_questions < 0) {
        return res.status(400).json({ message: 'Title, Year Level, and Total Questions (non-negative) are required' });
    }

    try {
        const [instructorRows] = await pool.query('SELECT instructor_id FROM instructors WHERE user_id = ?', [userId]);
        if (instructorRows.length === 0) {
            return res.status(403).json({ message: 'User is not a registered instructor.' });
        }
        const instructor_id = instructorRows[0].instructor_id;

        const [examRows] = await pool.query('SELECT instructor_id FROM exam_sets WHERE exam_id = ?', [id]);
        if (examRows.length === 0) {
            return res.status(404).json({ message: 'Exam not found' });
        }
        if (examRows[0].instructor_id !== instructor_id && req.user.role !== 'admin') {
             return res.status(403).json({ message: 'You are not authorized to update this exam' });
        }

        const [result] = await pool.query(
            'UPDATE exam_sets SET title = ?, description = ?, year_level = ?, total_questions = ? WHERE exam_id = ?',
            [title, description, year_level, total_questions, id]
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
