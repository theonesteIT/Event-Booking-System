// controllers/eventEnhancements.js
const { promisePool } = require('../config/database');

// =============== EVENT PHOTOS ===============

// Get all photos for an event
const getEventPhotos = async (req, res) => {
  try {
    const { eventId } = req.params;

    const [photos] = await promisePool.query(
      `SELECT * FROM event_photos 
       WHERE event_id = ? 
       ORDER BY is_primary DESC, display_order ASC`,
      [eventId]
    );

    res.status(200).json({
      success: true,
      photos
    });
  } catch (error) {
    console.error('Get event photos error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch photos'
    });
  }
};

// Add photo to event
const addEventPhoto = async (req, res) => {
  try {
    const { eventId } = req.params;
    const organizerId = req.user.id;
    const { photo_url, caption, is_primary } = req.body;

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

    // If setting as primary, unset other primary photos
    if (is_primary) {
      await promisePool.query(
        'UPDATE event_photos SET is_primary = FALSE WHERE event_id = ?',
        [eventId]
      );
    }

    // Get next display order
    const [orderResult] = await promisePool.query(
      'SELECT COALESCE(MAX(display_order), -1) + 1 as next_order FROM event_photos WHERE event_id = ?',
      [eventId]
    );

    const [result] = await promisePool.query(
      `INSERT INTO event_photos (event_id, photo_url, caption, is_primary, display_order)
       VALUES (?, ?, ?, ?, ?)`,
      [eventId, photo_url, caption || null, is_primary || false, orderResult[0].next_order]
    );

    const [newPhoto] = await promisePool.query(
      'SELECT * FROM event_photos WHERE id = ?',
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Photo added successfully',
      photo: newPhoto[0]
    });
  } catch (error) {
    console.error('Add event photo error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add photo'
    });
  }
};

// Update photo
const updateEventPhoto = async (req, res) => {
  try {
    const { eventId, photoId } = req.params;
    const organizerId = req.user.id;
    const { photo_url, caption, is_primary, display_order } = req.body;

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

    // If setting as primary, unset other primary photos
    if (is_primary) {
      await promisePool.query(
        'UPDATE event_photos SET is_primary = FALSE WHERE event_id = ? AND id != ?',
        [eventId, photoId]
      );
    }

    await promisePool.query(
      `UPDATE event_photos 
       SET photo_url = ?, caption = ?, is_primary = ?, display_order = ?
       WHERE id = ? AND event_id = ?`,
      [photo_url, caption, is_primary || false, display_order, photoId, eventId]
    );

    const [updatedPhoto] = await promisePool.query(
      'SELECT * FROM event_photos WHERE id = ?',
      [photoId]
    );

    res.status(200).json({
      success: true,
      message: 'Photo updated successfully',
      photo: updatedPhoto[0]
    });
  } catch (error) {
    console.error('Update event photo error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update photo'
    });
  }
};

// Delete photo
const deleteEventPhoto = async (req, res) => {
  try {
    const { eventId, photoId } = req.params;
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

    await promisePool.query(
      'DELETE FROM event_photos WHERE id = ? AND event_id = ?',
      [photoId, eventId]
    );

    res.status(200).json({
      success: true,
      message: 'Photo deleted successfully'
    });
  } catch (error) {
    console.error('Delete event photo error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete photo'
    });
  }
};

// =============== TICKET TIERS ===============

// Get all ticket tiers for an event
const getTicketTiers = async (req, res) => {
  try {
    const { eventId } = req.params;

    const [tiers] = await promisePool.query(
      `SELECT * FROM ticket_tiers 
       WHERE event_id = ? 
       ORDER BY display_order ASC, price ASC`,
      [eventId]
    );

    // Calculate availability for each tier
    const tiersWithAvailability = tiers.map(tier => ({
      ...tier,
      available: tier.quantity - tier.sold,
      percentage_sold: Math.round((tier.sold / tier.quantity) * 100)
    }));

    res.status(200).json({
      success: true,
      tiers: tiersWithAvailability
    });
  } catch (error) {
    console.error('Get ticket tiers error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch ticket tiers'
    });
  }
};

// Add ticket tier
const addTicketTier = async (req, res) => {
  try {
    const { eventId } = req.params;
    const organizerId = req.user.id;
    const { name, description, price, quantity } = req.body;

    // Validation
    if (!name || price === undefined || !quantity) {
      return res.status(400).json({
        success: false,
        message: 'Name, price, and quantity are required'
      });
    }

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

    // Get next display order
    const [orderResult] = await promisePool.query(
      'SELECT COALESCE(MAX(display_order), -1) + 1 as next_order FROM ticket_tiers WHERE event_id = ?',
      [eventId]
    );

    const [result] = await promisePool.query(
      `INSERT INTO ticket_tiers (event_id, name, description, price, quantity, display_order)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [eventId, name, description || null, price, quantity, orderResult[0].next_order]
    );

    const [newTier] = await promisePool.query(
      'SELECT * FROM ticket_tiers WHERE id = ?',
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Ticket tier added successfully',
      tier: newTier[0]
    });
  } catch (error) {
    console.error('Add ticket tier error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add ticket tier'
    });
  }
};

// Update ticket tier
const updateTicketTier = async (req, res) => {
  try {
    const { eventId, tierId } = req.params;
    const organizerId = req.user.id;
    const { name, description, price, quantity, status, display_order } = req.body;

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

    // Get current tier data
    const [currentTier] = await promisePool.query(
      'SELECT * FROM ticket_tiers WHERE id = ? AND event_id = ?',
      [tierId, eventId]
    );

    if (currentTier.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Ticket tier not found'
      });
    }

    // Prevent reducing quantity below sold amount
    if (quantity && quantity < currentTier[0].sold) {
      return res.status(400).json({
        success: false,
        message: `Cannot reduce quantity below ${currentTier[0].sold} (already sold)`
      });
    }

    await promisePool.query(
      `UPDATE ticket_tiers 
       SET name = ?, description = ?, price = ?, quantity = ?, status = ?, display_order = ?
       WHERE id = ? AND event_id = ?`,
      [
        name || currentTier[0].name,
        description !== undefined ? description : currentTier[0].description,
        price !== undefined ? price : currentTier[0].price,
        quantity || currentTier[0].quantity,
        status || currentTier[0].status,
        display_order !== undefined ? display_order : currentTier[0].display_order,
        tierId,
        eventId
      ]
    );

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

// Delete ticket tier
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

    // Check if tier has any sales
    const [tier] = await promisePool.query(
      'SELECT sold FROM ticket_tiers WHERE id = ? AND event_id = ?',
      [tierId, eventId]
    );

    if (tier.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Ticket tier not found'
      });
    }

    if (tier[0].sold > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete ticket tier with existing sales'
      });
    }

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
  // Photos
  getEventPhotos,
  addEventPhoto,
  updateEventPhoto,
  deleteEventPhoto,
  
  // Ticket Tiers
  getTicketTiers,
  addTicketTier,
  updateTicketTier,
  deleteTicketTier
};