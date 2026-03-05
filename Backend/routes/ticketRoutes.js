// routes/ticketRoutes.js - Ticket Generation & Verification Routes
const express = require('express');
const router = express.Router();

// Import authentication middleware
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// Import ticket controllers
const {
  generateTicketPDF,
  generateQRCode,
  verifyTicket
} = require('../controllers/ticketController');

// =============== TICKET ROUTES ===============

// Generate ticket PDF (authenticated users only)
router.get('/pdf/:id', authenticateToken, generateTicketPDF);

// Generate QR code data (authenticated users only)
router.get('/qr/:id', authenticateToken, generateQRCode);

// Verify ticket at venue (organizers only)
router.post('/verify', 
  authenticateToken, 
  authorizeRoles('organizer'), 
  verifyTicket
);

module.exports = router;