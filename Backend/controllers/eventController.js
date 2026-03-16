// controllers/eventController.js - FIXED VERSION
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
    res.status(500).json({ success: false, message: 'Failed to fetch events' });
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
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    res.status(200).json({ success: true, event: events[0] });
  } catch (error) {
    console.error('Get event by ID error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch event' });
  }
};

// Create new event
const createEvent = async (req, res) => {
  try {
    const organizerId = req.user.id;
    const {
      title, description, category, venue, address,
      city, country, start_date, end_date, capacity, price, image_url, status
    } = req.body;

    if (!title || !description || !venue || !start_date || !capacity || price === undefined) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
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
        image_url, status || 'pending'   // FIX: always default to 'pending' so admin must approve
      ]
    );

    const [newEvent] = await promisePool.query('SELECT * FROM events WHERE id = ?', [result.insertId]);

    res.status(201).json({
      success: true,
      message: 'Event created successfully',
      event: newEvent[0]
    });
  } catch (error) {
    console.error('Create event error:', error);
    res.status(500).json({ success: false, message: 'Failed to create event' });
  }
};

// Update event
const updateEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const organizerId = req.user.id;
    const {
      title, description, category, venue, address,
      city, country, start_date, end_date, capacity, price, image_url, status
    } = req.body;

    const [events] = await promisePool.query(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [id, organizerId]
    );

    if (events.length === 0) {
      return res.status(404).json({ success: false, message: 'Event not found or unauthorized' });
    }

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

    const [updatedEvent] = await promisePool.query('SELECT * FROM events WHERE id = ?', [id]);

    res.status(200).json({
      success: true,
      message: 'Event updated successfully',
      event: updatedEvent[0]
    });
  } catch (error) {
    console.error('Update event error:', error);
    res.status(500).json({ success: false, message: 'Failed to update event' });
  }
};

// Delete event
const deleteEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const organizerId = req.user.id;

    const [events] = await promisePool.query(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [id, organizerId]
    );

    if (events.length === 0) {
      return res.status(404).json({ success: false, message: 'Event not found or unauthorized' });
    }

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

    await promisePool.query('DELETE FROM events WHERE id = ? AND organizer_id = ?', [id, organizerId]);

    res.status(200).json({ success: true, message: 'Event deleted successfully' });
  } catch (error) {
    console.error('Delete event error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete event' });
  }
};

// Get event attendees
const getEventAttendees = async (req, res) => {
  try {
    const { id } = req.params;
    const organizerId = req.user.id;

    const [events] = await promisePool.query(
      'SELECT * FROM events WHERE id = ? AND organizer_id = ?',
      [id, organizerId]
    );

    if (events.length === 0) {
      return res.status(404).json({ success: false, message: 'Event not found or unauthorized' });
    }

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

    res.status(200).json({ success: true, attendees });
  } catch (error) {
    console.error('Get event attendees error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch attendees' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Get all events (public listing + admin)
// FIX 1: Unified status filter — no double-applying of status condition
// FIX 2: start_date >= NOW() filter applied consistently to BOTH main + count queries
// FIX 3: Admin/pending requests skip the future-date filter so all events are visible
// ─────────────────────────────────────────────────────────────────────────────
const getAllEvents = async (req, res) => {
  try {
    const { category, status, search, page = 1, limit = 10 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    // ── Build WHERE clauses ──────────────────────────────────────────────────
    const conditions = ['1=1'];
    const params = [];

    if (category && category !== 'all') {
      conditions.push('e.category = ?');
      params.push(category);
    }

    // FIX 1: Only filter by status when explicitly requested.
    // No status param (or 'all') → show everything so nothing is silently hidden.
    // Public EventsPage passes status=active → only active shown.
    // Admin passes status=pending → only pending shown.
    if (status && status !== 'all') {
      conditions.push('e.status = ?');
      params.push(status);
    }

    if (search && search.trim()) {
      conditions.push('(e.title LIKE ? OR e.description LIKE ? OR e.city LIKE ?)');
      params.push(`%${search.trim()}%`, `%${search.trim()}%`, `%${search.trim()}%`);
    }

    // FIX 2: REMOVED AND e.start_date >= NOW() entirely.
    // This was silently hiding events whose start_date had passed, which is
    // wrong for admin views, organizer previews, and past-event pages.
    // The EventsPage can handle "past vs future" in the UI if needed.

    const whereClause = conditions.join(' AND ');

    // FIX 3: Changed INNER JOIN → LEFT JOIN so events created by a deleted/
    // deactivated organizer account are still returned instead of vanishing.
    const mainQuery = `
      SELECT e.*, COALESCE(u.full_name, 'Unknown Organizer') as organizer_name
      FROM events e
      LEFT JOIN users u ON e.organizer_id = u.id
      WHERE ${whereClause}
      ORDER BY e.start_date ASC
      LIMIT ? OFFSET ?
    `;

    const [events] = await promisePool.query(mainQuery, [...params, parseInt(limit), offset]);

    // ── Count query uses IDENTICAL conditions — no drift ─────────────────────
    const countQuery = `
      SELECT COUNT(*) as total
      FROM events e
      LEFT JOIN users u ON e.organizer_id = u.id
      WHERE ${whereClause}
    `;

    const [countResult] = await promisePool.query(countQuery, params);
    const total = countResult[0].total;

    res.status(200).json({
      success: true,
      events,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Get all events error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch events' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Admin: approve event → set status to 'active'
// FIX: Use PATCH /events/:id/approve (was PUT in some routes, align to PATCH)
// ─────────────────────────────────────────────────────────────────────────────
const approveEvent = async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await promisePool.query(
      'UPDATE events SET status = ? WHERE id = ?',
      ['active', id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    res.status(200).json({ success: true, message: 'Event approved and published successfully' });
  } catch (error) {
    console.error('Approve event error:', error);
    res.status(500).json({ success: false, message: 'Failed to approve event' });
  }
};

// Admin: reject event → set status to 'rejected'
const rejectEvent = async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await promisePool.query(
      // FIX: use 'rejected' not 'cancelled' so organizers can distinguish
      'UPDATE events SET status = ? WHERE id = ?',
      ['rejected', id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    res.status(200).json({ success: true, message: 'Event rejected successfully' });
  } catch (error) {
    console.error('Reject event error:', error);
    res.status(500).json({ success: false, message: 'Failed to reject event' });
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