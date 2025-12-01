const pool = require('../config/db');

const getAllSubjects = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.subject_id, s.subject_name, d.department_name
       FROM subjects s
       LEFT JOIN departments d ON s.department_id = d.department_id
       ORDER BY s.subject_name`
    );
    res.json(rows);
  } catch (err) {
    console.error('getAllSubjects error:', err);
    res.status(500).json({ message: 'Server error fetching subjects' });
  }
};

const getSubjectById = async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await pool.query(
      `SELECT s.subject_id, s.subject_name, d.department_name
       FROM subjects s
       LEFT JOIN departments d ON s.department_id = d.department_id
       WHERE s.subject_id = ?`,
      [id]
    );
    if (!rows || rows.length === 0) return res.status(404).json({ message: 'Subject not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('getSubjectById error:', err);
    res.status(500).json({ message: 'Server error fetching subject' });
  }
};

const createSubject = async (req, res) => {
  const { subject_name, department_id } = req.body;
  if (!subject_name || !department_id) return res.status(400).json({ message: 'subject_name and department_id are required' });

  try {
    const [result] = await pool.query('INSERT INTO subjects (subject_name, department_id) VALUES (?, ?)', [subject_name, department_id]);
    res.status(201).json({ message: 'Subject created', subjectId: result.insertId });
  } catch (err) {
    console.error('createSubject error:', err);
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Subject already exists' });
    res.status(500).json({ message: 'Server error creating subject' });
  }
};

const updateSubject = async (req, res) => {
  const { id } = req.params;
  const { subject_name, department_id } = req.body;

  if (!subject_name && !department_id) return res.status(400).json({ message: 'No fields to update provided' });

  try {
    const [result] = await pool.query('UPDATE subjects SET subject_name = COALESCE(?, subject_name), department_id = COALESCE(?, department_id) WHERE subject_id = ?', [subject_name || null, department_id || null, id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Subject not found' });
    res.json({ message: 'Subject updated successfully' });
  } catch (err) {
    console.error('updateSubject error:', err);
    res.status(500).json({ message: 'Server error updating subject' });
  }
};

const deleteSubject = async (req, res) => {
  const { id } = req.params;
  try {
    const [result] = await pool.query('DELETE FROM subjects WHERE subject_id = ?', [id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Subject not found' });
    res.json({ message: 'Subject deleted successfully' });
  } catch (err) {
    console.error('deleteSubject error:', err);
    res.status(500).json({ message: 'Server error deleting subject' });
  }
};

module.exports = {
  getAllSubjects,
  getSubjectById,
  createSubject,
  updateSubject,
  deleteSubject,
};
