// SQL Database Connection & Helper Functions (MySQL 8.0+)
const mysql = require('mysql2/promise');
const config = require('./config');

let pool = null;

async function connectDB() {
  if (pool) return pool;

  try {
    // 1. Ensure database exists
    const tempConnection = await mysql.createConnection({
      host: config.DB_HOST,
      port: config.DB_PORT,
      user: config.DB_USER,
      password: config.DB_PASSWORD
    });
    await tempConnection.query(
      `CREATE DATABASE IF NOT EXISTS \`${config.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await tempConnection.end();

    // 2. Create connection pool
    pool = mysql.createPool({
      host: config.DB_HOST,
      port: config.DB_PORT,
      user: config.DB_USER,
      password: config.DB_PASSWORD,
      database: config.DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      dateStrings: true,
      decimalNumbers: true
    });

    console.log(`[SQL DB] Connected to database "${config.DB_NAME}" at ${config.DB_HOST}:${config.DB_PORT} as user "${config.DB_USER}"`);

    // 3. Create schema tables if not exist
    await pool.query(`
      CREATE TABLE IF NOT EXISTS owners (
        owner_id INT AUTO_INCREMENT PRIMARY KEY,
        owner_name VARCHAR(150) NOT NULL,
        phone_number VARCHAR(50) NOT NULL,
        email VARCHAR(150) NOT NULL,
        address VARCHAR(255) NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS vehicles (
        vehicle_id INT AUTO_INCREMENT PRIMARY KEY,
        registration_number VARCHAR(50) NOT NULL UNIQUE,
        vehicle_type VARCHAR(50) NOT NULL,
        model VARCHAR(100) NOT NULL,
        owner_id INT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (owner_id) REFERENCES owners(owner_id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS parking_zones (
        zone_id INT AUTO_INCREMENT PRIMARY KEY,
        zone_name VARCHAR(150) NOT NULL,
        location VARCHAR(255) NOT NULL,
        capacity INT NOT NULL,
        permit_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS permits (
        permit_id INT AUTO_INCREMENT PRIMARY KEY,
        vehicle_id INT NOT NULL,
        zone_id INT NOT NULL,
        application_date VARCHAR(20) NOT NULL,
        issue_date VARCHAR(20) DEFAULT NULL,
        expiry_date VARCHAR(20) DEFAULT NULL,
        permit_status ENUM('PENDING', 'ACTIVE', 'REJECTED', 'EXPIRED', 'REVOKED') NOT NULL DEFAULT 'PENDING',
        remarks TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_permit_status (permit_status),
        INDEX idx_vehicle_id (vehicle_id),
        INDEX idx_zone_id (zone_id),
        INDEX idx_expiry_date (expiry_date),
        FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE CASCADE,
        FOREIGN KEY (zone_id) REFERENCES parking_zones(zone_id) ON DELETE RESTRICT
      ) ENGINE=InnoDB;
    `);

    return pool;
  } catch (error) {
    console.error('[MySQL] Connection error:', error.message);
    throw error;
  }
}

function getDB() {
  if (!pool) {
    throw new Error('Database not initialized. Call connectDB() first.');
  }
  return pool;
}

async function query(sql, params = []) {
  const db = getDB();
  const [rows] = await db.query(sql, params);
  return rows;
}

// Business Rule: Automated Permit Lifecycle & Status Derivation
// Systematically updates ACTIVE permits with past expiry dates to EXPIRED
async function syncExpiredPermits() {
  try {
    const db = getDB();
    const todayStr = new Date().toISOString().split('T')[0];

    const [result] = await db.query(
      `UPDATE permits
       SET permit_status = 'EXPIRED',
           remarks = CONCAT(IFNULL(remarks, ''), ' [System: Expired on ', ?, ']'),
           updated_at = NOW()
       WHERE permit_status = 'ACTIVE'
         AND expiry_date IS NOT NULL
         AND expiry_date < ?`,
      [todayStr, todayStr]
    );

    if (result && result.affectedRows > 0) {
      console.log(`[Lifecycle Sync] Automatically expired ${result.affectedRows} permit(s).`);
    }
    return result ? result.affectedRows : 0;
  } catch (err) {
    console.error('[Lifecycle Sync] Error expiring permits:', err.message);
    return 0;
  }
}

module.exports = {
  connectDB,
  getDB,
  query,
  syncExpiredPermits
};
