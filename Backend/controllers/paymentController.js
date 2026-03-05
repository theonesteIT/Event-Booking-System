// controllers/paymentController.js - Payment Processing with Email Confirmation
const { promisePool } = require('../config/database');
const nodemailer = require('nodemailer');
const crypto = require('crypto');

// Configure email transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: process.env.SMTP_PORT || 587,
  secure: false, // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER, // Your email
    pass: process.env.SMTP_PASS  // Your email password or app password
  }
});

// Generate unique transaction ID
const generateTransactionId = () => {
  return 'TXN-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex').toUpperCase();
};

// Send confirmation email
const sendConfirmationEmail = async (booking, user, event, transaction) => {
  const mailOptions = {
    from: `"EventHub" <${process.env.SMTP_USER}>`,
    to: user.email,
    subject: `Booking Confirmation - ${event.title}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #7C3AED 0%, #EC4899 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
          .ticket-card { background: white; border: 2px solid #7C3AED; border-radius: 10px; padding: 20px; margin: 20px 0; }
          .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
          .detail-label { font-weight: bold; color: #6b7280; }
          .detail-value { color: #111827; }
          .total-row { background: #f3f4f6; padding: 15px; border-radius: 8px; margin-top: 20px; }
          .button { display: inline-block; background: linear-gradient(135deg, #7C3AED 0%, #EC4899 100%); color: white; padding: 12px 30px; text-decoration: none; border-radius: 25px; margin: 20px 0; }
          .footer { text-align: center; color: #6b7280; font-size: 12px; margin-top: 30px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🎉 Booking Confirmed!</h1>
            <p>Your tickets are ready</p>
          </div>
          
          <div class="content">
            <h2>Hi ${user.full_name || user.name},</h2>
            <p>Great news! Your booking has been confirmed. We're excited to see you at the event!</p>
            
            <div class="ticket-card">
              <h3 style="color: #7C3AED; margin-top: 0;">📅 Event Details</h3>
              
              <div class="detail-row">
                <span class="detail-label">Event:</span>
                <span class="detail-value">${event.title}</span>
              </div>
              
              <div class="detail-row">
                <span class="detail-label">Date & Time:</span>
                <span class="detail-value">${new Date(event.start_date).toLocaleString('en-US', { 
                  weekday: 'long',
                  year: 'numeric', 
                  month: 'long', 
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit'
                })}</span>
              </div>
              
              <div class="detail-row">
                <span class="detail-label">Venue:</span>
                <span class="detail-value">${event.venue}, ${event.city}</span>
              </div>
              
              <div class="detail-row">
                <span class="detail-label">Ticket Type:</span>
                <span class="detail-value">${booking.tier_name || 'General Admission'}</span>
              </div>
              
              <div class="detail-row">
                <span class="detail-label">Quantity:</span>
                <span class="detail-value">${booking.tickets_count} ticket(s)</span>
              </div>
              
              <div class="detail-row">
                <span class="detail-label">Booking ID:</span>
                <span class="detail-value"><strong>#${booking.id}</strong></span>
              </div>
              
              <div class="total-row">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <span style="font-size: 18px; font-weight: bold;">Total Paid:</span>
                  <span style="font-size: 24px; font-weight: bold; color: #7C3AED;">$${parseFloat(booking.total_price).toFixed(2)}</span>
                </div>
              </div>
            </div>
            
            <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0; border-radius: 5px;">
              <p style="margin: 0; color: #92400e;">
                <strong>📱 Payment Details:</strong><br>
                Transaction ID: ${transaction.transaction_id}<br>
                Payment Method: ${transaction.payment_method.toUpperCase()}<br>
                Status: ${transaction.status.toUpperCase()}
              </p>
            </div>
            
            <div style="text-align: center;">
              <a href="${process.env.CLIENT_URL || 'http://localhost:5173'}/dashboard" class="button">
                View My Tickets
              </a>
            </div>
            
            <h3>What's Next?</h3>
            <ul style="color: #4b5563;">
              <li>Access your tickets anytime from your dashboard</li>
              <li>Download your QR code ticket before the event</li>
              <li>Arrive 30 minutes early for smooth check-in</li>
              <li>Bring a valid ID along with your e-ticket</li>
            </ul>
            
            <div style="background: #f0fdf4; border-left: 4px solid #10b981; padding: 15px; margin: 20px 0; border-radius: 5px;">
              <p style="margin: 0; color: #065f46;">
                <strong>✅ Important Reminder:</strong><br>
                Please present your QR code ticket at the venue entrance. You can access it from your dashboard or mobile app.
              </p>
            </div>
            
            <p>If you have any questions, feel free to contact our support team.</p>
            
            <p>See you at the event!</p>
            <p><strong>The EventHub Team</strong></p>
            
            <div class="footer">
              <p>This is an automated confirmation email. Please do not reply to this message.</p>
              <p>&copy; ${new Date().getFullYear()} EventHub. All rights reserved.</p>
              <p>
                <a href="${process.env.CLIENT_URL || 'http://localhost:5173'}/terms" style="color: #7C3AED; text-decoration: none;">Terms</a> | 
                <a href="${process.env.CLIENT_URL || 'http://localhost:5173'}/privacy" style="color: #7C3AED; text-decoration: none;">Privacy</a>
              </p>
            </div>
          </div>
        </div>
      </body>
      </html>
    `
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('Confirmation email sent:', info.messageId);
    return true;
  } catch (error) {
    console.error('Error sending email:', error);
    return false;
  }
};

// Process payment
const processPayment = async (req, res) => {
  const connection = await promisePool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    const userId = req.user.id;
    const { booking_id, amount, payment_method, payment_gateway, payment_details } = req.body;

    // Validate input
    if (!booking_id || !amount || !payment_method) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Missing required payment information'
      });
    }

    // Get booking details
    const [bookings] = await connection.query(
      `SELECT b.*, e.title as event_title, e.start_date, e.venue, e.city, e.organizer_id,
              t.name as tier_name, u.full_name, u.email
       FROM bookings b
       JOIN events e ON b.event_id = e.id
       JOIN users u ON b.user_id = u.id
       LEFT JOIN ticket_tiers t ON b.ticket_tier_id = t.id
       WHERE b.id = ? AND b.user_id = ?`,
      [booking_id, userId]
    );

    if (bookings.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    const booking = bookings[0];

    // Check if booking already has a successful payment
    const [existingPayments] = await connection.query(
      'SELECT * FROM payment_transactions WHERE booking_id = ? AND status = ?',
      [booking_id, 'success']
    );

    if (existingPayments.length > 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'This booking has already been paid'
      });
    }

    // Generate transaction ID
    const transactionId = generateTransactionId();

    // Simulate payment gateway processing
    // In production, you would integrate with real payment gateways like Stripe, PayPal, etc.
    const gatewayResponse = {
      success: true,
      transaction_id: transactionId,
      timestamp: new Date().toISOString(),
      payment_details: payment_details,
      gateway_message: 'Payment processed successfully'
    };

    // Create payment transaction record
    const [paymentResult] = await connection.query(
      `INSERT INTO payment_transactions (
        booking_id, transaction_id, amount, payment_method, 
        payment_gateway, status, gateway_response
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        booking_id,
        transactionId,
        amount,
        payment_method,
        payment_gateway || payment_method,
        'success', // In production, this would be based on actual gateway response
        JSON.stringify(gatewayResponse)
      ]
    );

    // Update booking status and payment status
    await connection.query(
      `UPDATE bookings 
       SET payment_status = ?, status = ? 
       WHERE id = ?`,
      ['completed', 'confirmed', booking_id]
    );

    await connection.commit();

    // Get the created transaction
    const [transactions] = await connection.query(
      'SELECT * FROM payment_transactions WHERE id = ?',
      [paymentResult.insertId]
    );

    const transaction = transactions[0];

    // Send confirmation email
    const event = {
      title: booking.event_title,
      start_date: booking.start_date,
      venue: booking.venue,
      city: booking.city
    };

    const user = {
      full_name: booking.full_name,
      name: booking.full_name,
      email: booking.email
    };

    const bookingDetails = {
      id: booking.id,
      tier_name: booking.tier_name,
      tickets_count: booking.tickets_count,
      total_price: booking.total_price
    };

    // Send email asynchronously (don't wait for it)
    sendConfirmationEmail(bookingDetails, user, event, transaction)
      .catch(err => console.error('Email sending failed:', err));

    res.status(200).json({
      success: true,
      message: 'Payment processed successfully',
      transaction: {
        id: transaction.id,
        transaction_id: transaction.transaction_id,
        amount: transaction.amount,
        payment_method: transaction.payment_method,
        status: transaction.status
      },
      booking: {
        id: booking.id,
        status: 'confirmed',
        payment_status: 'completed'
      }
    });

  } catch (error) {
    await connection.rollback();
    console.error('Process payment error:', error);
    res.status(500).json({
      success: false,
      message: 'Payment processing failed',
      error: error.message
    });
  } finally {
    connection.release();
  }
};

// Get payment by transaction ID
const getPaymentByTransactionId = async (req, res) => {
  try {
    const { transactionId } = req.params;
    const userId = req.user.id;

    const [payments] = await promisePool.query(
      `SELECT pt.*, b.user_id, b.event_id, e.title as event_title
       FROM payment_transactions pt
       JOIN bookings b ON pt.booking_id = b.id
       JOIN events e ON b.event_id = e.id
       WHERE pt.transaction_id = ? AND b.user_id = ?`,
      [transactionId, userId]
    );

    if (payments.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }

    res.status(200).json({
      success: true,
      payment: payments[0]
    });

  } catch (error) {
    console.error('Get payment error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch payment details'
    });
  }
};

// Get all payments for a booking
const getBookingPayments = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const userId = req.user.id;

    // Verify booking belongs to user
    const [bookings] = await promisePool.query(
      'SELECT * FROM bookings WHERE id = ? AND user_id = ?',
      [bookingId, userId]
    );

    if (bookings.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    const [payments] = await promisePool.query(
      'SELECT * FROM payment_transactions WHERE booking_id = ? ORDER BY created_at DESC',
      [bookingId]
    );

    res.status(200).json({
      success: true,
      payments: payments
    });

  } catch (error) {
    console.error('Get booking payments error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch payment history'
    });
  }
};

// Refund payment (Admin/Organizer)
const refundPayment = async (req, res) => {
  const connection = await promisePool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    const { transactionId } = req.params;
    const { reason } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role;

    // Get transaction details
    const [transactions] = await connection.query(
      `SELECT pt.*, b.user_id, b.event_id, e.organizer_id
       FROM payment_transactions pt
       JOIN bookings b ON pt.booking_id = b.id
       JOIN events e ON b.event_id = e.id
       WHERE pt.transaction_id = ?`,
      [transactionId]
    );

    if (transactions.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Transaction not found'
      });
    }

    const transaction = transactions[0];

    // Check authorization
    if (userRole !== 'admin' && transaction.organizer_id !== userId) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Unauthorized to refund this payment'
      });
    }

    // Check if already refunded
    if (transaction.status === 'refunded') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Payment already refunded'
      });
    }

    // Update transaction status
    await connection.query(
      `UPDATE payment_transactions 
       SET status = ?, gateway_response = ? 
       WHERE transaction_id = ?`,
      [
        'refunded',
        JSON.stringify({
          ...JSON.parse(transaction.gateway_response || '{}'),
          refund_reason: reason,
          refunded_at: new Date().toISOString()
        }),
        transactionId
      ]
    );

    // Update booking status
    await connection.query(
      `UPDATE bookings 
       SET status = ?, payment_status = ? 
       WHERE id = ?`,
      ['cancelled', 'refunded', transaction.booking_id]
    );

    await connection.commit();

    res.status(200).json({
      success: true,
      message: 'Payment refunded successfully'
    });

  } catch (error) {
    await connection.rollback();
    console.error('Refund payment error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process refund'
    });
  } finally {
    connection.release();
  }
};

module.exports = {
  processPayment,
  getPaymentByTransactionId,
  getBookingPayments,
  refundPayment
};