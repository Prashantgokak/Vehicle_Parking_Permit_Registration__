// Vehicle Parking Permit Registration System - Backend Server
// Built with JavaScript (Node.js & Express) + SQL (MySQL Workbench Compatible)

const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config');
const { connectDB, getDB, query, syncExpiredPermits } = require('./db');
const { seedDatabase } = require('./seed');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static frontend files (HTML, CSS, JS)
app.use(express.static(path.join(__dirname, 'public')));

// Helper to get today's date formatted as YYYY-MM-DD
function getTodayString() {
  return new Date().toISOString().split('T')[0];
}

// -------------------------------------------------------------
// 1. DASHBOARD & METRICS API
// -------------------------------------------------------------
app.get('/api/metrics', async (req, res) => {
  try {
    await syncExpiredPermits();
    const db = getDB();
    const today = getTodayString();

    const [
      [ownersCountRow],
      [vehiclesCountRow],
      [zonesCountRow],
      permitsList,
      zonesList
    ] = await Promise.all([
      db.query('SELECT COUNT(*) AS count FROM owners'),
      db.query('SELECT COUNT(*) AS count FROM vehicles'),
      db.query('SELECT COUNT(*) AS count FROM parking_zones'),
      query('SELECT * FROM permits'),
      query('SELECT * FROM parking_zones')
    ]);

    const totalOwners = ownersCountRow[0].count;
    const totalVehicles = vehiclesCountRow[0].count;
    const totalZones = zonesCountRow[0].count;

    const activePermits = permitsList.filter(
      p => p.permit_status === 'ACTIVE' && (!p.expiry_date || p.expiry_date >= today)
    ).length;

    const pendingPermits = permitsList.filter(p => p.permit_status === 'PENDING').length;
    const rejectedPermits = permitsList.filter(p => p.permit_status === 'REJECTED').length;
    const expiredPermits = permitsList.filter(p => p.permit_status === 'EXPIRED').length;
    const revokedPermits = permitsList.filter(p => p.permit_status === 'REVOKED').length;

    const totalCapacity = zonesList.reduce((acc, z) => acc + (parseInt(z.capacity, 10) || 0), 0);
    const occupancyRate = totalCapacity > 0 ? ((activePermits / totalCapacity) * 100).toFixed(1) : 0;

    // Calculate revenue based on active and expired permits
    const zoneFeeMap = {};
    zonesList.forEach(z => { zoneFeeMap[z.zone_id] = parseFloat(z.permit_fee) || 0; });

    const estimatedRevenue = permitsList
      .filter(p => p.permit_status === 'ACTIVE' || p.permit_status === 'EXPIRED')
      .reduce((sum, p) => sum + (zoneFeeMap[p.zone_id] || 0), 0);

    res.json({
      total_owners: totalOwners,
      total_vehicles: totalVehicles,
      total_zones: totalZones,
      active_permits: activePermits,
      pending_permits: pendingPermits,
      rejected_permits: rejectedPermits,
      expired_permits: expiredPermits,
      revoked_permits: revokedPermits,
      total_permits: permitsList.length,
      total_system_capacity: totalCapacity,
      occupancy_rate: Number(occupancyRate),
      estimated_revenue: Number(estimatedRevenue.toFixed(2))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// 2. OWNERS CRUD API
// -------------------------------------------------------------
app.get('/api/owners', async (req, res) => {
  try {
    const queryStr = req.query.q ? req.query.q.trim() : '';
    const searchParam = `%${queryStr}%`;

    const sql = `
      SELECT
        o.*,
        COUNT(DISTINCT v.vehicle_id) AS vehicle_count,
        COUNT(DISTINCT p.permit_id) AS permit_count
      FROM owners o
      LEFT JOIN vehicles v ON o.owner_id = v.owner_id
      LEFT JOIN permits p ON v.vehicle_id = p.vehicle_id
      WHERE (? = '' OR o.owner_name LIKE ? OR o.email LIKE ? OR o.phone_number LIKE ?)
      GROUP BY o.owner_id
      ORDER BY o.owner_id ASC
    `;

    const owners = await query(sql, [queryStr, searchParam, searchParam, searchParam]);
    const enriched = owners.map(o => ({
      ...o,
      vehicle_count: Number(o.vehicle_count) || 0,
      permit_count: Number(o.permit_count) || 0
    }));

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/owners', async (req, res) => {
  try {
    const db = getDB();
    const { owner_name, phone_number, email, address } = req.body;

    if (!owner_name || !phone_number || !email || !address) {
      return res.status(400).json({ error: 'All fields (name, phone, email, address) are required.' });
    }

    const trimmedName = owner_name.trim();
    const trimmedPhone = phone_number.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedAddress = address.trim();

    const [result] = await db.query(
      'INSERT INTO owners (owner_name, phone_number, email, address) VALUES (?, ?, ?, ?)',
      [trimmedName, trimmedPhone, trimmedEmail, trimmedAddress]
    );

    const newOwner = {
      owner_id: result.insertId,
      owner_name: trimmedName,
      phone_number: trimmedPhone,
      email: trimmedEmail,
      address: trimmedAddress,
      created_at: new Date()
    };

    res.status(201).json(newOwner);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/owners/:id', async (req, res) => {
  try {
    const ownerId = parseInt(req.params.id, 10);
    const [ownerRows] = await getDB().query('SELECT * FROM owners WHERE owner_id = ?', [ownerId]);
    if (ownerRows.length === 0) return res.status(404).json({ error: 'Owner not found' });
    const owner = ownerRows[0];

    // Fetch vehicles for this owner with active permit info
    const today = getTodayString();
    const vehiclesSql = `
      SELECT
        v.*,
        p.permit_id AS active_permit_id,
        z.zone_name AS active_zone_name,
        p.expiry_date AS active_expiry_date
      FROM vehicles v
      LEFT JOIN permits p ON v.vehicle_id = p.vehicle_id
        AND p.permit_status = 'ACTIVE'
        AND (p.expiry_date IS NULL OR p.expiry_date >= ?)
      LEFT JOIN parking_zones z ON p.zone_id = z.zone_id
      WHERE v.owner_id = ?
      ORDER BY v.vehicle_id ASC
    `;
    const vehicles = await query(vehiclesSql, [today, ownerId]);

    // Fetch permits for this owner's vehicles
    const permitsSql = `
      SELECT
        p.*,
        v.registration_number,
        v.model,
        z.zone_name,
        z.location,
        z.permit_fee
      FROM permits p
      JOIN vehicles v ON p.vehicle_id = v.vehicle_id
      JOIN parking_zones z ON p.zone_id = z.zone_id
      WHERE v.owner_id = ?
      ORDER BY p.permit_id ASC
    `;
    const permits = await query(permitsSql, [ownerId]);

    res.json({
      owner,
      vehicles,
      permits
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/owners/:id', async (req, res) => {
  try {
    const db = getDB();
    const ownerId = parseInt(req.params.id, 10);
    const { owner_name, phone_number, email, address } = req.body;

    const [result] = await db.query(
      `UPDATE owners
       SET owner_name = ?, phone_number = ?, email = ?, address = ?, updated_at = NOW()
       WHERE owner_id = ?`,
      [owner_name.trim(), phone_number.trim(), email.trim().toLowerCase(), address.trim(), ownerId]
    );

    if (result.affectedRows === 0) return res.status(404).json({ error: 'Owner not found' });
    res.json({ message: 'Owner updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/owners/:id', async (req, res) => {
  try {
    const db = getDB();
    const ownerId = parseInt(req.params.id, 10);

    const [result] = await db.query('DELETE FROM owners WHERE owner_id = ?', [ownerId]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Owner not found' });
    res.json({ message: 'Owner and associated records deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// 3. VEHICLES CRUD API
// -------------------------------------------------------------
app.get('/api/vehicles', async (req, res) => {
  try {
    await syncExpiredPermits();
    const queryStr = req.query.q ? req.query.q.trim() : '';
    const searchParam = `%${queryStr}%`;
    const ownerIdFilter = req.query.owner_id ? parseInt(req.query.owner_id, 10) : null;
    const today = getTodayString();

    const sql = `
      SELECT
        v.*,
        o.owner_name,
        o.phone_number,
        o.email,
        p.permit_id AS active_permit_id,
        p.permit_status AS active_permit_status,
        z.zone_name AS active_zone_name,
        p.expiry_date AS active_expiry_date
      FROM vehicles v
      JOIN owners o ON v.owner_id = o.owner_id
      LEFT JOIN permits p ON v.vehicle_id = p.vehicle_id
        AND p.permit_status = 'ACTIVE'
        AND (p.expiry_date IS NULL OR p.expiry_date >= ?)
      LEFT JOIN parking_zones z ON p.zone_id = z.zone_id
      WHERE (? IS NULL OR v.owner_id = ?)
        AND (? = '' OR v.registration_number LIKE ? OR v.model LIKE ? OR v.vehicle_type LIKE ? OR o.owner_name LIKE ?)
      ORDER BY v.vehicle_id ASC
    `;

    const vehicles = await query(sql, [
      today,
      ownerIdFilter,
      ownerIdFilter,
      queryStr,
      searchParam,
      searchParam,
      searchParam,
      searchParam
    ]);

    res.json(vehicles);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vehicles', async (req, res) => {
  try {
    const db = getDB();
    const { registration_number, vehicle_type, model, owner_id } = req.body;

    if (!registration_number || !vehicle_type || !model || !owner_id) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const regUpper = registration_number.trim().toUpperCase();

    // Check unique registration number
    const [existing] = await db.query(
      'SELECT vehicle_id FROM vehicles WHERE UPPER(registration_number) = ?',
      [regUpper]
    );
    if (existing.length > 0) {
      return res.status(400).json({
        error: `A vehicle with Registration Number '${regUpper}' is already registered.`
      });
    }

    // Verify owner exists
    const [ownerRows] = await db.query('SELECT owner_id FROM owners WHERE owner_id = ?', [owner_id]);
    if (ownerRows.length === 0) {
      return res.status(400).json({ error: 'Specified owner does not exist.' });
    }

    const [result] = await db.query(
      'INSERT INTO vehicles (registration_number, vehicle_type, model, owner_id) VALUES (?, ?, ?, ?)',
      [regUpper, vehicle_type.trim(), model.trim(), parseInt(owner_id, 10)]
    );

    const newVehicle = {
      vehicle_id: result.insertId,
      registration_number: regUpper,
      vehicle_type: vehicle_type.trim(),
      model: model.trim(),
      owner_id: parseInt(owner_id, 10),
      created_at: new Date()
    };

    res.status(201).json(newVehicle);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/vehicles/:id', async (req, res) => {
  try {
    const vehicleId = parseInt(req.params.id, 10);
    const today = getTodayString();

    const [vehicleRows] = await getDB().query(
      `SELECT v.*, o.owner_name, o.phone_number, o.email, o.address
       FROM vehicles v
       JOIN owners o ON v.owner_id = o.owner_id
       WHERE v.vehicle_id = ?`,
      [vehicleId]
    );

    if (vehicleRows.length === 0) return res.status(404).json({ error: 'Vehicle not found' });
    const vehicle = vehicleRows[0];

    // Active permit
    const activePermits = await query(
      `SELECT p.*, z.zone_name, z.location, z.permit_fee
       FROM permits p
       JOIN parking_zones z ON p.zone_id = z.zone_id
       WHERE p.vehicle_id = ?
         AND p.permit_status = 'ACTIVE'
         AND (p.expiry_date IS NULL OR p.expiry_date >= ?)
       LIMIT 1`,
      [vehicleId, today]
    );

    // Permit history
    const history = await query(
      `SELECT p.*, z.zone_name, z.location, z.permit_fee
       FROM permits p
       JOIN parking_zones z ON p.zone_id = z.zone_id
       WHERE p.vehicle_id = ?
       ORDER BY p.permit_id ASC`,
      [vehicleId]
    );

    res.json({
      vehicle,
      active_permit: activePermits.length > 0 ? {
        ...activePermits[0],
        permit_fee: parseFloat(activePermits[0].permit_fee) || 0
      } : null,
      history: history.map(h => ({
        ...h,
        permit_fee: parseFloat(h.permit_fee) || 0
      }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/vehicles/:id', async (req, res) => {
  try {
    const db = getDB();
    const vehicleId = parseInt(req.params.id, 10);
    const { registration_number, vehicle_type, model, owner_id } = req.body;

    const regUpper = registration_number.trim().toUpperCase();

    // Check unique excluding self
    const [existing] = await db.query(
      'SELECT vehicle_id FROM vehicles WHERE UPPER(registration_number) = ? AND vehicle_id != ?',
      [regUpper, vehicleId]
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: `Registration plate '${regUpper}' is already registered.` });
    }

    const [result] = await db.query(
      `UPDATE vehicles
       SET registration_number = ?, vehicle_type = ?, model = ?, owner_id = ?, updated_at = NOW()
       WHERE vehicle_id = ?`,
      [regUpper, vehicle_type.trim(), model.trim(), parseInt(owner_id, 10), vehicleId]
    );

    if (result.affectedRows === 0) return res.status(404).json({ error: 'Vehicle not found' });
    res.json({ message: 'Vehicle updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/vehicles/:id', async (req, res) => {
  try {
    const db = getDB();
    const vehicleId = parseInt(req.params.id, 10);

    const [result] = await db.query('DELETE FROM vehicles WHERE vehicle_id = ?', [vehicleId]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Vehicle not found' });
    res.json({ message: 'Vehicle deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Single Active Permit Rule check endpoint
app.get('/api/vehicles/:id/status', async (req, res) => {
  try {
    await syncExpiredPermits();
    const vehicleId = parseInt(req.params.id, 10);
    const today = getTodayString();

    const activePermits = await query(
      `SELECT p.*, z.zone_name
       FROM permits p
       LEFT JOIN parking_zones z ON p.zone_id = z.zone_id
       WHERE p.vehicle_id = ?
         AND p.permit_status = 'ACTIVE'
         AND (p.expiry_date IS NULL OR p.expiry_date >= ?)
       LIMIT 1`,
      [vehicleId, today]
    );

    const activePermit = activePermits.length > 0 ? activePermits[0] : null;

    res.json({
      has_active_permit: !!activePermit,
      active_permit: activePermit
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// 4. PARKING ZONES CRUD & OCCUPANCY API
// -------------------------------------------------------------
app.get('/api/zones', async (req, res) => {
  try {
    await syncExpiredPermits();
    const queryStr = req.query.q ? req.query.q.trim() : '';
    const searchParam = `%${queryStr}%`;
    const today = getTodayString();

    const sql = `
      SELECT
        z.*,
        COUNT(DISTINCT CASE WHEN p.permit_status = 'ACTIVE' AND (p.expiry_date IS NULL OR p.expiry_date >= ?) THEN p.permit_id END) AS active_count,
        COUNT(DISTINCT CASE WHEN p.permit_status = 'PENDING' THEN p.permit_id END) AS pending_count,
        COUNT(DISTINCT CASE WHEN p.permit_status IN ('ACTIVE', 'EXPIRED') THEN p.permit_id END) AS billed_permits_count
      FROM parking_zones z
      LEFT JOIN permits p ON z.zone_id = p.zone_id
      WHERE (? = '' OR z.zone_name LIKE ? OR z.location LIKE ?)
      GROUP BY z.zone_id
      ORDER BY z.zone_id ASC
    `;

    const zones = await query(sql, [today, queryStr, searchParam, searchParam]);

    const enriched = zones.map(z => {
      const cap = parseInt(z.capacity, 10) || 1;
      const fee = parseFloat(z.permit_fee) || 0;
      const activeCount = parseInt(z.active_count, 10) || 0;
      const pendingCount = parseInt(z.pending_count, 10) || 0;
      const billedPermits = parseInt(z.billed_permits_count, 10) || 0;

      const freeSlots = Math.max(0, cap - activeCount);
      const occupancyPct = Number(((activeCount / cap) * 100).toFixed(1));
      const totalRevenue = Number((billedPermits * fee).toFixed(2));

      let statusBadge = 'SPACES AVAILABLE';
      let statusClass = 'success';
      if (activeCount >= cap) {
        statusBadge = 'FULL';
        statusClass = 'danger';
      } else if (occupancyPct >= 80) {
        statusBadge = 'NEAR CAPACITY';
        statusClass = 'warning';
      }

      return {
        ...z,
        capacity: cap,
        permit_fee: fee,
        active_count: activeCount,
        pending_count: pendingCount,
        available_slots: freeSlots,
        occupancy_pct: occupancyPct,
        is_full: activeCount >= cap,
        total_revenue: totalRevenue,
        status_badge: statusBadge,
        status_class: statusClass
      };
    });

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/zones', async (req, res) => {
  try {
    const db = getDB();
    const { zone_name, location, capacity, permit_fee } = req.body;

    if (!zone_name || !location || capacity == null || permit_fee == null) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const capInt = parseInt(capacity, 10);
    const feeFloat = parseFloat(permit_fee);

    if (isNaN(capInt) || capInt <= 0) {
      return res.status(400).json({ error: 'Capacity must be a positive number greater than 0.' });
    }
    if (isNaN(feeFloat) || feeFloat < 0) {
      return res.status(400).json({ error: 'Permit fee cannot be negative.' });
    }

    const trimmedName = zone_name.trim();
    const trimmedLoc = location.trim();
    const fixedFee = Number(feeFloat.toFixed(2));

    const [result] = await db.query(
      'INSERT INTO parking_zones (zone_name, location, capacity, permit_fee) VALUES (?, ?, ?, ?)',
      [trimmedName, trimmedLoc, capInt, fixedFee]
    );

    const newZone = {
      zone_id: result.insertId,
      zone_name: trimmedName,
      location: trimmedLoc,
      capacity: capInt,
      permit_fee: fixedFee,
      created_at: new Date()
    };

    res.status(201).json(newZone);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/zones/:id', async (req, res) => {
  try {
    const zoneId = parseInt(req.params.id, 10);
    const [zoneRows] = await getDB().query('SELECT * FROM parking_zones WHERE zone_id = ?', [zoneId]);
    if (zoneRows.length === 0) return res.status(404).json({ error: 'Zone not found' });
    res.json(zoneRows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/zones/:id', async (req, res) => {
  try {
    const db = getDB();
    const zoneId = parseInt(req.params.id, 10);
    const { zone_name, location, capacity, permit_fee } = req.body;

    const capInt = parseInt(capacity, 10);
    const feeFloat = parseFloat(permit_fee);

    if (isNaN(capInt) || capInt <= 0) return res.status(400).json({ error: 'Capacity must be > 0' });
    if (isNaN(feeFloat) || feeFloat < 0) return res.status(400).json({ error: 'Permit fee cannot be negative' });

    const [result] = await db.query(
      `UPDATE parking_zones
       SET zone_name = ?, location = ?, capacity = ?, permit_fee = ?, updated_at = NOW()
       WHERE zone_id = ?`,
      [zone_name.trim(), location.trim(), capInt, Number(feeFloat.toFixed(2)), zoneId]
    );

    if (result.affectedRows === 0) return res.status(404).json({ error: 'Zone not found' });
    res.json({ message: 'Zone updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/zones/:id', async (req, res) => {
  try {
    const db = getDB();
    const zoneId = parseInt(req.params.id, 10);
    const today = getTodayString();

    // Check if active permits exist in this zone
    const [permitCountRows] = await db.query(
      `SELECT COUNT(*) AS count
       FROM permits
       WHERE zone_id = ?
         AND permit_status = 'ACTIVE'
         AND (expiry_date IS NULL OR expiry_date >= ?)`,
      [zoneId, today]
    );

    const activePermits = permitCountRows[0].count;
    if (activePermits > 0) {
      return res.status(400).json({
        error: `Cannot delete zone: It currently holds ${activePermits} active permit(s). Please revoke or reassign permits first.`
      });
    }

    const [result] = await db.query('DELETE FROM parking_zones WHERE zone_id = ?', [zoneId]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Zone not found' });
    res.json({ message: 'Zone deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Zone Capacity Check Endpoint for Client-Side Dynamic Warnings
app.get('/api/zones/:id/capacity', async (req, res) => {
  try {
    await syncExpiredPermits();
    const zoneId = parseInt(req.params.id, 10);
    const today = getTodayString();

    const [zoneRows] = await getDB().query('SELECT * FROM parking_zones WHERE zone_id = ?', [zoneId]);
    if (zoneRows.length === 0) return res.status(404).json({ error: 'Zone not found' });
    const zone = zoneRows[0];

    const [countRows] = await getDB().query(
      `SELECT COUNT(*) AS count
       FROM permits
       WHERE zone_id = ?
         AND permit_status = 'ACTIVE'
         AND (expiry_date IS NULL OR expiry_date >= ?)`,
      [zoneId, today]
    );

    const activeCount = countRows[0].count;
    const cap = parseInt(zone.capacity, 10) || 1;
    const freeSlots = Math.max(0, cap - activeCount);

    res.json({
      zone_id: zoneId,
      zone_name: zone.zone_name,
      capacity: cap,
      active_count: activeCount,
      free_slots: freeSlots,
      has_space: freeSlots > 0,
      permit_fee: parseFloat(zone.permit_fee) || 0
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// 5. PERMITS & BUSINESS RULES API
// -------------------------------------------------------------
app.get('/api/permits', async (req, res) => {
  try {
    await syncExpiredPermits();
    const { q, status, zone_id, vehicle_id, date_from, date_to } = req.query;
    const queryStr = q ? q.trim() : '';
    const searchParam = `%${queryStr}%`;

    const statusParam = status || null;
    const zoneIdParam = zone_id ? parseInt(zone_id, 10) : null;
    const vehicleIdParam = vehicle_id ? parseInt(vehicle_id, 10) : null;
    const dateFromParam = date_from || null;
    const dateToParam = date_to || null;

    const sql = `
      SELECT
        p.*,
        COALESCE(v.registration_number, CONCAT('Vehicle #', p.vehicle_id)) AS registration_number,
        COALESCE(v.vehicle_type, '-') AS vehicle_type,
        COALESCE(v.model, 'Unlinked Vehicle') AS model,
        COALESCE(o.owner_id, 0) AS owner_id,
        COALESCE(o.owner_name, 'Unlinked Owner') AS owner_name,
        COALESCE(o.phone_number, '') AS phone_number,
        COALESCE(o.email, '') AS email,
        COALESCE(o.address, '') AS address,
        COALESCE(z.zone_name, CONCAT('Zone #', p.zone_id)) AS zone_name,
        COALESCE(z.location, '-') AS location,
        COALESCE(z.permit_fee, 0) AS permit_fee
      FROM permits p
      LEFT JOIN vehicles v ON p.vehicle_id = v.vehicle_id
      LEFT JOIN owners o ON v.owner_id = o.owner_id
      LEFT JOIN parking_zones z ON p.zone_id = z.zone_id
      WHERE (? IS NULL OR p.permit_status = ?)
        AND (? IS NULL OR p.zone_id = ?)
        AND (? IS NULL OR p.vehicle_id = ?)
        AND (? IS NULL OR p.application_date >= ?)
        AND (? IS NULL OR p.application_date <= ?)
        AND (? = '' OR CAST(p.permit_id AS CHAR) = ? OR COALESCE(v.registration_number, '') LIKE ? OR COALESCE(o.owner_name, '') LIKE ? OR COALESCE(o.phone_number, '') LIKE ? OR COALESCE(o.email, '') LIKE ? OR COALESCE(z.zone_name, '') LIKE ?)
      ORDER BY p.permit_id ASC
    `;

    const permits = await query(sql, [
      statusParam, statusParam,
      zoneIdParam, zoneIdParam,
      vehicleIdParam, vehicleIdParam,
      dateFromParam, dateFromParam,
      dateToParam, dateToParam,
      queryStr, queryStr, searchParam, searchParam, searchParam, searchParam, searchParam
    ]);

    const formattedPermits = permits.map(p => ({
      ...p,
      permit_fee: parseFloat(p.permit_fee) || 0
    }));

    res.json(formattedPermits);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Single Permit Detailed View & Pass Card Data
app.get('/api/permits/:id', async (req, res) => {
  try {
    await syncExpiredPermits();
    const permitId = parseInt(req.params.id, 10);

    const sql = `
      SELECT
        p.*,
        COALESCE(v.registration_number, CONCAT('Vehicle #', p.vehicle_id)) AS registration_number,
        COALESCE(v.vehicle_type, '-') AS vehicle_type,
        COALESCE(v.model, 'Unlinked Vehicle') AS model,
        COALESCE(o.owner_id, 0) AS owner_id,
        COALESCE(o.owner_name, 'Unlinked Owner') AS owner_name,
        COALESCE(o.phone_number, '') AS phone_number,
        COALESCE(o.email, '') AS email,
        COALESCE(o.address, '') AS address,
        COALESCE(z.zone_name, CONCAT('Zone #', p.zone_id)) AS zone_name,
        COALESCE(z.location, '-') AS location,
        COALESCE(z.permit_fee, 0) AS permit_fee
      FROM permits p
      LEFT JOIN vehicles v ON p.vehicle_id = v.vehicle_id
      LEFT JOIN owners o ON v.owner_id = o.owner_id
      LEFT JOIN parking_zones z ON p.zone_id = z.zone_id
      WHERE p.permit_id = ?
    `;

    const permits = await query(sql, [permitId]);
    if (permits.length === 0) return res.status(404).json({ error: 'Permit record not found' });
    const permit = {
      ...permits[0],
      permit_fee: parseFloat(permits[0].permit_fee) || 0
    };
    res.json(permit);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// CORE BUSINESS RULE: PERMIT APPLICATION PORTAL
// -------------------------------------------------------------
app.post('/api/permits/apply', async (req, res) => {
  try {
    await syncExpiredPermits();
    const db = getDB();
    const { vehicle_id, zone_id, remarks } = req.body;

    if (!vehicle_id || !zone_id) {
      return res.status(400).json({ error: 'Please select both a registered vehicle and a parking zone.' });
    }

    const vId = parseInt(vehicle_id, 10);
    const zId = parseInt(zone_id, 10);
    const today = getTodayString();

    const [vehicleRows] = await db.query('SELECT * FROM vehicles WHERE vehicle_id = ?', [vId]);
    if (vehicleRows.length === 0) return res.status(404).json({ error: 'Selected vehicle not found.' });
    const vehicle = vehicleRows[0];

    const [zoneRows] = await db.query('SELECT * FROM parking_zones WHERE zone_id = ?', [zId]);
    if (zoneRows.length === 0) return res.status(404).json({ error: 'Selected parking zone not found.' });
    const zone = zoneRows[0];

    // 1. BUSINESS RULE ENFORCEMENT: Single Active Permit Rule
    const [existingPermitRows] = await db.query(
      `SELECT p.*, z.zone_name
       FROM permits p
       JOIN parking_zones z ON p.zone_id = z.zone_id
       WHERE p.vehicle_id = ?
         AND p.permit_status = 'ACTIVE'
         AND (p.expiry_date IS NULL OR p.expiry_date >= ?)`,
      [vId, today]
    );

    if (existingPermitRows.length > 0) {
      const existing = existingPermitRows[0];
      return res.status(400).json({
        error: `Single Active Permit Policy Violation: Vehicle '${vehicle.registration_number}' already holds an ACTIVE permit (#${existing.permit_id} in '${existing.zone_name}') valid until ${existing.expiry_date}. System policy strictly prohibits more than one active permit per vehicle.`
      });
    }

    // 2. BUSINESS RULE ENFORCEMENT: Zone Capacity Enforcement
    const [countRows] = await db.query(
      `SELECT COUNT(*) AS count
       FROM permits
       WHERE zone_id = ?
         AND permit_status = 'ACTIVE'
         AND (expiry_date IS NULL OR expiry_date >= ?)`,
      [zId, today]
    );

    const activePermitsInZone = countRows[0].count;
    const cap = parseInt(zone.capacity, 10);
    if (activePermitsInZone >= cap) {
      return res.status(400).json({
        error: `Zone Capacity Violation: Parking Zone '${zone.zone_name}' is currently at full capacity (${cap}/${cap} bays occupied). No new applications can be accepted for this zone at this time.`
      });
    }

    // Create Permit in PENDING state
    const trimmedRemarks = remarks ? remarks.trim() : '';
    const [result] = await db.query(
      `INSERT INTO permits (vehicle_id, zone_id, application_date, permit_status, remarks)
       VALUES (?, ?, ?, 'PENDING', ?)`,
      [vId, zId, today, trimmedRemarks]
    );

    const permit_id = result.insertId;
    const newPermit = {
      permit_id,
      vehicle_id: vId,
      zone_id: zId,
      application_date: today,
      issue_date: null,
      expiry_date: null,
      permit_status: 'PENDING',
      remarks: trimmedRemarks,
      created_at: new Date(),
      updated_at: new Date()
    };

    res.status(201).json({
      message: `Permit application #${permit_id} submitted successfully! Status is PENDING administrator review.`,
      permit: newPermit
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// CORE BUSINESS RULE: ADMIN REVIEW - APPROVE PERMIT
// -------------------------------------------------------------
app.post('/api/permits/:id/approve', async (req, res) => {
  try {
    await syncExpiredPermits();
    const db = getDB();
    const permitId = parseInt(req.params.id, 10);
    const { issue_date, expiry_date, remarks } = req.body;

    const [permitRows] = await db.query('SELECT * FROM permits WHERE permit_id = ?', [permitId]);
    if (permitRows.length === 0) return res.status(404).json({ error: 'Permit application not found.' });
    const permit = permitRows[0];

    if (permit.permit_status !== 'PENDING') {
      return res.status(400).json({
        error: `Only PENDING applications can be approved. Current status: ${permit.permit_status}.`
      });
    }

    const today = getTodayString();
    const issDate = issue_date ? issue_date.trim() : today;
    const expDate = expiry_date ? expiry_date.trim() : null;

    if (!expDate) {
      return res.status(400).json({ error: 'Expiry date is mandatory for permit approval.' });
    }
    if (expDate <= issDate) {
      return res.status(400).json({ error: 'Invalid Validity Period: Expiry date must be later than the issue date.' });
    }

    // Re-verify Single Active Permit Rule
    const [existingActiveRows] = await db.query(
      `SELECT permit_id
       FROM permits
       WHERE permit_id != ?
         AND vehicle_id = ?
         AND permit_status = 'ACTIVE'
         AND (expiry_date IS NULL OR expiry_date >= ?)`,
      [permitId, permit.vehicle_id, today]
    );
    if (existingActiveRows.length > 0) {
      return res.status(400).json({
        error: `Approval Blocked: Vehicle already holds another ACTIVE permit (#${existingActiveRows[0].permit_id}).`
      });
    }

    // Re-verify Zone Capacity
    const [zoneRows] = await db.query('SELECT * FROM parking_zones WHERE zone_id = ?', [permit.zone_id]);
    if (zoneRows.length === 0) {
      return res.status(404).json({ error: 'Selected parking zone no longer exists.' });
    }
    const zone = zoneRows[0];

    const [countRows] = await db.query(
      `SELECT COUNT(*) AS count
       FROM permits
       WHERE permit_id != ?
         AND zone_id = ?
         AND permit_status = 'ACTIVE'
         AND (expiry_date IS NULL OR expiry_date >= ?)`,
      [permitId, permit.zone_id, today]
    );

    const activeCount = countRows[0].count;
    if (activeCount >= parseInt(zone.capacity, 10)) {
      return res.status(400).json({
        error: `Approval Blocked: Parking Zone '${zone.zone_name}' is currently at full capacity (${zone.capacity}/${zone.capacity}).`
      });
    }

    const updatedRemarks = remarks ? remarks.trim() : (permit.remarks || '');

    await db.query(
      `UPDATE permits
       SET permit_status = 'ACTIVE',
           issue_date = ?,
           expiry_date = ?,
           remarks = ?,
           updated_at = NOW()
       WHERE permit_id = ?`,
      [issDate, expDate, updatedRemarks, permitId]
    );

    res.json({
      message: `Permit #${permitId} has been APPROVED! Status is now ACTIVE through ${expDate}.`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// CORE BUSINESS RULE: ADMIN REVIEW - REJECT PERMIT
// -------------------------------------------------------------
app.post('/api/permits/:id/reject', async (req, res) => {
  try {
    const db = getDB();
    const permitId = parseInt(req.params.id, 10);
    const { rejection_reason } = req.body;

    const [permitRows] = await db.query('SELECT * FROM permits WHERE permit_id = ?', [permitId]);
    if (permitRows.length === 0) return res.status(404).json({ error: 'Permit application not found.' });
    const permit = permitRows[0];

    if (permit.permit_status !== 'PENDING') {
      return res.status(400).json({
        error: `Only PENDING permits can be rejected. Current status is ${permit.permit_status}.`
      });
    }

    if (!rejection_reason || !rejection_reason.trim()) {
      return res.status(400).json({ error: 'A rejection reason is mandatory when declining a permit request.' });
    }

    const recordedRemarks = `REJECTED: ${rejection_reason.trim()}`;
    await db.query(
      `UPDATE permits
       SET permit_status = 'REJECTED',
           remarks = ?,
           updated_at = NOW()
       WHERE permit_id = ?`,
      [recordedRemarks, permitId]
    );

    res.json({ message: `Permit application #${permitId} has been REJECTED.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// CORE BUSINESS RULE: ADMIN REVIEW - REVOKE ACTIVE PERMIT
// -------------------------------------------------------------
app.post('/api/permits/:id/revoke', async (req, res) => {
  try {
    const db = getDB();
    const permitId = parseInt(req.params.id, 10);
    const { revocation_reason } = req.body;

    const [permitRows] = await db.query('SELECT * FROM permits WHERE permit_id = ?', [permitId]);
    if (permitRows.length === 0) return res.status(404).json({ error: 'Permit record not found.' });
    const permit = permitRows[0];

    if (permit.permit_status !== 'ACTIVE') {
      return res.status(400).json({
        error: `Only ACTIVE permits can be revoked. Current status is ${permit.permit_status}.`
      });
    }

    if (!revocation_reason || !revocation_reason.trim()) {
      return res.status(400).json({ error: 'A revocation reason is required to revoke an active permit.' });
    }

    const today = getTodayString();
    const note = `REVOKED on ${today}: ${revocation_reason.trim()}`;
    const newRemarks = permit.remarks ? `${permit.remarks} | ${note}` : note;

    await db.query(
      `UPDATE permits
       SET permit_status = 'REVOKED',
           remarks = ?,
           updated_at = NOW()
       WHERE permit_id = ?`,
      [newRemarks, permitId]
    );

    res.json({ message: `Permit #${permitId} has been REVOKED. Parking spot has been restored to available.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// 6. DATABASE SEED / RESET API
// -------------------------------------------------------------
app.post('/api/seed/reset', async (req, res) => {
  try {
    const summary = await seedDatabase();
    res.json({
      message: 'Database reset and seeded successfully! Ready for MySQL Workbench inspection.',
      summary
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Fallback for HTML5 SPA navigation
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Server Initialization
async function startServer() {
  try {
    await connectDB();
    await syncExpiredPermits();

    app.listen(config.PORT, () => {
      console.log('='.repeat(70));
      console.log(` VEHICLE PARKING PERMIT REGISTRATION SYSTEM (HTML/CSS/JS + SQL)`);
      console.log(` Web Server running at: http://127.0.0.1:${config.PORT}`);
      console.log(` Connected to SQL DB:  ${config.DB_HOST}:${config.DB_PORT}/${config.DB_NAME}`);
      console.log(` SQL Management:       MySQL Workbench / CLI connected to ${config.DB_HOST}:${config.DB_PORT}`);
      console.log('='.repeat(70));
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
