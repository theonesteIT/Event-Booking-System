// controllers/bookingController.js - COMPLETE WITH TICKET TIER SUPPORT
const { promisePool } = require('../config/database');

// Create booking with ticket tier support
const createBooking = async (req, res) => {
  const connection = await promisePool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    const userId = req.user.id;
    const { 
      event_id, 
      ticket_tier_id,  // NEW: Support for ticket tiers
      tickets_count, 
      payment_method 
    } = req.body;

    // Validation
    if (!event_id || !tickets_count || tickets_count < 1) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Invalid booking data'
      });
    }

    // Get event details
    const [events] = await connection.query(
      'SELECT * FROM events WHERE id = ? AND status = ?',
      [event_id, 'active']
    );

    if (events.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Event not found or not available'
      });
    }

    const event = events[0];
    let ticketPrice = event.price;
    let tierName = 'General Admission';

    // If ticket tier is specified, get tier details
    if (ticket_tier_id) {
      const [tiers] = await connection.query(
        'SELECT * FROM ticket_tiers WHERE id = ? AND event_id = ? AND status = ?',
        [ticket_tier_id, event_id, 'active']
      );

      if (tiers.length === 0) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Ticket tier not found or not available'
        });
      }

      const tier = tiers[0];
      const available = tier.quantity - tier.sold;

      // Check tier availability
      if (available < tickets_count) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Only ${available} tickets available in ${tier.name} tier`
        });
      }

      ticketPrice = tier.price;
      tierName = tier.name;

      // Update tier sold count
      await connection.query(
        'UPDATE ticket_tiers SET sold = sold + ?, status = CASE WHEN (sold + ?) >= quantity THEN "sold_out" ELSE status END WHERE id = ?',
        [tickets_count, tickets_count, ticket_tier_id]
      );
    } else {
      // Check general event capacity (legacy support)
      const availableTickets = event.capacity - (event.tickets_sold || 0);
      
      if (availableTickets < tickets_count) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Only ${availableTickets} tickets available`
        });
      }

      // Update event tickets_sold
      await connection.query(
        'UPDATE events SET tickets_sold = tickets_sold + ? WHERE id = ?',
        [tickets_count, event_id]
      );
    }

    // Calculate total price
    const totalPrice = ticketPrice * tickets_count;

    // Create booking
    const [result] = await connection.query(
      `INSERT INTO bookings (
        user_id, event_id, ticket_tier_id, tickets_count, 
        total_price, payment_method, payment_status, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId, event_id, ticket_tier_id || null, tickets_count,
        totalPrice, payment_method || 'pending', 'pending', 'confirmed'
      ]
    );

    await connection.commit();

    // Get booking details with tier info
    const [newBooking] = await connection.query(
      `SELECT b.*, e.title as event_title, e.start_date, e.venue,
              t.name as tier_name, t.price as tier_price
       FROM bookings b
       JOIN events e ON b.event_id = e.id
       LEFT JOIN ticket_tiers t ON b.ticket_tier_id = t.id
       WHERE b.id = ?`,
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Booking created successfully',
      booking: {
        ...newBooking[0],
        tier_name: newBooking[0].tier_name || 'General Admission'
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('Create booking error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create booking'
    });
  } finally {
    connection.release();
  }
};

// Get user's bookings with tier information
const getUserBookings = async (req, res) => {
  try {
    const userId = req.user.id;

    const [bookings] = await promisePool.query(
      `SELECT b.*, 
              e.title as event_title, e.description, e.start_date, e.end_date,
              e.venue, e.city, e.image_url,
              t.name as tier_name, t.description as tier_description,
              t.price as tier_price
       FROM bookings b
       JOIN events e ON b.event_id = e.id
       LEFT JOIN ticket_tiers t ON b.ticket_tier_id = t.id
       WHERE b.user_id = ?
       ORDER BY b.created_at DESC`,
      [userId]
    );

    // Add tier name for bookings without specific tier
    const bookingsWithTier = bookings.map(booking => ({
      ...booking,
      tier_name: booking.tier_name || 'General Admission'
    }));

    res.status(200).json({
      success: true,
      bookings: bookingsWithTier
    });
  } catch (error) {
    console.error('Get user bookings error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch bookings'
    });
  }
};

// Get booking by ID with tier info
const getBookingById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const [bookings] = await promisePool.query(
      `SELECT b.*, 
              e.title as event_title, e.description, e.start_date, e.end_date,
              e.venue, e.address, e.city, e.country, e.image_url,
              t.name as tier_name, t.description as tier_description,
              t.price as tier_price,
              u.full_name, u.email, u.phone
       FROM bookings b
       JOIN events e ON b.event_id = e.id
       JOIN users u ON b.user_id = u.id
       LEFT JOIN ticket_tiers t ON b.ticket_tier_id = t.id
       WHERE b.id = ? AND b.user_id = ?`,
      [id, userId]
    );

    if (bookings.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    res.status(200).json({
      success: true,
      booking: {
        ...bookings[0],
        tier_name: bookings[0].tier_name || 'General Admission'
      }
    });
  } catch (error) {
    console.error('Get booking by ID error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch booking'
    });
  }
};

// Cancel booking with tier refund
const cancelBooking = async (req, res) => {
  const connection = await promisePool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    const { id } = req.params;
    const userId = req.user.id;

    // Get booking details
    const [bookings] = await connection.query(
      'SELECT * FROM bookings WHERE id = ? AND user_id = ?',
      [id, userId]
    );

    if (bookings.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    const booking = bookings[0];

    if (booking.status === 'cancelled') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Booking is already cancelled'
      });
    }

    // Refund tickets based on whether it's tier-based or general
    if (booking.ticket_tier_id) {
      // Refund to specific tier
      await connection.query(
        'UPDATE ticket_tiers SET sold = sold - ?, status = "active" WHERE id = ?',
        [booking.tickets_count, booking.ticket_tier_id]
      );
    } else {
      // Refund to general event capacity
      await connection.query(
        'UPDATE events SET tickets_sold = tickets_sold - ? WHERE id = ?',
        [booking.tickets_count, booking.event_id]
      );
    }

    // Update booking status
    await connection.query(
      'UPDATE bookings SET status = ?, payment_status = ? WHERE id = ?',
      ['cancelled', 'refunded', id]
    );

    await connection.commit();

    res.status(200).json({
      success: true,
      message: 'Booking cancelled successfully'
    });
  } catch (error) {
    await connection.rollback();
    console.error('Cancel booking error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to cancel booking'
    });
  } finally {
    connection.release();
  }
};

// Get booking statistics for organizer (includes tier breakdown)
const getBookingStats = async (req, res) => {
  try {
    const { eventId } = req.params;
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

    // Get overall booking stats
    const [stats] = await promisePool.query(
      `SELECT 
        COUNT(*) as total_bookings,
        SUM(tickets_count) as total_tickets,
        SUM(total_price) as total_revenue,
        COUNT(CASE WHEN status = 'confirmed' THEN 1 END) as confirmed_bookings,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_bookings
       FROM bookings
       WHERE event_id = ?`,
      [eventId]
    );

    // Get tier breakdown
    const [tierStats] = await promisePool.query(
      `SELECT 
        t.id, t.name, t.price, t.quantity, t.sold,
        COUNT(b.id) as booking_count,
        SUM(b.tickets_count) as tickets_sold_via_bookings,
        SUM(b.total_price) as revenue
       FROM ticket_tiers t
       LEFT JOIN bookings b ON t.id = b.ticket_tier_id AND b.status != 'cancelled'
       WHERE t.event_id = ?
       GROUP BY t.id
       ORDER BY t.display_order ASC`,
      [eventId]
    );

    res.status(200).json({
      success: true,
      stats: stats[0],
      tier_breakdown: tierStats
    });
  } catch (error) {
    console.error('Get booking stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch booking statistics'
    });
  }
};

module.exports = {
  createBooking,
  getUserBookings,
  getBookingById,
  cancelBooking,
  getBookingStats
};