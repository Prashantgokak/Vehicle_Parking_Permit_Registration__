/**
 * In-Browser Mock Database & API Fallback for Vehicle Parking Permit Registration System
 * Enables 100% interactive functionality on GitHub Pages, offline static hosts,
 * or when the Node.js / MySQL backend is not running.
 */
(function () {
  const isStaticHost =
    window.location.hostname.endsWith('github.io') ||
    window.location.protocol === 'file:' ||
    window.location.port === '' ||
    window.location.hostname === 'localhost' && window.location.port !== '5000';

  let activeMode = isStaticHost ? 'mock' : 'detect';

  const STORAGE_KEY = 'park_permit_sys_db_v1';

  function getTodayString() {
    return new Date().toISOString().split('T')[0];
  }

  function getInitialData() {
    const today = new Date();
    const pastDays = (d) => new Date(today.getTime() - d * 86400000).toISOString().split('T')[0];
    const futureDays = (d) => new Date(today.getTime() + d * 86400000).toISOString().split('T')[0];

    const owners = [
      { owner_id: 1, owner_name: 'Prashant Gokak', phone_number: '+91.134567891', email: 'prashantgokak@gmail.com', address: '742 Evergreen Terrace, Hubballi', created_at: pastDays(60) },
      { owner_id: 2, owner_name: 'Sophia Ramirez', phone_number: '+1-555-014-9923', email: 'sophia.ramirez@example.com', address: '1204 Elm Boulevard, Suite 3B, Chicago, IL', created_at: pastDays(45) },
      { owner_id: 3, owner_name: 'David Chen', phone_number: '+1-555-018-7744', email: 'david.chen@example.com', address: '88 Orchard Way, Naperville, IL', created_at: pastDays(30) },
      { owner_id: 4, owner_name: 'Fatima Al-Mansoor', phone_number: '+1-555-012-3388', email: 'fatima.mansoor@example.com', address: '305 Lakeview Heights, Evanston, IL', created_at: pastDays(25) },
      { owner_id: 5, owner_name: 'Marcus Johnson', phone_number: '+1-555-017-5512', email: 'marcus.j@example.com', address: '510 Michigan Avenue, Apt 14D, Chicago, IL', created_at: pastDays(20) }
    ];

    const vehicles = [
      { vehicle_id: 1, registration_number: 'IL-789-WXZ', vehicle_type: 'Sedan', model: 'Toyota Camry 2023', owner_id: 1 },
      { vehicle_id: 2, registration_number: 'IL-442-KVB', vehicle_type: 'Electric Vehicle', model: 'Tesla Model 3 2024', owner_id: 1 },
      { vehicle_id: 3, registration_number: 'IL-910-QWE', vehicle_type: 'SUV', model: 'Honda CR-V 2022', owner_id: 2 },
      { vehicle_id: 4, registration_number: 'IL-338-PLM', vehicle_type: 'Motorcycle', model: 'Yamaha MT-07 2023', owner_id: 3 },
      { vehicle_id: 5, registration_number: 'IL-551-ZZR', vehicle_type: 'Sedan', model: 'BMW 330i 2023', owner_id: 3 },
      { vehicle_id: 6, registration_number: 'IL-204-TRK', vehicle_type: 'Truck', model: 'Ford F-150 2021', owner_id: 4 },
      { vehicle_id: 7, registration_number: 'IL-678-VAN', vehicle_type: 'Van', model: 'Toyota Sienna 2022', owner_id: 5 },
      { vehicle_id: 8, registration_number: 'IL-112-HYB', vehicle_type: 'SUV', model: 'Toyota RAV4 Hybrid 2024', owner_id: 5 }
    ];

    const zones = [
      { zone_id: 1, zone_name: 'Inorbit Mall Hubballi', location: 'Building 4, North Campus (Covered Multi-Level)', capacity: 3, permit_fee: 150.00 },
      { zone_id: 2, zone_name: 'U Mall hubballi', location: 'East Wing Tech Courtyard', capacity: 25, permit_fee: 75.00 },
      { zone_id: 3, zone_name: 'Stellar Mall  Hubballi', location: 'Central Tower Underground Level B1', capacity: 10, permit_fee: 220.00 },
      { zone_id: 4, zone_name: 'DMart - Hubballi', location: 'South Perimeter Gate 2', capacity: 50, permit_fee: 45.00 }
    ];

    const permits = [
      { permit_id: 1, vehicle_id: 1, zone_id: 1, application_date: pastDays(20), issue_date: pastDays(18), expiry_date: futureDays(162), permit_status: 'ACTIVE', remarks: 'Approved for 6-month faculty term' },
      { permit_id: 2, vehicle_id: 3, zone_id: 1, application_date: pastDays(10), issue_date: pastDays(8), expiry_date: futureDays(82), permit_status: 'ACTIVE', remarks: 'Quarterly resident permit approved' },
      { permit_id: 3, vehicle_id: 4, zone_id: 2, application_date: pastDays(5), issue_date: pastDays(4), expiry_date: futureDays(56), permit_status: 'ACTIVE', remarks: 'Motorcycle bay designated' },
      { permit_id: 4, vehicle_id: 2, zone_id: 1, application_date: pastDays(1), issue_date: null, expiry_date: null, permit_status: 'PENDING', remarks: 'Staff request for secondary electric vehicle' },
      { permit_id: 5, vehicle_id: 6, zone_id: 2, application_date: getTodayString(), issue_date: null, expiry_date: null, permit_status: 'PENDING', remarks: 'Contractor vehicle access request' },
      { permit_id: 6, vehicle_id: 7, zone_id: 3, application_date: pastDays(15), issue_date: null, expiry_date: null, permit_status: 'REJECTED', remarks: 'REJECTED: Oversized commercial van not permitted in Underground Level B1' },
      { permit_id: 7, vehicle_id: 5, zone_id: 2, application_date: pastDays(120), issue_date: pastDays(118), expiry_date: pastDays(28), permit_status: 'EXPIRED', remarks: 'Term permit expired on schedule [System: Expired on schedule]' },
      { permit_id: 8, vehicle_id: 8, zone_id: 4, application_date: pastDays(40), issue_date: pastDays(38), expiry_date: futureDays(50), permit_status: 'REVOKED', remarks: 'REVOKED: Unauthorized overnight trailer parking' }
    ];

    return { owners, vehicles, zones, permits };
  }

  function getDB() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Error reading localStorage DB:', e);
    }
    const initial = getInitialData();
    saveDB(initial);
    return initial;
  }

  function saveDB(db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (e) {
      console.warn('Error saving to localStorage:', e);
    }
  }

  function syncExpiredPermits(db) {
    const today = getTodayString();
    let changed = false;
    db.permits.forEach(p => {
      if (p.permit_status === 'ACTIVE' && p.expiry_date && p.expiry_date < today) {
        p.permit_status = 'EXPIRED';
        p.remarks = (p.remarks || '') + ' [System: Expired on schedule]';
        changed = true;
      }
    });
    if (changed) saveDB(db);
  }

  function updateBadgeIndicator(isMock) {
    const badge = document.querySelector('.brand-badge');
    if (badge) {
      if (isMock) {
        badge.innerHTML = '&#9889; Demo In-Browser DB';
        badge.title = 'Running in client-side interactive storage mode (No backend required)';
        badge.style.background = '#e0f2fe';
        badge.style.color = '#0284c7';
      } else {
        badge.innerHTML = '&#128279; SQL Database';
        badge.title = 'Connected to SQL Database (MySQL via port 3306)';
      }
    }
  }

  function createJsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: {
        'Content-Type': 'application/json',
        'X-Mock-Database': 'true'
      }
    });
  }

  function handleMockRequest(url, options = {}) {
    const db = getDB();
    syncExpiredPermits(db);

    const parsedUrl = new URL(url, window.location.href);
    const path = parsedUrl.pathname;
    const method = (options.method || 'GET').toUpperCase();
    const params = parsedUrl.searchParams;
    let body = {};

    if (options.body && typeof options.body === 'string') {
      try {
        body = JSON.parse(options.body);
      } catch (e) {
        body = {};
      }
    }

    updateBadgeIndicator(true);

    // 1. GET /api/metrics
    if (path === '/api/metrics' && method === 'GET') {
      const today = getTodayString();
      const activeCount = db.permits.filter(p => p.permit_status === 'ACTIVE' && (!p.expiry_date || p.expiry_date >= today)).length;
      const pendingCount = db.permits.filter(p => p.permit_status === 'PENDING').length;
      const rejectedCount = db.permits.filter(p => p.permit_status === 'REJECTED').length;
      const expiredCount = db.permits.filter(p => p.permit_status === 'EXPIRED').length;
      const revokedCount = db.permits.filter(p => p.permit_status === 'REVOKED').length;

      const totalCap = db.zones.reduce((s, z) => s + (parseInt(z.capacity, 10) || 0), 0);
      let totalRevenue = 0;
      db.permits.forEach(p => {
        if (p.permit_status === 'ACTIVE' || p.permit_status === 'EXPIRED') {
          const zone = db.zones.find(z => z.zone_id === p.zone_id);
          if (zone) totalRevenue += parseFloat(zone.permit_fee) || 0;
        }
      });
      const occupancyPct = totalCap > 0 ? parseFloat(((activeCount / totalCap) * 100).toFixed(1)) : 0;

      return createJsonResponse({
        total_permits: db.permits.length,
        active_permits: activeCount,
        pending_permits: pendingCount,
        rejected_permits: rejectedCount,
        expired_permits: expiredCount,
        revoked_permits: revokedCount,
        total_owners: db.owners.length,
        total_vehicles: db.vehicles.length,
        total_capacity: totalCap,
        estimated_revenue: totalRevenue,
        system_occupancy_pct: occupancyPct
      });
    }

    // 2. /api/zones
    if (path === '/api/zones' && method === 'GET') {
      const q = (params.get('q') || '').toLowerCase();
      const today = getTodayString();

      const result = db.zones
        .filter(z => !q || z.zone_name.toLowerCase().includes(q) || z.location.toLowerCase().includes(q))
        .map(z => {
          const activeCount = db.permits.filter(p => p.zone_id === z.zone_id && p.permit_status === 'ACTIVE' && (!p.expiry_date || p.expiry_date >= today)).length;
          const pendingCount = db.permits.filter(p => p.zone_id === z.zone_id && p.permit_status === 'PENDING').length;
          const billedCount = db.permits.filter(p => p.zone_id === z.zone_id && (p.permit_status === 'ACTIVE' || p.permit_status === 'EXPIRED')).length;
          const cap = parseInt(z.capacity, 10);
          const fee = parseFloat(z.permit_fee);
          const avail = Math.max(0, cap - activeCount);
          const pct = cap > 0 ? Math.min(100, Math.round((activeCount / cap) * 100)) : 0;

          let statusBadge = 'SPACES AVAILABLE';
          let statusClass = 'success';
          if (avail === 0) {
            statusBadge = 'FULL';
            statusClass = 'danger';
          } else if (pct >= 85) {
            statusBadge = 'NEAR CAPACITY';
            statusClass = 'warning';
          }

          return {
            ...z,
            capacity: cap,
            permit_fee: fee,
            active_count: activeCount,
            pending_count: pendingCount,
            available_slots: avail,
            occupancy_pct: pct,
            total_revenue: billedCount * fee,
            status_badge: statusBadge,
            status_class: statusClass
          };
        });

      return createJsonResponse(result);
    }

    // GET /api/zones/:id/capacity
    const zoneCapMatch = path.match(/^\/api\/zones\/(\d+)\/capacity$/);
    if (zoneCapMatch && method === 'GET') {
      const zoneId = parseInt(zoneCapMatch[1], 10);
      const zone = db.zones.find(z => z.zone_id === zoneId);
      if (!zone) return createJsonResponse({ error: 'Zone not found' }, 404);

      const today = getTodayString();
      const activeCount = db.permits.filter(p => p.zone_id === zoneId && p.permit_status === 'ACTIVE' && (!p.expiry_date || p.expiry_date >= today)).length;
      const avail = Math.max(0, zone.capacity - activeCount);

      return createJsonResponse({
        zone_id: zone.zone_id,
        zone_name: zone.zone_name,
        capacity: zone.capacity,
        active_count: activeCount,
        available_slots: avail,
        can_accept_permits: avail > 0
      });
    }

    // GET, PUT, DELETE /api/zones/:id
    const zoneMatch = path.match(/^\/api\/zones\/(\d+)$/);
    if (zoneMatch) {
      const zoneId = parseInt(zoneMatch[1], 10);
      const index = db.zones.findIndex(z => z.zone_id === zoneId);
      if (index === -1) return createJsonResponse({ error: 'Zone not found' }, 404);

      if (method === 'GET') {
        return createJsonResponse(db.zones[index]);
      }
      if (method === 'PUT') {
        db.zones[index].zone_name = body.zone_name || db.zones[index].zone_name;
        db.zones[index].location = body.location || db.zones[index].location;
        db.zones[index].capacity = parseInt(body.capacity, 10) || db.zones[index].capacity;
        db.zones[index].permit_fee = parseFloat(body.permit_fee) || db.zones[index].permit_fee;
        saveDB(db);
        return createJsonResponse({ message: 'Zone updated successfully' });
      }
      if (method === 'DELETE') {
        const today = getTodayString();
        const hasActive = db.permits.some(p => p.zone_id === zoneId && p.permit_status === 'ACTIVE' && (!p.expiry_date || p.expiry_date >= today));
        if (hasActive) {
          return createJsonResponse({ error: 'Cannot delete parking zone: Active permits exist in this zone.' }, 400);
        }
        db.zones.splice(index, 1);
        db.permits = db.permits.filter(p => p.zone_id !== zoneId);
        saveDB(db);
        return createJsonResponse({ message: 'Parking zone deleted successfully' });
      }
    }

    // POST /api/zones
    if (path === '/api/zones' && method === 'POST') {
      const newId = db.zones.reduce((max, z) => Math.max(max, z.zone_id), 0) + 1;
      const newZone = {
        zone_id: newId,
        zone_name: body.zone_name,
        location: body.location,
        capacity: parseInt(body.capacity, 10),
        permit_fee: parseFloat(body.permit_fee)
      };
      db.zones.push(newZone);
      saveDB(db);
      return createJsonResponse(newZone, 201);
    }

    // 3. /api/owners
    if (path === '/api/owners' && method === 'GET') {
      const q = (params.get('q') || '').toLowerCase();
      const result = db.owners
        .filter(o => !q || o.owner_name.toLowerCase().includes(q) || o.email.toLowerCase().includes(q) || o.phone_number.includes(q))
        .map(o => {
          const vCount = db.vehicles.filter(v => v.owner_id === o.owner_id).length;
          const pCount = db.permits.filter(p => {
            const v = db.vehicles.find(veh => veh.vehicle_id === p.vehicle_id);
            return v && v.owner_id === o.owner_id;
          }).length;
          return {
            ...o,
            vehicle_count: vCount,
            permit_count: pCount
          };
        });
      return createJsonResponse(result);
    }

    // GET, PUT, DELETE /api/owners/:id
    const ownerMatch = path.match(/^\/api\/owners\/(\d+)$/);
    if (ownerMatch) {
      const ownerId = parseInt(ownerMatch[1], 10);
      const index = db.owners.findIndex(o => o.owner_id === ownerId);
      if (index === -1) return createJsonResponse({ error: 'Owner not found' }, 404);

      if (method === 'GET') {
        const owner = db.owners[index];
        const today = getTodayString();
        const vehicles = db.vehicles.filter(v => v.owner_id === ownerId).map(v => {
          const activePermit = db.permits.find(p => p.vehicle_id === v.vehicle_id && p.permit_status === 'ACTIVE' && (!p.expiry_date || p.expiry_date >= today));
          const zone = activePermit ? db.zones.find(z => z.zone_id === activePermit.zone_id) : null;
          return {
            ...v,
            active_permit_id: activePermit ? activePermit.permit_id : null,
            active_zone_name: zone ? zone.zone_name : null,
            active_expiry_date: activePermit ? activePermit.expiry_date : null
          };
        });

        const ownerPermits = db.permits.filter(p => {
          const v = db.vehicles.find(veh => veh.vehicle_id === p.vehicle_id);
          return v && v.owner_id === ownerId;
        }).map(p => {
          const v = db.vehicles.find(veh => veh.vehicle_id === p.vehicle_id);
          const z = db.zones.find(zone => zone.zone_id === p.zone_id);
          return {
            ...p,
            registration_number: v ? v.registration_number : '-',
            zone_name: z ? z.zone_name : '-',
            permit_fee: z ? z.permit_fee : 0
          };
        });

        return createJsonResponse({ owner, vehicles, permits: ownerPermits });
      }

      if (method === 'PUT') {
        db.owners[index].owner_name = body.owner_name || db.owners[index].owner_name;
        db.owners[index].phone_number = body.phone_number || db.owners[index].phone_number;
        db.owners[index].email = body.email || db.owners[index].email;
        db.owners[index].address = body.address || db.owners[index].address;
        saveDB(db);
        return createJsonResponse({ message: 'Owner updated successfully' });
      }

      if (method === 'DELETE') {
        const vIds = db.vehicles.filter(v => v.owner_id === ownerId).map(v => v.vehicle_id);
        db.owners.splice(index, 1);
        db.vehicles = db.vehicles.filter(v => v.owner_id !== ownerId);
        db.permits = db.permits.filter(p => !vIds.includes(p.vehicle_id));
        saveDB(db);
        return createJsonResponse({ message: 'Owner and associated records deleted' });
      }
    }

    // POST /api/owners
    if (path === '/api/owners' && method === 'POST') {
      const newId = db.owners.reduce((max, o) => Math.max(max, o.owner_id), 0) + 1;
      const newOwner = {
        owner_id: newId,
        owner_name: body.owner_name,
        phone_number: body.phone_number,
        email: body.email,
        address: body.address,
        created_at: getTodayString()
      };
      db.owners.push(newOwner);
      saveDB(db);
      return createJsonResponse(newOwner, 201);
    }

    // 4. /api/vehicles
    if (path === '/api/vehicles' && method === 'GET') {
      const q = (params.get('q') || '').toLowerCase();
      const ownerIdParam = params.get('owner_id');
      const today = getTodayString();

      let list = db.vehicles;
      if (ownerIdParam) {
        list = list.filter(v => v.owner_id === parseInt(ownerIdParam, 10));
      }
      if (q) {
        list = list.filter(v => v.registration_number.toLowerCase().includes(q) || v.model.toLowerCase().includes(q) || v.vehicle_type.toLowerCase().includes(q));
      }

      const result = list.map(v => {
        const owner = db.owners.find(o => o.owner_id === v.owner_id);
        const activePermit = db.permits.find(p => p.vehicle_id === v.vehicle_id && p.permit_status === 'ACTIVE' && (!p.expiry_date || p.expiry_date >= today));
        const zone = activePermit ? db.zones.find(z => z.zone_id === activePermit.zone_id) : null;
        return {
          ...v,
          owner_name: owner ? owner.owner_name : 'Unknown',
          active_permit_id: activePermit ? activePermit.permit_id : null,
          active_zone_name: zone ? zone.zone_name : null,
          active_expiry_date: activePermit ? activePermit.expiry_date : null
        };
      });

      return createJsonResponse(result);
    }

    // GET /api/vehicles/:id/status
    const vehicleStatusMatch = path.match(/^\/api\/vehicles\/(\d+)\/status$/);
    if (vehicleStatusMatch && method === 'GET') {
      const vehicleId = parseInt(vehicleStatusMatch[1], 10);
      const today = getTodayString();
      const activePermit = db.permits.find(p => p.vehicle_id === vehicleId && p.permit_status === 'ACTIVE' && (!p.expiry_date || p.expiry_date >= today));
      const zone = activePermit ? db.zones.find(z => z.zone_id === activePermit.zone_id) : null;

      return createJsonResponse({
        vehicle_id: vehicleId,
        has_active_permit: !!activePermit,
        active_permit_id: activePermit ? activePermit.permit_id : null,
        active_zone_name: zone ? zone.zone_name : null,
        active_expiry_date: activePermit ? activePermit.expiry_date : null
      });
    }

    // GET, PUT, DELETE /api/vehicles/:id
    const vehicleMatch = path.match(/^\/api\/vehicles\/(\d+)$/);
    if (vehicleMatch) {
      const vehicleId = parseInt(vehicleMatch[1], 10);
      const index = db.vehicles.findIndex(v => v.vehicle_id === vehicleId);
      if (index === -1) return createJsonResponse({ error: 'Vehicle not found' }, 404);

      if (method === 'GET') {
        const vehicle = db.vehicles[index];
        const owner = db.owners.find(o => o.owner_id === vehicle.owner_id);
        const today = getTodayString();
        const activePermit = db.permits.find(p => p.vehicle_id === vehicleId && p.permit_status === 'ACTIVE' && (!p.expiry_date || p.expiry_date >= today));
        const zone = activePermit ? db.zones.find(z => z.zone_id === activePermit.zone_id) : null;

        const history = db.permits.filter(p => p.vehicle_id === vehicleId).map(p => {
          const z = db.zones.find(zone => zone.zone_id === p.zone_id);
          return {
            ...p,
            zone_name: z ? z.zone_name : '-',
            location: z ? z.location : '-',
            permit_fee: z ? z.permit_fee : 0
          };
        });

        return createJsonResponse({
          vehicle: {
            ...vehicle,
            owner_name: owner ? owner.owner_name : 'Unknown',
            phone_number: owner ? owner.phone_number : '',
            email: owner ? owner.email : '',
            address: owner ? owner.address : ''
          },
          active_permit: activePermit ? {
            ...activePermit,
            zone_name: zone ? zone.zone_name : '',
            location: zone ? zone.location : '',
            permit_fee: zone ? zone.permit_fee : 0
          } : null,
          history
        });
      }

      if (method === 'PUT') {
        db.vehicles[index].registration_number = body.registration_number || db.vehicles[index].registration_number;
        db.vehicles[index].vehicle_type = body.vehicle_type || db.vehicles[index].vehicle_type;
        db.vehicles[index].model = body.model || db.vehicles[index].model;
        if (body.owner_id) db.vehicles[index].owner_id = parseInt(body.owner_id, 10);
        saveDB(db);
        return createJsonResponse({ message: 'Vehicle updated successfully' });
      }

      if (method === 'DELETE') {
        db.vehicles.splice(index, 1);
        db.permits = db.permits.filter(p => p.vehicle_id !== vehicleId);
        saveDB(db);
        return createJsonResponse({ message: 'Vehicle deleted successfully' });
      }
    }

    // POST /api/vehicles
    if (path === '/api/vehicles' && method === 'POST') {
      const reg = (body.registration_number || '').trim().toUpperCase();
      if (db.vehicles.some(v => v.registration_number.toUpperCase() === reg)) {
        return createJsonResponse({ error: `Registration plate '${reg}' is already registered.` }, 400);
      }
      const newId = db.vehicles.reduce((max, v) => Math.max(max, v.vehicle_id), 0) + 1;
      const newVehicle = {
        vehicle_id: newId,
        registration_number: reg,
        vehicle_type: body.vehicle_type,
        model: body.model,
        owner_id: parseInt(body.owner_id, 10)
      };
      db.vehicles.push(newVehicle);
      saveDB(db);
      return createJsonResponse(newVehicle, 201);
    }

    // 5. /api/permits
    if (path === '/api/permits' && method === 'GET') {
      const q = (params.get('q') || '').toLowerCase();
      const status = params.get('status') || '';
      const zoneId = params.get('zone_id');
      const vehicleId = params.get('vehicle_id');
      const dateFrom = params.get('date_from');
      const dateTo = params.get('date_to');

      let list = db.permits;
      if (status) list = list.filter(p => p.permit_status === status);
      if (zoneId) list = list.filter(p => p.zone_id === parseInt(zoneId, 10));
      if (vehicleId) list = list.filter(p => p.vehicle_id === parseInt(vehicleId, 10));
      if (dateFrom) list = list.filter(p => p.application_date >= dateFrom);
      if (dateTo) list = list.filter(p => p.application_date <= dateTo);

      const result = list.map(p => {
        const v = db.vehicles.find(veh => veh.vehicle_id === p.vehicle_id) || {};
        const o = db.owners.find(owner => owner.owner_id === v.owner_id) || {};
        const z = db.zones.find(zone => zone.zone_id === p.zone_id) || {};
        return {
          ...p,
          registration_number: v.registration_number || '-',
          vehicle_type: v.vehicle_type || '-',
          model: v.model || '-',
          owner_id: o.owner_id || 0,
          owner_name: o.owner_name || 'Unknown',
          phone_number: o.phone_number || '',
          email: o.email || '',
          address: o.address || '',
          zone_name: z.zone_name || '-',
          location: z.location || '-',
          permit_fee: z.permit_fee || 0
        };
      }).filter(p => {
        if (!q) return true;
        return (
          p.registration_number.toLowerCase().includes(q) ||
          p.owner_name.toLowerCase().includes(q) ||
          p.email.toLowerCase().includes(q) ||
          p.zone_name.toLowerCase().includes(q)
        );
      });

      return createJsonResponse(result);
    }

    // POST /api/permits/apply
    if (path === '/api/permits/apply' && method === 'POST') {
      const vehicleId = parseInt(body.vehicle_id, 10);
      const zoneId = parseInt(body.zone_id, 10);
      const today = getTodayString();

      const vehicle = db.vehicles.find(v => v.vehicle_id === vehicleId);
      const zone = db.zones.find(z => z.zone_id === zoneId);
      if (!vehicle) return createJsonResponse({ error: 'Vehicle not found.' }, 404);
      if (!zone) return createJsonResponse({ error: 'Zone not found.' }, 404);

      // Rule: Single Active Permit
      const existing = db.permits.find(p => p.vehicle_id === vehicleId && p.permit_status === 'ACTIVE' && (!p.expiry_date || p.expiry_date >= today));
      if (existing) {
        return createJsonResponse({
          error: `Single Active Permit Violation: Vehicle '${vehicle.registration_number}' already holds an ACTIVE permit (#${existing.permit_id}).`
        }, 400);
      }

      // Rule: Zone Capacity
      const activeCount = db.permits.filter(p => p.zone_id === zoneId && p.permit_status === 'ACTIVE' && (!p.expiry_date || p.expiry_date >= today)).length;
      if (activeCount >= zone.capacity) {
        return createJsonResponse({
          error: `Capacity Exceeded: Parking facility '${zone.zone_name}' is full (${zone.capacity}/${zone.capacity} bays occupied).`
        }, 400);
      }

      const newId = db.permits.reduce((max, p) => Math.max(max, p.permit_id), 0) + 1;
      const newPermit = {
        permit_id: newId,
        vehicle_id: vehicleId,
        zone_id: zoneId,
        application_date: today,
        issue_date: null,
        expiry_date: null,
        permit_status: 'PENDING',
        remarks: body.remarks || 'Standard application'
      };
      db.permits.push(newPermit);
      saveDB(db);

      return createJsonResponse({
        message: `Permit application #${newId} submitted successfully! Status is PENDING administrator review.`,
        permit_id: newId
      }, 201);
    }

    // POST /api/permits/:id/approve
    const approveMatch = path.match(/^\/api\/permits\/(\d+)\/approve$/);
    if (approveMatch && method === 'POST') {
      const permitId = parseInt(approveMatch[1], 10);
      const permit = db.permits.find(p => p.permit_id === permitId);
      if (!permit) return createJsonResponse({ error: 'Permit not found.' }, 404);
      if (permit.permit_status !== 'PENDING') {
        return createJsonResponse({ error: `Only PENDING applications can be approved. Current status: ${permit.permit_status}.` }, 400);
      }

      const today = getTodayString();
      const issDate = body.issue_date || today;
      const expDate = body.expiry_date;
      if (!expDate) return createJsonResponse({ error: 'Expiry date is mandatory for permit approval.' }, 400);

      permit.permit_status = 'ACTIVE';
      permit.issue_date = issDate;
      permit.expiry_date = expDate;
      if (body.remarks) permit.remarks = body.remarks;
      saveDB(db);

      return createJsonResponse({
        message: `Permit #${permitId} has been APPROVED! Status is now ACTIVE through ${expDate}.`
      });
    }

    // POST /api/permits/:id/reject
    const rejectMatch = path.match(/^\/api\/permits\/(\d+)\/reject$/);
    if (rejectMatch && method === 'POST') {
      const permitId = parseInt(rejectMatch[1], 10);
      const permit = db.permits.find(p => p.permit_id === permitId);
      if (!permit) return createJsonResponse({ error: 'Permit not found.' }, 404);
      if (permit.permit_status !== 'PENDING') {
        return createJsonResponse({ error: `Only PENDING permits can be rejected. Current status is ${permit.permit_status}.` }, 400);
      }

      const reason = body.rejection_reason || 'Declined by Administrator';
      permit.permit_status = 'REJECTED';
      permit.remarks = `REJECTED: ${reason.trim()}`;
      saveDB(db);

      return createJsonResponse({ message: `Permit application #${permitId} has been REJECTED.` });
    }

    // POST /api/permits/:id/revoke
    const revokeMatch = path.match(/^\/api\/permits\/(\d+)\/revoke$/);
    if (revokeMatch && method === 'POST') {
      const permitId = parseInt(revokeMatch[1], 10);
      const permit = db.permits.find(p => p.permit_id === permitId);
      if (!permit) return createJsonResponse({ error: 'Permit not found.' }, 404);
      if (permit.permit_status !== 'ACTIVE') {
        return createJsonResponse({ error: `Only ACTIVE permits can be revoked. Current status is ${permit.permit_status}.` }, 400);
      }

      const reason = body.revocation_reason || 'Revoked by administrator';
      permit.permit_status = 'REVOKED';
      permit.remarks = `REVOKED: ${reason.trim()}`;
      saveDB(db);

      return createJsonResponse({ message: `Permit #${permitId} has been REVOKED.` });
    }

    // GET /api/permits/:id
    const permitMatch = path.match(/^\/api\/permits\/(\d+)$/);
    if (permitMatch && method === 'GET') {
      const permitId = parseInt(permitMatch[1], 10);
      const p = db.permits.find(p => p.permit_id === permitId);
      if (!p) return createJsonResponse({ error: 'Permit not found' }, 404);

      const v = db.vehicles.find(veh => veh.vehicle_id === p.vehicle_id) || {};
      const o = db.owners.find(owner => owner.owner_id === v.owner_id) || {};
      const z = db.zones.find(zone => zone.zone_id === p.zone_id) || {};

      return createJsonResponse({
        ...p,
        registration_number: v.registration_number || '-',
        vehicle_type: v.vehicle_type || '-',
        model: v.model || '-',
        owner_id: o.owner_id || 0,
        owner_name: o.owner_name || 'Unknown',
        phone_number: o.phone_number || '',
        email: o.email || '',
        address: o.address || '',
        zone_name: z.zone_name || '-',
        location: z.location || '-',
        permit_fee: z.permit_fee || 0
      });
    }

    // POST /api/seed/reset
    if (path === '/api/seed/reset' && method === 'POST') {
      const initial = getInitialData();
      saveDB(initial);
      return createJsonResponse({ message: 'SQL Database reset and seeded with initial demo records.' });
    }

    return createJsonResponse({ error: 'Endpoint not implemented in mock mode' }, 404);
  }

  // Intercept window.fetch
  const realFetch = window.fetch;
  window.fetch = async function (resource, options = {}) {
    const url = typeof resource === 'string' ? resource : (resource && resource.url ? resource.url : '');

    // Non-API calls: let browser handle normally
    if (!url.includes('/api/')) {
      return realFetch(resource, options);
    }

    // If static host or already in mock mode:
    if (activeMode === 'mock') {
      return handleMockRequest(url, options);
    }

    // Attempt real backend call
    try {
      const res = await realFetch(resource, options);
      const contentType = res.headers.get('content-type') || '';

      // If backend responded with an HTML page (like GitHub Pages 404 <!DOCTYPE html>):
      if (!res.ok && contentType.includes('text/html')) {
        console.warn(`[ParkPermitSys] Backend returned HTML 404 for ${url}. Switching to In-Browser Database mode.`);
        activeMode = 'mock';
        return handleMockRequest(url, options);
      }

      return res;
    } catch (err) {
      console.warn(`[ParkPermitSys] Backend fetch failed (${err.message}). Switching to In-Browser Database mode.`);
      activeMode = 'mock';
      return handleMockRequest(url, options);
    }
  };

  // Run on page load
  document.addEventListener('DOMContentLoaded', () => {
    if (activeMode === 'mock') {
      updateBadgeIndicator(true);
    }
  });
})();
