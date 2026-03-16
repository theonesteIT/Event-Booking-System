// server.js - COMPLETE UNIFIED VERSION WITH ALL FEATURES
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();
const { testConnection } = require('./config/database');

const app = express();

// =============== SECURITY MIDDLEWARE ===============
app.use(helmet()); // Security headers

// =============== CORS CONFIGURATION ===============
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:5174',
  process.env.CLIENT_URL,
  process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    // Remove trailing slash from origin for comparison
    const normalizedOrigin = origin.replace(/\/$/, '');
    
    // Check if the origin is allowed
    const isAllowed = allowedOrigins.some(allowedOrigin => 
      allowedOrigin.replace(/\/$/, '') === normalizedOrigin
    );
    
    if (isAllowed) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// =============== BODY PARSING MIDDLEWARE ===============
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// =============== LOGGING MIDDLEWARE ===============
// Use morgan for better logging in development
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Custom request logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// =============== IMPORT ROUTES ===============
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const eventRoutes = require('./routes/eventRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const ticketRoutes = require('./routes/ticketRoutes'); // NEW: Ticket routes
const paymentRoutes = require('./routes/paymentRoutes');
const reportRoutes = require('./routes/reportRoutes');

// =============== REGISTER ROUTES ===============
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/tickets', ticketRoutes); // NEW: Ticket routes
app.use('/api/payments', paymentRoutes);
app.use('/api/reports', reportRoutes);

// =============== HEALTH CHECK ROUTE ===============
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// =============== ROOT ROUTE ===============
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Event Management API',
    version: '2.1.0',
    features: [
      'Authentication & Authorization',
      'Event Management',
      'Photo Gallery',
      'Ticket Tiers',
      'Booking System',
      'QR Code Tickets',
      'PDF Ticket Generation',
      'WhatsApp Sharing',
      'Ticket Verification',
      'Analytics Dashboard'
    ],
    endpoints: {
      auth: '/api/auth',
      users: '/api/users',
      events: '/api/events',
      bookings: '/api/bookings',
      tickets: '/api/tickets',
      health: '/api/health'
    },
    documentation: {
      auth: {
        signup: 'POST /api/auth/signup',
        signin: 'POST /api/auth/signin',
        profile: 'GET /api/auth/profile'
      },
      events: {
        list: 'GET /api/events',
        create: 'POST /api/events (organizer)',
        details: 'GET /api/events/:id',
        update: 'PUT /api/events/:id (organizer)',
        delete: 'DELETE /api/events/:id (organizer)',
        myEvents: 'GET /api/events/organizer/my-events (organizer)',
        attendees: 'GET /api/events/:id/attendees (organizer)',
        photos: {
          list: 'GET /api/events/:eventId/photos',
          add: 'POST /api/events/:eventId/photos (organizer)',
          update: 'PUT /api/events/:eventId/photos/:photoId (organizer)',
          delete: 'DELETE /api/events/:eventId/photos/:photoId (organizer)'
        },
        tickets: {
          list: 'GET /api/events/:eventId/tickets',
          add: 'POST /api/events/:eventId/tickets (organizer)',
          update: 'PUT /api/events/:eventId/tickets/:tierId (organizer)',
          delete: 'DELETE /api/events/:eventId/tickets/:tierId (organizer)'
        }
      },
      bookings: {
        create: 'POST /api/bookings',
        list: 'GET /api/bookings',
        details: 'GET /api/bookings/:id',
        cancel: 'DELETE /api/bookings/:id',
        stats: 'GET /api/bookings/stats/:eventId (organizer)'
      },
      tickets: {
        qrCode: 'GET /api/tickets/qr/:id',
        downloadPDF: 'GET /api/tickets/pdf/:id',
        verify: 'POST /api/tickets/verify (organizer)'
      }
    }
  });
});

// =============== 404 HANDLER ===============
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.originalUrl,
    availableEndpoints: {
      auth: '/api/auth',
      users: '/api/users',
      events: '/api/events',
      bookings: '/api/bookings',
      tickets: '/api/tickets'
    }
  });
});

// =============== GLOBAL ERROR HANDLER ===============
app.use((err, req, res, next) => {
  console.error('Error:', err);
  
  // CORS error
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({
      success: false,
      message: 'CORS policy: Origin not allowed',
      hint: 'Make sure your frontend URL is configured in the server'
    });
  }
  
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// =============== START SERVER ===============
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // Test database connection
    console.log('🔌 Testing database connection...');
    await testConnection();
    console.log('✅ Database connected successfully\n');
    
    // Start listening
    app.listen(PORT, () => {
      console.log('╔════════════════════════════════════════════════════════════╗');
      console.log('║      Event Management API Server v2.1 (Complete)          ║');
      console.log('╚════════════════════════════════════════════════════════════╝');
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📍 API Base URL: http://localhost:${PORT}/api`);
      console.log(`🔧 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log('');
      console.log('📡 Available Endpoints:');
      console.log(`   🔐 Auth:     http://localhost:${PORT}/api/auth`);
      console.log(`   👥 Users:    http://localhost:${PORT}/api/users`);
      console.log(`   🎫 Events:   http://localhost:${PORT}/api/events`);
      console.log(`   📅 Bookings: http://localhost:${PORT}/api/bookings`);
      console.log(`   🎟️  Tickets:  http://localhost:${PORT}/api/tickets`);
      console.log(`   🏥 Health:   http://localhost:${PORT}/api/health`);
      console.log('');
      console.log('✨ Features Enabled:');
      console.log('   ✅ Photo Gallery Management');
      console.log('   ✅ Ticket Tier System');
      console.log('   ✅ Advanced Booking');
      console.log('   ✅ QR Code Generation');
      console.log('   ✅ PDF Ticket Downloads');
      console.log('   ✅ WhatsApp Sharing');
      console.log('   ✅ Ticket Verification');
      console.log('   ✅ Analytics Dashboard');
      console.log('   ✅ CORS Protection');
      console.log('   ✅ Security Headers (Helmet)');
      console.log('');
      console.log('🌐 Allowed Origins:');
      allowedOrigins.forEach(origin => {
        console.log(`   ✓ ${origin}`);
      });
      console.log('');
      console.log('📚 API Documentation:');
      console.log(`   View full docs at: http://localhost:${PORT}/`);
      console.log('');
      console.log('Press Ctrl+C to stop the server');
      console.log('════════════════════════════════════════════════════════════');
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    console.error('\nPossible issues:');
    console.error('  1. Database connection failed - check .env file');
    console.error('  2. Port already in use - try a different port');
    console.error('  3. Missing dependencies - run: npm install');
    console.error('  4. Missing Python for PDF generation - install Python 3');
    process.exit(1);
  }
};

startServer();

// =============== GRACEFUL SHUTDOWN ===============
process.on('SIGTERM', () => {
  console.log('\n⚠️  SIGTERM signal received: closing HTTP server');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('\n⚠️  SIGINT signal received: closing HTTP server gracefully');
  process.exit(0);
});

// =============== UNHANDLED REJECTIONS ===============
process.on('unhandledRejection', (err) => {
  console.error('❌ Unhandled Rejection:', err);
  console.error('\nServer will exit...');
  process.exit(1);
});

// =============== UNCAUGHT EXCEPTIONS ===============
process.on('uncaughtException', (err) => {
  console.error('❌ Uncaught Exception:', err);
  console.error('\nServer will exit...');
  process.exit(1);
});

module.exports = app;