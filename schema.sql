-- =============================================================
-- Vehicle Parking Permit Registration System - SQL Schema
-- Target Database: MySQL 8.0+ / MariaDB / Standard SQL
-- =============================================================

-- 1. Create and Select Database
CREATE DATABASE IF NOT EXISTS parking_permit_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE parking_permit_db;

-- 2. Owners Table
CREATE TABLE IF NOT EXISTS owners (
  owner_id INT AUTO_INCREMENT PRIMARY KEY,
  owner_name VARCHAR(150) NOT NULL,
  phone_number VARCHAR(50) NOT NULL,
  email VARCHAR(150) NOT NULL,
  address VARCHAR(255) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_owner_name (owner_name),
  INDEX idx_email (email)
) ENGINE=InnoDB;

-- 3. Vehicles Table
CREATE TABLE IF NOT EXISTS vehicles (
  vehicle_id INT AUTO_INCREMENT PRIMARY KEY,
  registration_number VARCHAR(50) NOT NULL UNIQUE,
  vehicle_type VARCHAR(50) NOT NULL,
  model VARCHAR(100) NOT NULL,
  owner_id INT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_reg_number (registration_number),
  INDEX idx_vehicle_owner (owner_id),
  CONSTRAINT fk_vehicle_owner
    FOREIGN KEY (owner_id) REFERENCES owners(owner_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 4. Parking Zones Table
CREATE TABLE IF NOT EXISTS parking_zones (
  zone_id INT AUTO_INCREMENT PRIMARY KEY,
  zone_name VARCHAR(150) NOT NULL,
  location VARCHAR(255) NOT NULL,
  capacity INT NOT NULL,
  permit_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_zone_name (zone_name)
) ENGINE=InnoDB;

-- 5. Permits Table (Core Business Entity)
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
  INDEX idx_permit_vehicle (vehicle_id),
  INDEX idx_permit_zone (zone_id),
  INDEX idx_permit_expiry (expiry_date),
  CONSTRAINT fk_permit_vehicle
    FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT fk_permit_zone
    FOREIGN KEY (zone_id) REFERENCES parking_zones(zone_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =============================================================
-- Initial Sample Seed Records (Standard SQL Inserts)
-- =============================================================

SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE permits;
TRUNCATE TABLE vehicles;
TRUNCATE TABLE parking_zones;
TRUNCATE TABLE owners;
SET FOREIGN_KEY_CHECKS = 1;

-- Seed Owners
INSERT INTO owners (owner_id, owner_name, phone_number, email, address) VALUES
(1, 'Prashant Gokak', '+91.134567891', 'prashantgokak@gmail.com', '742 Evergreen Terrace, Hubballi'),
(2, 'Sophia Ramirez', '+1-555-014-9923', 'sophia.ramirez@example.com', '1204 Elm Boulevard, Suite 3B, Chicago, IL'),
(3, 'David Chen', '+1-555-018-7744', 'david.chen@example.com', '88 Orchard Way, Naperville, IL'),
(4, 'Fatima Al-Mansoor', '+1-555-012-3388', 'fatima.mansoor@example.com', '305 Lakeview Heights, Evanston, IL'),
(5, 'Marcus Johnson', '+1-555-017-5512', 'marcus.j@example.com', '510 Michigan Avenue, Apt 14D, Chicago, IL');

-- Seed Vehicles
INSERT INTO vehicles (vehicle_id, registration_number, vehicle_type, model, owner_id) VALUES
(1, 'IL-789-WXZ', 'Sedan', 'Toyota Camry 2023', 1),
(2, 'IL-442-KVB', 'Electric Vehicle', 'Tesla Model 3 2024', 1),
(3, 'IL-910-QWE', 'SUV', 'Honda CR-V 2022', 2),
(4, 'IL-338-PLM', 'Motorcycle', 'Yamaha MT-07 2023', 3),
(5, 'IL-551-ZZR', 'Sedan', 'BMW 330i 2023', 3),
(6, 'IL-204-TRK', 'Truck', 'Ford F-150 2021', 4),
(7, 'IL-678-VAN', 'Van', 'Toyota Sienna 2022', 5),
(8, 'IL-112-HYB', 'SUV', 'Toyota RAV4 Hybrid 2024', 5);

-- Seed Parking Zones
INSERT INTO parking_zones (zone_id, zone_name, location, capacity, permit_fee) VALUES
(1, 'Inorbit Mall Hubballi', 'Building 4, North Campus (Covered Multi-Level)', 3, 150.00),
(2, 'U Mall hubballi', 'East Wing Tech Courtyard', 25, 75.00),
(3, 'Stellar Mall  Hubballi', 'Central Tower Underground Level B1', 10, 220.00),
(4, 'DMart - Hubballi', 'South Perimeter Gate 2', 50, 45.00);

-- Seed Permits
INSERT INTO permits (permit_id, vehicle_id, zone_id, application_date, issue_date, expiry_date, permit_status, remarks) VALUES
(1, 1, 1, '2026-10-26', '2026-10-28', '2027-04-26', 'ACTIVE', 'Approved for 6-month faculty term'),
(2, 3, 1, '2026-11-05', '2026-11-07', '2027-02-05', 'ACTIVE', 'Quarterly resident permit approved'),
(3, 4, 2, '2026-11-10', '2026-11-11', '2027-01-10', 'ACTIVE', 'Motorcycle bay designated'),
(4, 2, 1, '2026-11-14', NULL, NULL, 'PENDING', 'Staff request for secondary electric vehicle'),
(5, 6, 2, '2026-11-15', NULL, NULL, 'PENDING', 'Contractor vehicle access request'),
(6, 7, 3, '2026-10-31', NULL, NULL, 'REJECTED', 'REJECTED: Oversized commercial van not permitted in Underground Level B1'),
(7, 5, 2, '2026-07-18', '2026-07-20', '2026-10-18', 'EXPIRED', 'Term permit expired on schedule [System: Expired on schedule]'),
(8, 8, 4, '2026-10-06', '2026-10-08', '2027-01-04', 'REVOKED', 'REVOKED: Unauthorized overnight trailer parking');
