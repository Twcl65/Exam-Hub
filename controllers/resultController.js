const pool = require('../config/db');

// Helper to get student_id from user_id
const getStudentId = async (userId) => {
    const [students] = await pool.query('SELECT student_id FROM students WHERE user_id = ?', [userId]);
    if (students.length > 0) {
        return students[0].student_id;
    }
    return null;
};

// POST /results
const calculateAndPostResult = async (req, res) => {
    const { student_id, exam_id } = req.body;

    if (!student_id || !exam_id) {
        return res.status(400).json({ message: 'student_id and exam_id are required' });
    }

    try {
        // 1. Get all questions for the exam
        const [questions] = await pool.query('SELECT question_id, correct_answer FROM questions WHERE exam_id = ?', [exam_id]);
        if (questions.length === 0) {
            return res.status(404).json({ message: 'No questions found for this exam.' });
        }
        
        // 2. Get all of the student's answers for that exam
        const [answers] = await pool.query(
            'SELECT question_id, selected_answer FROM student_answers WHERE student_id = ? AND question_id IN (?)',
            [student_id, questions.map(q => q.question_id)]
        );

        // 3. Calculate the score
        let correctCount = 0;
        const answerMap = new Map(answers.map(a => [a.question_id, a.selected_answer]));

        questions.forEach(question => {
            if (answerMap.has(question.question_id) && answerMap.get(question.question_id) === question.correct_answer) {
                correctCount++;
            }
        });

        const score = (correctCount / questions.length) * 100;

        // 4. Save the result
        const [result] = await pool.query(
            'INSERT INTO exam_results (student_id, exam_id, score) VALUES (?, ?, ?)',
            [student_id, exam_id, score]
        );

        res.status(201).json({ 
            message: 'Result calculated and saved successfully', 
            resultId: result.insertId,
            score: score,
            totalQuestions: questions.length,
            correctAnswers: correctCount,
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};


// GET /results/:student_id
const getResultsByStudent = async (req, res) => {
    const { student_id } = req.params;

    if (req.user.role !== 'head') {
        const currentStudentId = await getStudentId(req.user.userId);
        if (currentStudentId !== parseInt(student_id)) {
            return res.status(403).json({ message: 'Access Denied' });
        }
    }

    try {
        const [rows] = await pool.query(
            `SELECT r.result_id, r.exam_id, e.title, r.score 
             FROM exam_results r
             JOIN exam_sets e ON r.exam_id = e.exam_id
             WHERE r.student_id = ?`,
            [student_id]
        );
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// GET /results/exam/:exam_id
const getResultsByExam = async (req, res) => {
    const { exam_id } = req.params;

    // Only admins or instructors can see all results for an exam
    if (!['admin', 'instructor'].includes(req.user.role)) {
         return res.status(403).json({ message: 'Access Denied' });
    }

    try {
        const [rows] = await pool.query(
            `SELECT r.result_id, r.student_id, u.username, r.score 
             FROM exam_results r
             JOIN students s ON r.student_id = s.student_id
             JOIN users u ON s.user_id = u.user_id
             WHERE r.exam_id = ?`,
            [exam_id]
        );
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

const exportResults = async (req, res) => {
    try {
        const { student_name, exam_title } = req.query;

        let query = `
            SELECT 
                u.username AS student_name,
                es.title AS exam_title,
                er.score,
                er.submission_date
            FROM exam_results er
            JOIN students s ON er.student_id = s.student_id
            JOIN users u ON s.user_id = u.user_id
            JOIN exam_sets es ON er.exam_id = es.exam_id
        `;

        const params = [];
        const whereClauses = [];

        if (student_name) {
            whereClauses.push(`u.username LIKE ?`);
            params.push(`%${student_name}%`);
        }
        if (exam_title) {
            whereClauses.push(`es.title LIKE ?`);
            params.push(`%${exam_title}%`);
        }

        if (whereClauses.length > 0) {
            query += ' WHERE ' + whereClauses.join(' AND ');
        }
        query += ' ORDER BY er.submission_date DESC';

        const [results] = await pool.query(query, params);

        // Manual CSV Generation
        const csvHeader = 'Student Name,Exam Title,Score (%),Submission Date\n';
        const csvRows = results.map(row => 
            `"${row.student_name}","${row.exam_title}",${row.score.toFixed(2)},"${new Date(row.submission_date).toLocaleString()}"`
        ).join('\n');

        const csvData = csvHeader + csvRows;

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="exam_results.csv"');
        res.status(200).send(csvData);

    } catch (error) {
        console.error('Error exporting results:', error);
        res.status(500).send('Could not export results.');
    }
};

module.exports = {
    calculateAndPostResult,
    getResultsByStudent,
    getResultsByExam,
    exportResults
};
