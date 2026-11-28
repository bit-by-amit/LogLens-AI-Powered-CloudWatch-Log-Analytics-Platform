const express = require('express');
const asyncHandler = require('../utils/async-handler');
const { register, login, createToken } = require('../services/auth.service');
const { requireAuth } = require('../middleware/auth');
const { pool } = require('../db');
const router = express.Router();

router.post('/register', asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 100) {
    return res.status(400).json({ success: false, message: 'Password must be between 8 and 100 characters.' });
  }
  const user = await register(email, password);
  return res.status(201).json({ success: true, token: createToken(user), user });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ success: false, message: 'Email and password are required.' });
  }
  const user = await login(email, password);
  return res.json({ success: true, token: createToken(user), user });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const { rows } = await pool.query('SELECT id, email, created_at FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0]) return res.status(404).json({ success: false, message: 'User not found.' });
  res.json({ success: true, user: rows[0] });
}));

module.exports = router;
