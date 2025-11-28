const pool = require('../config/db');

// GET /departments
const getAllDepartments = async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM departments ORDER BY department_name');
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// POST /departments
const createDepartment = async (req, res) => {
    const { department_name } = req.body;
    if (!department_name) {
        return res.status(400).json({ message: 'department_name is required' });
    }

    try {
        const [result] = await pool.query(
            'INSERT INTO departments (department_name) VALUES (?)',
            [department_name]
        );
        res.status(201).json({ message: 'Department created successfully', departmentId: result.insertId });
    } catch (error) {
        console.error(error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Department name already exists.' });
        }
        res.status(500).json({ message: 'Server error' });
    }
};

module.exports = {
    getAllDepartments,
    createDepartment,
};
