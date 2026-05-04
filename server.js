// =============================================================
//  BLOOD BANK & EMERGENCY RESPONSE SYSTEM  —  Backend API
//  Node.js + Express + MySQL2
//  Course: UCS310 | TIET 2025-2026
// =============================================================

const express  = require('express');
const mysql    = require('mysql2/promise');
const cors     = require('cors');
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const dotenv   = require('dotenv');

dotenv.config();
const app = express();
app.use(express.json());
app.use(cors({
  origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
  credentials: true,
}));

// ------------------------------------------------------------------
// DB Connection Pool
// ------------------------------------------------------------------
const pool = mysql.createPool({
  host:     process.env.DB_HOST     || 'localhost',
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASS     || '',
  database: process.env.DB_NAME     || 'bloodbank_db',
  waitForConnections: true,
  connectionLimit: 10,
});

const JWT_SECRET = process.env.JWT_SECRET || 'bloodbank_secret_2025';

// ------------------------------------------------------------------
// Auth Middleware
// ------------------------------------------------------------------
const auth = (roles = []) => async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (roles.length && !roles.includes(decoded.role))
      return res.status(403).json({ error: 'Forbidden' });
    req.user = decoded;
    next();
  } catch { res.status(401).json({ error: 'Invalid token' }); }
};

// ------------------------------------------------------------------
// HELPERS
// ------------------------------------------------------------------

// Standard SELECT — use execute() which always returns a clean [rows, fields] split.
// pool.query() can return nested arrays for GROUP BY / aggregate queries in mysql2,
// leaking raw field-metadata buffers into the response.
const query = async (sql, params = []) => {
  const [rows] = await pool.execute(sql, params);
  return rows;
};

// For stored procedures that use OUT params we need a real connection
const callProc = async (callSql, callParams, selectSql) => {
  const conn = await pool.getConnection();
  try {
    await conn.query(callSql, callParams);
    const [rows] = await conn.query(selectSql);
    return rows[0];
  } finally {
    conn.release();
  }
};

// ------------------------------------------------------------------
// AUTH ROUTES
// ------------------------------------------------------------------

// POST /api/auth/register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, phone, role, full_name, city, state } = req.body;
    if (!email || !password || !phone || !role || !full_name)
      return res.status(400).json({ error: 'Missing required fields' });

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO \`User\` (email, password_hash, phone, role, full_name, city, state)
       VALUES (?,?,?,?,?,?,?)`,
      [email, hash, phone, role, full_name, city || null, state || null]
    );
    const userId = result.insertId;
    const token = jwt.sign({ userId, email, role }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, userId, role, full_name });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY')
      return res.status(409).json({ error: 'Email or phone already registered' });
    res.status(500).json({ error: e.message });
  }
});

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const users = await query('SELECT * FROM `User` WHERE email=?', [email]);
    if (!users.length) return res.status(401).json({ error: 'Invalid credentials' });
    const user = users[0];
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.status(401).json({ error: 'Invalid credentials' });
    await query('UPDATE `User` SET last_login=NOW() WHERE user_id=?', [user.user_id]);
    const token = jwt.sign(
      { userId: user.user_id, email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    res.json({ token, userId: user.user_id, role: user.role, full_name: user.full_name });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// DASHBOARD  — Summary Stats
// ------------------------------------------------------------------
// FIX: query() already returns the rows array via `const [rows] = await pool.query(...)`.
//      Do NOT destructure again with `const [x] = await query(...)`.
//      Access the first row explicitly with rows[0]?.field.
// ------------------------------------------------------------------
app.get('/api/dashboard/stats', async (req, res) => {
  try {
    const donors       = await query('SELECT COUNT(*) AS cnt FROM Donor');
    const inventory    = await query(
      "SELECT COALESCE(SUM(quantity_ml),0) AS ml FROM Blood_Inventory WHERE status='available' AND expiry_date>CURDATE()"
    );
    const activeReqs   = await query(
      "SELECT COUNT(*) AS cnt FROM Blood_Request WHERE status IN ('active','pending_verification')"
    );
    const criticalReqs = await query(
      "SELECT COUNT(*) AS cnt FROM Blood_Request WHERE status='active' AND urgency_level='critical'"
    );
    const expiring     = await query(
      "SELECT COUNT(*) AS cnt FROM Blood_Inventory WHERE status='available' AND expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(),INTERVAL 7 DAY)"
    );
    const donations    = await query(
      "SELECT COUNT(*) AS cnt FROM Donation WHERE status='completed'"
    );

    // bloodTypeStock: clean array of { blood_type, ml, units }
    // Using CAST to CHAR for ml avoids mysql2 Decimal type buffer leakage
    const bloodTypeStock = await query(`
      SELECT blood_type,
             CAST(SUM(quantity_ml) AS CHAR)     AS ml,
             CAST(COUNT(*) AS UNSIGNED)          AS units
      FROM   Blood_Inventory
      WHERE  status='available' AND expiry_date > CURDATE()
      GROUP  BY blood_type
      ORDER  BY blood_type
    `);

    res.json({
      totalDonors:      donors[0]?.cnt       || 0,
      totalInventory:   inventory[0]?.ml     || 0,
      activeRequests:   activeReqs[0]?.cnt   || 0,
      criticalRequests: criticalReqs[0]?.cnt || 0,
      expiringSoon:     expiring[0]?.cnt     || 0,
      totalDonations:   donations[0]?.cnt    || 0,
      bloodTypeStock,
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// BLOOD INVENTORY
// ------------------------------------------------------------------
app.get('/api/inventory', async (req, res) => {
  try {
    const { blood_bank_id, blood_type, status } = req.query;
    let sql = `SELECT bi.*, bb.name AS blood_bank_name, bb.city
               FROM Blood_Inventory bi
               JOIN Blood_Bank bb ON bi.blood_bank_id = bb.blood_bank_id
               WHERE 1=1`;
    const params = [];
    if (blood_bank_id) { sql += ' AND bi.blood_bank_id=?'; params.push(blood_bank_id); }
    if (blood_type)    { sql += ' AND bi.blood_type=?';    params.push(blood_type); }
    if (status)        { sql += ' AND bi.status=?';        params.push(status); }
    sql += ' ORDER BY bi.expiry_date ASC LIMIT 200';
    // Dynamic SQL must use pool.query() — extract rows explicitly
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/inventory/summary', async (req, res) => {
  try {
    res.json(await query('SELECT * FROM Inventory_Summary'));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/inventory/critical', async (req, res) => {
  try {
    res.json(await query('SELECT * FROM Critical_Stock'));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/inventory/expiring', async (req, res) => {
  try {
    res.json(await query('SELECT * FROM Expiring_Soon'));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// DONORS
// ------------------------------------------------------------------
app.get('/api/donors', async (req, res) => {
  try {
    const { blood_type, availability_status, city } = req.query;
    let sql = `SELECT d.*, u.full_name, u.email, u.phone, u.city AS user_city
               FROM Donor d
               JOIN \`User\` u ON d.user_id = u.user_id
               WHERE 1=1`;
    const params = [];
    if (blood_type)          { sql += ' AND d.blood_type=?';          params.push(blood_type); }
    if (availability_status) { sql += ' AND d.availability_status=?'; params.push(availability_status); }
    if (city)                { sql += ' AND (d.city=? OR u.city=?)';   params.push(city, city); }
    sql += ' ORDER BY d.total_donations DESC LIMIT 100';
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/donors/leaderboard', async (req, res) => {
  try {
    res.json(await query('SELECT * FROM Donor_Leaderboard LIMIT 50'));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/donors/:id', async (req, res) => {
  try {
    const donor = await query(
      `SELECT d.*, u.full_name, u.email, u.phone
       FROM Donor d
       JOIN \`User\` u ON d.user_id = u.user_id
       WHERE d.donor_id=?`,
      [req.params.id]
    );
    if (!donor.length) return res.status(404).json({ error: 'Donor not found' });

    const donations = await query(
      `SELECT don.*, bb.name AS blood_bank
       FROM Donation don
       JOIN Blood_Bank bb ON don.blood_bank_id = bb.blood_bank_id
       WHERE don.donor_id=?
       ORDER BY don.donation_date DESC`,
      [req.params.id]
    );
    const badges = await query(
      'SELECT * FROM Badge WHERE donor_id=? ORDER BY awarded_at DESC',
      [req.params.id]
    );
    res.json({ ...donor[0], donations, badges });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Check eligibility (calls stored procedure via dedicated connection)
app.get('/api/donors/:id/eligibility', async (req, res) => {
  try {
    const result = await callProc(
      'CALL CheckEligibility(?, @elig, @reason)',
      [req.params.id],
      'SELECT @elig AS eligible, @reason AS reason'
    );
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// BLOOD REQUESTS
// ------------------------------------------------------------------
app.get('/api/requests', async (req, res) => {
  try {
    res.json(await query('SELECT * FROM Active_Emergency_Requests'));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/requests/all', async (req, res) => {
  try {
    const { urgency_level, status, blood_type } = req.query;
    let sql = `SELECT br.*, h.name AS hospital_name, h.city
               FROM Blood_Request br
               LEFT JOIN Hospital h ON br.hospital_id = h.hospital_id
               WHERE 1=1`;
    const params = [];
    if (urgency_level) { sql += ' AND br.urgency_level=?'; params.push(urgency_level); }
    if (status)        { sql += ' AND br.status=?';        params.push(status); }
    if (blood_type)    { sql += ' AND br.blood_type=?';    params.push(blood_type); }
    sql += ' ORDER BY FIELD(br.urgency_level,"critical","urgent","regular"), br.created_at DESC LIMIT 100';
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/requests', async (req, res) => {
  try {
    const {
      hospital_id, blood_type, component, quantity_ml,
      urgency_level, requester_type, patient_name, reason,
      required_by, requested_by,
    } = req.body;

    const [result] = await pool.query(
      `INSERT INTO Blood_Request
         (hospital_id, requested_by, blood_type, component,
          quantity_ml, urgency_level, requester_type, patient_name, reason, required_by)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [
        hospital_id, requested_by || null,
        blood_type, component || 'whole_blood',
        quantity_ml, urgency_level,
        requester_type || 'hospital',
        patient_name, reason, required_by || null,
      ]
    );
    res.status(201).json({ request_id: result.insertId, message: 'Request created' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/requests/:id/verify', async (req, res) => {
  try {
    const { staff_id } = req.body;
    await query(
      "UPDATE Blood_Request SET status='active', verified_by=? WHERE request_id=?",
      [staff_id, req.params.id]
    );
    res.json({ message: 'Request verified and activated' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/requests/:id/fulfill', async (req, res) => {
  try {
    const { blood_bank_id, staff_id } = req.body;
    const result = await callProc(
      'CALL FulfillRequest(?, ?, ?, @msg)',
      [req.params.id, blood_bank_id, staff_id || null],
      'SELECT @msg AS message'
    );
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// BLOOD BANKS
// ------------------------------------------------------------------
app.get('/api/bloodbanks', async (req, res) => {
  try {
    res.json(await query('SELECT * FROM Blood_Bank WHERE is_verified=TRUE'));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/bloodbanks/:id/stock', async (req, res) => {
  try {
    const rows = await query(
      `SELECT blood_type, component,
              COUNT(*)                            AS units,
              CAST(SUM(quantity_ml) AS UNSIGNED)  AS total_ml,
              MIN(expiry_date)                    AS earliest_expiry
       FROM Blood_Inventory
       WHERE blood_bank_id=? AND status='available' AND expiry_date>CURDATE()
       GROUP BY blood_type, component
       ORDER BY blood_type`,
      [req.params.id]
    );
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// HOSPITALS
// ------------------------------------------------------------------
app.get('/api/hospitals', async (req, res) => {
  try {
    res.json(await query('SELECT * FROM Hospital WHERE is_verified=TRUE'));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// DONATIONS  (record new donation via stored procedure)
// ------------------------------------------------------------------
app.post('/api/donations', async (req, res) => {
  try {
    const {
      donor_id, blood_bank_id, staff_id, camp_id,
      quantity_ml, hemoglobin, bp_sys, bp_dia, weight,
    } = req.body;

    const result = await callProc(
      'CALL RecordDonation(?,?,?,?,?,?,?,?,?,@did,@msg)',
      [
        donor_id, blood_bank_id,
        staff_id   || null,
        camp_id    || null,
        quantity_ml|| 450,
        hemoglobin || 13.5,
        bp_sys     || 120,
        bp_dia     || 80,
        weight     || 65,
      ],
      'SELECT @did AS donation_id, @msg AS message'
    );

    if (result.donation_id === -1)
      return res.status(400).json({ error: result.message });

    res.status(201).json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/donations/trends', async (req, res) => {
  try {
    const rows = await query(
      `SELECT DATE_FORMAT(donation_date,'%Y-%m') AS month,
              COUNT(*)         AS donations,
              SUM(quantity_ml) AS total_ml
       FROM Donation
       WHERE donation_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
         AND status = 'completed'
       GROUP BY month
       ORDER BY month`
    );
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// BLOOD CAMPS
// ------------------------------------------------------------------
app.get('/api/camps', async (req, res) => {
  try {
    const rows = await query(
      `SELECT bc.*, bb.name AS blood_bank_name
       FROM Blood_Camp bc
       JOIN Blood_Bank bb ON bc.blood_bank_id = bb.blood_bank_id
       ORDER BY bc.start_date`
    );
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/camps/:id/register', async (req, res) => {
  try {
    const { donor_id } = req.body;
    await query(
      'INSERT IGNORE INTO Donor_Camp_Registration (donor_id, camp_id) VALUES (?,?)',
      [donor_id, req.params.id]
    );
    res.json({ message: 'Registered for camp' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// NOTIFICATIONS
// ------------------------------------------------------------------
app.get('/api/notifications/:userId', async (req, res) => {
  try {
    const rows = await query(
      'SELECT * FROM Notification WHERE user_id=? ORDER BY created_at DESC LIMIT 50',
      [req.params.userId]
    );
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/notifications/:id/read', async (req, res) => {
  try {
    await query(
      'UPDATE Notification SET is_read=TRUE WHERE notification_id=?',
      [req.params.id]
    );
    res.json({ message: 'Marked as read' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// ANALYTICS
// ------------------------------------------------------------------
app.get('/api/analytics/wastage', async (req, res) => {
  try {
    const rows = await query(
      `SELECT bb.name AS blood_bank, bi.blood_type,
              COUNT(*)                           AS expired_units,
              CAST(SUM(bi.quantity_ml) AS UNSIGNED) AS wasted_ml
       FROM Blood_Inventory bi
       JOIN Blood_Bank bb ON bi.blood_bank_id = bb.blood_bank_id
       WHERE bi.status='expired'
       GROUP BY bi.blood_bank_id, bb.name, bi.blood_type
       ORDER BY wasted_ml DESC`
    );
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/analytics/demand', async (req, res) => {
  try {
    const rows = await query(
      `SELECT blood_type, urgency_level, COUNT(*) AS requests
       FROM Blood_Request
       GROUP BY blood_type, urgency_level
       ORDER BY requests DESC`
    );
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// UTILITY — trigger expiry alerts
// ------------------------------------------------------------------
app.post('/api/system/process-expiring', async (req, res) => {
  try {
    await query('CALL ProcessExpiring()');
    res.json({ message: 'Expiry alerts processed' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ------------------------------------------------------------------
// START SERVER
// ------------------------------------------------------------------
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n🩸 Blood Bank API running on http://localhost:${PORT}`);
  console.log(`📊 Dashboard  : GET /api/dashboard/stats`);
  console.log(`🏥 Requests   : GET /api/requests`);
  console.log(`👤 Donors     : GET /api/donors`);
  console.log(`🩺 Inventory  : GET /api/inventory`);
});

module.exports = app;
