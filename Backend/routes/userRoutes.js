// routes/userRoutes.js - FIXED VERSION
const express = require('express');
const router = express.Router();

const { authenticateToken: authenticate, authorizeRoles } = require('../middleware/auth');
const {
  getAllUsers,
  getUserById,
  updateUser,
  deleteUser,
  getUserStats
} = require('../controllers/userController');


// =============== USER ROUTES (Admin/User CRUD) ===============
// All routes require authentication
router.get('/', authenticate, authorizeRoles('admin'), getAllUsers); // List all users (admin)
router.get('/:id', authenticate, authorizeRoles('admin'), getUserById); // Get user by ID (admin)
router.put('/:id', authenticate, authorizeRoles('admin'), updateUser); // Update user (admin)
router.delete('/:id', authenticate, authorizeRoles('admin'), deleteUser); // Delete user (admin)
router.get('/stats/summary', authenticate, authorizeRoles('admin'), getUserStats); // User stats (admin)

module.exports = router;