// Automated Test Suite for Vehicle Parking Permit Registration System
// Verifies all core business rules & SQL database integration

const http = require('http');
const { app } = require('./server');
const { connectDB, getDB, syncExpiredPermits } = require('./db');
const { seedDatabase } = require('./seed');

let server = null;
const TEST_PORT = 5055;

function makeRequest(method, path, data = null) {
  return new Promise((resolve, reject) => {
    const payload = data ? JSON.stringify(data) : null;
    const options = {
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {})
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve({ status: res.statusCode, data: parsed, headers: res.headers });
        } catch (e) {
          resolve({ status: res.statusCode, raw: body, headers: res.headers });
        }
      });
    });

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  console.log('\n--- Starting JavaScript & SQL Test Suite ---');

  // 1. Connect to SQL Database
  await connectDB();
  console.log('[1/10] Connected to SQL database successfully.');

  // 2. Seed database
  await seedDatabase();
  console.log('[2/10] Database reset & seeded with sample data.');

  // 3. Start test HTTP server
  server = app.listen(TEST_PORT);
  console.log(`[3/10] Test server listening on port ${TEST_PORT}.`);

  try {
    // ---------------------------------------------------------
    // TEST 1: Owners API & Creation
    // ---------------------------------------------------------
    const createOwnerRes = await makeRequest('POST', '/api/owners', {
      owner_name: 'Test JS Owner',
      phone_number: '+1-555-999-0000',
      email: 'test.js.owner@example.com',
      address: '123 JavaScript Blvd, Tech City'
    });
    if (createOwnerRes.status !== 201) throw new Error(`Owner creation failed: ${JSON.stringify(createOwnerRes)}`);
    const newOwnerId = createOwnerRes.data.owner_id;
    console.log(' [PASS] Owner created with ID:', newOwnerId);

    // ---------------------------------------------------------
    // TEST 2: Vehicles API & Duplicate Plate Check
    // ---------------------------------------------------------
    const createVehicleRes = await makeRequest('POST', '/api/vehicles', {
      registration_number: 'JS-TEST-100',
      vehicle_type: 'Sedan',
      model: 'Tesla Model S Plaid',
      owner_id: newOwnerId
    });
    if (createVehicleRes.status !== 201) throw new Error(`Vehicle creation failed: ${JSON.stringify(createVehicleRes)}`);
    const newVehicleId = createVehicleRes.data.vehicle_id;
    console.log(' [PASS] Vehicle created with ID:', newVehicleId);

    // Test duplicate registration plate rejection
    const dupVehicleRes = await makeRequest('POST', '/api/vehicles', {
      registration_number: 'JS-TEST-100',
      vehicle_type: 'Sedan',
      model: 'Duplicate Vehicle',
      owner_id: newOwnerId
    });
    if (dupVehicleRes.status !== 400) throw new Error('Duplicate vehicle plate was not blocked!');
    console.log(' [PASS] Duplicate vehicle license plate blocked correctly (HTTP 400).');

    // ---------------------------------------------------------
    // TEST 3: Parking Zone Creation with Capacity = 1
    // ---------------------------------------------------------
    const createZoneRes = await makeRequest('POST', '/api/zones', {
      zone_name: 'JS Micro Test Zone',
      location: 'West Campus Rooftop',
      capacity: 1,
      permit_fee: 99.00
    });
    if (createZoneRes.status !== 201) throw new Error(`Zone creation failed: ${JSON.stringify(createZoneRes)}`);
    const testZoneId = createZoneRes.data.zone_id;

    // Check capacity API
    const capRes = await makeRequest('GET', `/api/zones/${testZoneId}/capacity`);
    if (capRes.data.free_slots !== 1 || !capRes.data.has_space) {
      throw new Error('Initial zone capacity mismatch');
    }
    console.log(' [PASS] Zone created and initial capacity verified (1 free bay).');

    // ---------------------------------------------------------
    // TEST 4: Permit Application & PENDING state
    // ---------------------------------------------------------
    const applyRes = await makeRequest('POST', '/api/permits/apply', {
      vehicle_id: newVehicleId,
      zone_id: testZoneId,
      remarks: 'Automated test application'
    });
    if (applyRes.status !== 201) throw new Error(`Permit application failed: ${JSON.stringify(applyRes)}`);
    const testPermitId = applyRes.data.permit.permit_id;
    if (applyRes.data.permit.permit_status !== 'PENDING') throw new Error('Initial status must be PENDING');
    console.log(' [PASS] Permit created in PENDING status (#', testPermitId, ').');

    // ---------------------------------------------------------
    // TEST 5: Admin Approval -> ACTIVE
    // ---------------------------------------------------------
    const today = new Date().toISOString().split('T')[0];
    const expiry = new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0];

    const approveRes = await makeRequest('POST', `/api/permits/${testPermitId}/approve`, {
      issue_date: today,
      expiry_date: expiry,
      remarks: 'Approved by test engine'
    });
    if (approveRes.status !== 200) throw new Error(`Approval failed: ${JSON.stringify(approveRes)}`);

    const permitCheck = await makeRequest('GET', `/api/permits/${testPermitId}`);
    if (permitCheck.data.permit_status !== 'ACTIVE') throw new Error('Status not updated to ACTIVE');
    console.log(' [PASS] Permit approved and transitioned to ACTIVE.');

    // ---------------------------------------------------------
    // TEST 6: Single Active Permit Rule Enforcement
    // ---------------------------------------------------------
    const secondApplyRes = await makeRequest('POST', '/api/permits/apply', {
      vehicle_id: newVehicleId,
      zone_id: 2,
      remarks: 'Violation attempt'
    });
    if (secondApplyRes.status !== 400) throw new Error('Single Active Permit Rule failed: Second permit was not blocked!');
    console.log(' [PASS] Single Active Permit Rule successfully blocked duplicate active permit:', secondApplyRes.data.error);

    // ---------------------------------------------------------
    // TEST 7: Zone Capacity Rule Enforcement on Full Zone
    // ---------------------------------------------------------
    const v2Res = await makeRequest('POST', '/api/vehicles', {
      registration_number: 'JS-TEST-200',
      vehicle_type: 'SUV',
      model: 'Rivian R1S',
      owner_id: newOwnerId
    });
    const v2Id = v2Res.data.vehicle_id;

    const fullZoneApplyRes = await makeRequest('POST', '/api/permits/apply', {
      vehicle_id: v2Id,
      zone_id: testZoneId,
      remarks: 'Attempt into full zone'
    });
    if (fullZoneApplyRes.status !== 400) throw new Error('Zone capacity rule failed: Full zone application not blocked!');
    console.log(' [PASS] Zone Capacity Rule successfully blocked application into full zone:', fullZoneApplyRes.data.error);

    // ---------------------------------------------------------
    // TEST 8: Permit Revocation & Instant Capacity Restoration
    // ---------------------------------------------------------
    const revokeRes = await makeRequest('POST', `/api/permits/${testPermitId}/revoke`, {
      revocation_reason: 'Testing permit revocation and bay recovery'
    });
    if (revokeRes.status !== 200) throw new Error('Revocation failed');

    const capAfterRevoke = await makeRequest('GET', `/api/zones/${testZoneId}/capacity`);
    if (capAfterRevoke.data.free_slots !== 1 || !capAfterRevoke.data.has_space) {
      throw new Error('Capacity was not restored after permit revocation!');
    }
    console.log(' [PASS] Permit revoked and parking bay capacity restored immediately.');

    // ---------------------------------------------------------
    // TEST 9: Automated Expiry Status Derivation
    // ---------------------------------------------------------
    const db = getDB();
    const pastExpiry = new Date(Date.now() - 5 * 86400000).toISOString().split('T')[0];
    await db.query(
      `INSERT INTO permits (permit_id, vehicle_id, zone_id, application_date, issue_date, expiry_date, permit_status)
       VALUES (9999, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [v2Id, testZoneId, pastExpiry, pastExpiry, pastExpiry]
    );

    const expiredCount = await syncExpiredPermits();
    if (expiredCount < 1) throw new Error('Auto-expiration failed to catch past permit');

    const [expiredRows] = await db.query('SELECT * FROM permits WHERE permit_id = 9999');
    if (!expiredRows.length || expiredRows[0].permit_status !== 'EXPIRED') {
      throw new Error('Permit was not marked EXPIRED');
    }
    console.log(' [PASS] Status Derivation Engine automatically expired past active permit.');

    // ---------------------------------------------------------
    // TEST 10: Verify Static Frontend & HTML/CSS/JS Delivery
    // ---------------------------------------------------------
    const indexRes = await makeRequest('GET', '/');
    if (indexRes.status !== 200 || !indexRes.raw.includes('ParkPermit')) {
      throw new Error('Frontend index.html failed to serve correctly');
    }

    const cssRes = await makeRequest('GET', '/css/style.css');
    if (cssRes.status !== 200) throw new Error('CSS file failed to serve');

    const jsRes = await makeRequest('GET', '/js/app.js');
    if (jsRes.status !== 200) throw new Error('Frontend JS failed to serve');

    console.log(' [PASS] HTML5, CSS3, and JavaScript frontend files served with HTTP 200.');

    console.log('\n======================================================');
    console.log(' ALL 10 JAVASCRIPT & SQL TESTS PASSED SUCCESSFULLY!');
    console.log('======================================================\n');
  } finally {
    if (server) server.close();
  }
}

if (require.main === module) {
  runTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('\n[TEST FAILED]', err.message);
      if (server) server.close();
      process.exit(1);
    });
}

module.exports = { runTests };
