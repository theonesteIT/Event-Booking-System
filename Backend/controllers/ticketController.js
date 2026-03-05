// controllers/ticketController.js - API for Ticket Generation
const { promisePool } = require('../config/database');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs').promises;

/**
 * Generate ticket PDF for a booking
 */
const generateTicketPDF = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Get booking details with all necessary information
    const [bookings] = await promisePool.query(
      `SELECT 
        b.*,
        e.title as event_title,
        e.description,
        e.start_date,
        e.end_date,
        e.venue,
        e.address,
        e.city,
        e.country,
        e.image_url,
        t.name as tier_name,
        t.description as tier_description,
        t.price as tier_price,
        u.full_name,
        u.email,
        u.phone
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

    const booking = bookings[0];

    // Prepare booking data for Python script
    const bookingData = {
      id: booking.id,
      event_id: booking.event_id,
      user_id: booking.user_id,
      event_title: booking.event_title,
      start_date: booking.start_date,
      venue: booking.venue,
      address: booking.address,
      city: booking.city,
      tickets_count: booking.tickets_count,
      tier_name: booking.tier_name || 'General Admission',
      total_price: parseFloat(booking.total_price),
      user_name: booking.full_name,
      user_email: booking.email
    };

    // Output path
    const outputDir = path.join(__dirname, '..', 'temp');
    await fs.mkdir(outputDir, { recursive: true });
    
    const outputPath = path.join(outputDir, `ticket_${booking.id}_${Date.now()}.pdf`);

    // Call Python script to generate PDF
    const pythonScript = path.join(__dirname, '..', 'scripts', 'ticket_generator.py');
    
    return new Promise((resolve, reject) => {
      const python = spawn('python3', [
        pythonScript,
        JSON.stringify(bookingData),
        outputPath
      ]);

      let stdout = '';
      let stderr = '';

      python.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      python.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      python.on('close', async (code) => {
        if (code !== 0) {
          console.error('Python script error:', stderr);
          return res.status(500).json({
            success: false,
            message: 'Failed to generate ticket PDF',
            error: stderr
          });
        }

        // Send PDF file
        res.download(outputPath, `ticket_${booking.event_title.replace(/[^a-z0-9]/gi, '_')}_${booking.id}.pdf`, async (err) => {
          if (err) {
            console.error('Download error:', err);
          }
          
          // Clean up temporary file
          try {
            await fs.unlink(outputPath);
          } catch (cleanupErr) {
            console.error('Cleanup error:', cleanupErr);
          }
        });
      });
    });

  } catch (error) {
    console.error('Generate ticket PDF error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate ticket PDF'
    });
  }
};

/**
 * Generate QR code data for a booking (JSON endpoint)
 */
const generateQRCode = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Get booking details
    const [bookings] = await promisePool.query(
      `SELECT 
        b.*,
        e.title as event_title,
        e.start_date,
        e.venue,
        e.city,
        t.name as tier_name
       FROM bookings b
       JOIN events e ON b.event_id = e.id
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

    const booking = bookings[0];

    // Prepare QR code data
    const qrData = {
      bookingId: booking.id,
      eventId: booking.event_id,
      userId: booking.user_id,
      ticketCount: booking.tickets_count,
      tier: booking.tier_name || 'General Admission',
      eventTitle: booking.event_title,
      date: booking.start_date,
      venue: booking.venue || booking.city,
      verificationCode: `TKT-${booking.id}-${Date.now()}`
    };

    res.status(200).json({
      success: true,
      qrData: JSON.stringify(qrData),
      booking: {
        id: booking.id,
        event_title: booking.event_title,
        start_date: booking.start_date,
        venue: booking.venue || booking.city,
        tickets_count: booking.tickets_count,
        tier_name: booking.tier_name || 'General Admission'
      }
    });

  } catch (error) {
    console.error('Generate QR code error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate QR code data'
    });
  }
};

/**
 * Verify ticket QR code (for organizers at venue)
 */
const verifyTicket = async (req, res) => {
  try {
    const { qrData } = req.body;
    const organizerId = req.user.id;

    // Parse QR data
    let ticketData;
    try {
      ticketData = JSON.parse(qrData);
    } catch (parseError) {
      return res.status(400).json({
        success: false,
        message: 'Invalid QR code format'
      });
    }

    // Verify booking exists and is valid
    const [bookings] = await promisePool.query(
      `SELECT 
        b.*,
        e.title as event_title,
        e.organizer_id,
        e.start_date,
        u.full_name,
        u.email
       FROM bookings b
       JOIN events e ON b.event_id = e.id
       JOIN users u ON b.user_id = u.id
       WHERE b.id = ? AND b.event_id = ?`,
      [ticketData.bookingId, ticketData.eventId]
    );

    if (bookings.length === 0) {
      return res.status(404).json({
        success: false,
        valid: false,
        message: 'Ticket not found'
      });
    }

    const booking = bookings[0];

    // Check if the organizer owns this event
    if (booking.organizer_id !== organizerId) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized to verify this ticket'
      });
    }

    // Check ticket status
    if (booking.status === 'cancelled') {
      return res.status(200).json({
        success: true,
        valid: false,
        message: 'Ticket has been cancelled',
        booking: null
      });
    }

    if (booking.status === 'attended') {
      return res.status(200).json({
        success: true,
        valid: false,
        message: 'Ticket already used',
        booking: {
          id: booking.id,
          event_title: booking.event_title,
          attendee_name: booking.full_name,
          tickets_count: booking.tickets_count,
          status: booking.status
        }
      });
    }

    // Valid ticket - mark as attended
    await promisePool.query(
      'UPDATE bookings SET status = ? WHERE id = ?',
      ['attended', booking.id]
    );

    res.status(200).json({
      success: true,
      valid: true,
      message: 'Ticket verified successfully',
      booking: {
        id: booking.id,
        event_title: booking.event_title,
        attendee_name: booking.full_name,
        attendee_email: booking.email,
        tickets_count: booking.tickets_count,
        status: 'attended'
      }
    });

  } catch (error) {
    console.error('Verify ticket error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to verify ticket'
    });
  }
};

module.exports = {
  generateTicketPDF,
  generateQRCode,
  verifyTicket
};