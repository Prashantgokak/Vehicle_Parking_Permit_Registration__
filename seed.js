// Seed Script for SQL Database (Compatible with MySQL Workbench / SQL CLI)
const { connectDB, getDB } = require('./db');

function formatDate(date) {
  return date.toISOString().split('T')[0];
}

async function seedDatabase() {
  await connectDB();
  const db = getDB();
  console.log('[Seed] Clearing existing records in SQL database (parking_permit_db)...');

  await db.query('SET FOREIGN_KEY_CHECKS = 0');
  await db.query('TRUNCATE TABLE permits');
  await db.query('TRUNCATE TABLE vehicles');
  await db.query('TRUNCATE TABLE parking_zones');
  await db.query('TRUNCATE TABLE owners');
  await db.query('SET FOREIGN_KEY_CHECKS = 1');

  console.log('[Seed] Seeding Owners...');
  const ownersData = [
    [1, 'Prashant Gokak', '+91.134567891', 'prashantgokak@gmail.com', '742 Evergreen Terrace, Hubballi'],
    [2, 'Sophia Ramirez', '+1-555-014-9923', 'sophia.ramirez@example.com', '1204 Elm Boulevard, Suite 3B, Chicago, IL'],
    [3, 'David Chen', '+1-555-018-7744', 'david.chen@example.com', '88 Orchard Way, Naperville, IL'],
    [4, 'Fatima Al-Mansoor', '+1-555-012-3388', 'fatima.mansoor@example.com', '305 Lakeview Heights, Evanston, IL'],
    [5, 'Marcus Johnson', '+1-555-017-5512', 'marcus.j@example.com', '510 Michigan Avenue, Apt 14D, Chicago, IL']
  ];
  for (const row of ownersData) {
    await db.query(
      'INSERT INTO owners (owner_id, owner_name, phone_number, email, address) VALUES (?, ?, ?, ?, ?)',
      row
    );
  }

  console.log('[Seed] Seeding Vehicles...');
  const vehiclesData = [
    [1, 'IL-789-WXZ', 'Sedan', 'Toyota Camry 2023', 1],
    [2, 'IL-442-KVB', 'Electric Vehicle', 'Tesla Model 3 2024', 1],
    [3, 'IL-910-QWE', 'SUV', 'Honda CR-V 2022', 2],
    [4, 'IL-338-PLM', 'Motorcycle', 'Yamaha MT-07 2023', 3],
    [5, 'IL-551-ZZR', 'Sedan', 'BMW 330i 2023', 3],
    [6, 'IL-204-TRK', 'Truck', 'Ford F-150 2021', 4],
    [7, 'IL-678-VAN', 'Van', 'Toyota Sienna 2022', 5],
    [8, 'IL-112-HYB', 'SUV', 'Toyota RAV4 Hybrid 2024', 5]
  ];
  for (const row of vehiclesData) {
    await db.query(
      'INSERT INTO vehicles (vehicle_id, registration_number, vehicle_type, model, owner_id) VALUES (?, ?, ?, ?, ?)',
      row
    );
  }

  console.log('[Seed] Seeding Parking Zones...');
  const zonesData = [
    [1, 'Inorbit Mall Hubballi', 'Building 4, North Campus (Covered Multi-Level)', 3, 150.00],
    [2, 'U Mall hubballi', 'East Wing Tech Courtyard', 25, 75.00],
    [3, 'Stellar Mall  Hubballi', 'Central Tower Underground Level B1', 10, 220.00],
    [4, 'DMart - Hubballi', 'South Perimeter Gate 2', 50, 45.00]
  ];
  for (const row of zonesData) {
    await db.query(
      'INSERT INTO parking_zones (zone_id, zone_name, location, capacity, permit_fee) VALUES (?, ?, ?, ?, ?)',
      row
    );
  }

  console.log('[Seed] Seeding Permits...');
  const now = new Date();
  const pastDays = (d) => new Date(now.getTime() - d * 86400000);
  const futureDays = (d) => new Date(now.getTime() + d * 86400000);

  const permitsData = [
    // 1. ACTIVE permit in Zone A (Vehicle 1)
    [1, 1, 1, formatDate(pastDays(20)), formatDate(pastDays(18)), formatDate(futureDays(162)), 'ACTIVE', 'Approved for 6-month faculty term'],
    // 2. ACTIVE permit in Zone A (Vehicle 3)
    [2, 3, 1, formatDate(pastDays(10)), formatDate(pastDays(8)), formatDate(futureDays(82)), 'ACTIVE', 'Quarterly resident permit approved'],
    // 3. ACTIVE permit in Zone B (Vehicle 4)
    [3, 4, 2, formatDate(pastDays(5)), formatDate(pastDays(4)), formatDate(futureDays(56)), 'ACTIVE', 'Motorcycle bay designated'],
    // 4. PENDING application in Zone A (Vehicle 2)
    [4, 2, 1, formatDate(pastDays(1)), null, null, 'PENDING', 'Staff request for secondary electric vehicle'],
    // 5. PENDING application in Zone B (Vehicle 6)
    [5, 6, 2, formatDate(now), null, null, 'PENDING', 'Contractor vehicle access request'],
    // 6. REJECTED permit in Zone C (Vehicle 7)
    [6, 7, 3, formatDate(pastDays(15)), null, null, 'REJECTED', 'REJECTED: Oversized commercial van not permitted in Underground Level B1'],
    // 7. EXPIRED permit in Zone B (Vehicle 5)
    [7, 5, 2, formatDate(pastDays(120)), formatDate(pastDays(118)), formatDate(pastDays(28)), 'EXPIRED', 'Term permit expired on schedule [System: Expired on schedule]'],
    // 8. REVOKED permit in Zone D (Vehicle 8)
    [8, 8, 4, formatDate(pastDays(40)), formatDate(pastDays(38)), formatDate(futureDays(50)), 'REVOKED', 'REVOKED: Unauthorized overnight trailer parking']
  ];

  for (const row of permitsData) {
    await db.query(
      'INSERT INTO permits (permit_id, vehicle_id, zone_id, application_date, issue_date, expiry_date, permit_status, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      row
    );
  }

  console.log('[Seed] SQL Database seeded successfully! Ready for SQL visualization.');
  return { owners: 5, vehicles: 8, zones: 4, permits: 8 };
}

if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed Error]', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
