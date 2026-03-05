// controllers/eventController.js - COMPLETE VERSION
const { promisePool } = require('../config/database');

// Get all events for organizer
const getOrganizerEvents = async (req, res) => {
  try {
    const organizerId = req.user.id;

    const [events] = await promisePool.query(
      `SELECT id, title, description, category, venue, address, city, country,
              start_date, end_date, capacity, tickets_sold, price, image_url, status,
              created_at, updated_at
       FROM events 
       WHERE organizer_id = ?
       ORDER BY created_at DESC`,
      [organizerId]
    );

    // Calculate revenue for each event
    const eventsWithRevenue = events.map(event => ({
      ...event,
      revenue: (event.tickets_sold || 0) * (event.price || 0)
    }));

    res.status(200).json({
      success: true,
      events: eventsWithRevenue
    });
  } catch (error) {
    console.error('Get organizer events error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch events'
    });
  }
};

// Get single event by ID
const getEventById = async (req, res) => {
  try {
    const { id } = req.params;

    const [events] = await promisePool.query(
      `SELECT e.*, u.full_name as organizer_name, u.email as organizer_email
       FROM events e
       JOIN users u ON e.organizer_id = u.id
       WHERE e.id = ?`,
      [id]
    );

    if (events.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    res.status(200).json({
      success: true,
      event: events[0]
    });
  } catch (error) {
    console.error('Get event by ID error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch event'
    });
  }
};

// Create new event
const createEvent = async (req, res) => {
  try {
    const organizerId = req.user.id;
    const {
      title,
      description,
      category,
      venue,
      address,
      city,
      country,
      start_date,
      end_date,
      capacity,
      price,
      image_url,
      status
    } = req.body;

    // Validation
    if (!title || !description || !venue || !start_date || !capacity || price === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }

    const [result] = await promisePool.query(
      `INSERT INTO events (
        organizer_id, title, description, category, venue, address, city, country,
        start_date, end_date, capacity, price, image_url, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        organizerId, title, description, category || 'conference', 
        venue, address, city, country,
        start_date, end_date || start_date, capacity, price, 
        image_url, status || 'draft'
      ]
    );

    const [newEvent] = await promisePool.query(
      'SELECT * FROM events WHERE id = ?',
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Event created successfully',
      event: newEvent[0]
    });
  } catch (error) {
    console.error('Create event error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create event'
    });
  }
};

// Update event
const updateEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const organizerId = req.user.id;
    const {
      title,
      description,
      category,
      venue,
      address,
      city,
      country,
      start_date,
      end_date,
      capacity,
      price,
      image_url,
      status
    } = req.body;

    // Check if event exists and belongs to organizer
    const [events] = await promisePool.query(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [id, organizerId]
    );

    if (events.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or unauthorized'
      });
    }

    // Update event
    await promisePool.query(
      `UPDATE events SET
        title = ?, description = ?, category = ?, venue = ?, address = ?,
        city = ?, country = ?, start_date = ?, end_date = ?, capacity = ?,
        price = ?, image_url = ?, status = ?
       WHERE id = ? AND organizer_id = ?`,
      [
        title, description, category, venue, address, city, country,
        start_date, end_date, capacity, price, image_url, status,
        id, organizerId
      ]
    );

    const [updatedEvent] = await promisePool.query(
      'SELECT * FROM events WHERE id = ?',
      [id]
    );

    res.status(200).json({
      success: true,
      message: 'Event updated successfully',
      event: updatedEvent[0]
    });
  } catch (error) {
    console.error('Update event error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update event'
    });
  }
};

// Delete event
const deleteEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const organizerId = req.user.id;

    // Check if event exists and belongs to organizer
    const [events] = await promisePool.query(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [id, organizerId]
    );

    if (events.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or unauthorized'
      });
    }

    // Check if there are any bookings
    const [bookings] = await promisePool.query(
      'SELECT COUNT(*) as count FROM bookings WHERE event_id = ?',
      [id]
    );

    if (bookings[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete event with existing bookings. Cancel the event instead.'
      });
    }

    await promisePool.query(
      'DELETE FROM events WHERE id = ? AND organizer_id = ?',
      [id, organizerId]
    );

    res.status(200).json({
      success: true,
      message: 'Event deleted successfully'
    });
  } catch (error) {
    console.error('Delete event error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete event'
    });
  }
};

// Get event attendees
const getEventAttendees = async (req, res) => {
  try {
    const { id } = req.params;
    const organizerId = req.user.id;

    // Verify event belongs to organizer
    const [events] = await promisePool.query(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [id, organizerId]
    );

    if (events.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or unauthorized'
      });
    }

    // Get attendees
    const [attendees] = await promisePool.query(
      `SELECT 
        u.id, u.full_name, u.email, u.phone,
        b.id as booking_id, b.tickets_count, b.total_price,
        b.payment_status, b.status as booking_status,
        b.created_at as booking_date,
        t.name as tier_name
       FROM bookings b
       JOIN users u ON b.user_id = u.id
       LEFT JOIN ticket_tiers t ON b.ticket_tier_id = t.id
       WHERE b.event_id = ?
       ORDER BY b.created_at DESC`,
      [id]
    );

    res.status(200).json({
      success: true,
      attendees
    });
  } catch (error) {
    console.error('Get event attendees error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch attendees'
    });
  }
};

// Get all events (public - for event listing page)
const getAllEvents = async (req, res) => {
  try {
    const { category, status, search, page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;

    let query = `
      SELECT e.*, u.full_name as organizer_name
      FROM events e
      JOIN users u ON e.organizer_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (category && category !== 'all') {
      query += ' AND e.category = ?';
      params.push(category);
    }

    if (status && status !== 'all') {
      query += ' AND e.status = ?';
      params.push(status);
    } else {
      // Default to active events for public listing
      query += ' AND e.status = ?';
      params.push('active');
    }

    if (search) {
      query += ' AND (e.title LIKE ? OR e.description LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    // Only show future events
    // query += ' AND e.start_date >= NOW()';
    query += ' ORDER BY e.start_date ASC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const [events] = await promisePool.query(query, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM events e WHERE 1=1';
    const countParams = [];

    if (category && category !== 'all') {
      countQuery += ' AND e.category = ?';
      countParams.push(category);
    }

    if (status && status !== 'all') {
      countQuery += ' AND e.status = ?';
      countParams.push(status);
    } else {
      countQuery += ' AND e.status = ?';
      countParams.push('active');
    }

    if (search) {
      countQuery += ' AND (e.title LIKE ? OR e.description LIKE ?)';
      countParams.push(`%${search}%`, `%${search}%`);
    }

    countQuery += ' AND e.start_date >= NOW()';

    const [countResult] = await promisePool.query(countQuery, countParams);

    res.status(200).json({
      success: true,
      events,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult[0].total,
        pages: Math.ceil(countResult[0].total / limit)
      }
    });
  } catch (error) {
    console.error('Get all events error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch events'
    });
  }
};

// Admin: approve event (set status to 'active')
const approveEvent = async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await promisePool.query(
      'UPDATE events SET status = ? WHERE id = ?',
      ['active', id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Event approved successfully'
    });
  } catch (error) {
    console.error('Approve event error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to approve event'
    });
  }
};

// Admin: reject event (set status to 'cancelled')
const rejectEvent = async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await promisePool.query(
      'UPDATE events SET status = ? WHERE id = ?',
      ['cancelled', id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Event rejected successfully'
    });
  } catch (error) {
    console.error('Reject event error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to reject event'
    });
  }
};

module.exports = {
  getOrganizerEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  getEventAttendees,
  getAllEvents,
  approveEvent,
  rejectEvent
};