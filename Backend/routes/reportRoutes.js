// routes/reportRoutes.js - Report API Routes
const express = require('express');
const router = express.Router();

// Import authentication middleware
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// Import report controllers
const {
  getOrganizerReports,
  getAdminReports
} = require('../controllers/reportController');

// =============== REPORT ROUTES ===============

// Get organizer reports (organizer only)
router.get('/organizer', 
  authenticateToken, 
  authorizeRoles('organizer'), 
  getOrganizerReports
);

// Get admin reports (admin only)
router.get('/admin', 
  authenticateToken, 
  authorizeRoles('admin'), 
  getAdminReports
);

module.exports = router;