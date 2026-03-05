// routes/ticketTierRoutes.js - Ticket Tier Management Routes
const express = require('express');
const router = express.Router({ mergeParams: true }); // mergeParams to access eventId

// Import authentication middleware
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// Import ticket tier controllers
const {
  getTicketTiers,
  createTicketTier,
  updateTicketTier,
  deleteTicketTier
} = require('../controllers/ticketTierController');

// =============== TICKET TIER ROUTES ===============

// Get all ticket tiers for an event (public)
router.get('/', getTicketTiers);

// Create ticket tier (organizer only)
router.post('/', 
  authenticateToken, 
  authorizeRoles('organizer'), 
  createTicketTier
);

// Update ticket tier (organizer only)
router.put('/:tierId', 
  authenticateToken, 
  authorizeRoles('organizer'), 
  updateTicketTier
);

// Delete ticket tier (organizer only)
router.delete('/:tierId', 
  authenticateToken, 
  authorizeRoles('organizer'), 
  deleteTicketTier
);

module.exports = router;