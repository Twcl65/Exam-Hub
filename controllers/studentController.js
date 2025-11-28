const pool = require('../config/db');

// --- WEB PAGE RENDERERS (from previous steps) ---
const getDashboard = (req, res) => {
    res.render('student/dashboard', { user: req.user, active: 'dashboard' });
};
const getExamsPage = (req, res) => {
    res.render('student/exams', { user: req.user, active: 'exams' });
};
const getScoresPage = (req, res) => {
    res.render('student/scores', { user: req.user, active: 'scores' });
};


// --- API METHODS ---

// GET /students
const getAllStudents = async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT s.student_id, u.username, s.course, s.year_level 
             FROM students s 
             JOIN users u ON s.user_id = u.user_id`
        );
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// GET /students/:id
const getStudentById = async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await pool.query(
            `SELECT s.student_id, u.username, s.course, s.year_level 
             FROM students s 
             JOIN users u ON s.user_id = u.user_id 
             WHERE s.student_id = ?`,
            [id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Student not found' });
        }
        res.json(rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// POST /students
const createStudent = async (req, res) => {
    const { user_id, course, year_level } = req.body;
    if (!user_id) {
        return res.status(400).json({ message: 'user_id is required' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        // Check if user exists and has 'student' role
        const [users] = await connection.query('SELECT role FROM users WHERE user_id = ?', [user_id]);
        if (users.length === 0 || users[0].role !== 'student') {
            await connection.rollback();
            return res.status(400).json({ message: 'A valid user_id with role "student" is required' });
        }

        const [result] = await connection.query(
            'INSERT INTO students (user_id, course, year_level) VALUES (?, ?, ?)',
            [user_id, course, year_level]
        );
        
        await connection.commit();
        res.status(201).json({ message: 'Student created successfully', studentId: result.insertId });

    } catch (error) {
        await connection.rollback();
        console.error(error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'This user is already registered as a student.' });
        }
        res.status(500).json({ message: 'Server error' });
    } finally {
        connection.release();
    }
};


// PUT /students/:id
const updateStudent = async (req, res) => {
    const { id } = req.params;
    const { course, year_level } = req.body;

    if (!course && !year_level) {
        return res.status(400).json({ message: 'No fields to update provided' });
    }

    try {
        const [result] = await pool.query(
            'UPDATE students SET course = ?, year_level = ? WHERE student_id = ?',
            [course, year_level, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Student not found' });
        }

        res.json({ message: 'Student updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// DELETE /students/:id
const deleteStudent = async (req, res) => {
    const { id } = req.params;
    try {
        // Deleting the student will also delete the user due to ON DELETE CASCADE
        const [result] = await pool.query('DELETE FROM students WHERE student_id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Student not found' });
        }
        res.json({ message: 'Student deleted successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};


const getExamTakingPage = async (req, res) => {
    const { exam_id } = req.params;
    try {
        const [exams] = await pool.query('SELECT * FROM exam_sets WHERE exam_id = ?', [exam_id]);
        if (exams.length === 0) {
            return res.status(404).send('Exam not found');
        }
        res.render('student/exam_page', {
            user: req.user,
            active: 'exams',
            exam: exams[0]
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Server Error');
    }
};

module.exports = {
    getDashboard,
    getExamsPage,
    getScoresPage,
    getExamTakingPage, // Added this
    getAllStudents,
    getStudentById,
    createStudent,
    updateStudent,
    deleteStudent,
};
