// routes/bookingRoutes.js - FIXED VERSION WITH PROPER AUTHENTICATION
const express = require('express');
const router = express.Router();

// Import authentication middleware
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// Import booking controllers
const {
  createBooking,
  getUserBookings,
  getBookingById,
  cancelBooking,
  getBookingStats
} = require('../controllers/bookingController');

// =============== BOOKING ROUTES ===============

// Organizer statistics route (MUST come BEFORE /:id to avoid route conflict)
// Only accessible by organizers
router.get('/stats/:eventId', 
  authenticateToken, 
  authorizeRoles('organizer'), 
  getBookingStats
);

// User booking routes (authenticated users only)
router.post('/', authenticateToken, createBooking);              // Create new booking
router.get('/', authenticateToken, getUserBookings);             // Get user's all bookings
router.get('/:id', authenticateToken, getBookingById);           // Get single booking details
router.delete('/:id', authenticateToken, cancelBooking);         // Cancel booking

module.exports = router;