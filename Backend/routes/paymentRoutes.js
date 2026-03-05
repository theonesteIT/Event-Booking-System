// routes/paymentRoutes.js - Payment API Routes
const express = require('express');
const router = express.Router();

// Import authentication middleware
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// Import payment controllers
const {
  processPayment,
  getPaymentByTransactionId,
  getBookingPayments,
  refundPayment
} = require('../controllers/paymentController');

// =============== PAYMENT ROUTES ===============

// Process payment (authenticated users only)
router.post('/process', authenticateToken, processPayment);

// Get payment by transaction ID (authenticated users)
router.get('/transaction/:transactionId', authenticateToken, getPaymentByTransactionId);

// Get all payments for a booking (authenticated users)
router.get('/booking/:bookingId', authenticateToken, getBookingPayments);

// Refund payment (admin or organizer)
router.post('/refund/:transactionId', 
  authenticateToken, 
  authorizeRoles('admin', 'organizer'), 
  refundPayment
);

module.exports = router;