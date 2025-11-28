const pool = require('../config/db');

// --- WEB PAGE RENDERERS (from previous steps) ---
const getDashboard = (req, res) => {
    res.render('instructor/dashboard', { user: req.user, active: 'dashboard' });
};
const getQuestionsPage = (req, res) => {
    res.render('instructor/questions', { user: req.user, active: 'questions' });
};
const getExamsPage = (req, res) => {
    res.render('instructor/exams', { user: req.user, active: 'exams' });
};
const getResultsPage = async (req, res) => {
    try {
        // First, get the instructor_id from the user_id
        const [instructor] = await pool.query('SELECT instructor_id FROM instructors WHERE user_id = ?', [req.user.userId]);
        if (instructor.length === 0) {
            return res.status(403).send('You are not registered as an instructor.');
        }
        const instructorId = instructor[0].instructor_id;

        const query = `
            SELECT 
                u.username AS student_name,
                es.title AS exam_title,
                er.score,
                er.submission_date -- Assuming you add this column
            FROM exam_results er
            JOIN exam_sets es ON er.exam_id = es.exam_id
            JOIN students s ON er.student_id = s.student_id
            JOIN users u ON s.user_id = u.user_id
            WHERE es.instructor_id = ?
            ORDER BY es.title, u.username;
        `;
        const [results] = await pool.query(query, [instructorId]);

        res.render('instructor/results', {
            user: req.user,
            active: 'results',
            results: results
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Server Error');
    }
};

// --- API METHODS ---

// GET /instructors
const getAllInstructors = async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT i.instructor_id, u.username, d.department_name 
             FROM instructors i 
             JOIN users u ON i.user_id = u.user_id
             LEFT JOIN departments d ON i.department_id = d.department_id`
        );
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// GET /instructors/:id
const getInstructorById = async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await pool.query(
            `SELECT i.instructor_id, u.username, d.department_name 
             FROM instructors i 
             JOIN users u ON i.user_id = u.user_id 
             LEFT JOIN departments d ON i.department_id = d.department_id
             WHERE i.instructor_id = ?`,
            [id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Instructor not found' });
        }
        res.json(rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// POST /instructors
const createInstructor = async (req, res) => {
    const { user_id, department_id } = req.body;
    if (!user_id) {
        return res.status(400).json({ message: 'user_id is required' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [users] = await connection.query('SELECT role FROM users WHERE user_id = ?', [user_id]);
        if (users.length === 0 || (users[0].role !== 'instructor' && users[0].role !== 'head')) {
            await connection.rollback();
            return res.status(400).json({ message: 'A valid user_id with role "instructor" or "head" is required' });
        }

        const [result] = await connection.query(
            'INSERT INTO instructors (user_id, department_id) VALUES (?, ?)',
            [user_id, department_id]
        );
        
        await connection.commit();
        res.status(201).json({ message: 'Instructor created successfully', instructorId: result.insertId });

    } catch (error) {
        await connection.rollback();
        console.error(error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'This user is already registered as an instructor.' });
        }
        res.status(500).json({ message: 'Server error' });
    } finally {
        connection.release();
    }
};

// PUT /instructors/:id
const updateInstructor = async (req, res) => {
    const { id } = req.params;
    const { department_id } = req.body;

    if (!department_id) {
        return res.status(400).json({ message: 'department_id is required' });
    }

    try {
        const [result] = await pool.query(
            'UPDATE instructors SET department_id = ? WHERE instructor_id = ?',
            [department_id, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Instructor not found' });
        }

        res.json({ message: 'Instructor updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// DELETE /instructors/:id
const deleteInstructor = async (req, res) => {
    const { id } = req.params;
    try {
        const [result] = await pool.query('DELETE FROM instructors WHERE instructor_id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Instructor not found' });
        }
        res.json({ message: 'Instructor deleted successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};


module.exports = {
    getDashboard,
    getQuestionsPage,
    getExamsPage,
    getResultsPage,
    getAllInstructors,
    getInstructorById,
    createInstructor,
    updateInstructor,
    deleteInstructor
};
