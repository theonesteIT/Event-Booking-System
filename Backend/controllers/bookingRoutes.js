// routes/bookingRoutes.js - FIXED VERSION
const express = require('express');
const router = express.Router();

// FIX: Use the actual exported function names
const { authenticateToken: authenticate, authorizeRoles } = require('../middleware/auth');
const {
  createBooking,
  getUserBookings,
  getBookingById,
  cancelBooking,
  getBookingStats
} = require('./bookingController');

// Create isOrganizer wrapper
const isOrganizer = (req, res, next) => authorizeRoles('organizer')(req, res, next);

// =============== BOOKING ROUTES ===============

// Organizer statistics route (MUST come BEFORE /:id)
router.get('/stats/:eventId', authenticate, isOrganizer, getBookingStats);

// User booking routes (authenticated users only)
router.post('/', authenticate, createBooking); // Create new booking
router.get('/', authenticate, getUserBookings); // Get user's bookings
router.get('/:id', authenticate, getBookingById); // Get single booking
router.delete('/:id', authenticate, cancelBooking); // Cancel booking

module.exports = router;