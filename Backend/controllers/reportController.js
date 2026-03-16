// controllers/reportController.js - Report Analytics for Admin & Organizer
const { promisePool } = require('../config/database');

/**
 * Helper function to get date range based on filter
 */
const getDateRange = (dateRange, startDate, endDate) => {
  const now = new Date();
  let start, end;

  switch (dateRange) {
    case 'today':
      start = new Date(now.setHours(0, 0, 0, 0));
      end = new Date(now.setHours(23, 59, 59, 999));
      break;
    case 'yesterday':
      start = new Date(now.setDate(now.getDate() - 1));
      start.setHours(0, 0, 0, 0);
      end = new Date(start);
      end.setHours(23, 59, 59, 999);
      break;
    case 'last7days':
      end = new Date();
      start = new Date(now.setDate(now.getDate() - 7));
      break;
    case 'last30days':
      end = new Date();
      start = new Date(now.setDate(now.getDate() - 30));
      break;
    case 'last90days':
      end = new Date();
      start = new Date(now.setDate(now.getDate() - 90));
      break;
    case 'thisMonth':
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
      break;
    case 'lastMonth':
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
      break;
    case 'thisYear':
      start = new Date(now.getFullYear(), 0, 1);
      end = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
      break;
    case 'custom':
      start = startDate ? new Date(startDate) : new Date(now.setDate(now.getDate() - 30));
      end = endDate ? new Date(endDate) : new Date();
      break;
    default:
      end = new Date();
      start = new Date(now.setDate(now.getDate() - 30));
  }

  return { start, end };
};

/**
 * Get Organizer Reports
 */
const getOrganizerReports = async (req, res) => {
  try {
    const organizerId = req.user.id;
    const { dateRange, startDate, endDate, eventId, status } = req.query;

    const { start, end } = getDateRange(dateRange || 'last30days', startDate, endDate);

    // Build WHERE clause
    let whereClause = 'WHERE e.organizer_id = ?';
    const params = [organizerId];

    if (eventId && eventId !== 'all') {
      whereClause += ' AND e.id = ?';
      params.push(eventId);
    }

    if (status && status !== 'all') {
      whereClause += ' AND e.status = ?';
      params.push(status);
    }

    whereClause += ' AND e.created_at BETWEEN ? AND ?';
    params.push(start, end);

    // 1. Overview Statistics
    const [overviewStats] = await promisePool.query(
      `SELECT 
        COUNT(DISTINCT e.id) as totalEvents,
        COALESCE(SUM(b.tickets_count), 0) as totalAttendees,
        COALESCE(COUNT(DISTINCT b.id), 0) as totalBookings,
        COALESCE(SUM(b.total_price), 0) as totalRevenue,
        COALESCE(AVG(t.price), AVG(e.price)) as avgTicketPrice,
        COUNT(DISTINCT CASE WHEN e.status = 'active' THEN e.id END) as activeEvents
       FROM events e
       LEFT JOIN bookings b ON e.id = b.event_id AND b.status != 'cancelled'
       LEFT JOIN ticket_tiers t ON b.ticket_tier_id = t.id
       ${whereClause}`,
      params
    );

    // Calculate growth (compare with previous period)
    const periodDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
    const prevStart = new Date(start);
    prevStart.setDate(prevStart.getDate() - periodDays);

    const prevParams = [...params];
    prevParams[prevParams.length - 2] = prevStart;
    prevParams[prevParams.length - 1] = start;

    const [prevStats] = await promisePool.query(
      `SELECT 
        COALESCE(SUM(b.total_price), 0) as prevRevenue,
        COALESCE(COUNT(DISTINCT b.id), 0) as prevBookings
       FROM events e
       LEFT JOIN bookings b ON e.id = b.event_id AND b.status != 'cancelled'
       ${whereClause}`,
      prevParams
    );

    const revenueGrowth = prevStats[0].prevRevenue > 0 
      ? ((overviewStats[0].totalRevenue - prevStats[0].prevRevenue) / prevStats[0].prevRevenue * 100).toFixed(1)
      : 0;

    const bookingsGrowth = prevStats[0].prevBookings > 0
      ? ((overviewStats[0].totalBookings - prevStats[0].prevBookings) / prevStats[0].prevBookings * 100).toFixed(1)
      : 0;

    // 2. Events Performance
    const [eventsPerformance] = await promisePool.query(
      `SELECT 
        e.id,
        e.title,
        e.start_date as date,
        e.status,
        e.capacity,
        COALESCE(SUM(b.tickets_count), 0) as bookings,
        COALESCE(SUM(b.total_price), 0) as revenue
       FROM events e
       LEFT JOIN bookings b ON e.id = b.event_id AND b.status != 'cancelled'
       ${whereClause}
       GROUP BY e.id
       ORDER BY revenue DESC`,
      params
    );

    // 3. Monthly Revenue Trend (last 6 months)
    const [revenueTrend] = await promisePool.query(
      `SELECT 
        DATE_FORMAT(b.created_at, '%b') as month,
        COALESCE(SUM(b.total_price), 0) as revenue
       FROM bookings b
       JOIN events e ON b.event_id = e.id
       WHERE e.organizer_id = ?
         AND b.status != 'cancelled'
         AND b.created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
       GROUP BY DATE_FORMAT(b.created_at, '%Y-%m'), month
       ORDER BY DATE_FORMAT(b.created_at, '%Y-%m') ASC`,
      [organizerId]
    );

    // 4. Monthly Bookings Trend
    const [bookingsTrend] = await promisePool.query(
      `SELECT 
        DATE_FORMAT(b.created_at, '%b') as month,
        COUNT(b.id) as bookings
       FROM bookings b
       JOIN events e ON b.event_id = e.id
       WHERE e.organizer_id = ?
         AND b.status != 'cancelled'
         AND b.created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
       GROUP BY DATE_FORMAT(b.created_at, '%Y-%m'), month
       ORDER BY DATE_FORMAT(b.created_at, '%Y-%m') ASC`,
      [organizerId]
    );

    // Calculate conversion rate and occupancy
    const totalViews = overviewStats[0].totalEvents * 100; // Placeholder
    const conversionRate = totalViews > 0 
      ? (overviewStats[0].totalBookings / totalViews * 100).toFixed(1)
      : 0;

    const totalCapacity = eventsPerformance.reduce((sum, e) => sum + (e.capacity || 0), 0);
    const avgOccupancy = totalCapacity > 0
      ? (overviewStats[0].totalAttendees / totalCapacity * 100).toFixed(1)
      : 0;

    res.status(200).json({
      success: true,
      data: {
        overview: {
          totalRevenue: parseFloat(overviewStats[0].totalRevenue) || 0,
          totalBookings: parseInt(overviewStats[0].totalBookings) || 0,
          totalAttendees: parseInt(overviewStats[0].totalAttendees) || 0,
          totalEvents: parseInt(overviewStats[0].totalEvents) || 0,
          activeEvents: parseInt(overviewStats[0].activeEvents) || 0,
          avgTicketPrice: parseFloat(overviewStats[0].avgTicketPrice) || 0,
          conversionRate: parseFloat(conversionRate),
          avgOccupancy: parseFloat(avgOccupancy),
          revenueGrowth: parseFloat(revenueGrowth),
          bookingsGrowth: parseFloat(bookingsGrowth)
        },
        events: eventsPerformance,
        revenue: revenueTrend.length > 0 ? revenueTrend : [
          { month: 'Jan', revenue: 0 },
          { month: 'Feb', revenue: 0 },
          { month: 'Mar', revenue: 0 },
          { month: 'Apr', revenue: 0 },
          { month: 'May', revenue: 0 },
          { month: 'Jun', revenue: 0 }
        ],
        bookings: bookingsTrend.length > 0 ? bookingsTrend : [
          { month: 'Jan', bookings: 0 },
          { month: 'Feb', bookings: 0 },
          { month: 'Mar', bookings: 0 },
          { month: 'Apr', bookings: 0 },
          { month: 'May', bookings: 0 },
          { month: 'Jun', bookings: 0 }
        ]
      }
    });

  } catch (error) {
    console.error('Get organizer reports error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch organizer reports',
      error: error.message
    });
  }
};

/**
 * Get Admin Reports
 */
const getAdminReports = async (req, res) => {
  try {
    const { dateRange, startDate, endDate, category, status, organizerId } = req.query;

    const { start, end } = getDateRange(dateRange || 'last30days', startDate, endDate);

    // Build WHERE clause
    let whereClause = 'WHERE e.created_at BETWEEN ? AND ?';
    const params = [start, end];

    if (category && category !== 'all') {
      whereClause += ' AND e.category = ?';
      params.push(category);
    }

    if (status && status !== 'all') {
      whereClause += ' AND e.status = ?';
      params.push(status);
    }

    if (organizerId && organizerId !== 'all') {
      whereClause += ' AND e.organizer_id = ?';
      params.push(organizerId);
    }

    // 1. Platform Overview Statistics
    const [platformStats] = await promisePool.query(
      `SELECT 
        COUNT(DISTINCT e.id) as totalEvents,
        COUNT(DISTINCT e.organizer_id) as totalOrganizers,
        COALESCE(SUM(b.tickets_count), 0) as totalAttendees,
        COALESCE(COUNT(DISTINCT b.id), 0) as totalBookings,
        COALESCE(SUM(b.total_price), 0) as totalRevenue,
        COALESCE(SUM(b.total_price) * 0.1, 0) as platformCommission,
        COALESCE(AVG(b.total_price / b.tickets_count), 0) as avgEventRevenue,
        COUNT(DISTINCT CASE WHEN e.status = 'active' THEN e.id END) as activeEvents
       FROM events e
       LEFT JOIN bookings b ON e.id = b.event_id AND b.status != 'cancelled'
       ${whereClause}`,
      params
    );

    // Get total users count (role is stored as 'user' for attendees)
    const [usersCount] = await promisePool.query(
      'SELECT COUNT(*) as totalUsers FROM users WHERE role = ?',
      ['user']
    );

    // Calculate growth
    const periodDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
    const prevStart = new Date(start);
    prevStart.setDate(prevStart.getDate() - periodDays);

    const prevParams = [prevStart, start];
    if (category && category !== 'all') prevParams.push(category);
    if (status && status !== 'all') prevParams.push(status);
    if (organizerId && organizerId !== 'all') prevParams.push(organizerId);

    const [prevStats] = await promisePool.query(
      `SELECT 
        COALESCE(SUM(b.total_price), 0) as prevRevenue,
        COUNT(DISTINCT e.id) as prevEvents,
        COUNT(DISTINCT e.organizer_id) as prevOrganizers
       FROM events e
       LEFT JOIN bookings b ON e.id = b.event_id AND b.status != 'cancelled'
       ${whereClause}`,
      prevParams
    );

    const [prevUsersCount] = await promisePool.query(
      'SELECT COUNT(*) as prevUsers FROM users WHERE role = ? AND created_at < ?',
      ['user', start]
    );

    const revenueGrowth = prevStats[0].prevRevenue > 0
      ? ((platformStats[0].totalRevenue - prevStats[0].prevRevenue) / prevStats[0].prevRevenue * 100).toFixed(1)
      : 0;

    const eventGrowth = prevStats[0].prevEvents > 0
      ? ((platformStats[0].totalEvents - prevStats[0].prevEvents) / prevStats[0].prevEvents * 100).toFixed(1)
      : 0;

    const organizerGrowth = prevStats[0].prevOrganizers > 0
      ? ((platformStats[0].totalOrganizers - prevStats[0].prevOrganizers) / prevStats[0].prevOrganizers * 100).toFixed(1)
      : 0;

    const userGrowth = prevUsersCount[0].prevUsers > 0
      ? ((usersCount[0].totalUsers - prevUsersCount[0].prevUsers) / prevUsersCount[0].prevUsers * 100).toFixed(1)
      : 0;

    // 2. Events by Category
    const [categoryBreakdown] = await promisePool.query(
      `SELECT 
        e.category as name,
        COUNT(e.id) as count,
        COALESCE(SUM(b.total_price), 0) as revenue
       FROM events e
       LEFT JOIN bookings b ON e.id = b.event_id AND b.status != 'cancelled'
       ${whereClause}
       GROUP BY e.category
       ORDER BY revenue DESC`,
      params
    );

    // 3. Top Organizers
  const [topOrganizers] = await promisePool.query(
  `SELECT 
    u.id,
    u.full_name as name,
    u.email,
    COUNT(DISTINCT e.id) as events,
    COALESCE(SUM(b.total_price), 0) as revenue,
    '4.5' as rating,
    CASE WHEN u.is_active = 1 THEN 'active' ELSE 'inactive' END as status
   FROM users u
   JOIN events e ON u.id = e.organizer_id
   LEFT JOIN bookings b ON e.id = b.event_id AND b.status != 'cancelled'
   WHERE u.role = 'organizer'
     AND e.created_at BETWEEN ? AND ?
   GROUP BY u.id
   ORDER BY revenue DESC
   LIMIT 15`,
  [start, end]
);


    // 4. Top Users by Spending
   const [topUsers] = await promisePool.query(
  `SELECT 
    u.id,
    u.full_name as name,
    u.email,
    COUNT(b.id) as bookings,
    COALESCE(SUM(b.total_price), 0) as spent,
    u.created_at as joinDate,
    CASE WHEN u.is_active = 1 THEN 'active' ELSE 'inactive' END as status
   FROM users u
   JOIN bookings b ON u.id = b.user_id
   WHERE u.role = 'user'
     AND b.status != 'cancelled'
     AND b.created_at BETWEEN ? AND ?
   GROUP BY u.id
   ORDER BY spent DESC
   LIMIT 15`,
  [start, end]
);


    // 5. Events Performance
    const [eventsPerformance] = await promisePool.query(
      `SELECT 
        e.id,
        e.title,
        u.full_name as organizer,
        e.category,
        e.start_date as date,
        e.status,
        COALESCE(SUM(b.tickets_count), 0) as bookings,
        COALESCE(SUM(b.total_price), 0) as revenue
       FROM events e
       JOIN users u ON e.organizer_id = u.id
       LEFT JOIN bookings b ON e.id = b.event_id AND b.status != 'cancelled'
       ${whereClause}
       GROUP BY e.id
       ORDER BY revenue DESC
       LIMIT 20`,
      params
    );

    // 6. Monthly Revenue & Commission Trend
    const [revenueTrend] = await promisePool.query(
      `SELECT 
        DATE_FORMAT(b.created_at, '%b') as month,
        COALESCE(SUM(b.total_price), 0) as revenue,
        COALESCE(SUM(b.total_price) * 0.1, 0) as commission
       FROM bookings b
       WHERE b.status != 'cancelled'
         AND b.created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
       GROUP BY DATE_FORMAT(b.created_at, '%Y-%m'), month
       ORDER BY DATE_FORMAT(b.created_at, '%Y-%m') ASC`
    );

    res.status(200).json({
      success: true,
      data: {
        overview: {
          totalRevenue: parseFloat(platformStats[0].totalRevenue) || 0,
          totalEvents: parseInt(platformStats[0].totalEvents) || 0,
          totalUsers: parseInt(usersCount[0].totalUsers) || 0,
          totalOrganizers: parseInt(platformStats[0].totalOrganizers) || 0,
          totalBookings: parseInt(platformStats[0].totalBookings) || 0,
          avgEventRevenue: parseFloat(platformStats[0].avgEventRevenue) || 0,
          platformCommission: parseFloat(platformStats[0].platformCommission) || 0,
          activeEvents: parseInt(platformStats[0].activeEvents) || 0,
          revenueGrowth: parseFloat(revenueGrowth),
          userGrowth: parseFloat(userGrowth),
          organizerGrowth: parseFloat(organizerGrowth),
          eventGrowth: parseFloat(eventGrowth)
        },
        categories: categoryBreakdown,
        organizers: topOrganizers,
        users: topUsers,
        events: eventsPerformance,
        revenue: revenueTrend.length > 0 ? revenueTrend : [
          { month: 'Jan', revenue: 0, commission: 0 },
          { month: 'Feb', revenue: 0, commission: 0 },
          { month: 'Mar', revenue: 0, commission: 0 },
          { month: 'Apr', revenue: 0, commission: 0 },
          { month: 'May', revenue: 0, commission: 0 },
          { month: 'Jun', revenue: 0, commission: 0 }
        ]
      }
    });

  } catch (error) {
    console.error('Get admin reports error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch admin reports',
      error: error.message
    });
  }
};

module.exports = {
  getOrganizerReports,
  getAdminReports
};