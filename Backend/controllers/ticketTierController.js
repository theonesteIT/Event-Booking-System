// controllers/ticketTierController.js - Ticket Tier Management
const { promisePool } = require('../config/database');

/**
 * Get all ticket tiers for an event (public)
 */
const getTicketTiers = async (req, res) => {
  try {
    const { eventId } = req.params;

    const [tiers] = await promisePool.query(
      `SELECT * FROM ticket_tiers 
       WHERE event_id = ? 
       ORDER BY display_order ASC, price ASC`,
      [eventId]
    );

    res.status(200).json({
      success: true,
      tiers
    });
  } catch (error) {
    console.error('Get ticket tiers error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch ticket tiers'
    });
  }
};

/**
 * Create ticket tier (organizer only)
 */
const createTicketTier = async (req, res) => {
  try {
    const { eventId } = req.params;
    const organizerId = req.user.id;
    const { name, description, price, quantity, display_order } = req.body;

    // Verify event belongs to organizer
    const [events] = await promisePool.query(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [eventId, organizerId]
    );

    if (events.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or unauthorized'
      });
    }

    // Validation
    if (!name || price === undefined || quantity === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: name, price, quantity'
      });
    }

    // Create ticket tier
    const [result] = await promisePool.query(
      `INSERT INTO ticket_tiers (
        event_id, name, description, price, quantity, display_order, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [eventId, name, description || null, price, quantity, display_order || 0, 'active']
    );

    // Get created tier
    const [newTier] = await promisePool.query(
      'SELECT * FROM ticket_tiers WHERE id = ?',
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Ticket tier created successfully',
      tier: newTier[0]
    });
  } catch (error) {
    console.error('Create ticket tier error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create ticket tier'
    });
  }
};

/**
 * Update ticket tier (organizer only)
 */
const updateTicketTier = async (req, res) => {
  try {
    const { eventId, tierId } = req.params;
    const organizerId = req.user.id;
    const { name, description, price, quantity, display_order, status } = req.body;

    // Verify event belongs to organizer
    const [events] = await promisePool.query(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [eventId, organizerId]
    );

    if (events.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or unauthorized'
      });
    }

    // Verify tier exists
    const [tiers] = await promisePool.query(
      'SELECT * FROM ticket_tiers WHERE id = ? AND event_id = ?',
      [tierId, eventId]
    );

    if (tiers.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Ticket tier not found'
      });
    }

    // Update ticket tier
    await promisePool.query(
      `UPDATE ticket_tiers SET
        name = ?, description = ?, price = ?, quantity = ?,
        display_order = ?, status = ?
       WHERE id = ? AND event_id = ?`,
      [
        name || tiers[0].name,
        description !== undefined ? description : tiers[0].description,
        price !== undefined ? price : tiers[0].price,
        quantity !== undefined ? quantity : tiers[0].quantity,
        display_order !== undefined ? display_order : tiers[0].display_order,
        status || tiers[0].status,
        tierId,
        eventId
      ]
    );

    // Get updated tier
    const [updatedTier] = await promisePool.query(
      'SELECT * FROM ticket_tiers WHERE id = ?',
      [tierId]
    );

    res.status(200).json({
      success: true,
      message: 'Ticket tier updated successfully',
      tier: updatedTier[0]
    });
  } catch (error) {
    console.error('Update ticket tier error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update ticket tier'
    });
  }
};

/**
 * Delete ticket tier (organizer only)
 */
const deleteTicketTier = async (req, res) => {
  try {
    const { eventId, tierId } = req.params;
    const organizerId = req.user.id;

    // Verify event belongs to organizer
    const [events] = await promisePool.query(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [eventId, organizerId]
    );

    if (events.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or unauthorized'
      });
    }

    // Check if there are any bookings with this tier
    const [bookings] = await promisePool.query(
      'SELECT COUNT(*) as count FROM bookings WHERE ticket_tier_id = ?',
      [tierId]
    );

    if (bookings[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete tier with existing bookings. Set status to inactive instead.'
      });
    }

    // Delete tier
    await promisePool.query(
      'DELETE FROM ticket_tiers WHERE id = ? AND event_id = ?',
      [tierId, eventId]
    );

    res.status(200).json({
      success: true,
      message: 'Ticket tier deleted successfully'
    });
  } catch (error) {
    console.error('Delete ticket tier error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete ticket tier'
    });
  }
};

module.exports = {
  getTicketTiers,
  createTicketTier,
  updateTicketTier,
  deleteTicketTier
};