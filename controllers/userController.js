const pool = require('../config/db');
const bcrypt = require('bcrypt');

// GET /users
const getAllUsers = async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT user_id, username, role FROM users');
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// GET /users/:id
const getUserById = async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await pool.query('SELECT user_id, username, role FROM users WHERE user_id = ?', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ message: 'User not found' });
        }
        res.json(rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// PUT /users/:id
const updateUser = async (req, res) => {
    const { id } = req.params;
    const { username, password, role } = req.body;

    if (!username && !password && !role) {
        return res.status(400).json({ message: 'No fields to update' });
    }

    try {
        let query = 'UPDATE users SET ';
        const params = [];

        if (username) {
            query += 'username = ?, ';
            params.push(username);
        }
        if (password) {
            const hashedPassword = await bcrypt.hash(password, 10);
            query += 'password = ?, ';
            params.push(hashedPassword);
        }
        if (role) {
            query += 'role = ?, ';
            params.push(role);
        }

        query = query.slice(0, -2); // Remove trailing comma and space
        query += ' WHERE user_id = ?';
        params.push(id);

        const [result] = await pool.query(query, params);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found' });
        }

        res.json({ message: 'User updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// DELETE /users/:id
const deleteUser = async (req, res) => {
    const { id } = req.params;
    try {
        const [result] = await pool.query('DELETE FROM users WHERE user_id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found' });
        }
        res.json({ message: 'User deleted successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

module.exports = {
    getAllUsers,
    getUserById,
    updateUser,
    deleteUser,
};
