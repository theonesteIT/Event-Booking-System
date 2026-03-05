// routes/eventRoutes.js - COMPLETE UNIFIED VERSION
const express = require('express');
const router = express.Router();

// Import authentication middleware
const { authenticateToken: authenticate, authorizeRoles } = require('../middleware/auth');

// Create isOrganizer wrapper
const isOrganizer = (req, res, next) => authorizeRoles('organizer')(req, res, next);

// Import event controllers
const {
  getOrganizerEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  getEventAttendees,
  getAllEvents,
  approveEvent,
  rejectEvent
} = require('../controllers/eventController');

// Import event enhancements (photos & ticket tiers)
const {
  getEventPhotos,
  addEventPhoto,
  updateEventPhoto,
  deleteEventPhoto,
  getTicketTiers,
  addTicketTier,
  updateTicketTier,
  deleteTicketTier
} = require('../controllers/eventEnhancements');

// =============== MAIN EVENT ROUTES ===============

// Get all events (public)
router.get('/', getAllEvents);

// Get organizer's events (organizer only)
router.get('/organizer/my-events', authenticate, isOrganizer, getOrganizerEvents);

// Create event (organizer only)
router.post('/', authenticate, isOrganizer, createEvent);

// Get single event by ID (public)
router.get('/:id', getEventById);

// Update event (organizer only)
router.put('/:id', authenticate, isOrganizer, updateEvent);

// Delete event (organizer only)
router.delete('/:id', authenticate, isOrganizer, deleteEvent);

// Admin: approve/reject events
router.patch('/:id/approve', authenticate, authorizeRoles('admin'), approveEvent);
router.patch('/:id/reject', authenticate, authorizeRoles('admin'), rejectEvent);

// Get event attendees (organizer only)
router.get('/:id/attendees', authenticate, isOrganizer, getEventAttendees);

// =============== EVENT PHOTOS ROUTES ===============

// Get event photos (public)
router.get('/:eventId/photos', getEventPhotos);

// Add event photo (organizer only)
router.post('/:eventId/photos', authenticate, isOrganizer, addEventPhoto);

// Update event photo (organizer only)
router.put('/:eventId/photos/:photoId', authenticate, isOrganizer, updateEventPhoto);

// Delete event photo (organizer only)
router.delete('/:eventId/photos/:photoId', authenticate, isOrganizer, deleteEventPhoto);

// =============== TICKET TIERS ROUTES ===============

// Get ticket tiers (public)
router.get('/:eventId/tickets', getTicketTiers);

// Add ticket tier (organizer only)
router.post('/:eventId/tickets', authenticate, isOrganizer, addTicketTier);

// Update ticket tier (organizer only)
router.put('/:eventId/tickets/:tierId', authenticate, isOrganizer, updateTicketTier);

// Delete ticket tier (organizer only)
router.delete('/:eventId/tickets/:tierId', authenticate, isOrganizer, deleteTicketTier);

module.exports = router;