/**
 * Vehicle Parking Permit Registration System - Frontend JavaScript Controller
 * Pure Vanilla JavaScript (ES6+) communicating with Node.js & SQL backend
 */

// Global Application State
const state = {
  currentView: 'dashboard',
  metrics: null,
  owners: [],
  vehicles: [],
  zones: [],
  permits: [],
  activeReportTab: 'occupancy'
};

// Universal currency / fee formatter
function formatFee(val) {
  const num = parseFloat(val);
  return isNaN(num) ? '0.00' : num.toFixed(2);
}

// -------------------------------------------------------------
// 1. INITIALIZATION & ROUTING
// -------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initModalListeners();
  initApplicationPortalRules();
  initAuth();
  navigateTo('dashboard');
});

function initNavigation() {
  document.querySelectorAll('[data-view-target]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const targetView = el.getAttribute('data-view-target');
      navigateTo(targetView);
    });
  });
}

function navigateTo(viewName, params = {}) {
  state.currentView = viewName;

  // Update navigation link highlights
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.remove('active');
  });
  const activeNavItem = document.querySelector(`.nav-item[data-nav="${viewName}"]`);
  if (activeNavItem) activeNavItem.classList.add('active');

  // Switch view sections
  document.querySelectorAll('.view-section').forEach(sec => {
    sec.classList.remove('active');
  });
  const targetSection = document.getElementById(`view-${viewName}`);
  if (targetSection) targetSection.classList.add('active');

  // Load specific view data
  switch (viewName) {
    case 'dashboard':
      loadDashboard();
      break;
    case 'owners':
      loadOwners();
      break;
    case 'vehicles':
      loadVehicles();
      break;
    case 'zones':
      loadZones();
      break;
    case 'permits':
      loadPermits();
      break;
    case 'admin-review':
      loadAdminReview();
      break;
    case 'reports':
      loadReports();
      break;
    case 'permit-pass':
      if (params.permitId) loadPermitPass(params.permitId);
      break;
    case 'owner-details':
      if (params.ownerId) loadOwnerDetailsView(params.ownerId);
      break;
    case 'vehicle-details':
      if (params.vehicleId) loadVehicleDetailsView(params.vehicleId);
      break;
  }

  // Update top review badge counter
  updatePendingBadgeCounter();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function updatePendingBadgeCounter() {
  try {
    const res = await fetch('/api/metrics');
    const data = await res.json();
    state.metrics = data;
    const badge = document.getElementById('nav-pending-counter');
    if (badge) {
      if (data.pending_permits > 0) {
        badge.textContent = data.pending_permits;
        badge.style.display = 'inline-flex';
      } else {
        badge.style.display = 'none';
      }
    }
  } catch (err) {
    console.error('Failed to update metrics badge:', err);
  }
}

// -------------------------------------------------------------
// 2. DASHBOARD VIEW CONTROLLER
// -------------------------------------------------------------
async function loadDashboard() {
  try {
    const [metricsRes, zonesRes, permitsRes] = await Promise.all([
      fetch('/api/metrics'),
      fetch('/api/zones'),
      fetch('/api/permits')
    ]);

    const metrics = await metricsRes.json();
    const zones = await zonesRes.json();
    const permits = await permitsRes.json();

    state.metrics = metrics;
    state.zones = zones;
    state.permits = permits;

    // Render Stat Cards
    document.getElementById('metric-active-permits').textContent = metrics.active_permits;
    document.getElementById('metric-pending-permits').textContent = metrics.pending_permits;
    document.getElementById('metric-total-vehicles').textContent = metrics.total_vehicles;
    document.getElementById('metric-occupancy-rate').textContent = `${metrics.occupancy_rate}%`;

    // Pending Alert Callout
    const pendingAlert = document.getElementById('dashboard-pending-alert');
    if (metrics.pending_permits > 0) {
      document.getElementById('dashboard-pending-count-text').textContent = metrics.pending_permits;
      pendingAlert.style.display = 'flex';
    } else {
      pendingAlert.style.display = 'none';
    }

    // Render Live Parking Zones Grid
    const zonesContainer = document.getElementById('dashboard-zones-grid');
    zonesContainer.innerHTML = '';
    zones.forEach(z => {
      const card = document.createElement('div');
      card.className = `card zone-card ${z.status_class === 'danger' ? 'full' : z.status_class === 'warning' ? 'warning' : 'available'}`;
      card.innerHTML = `
        <div class="card-body">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem;">
            <div>
              <h3 style="font-size: 1.15rem; margin-bottom: 0.2rem;">${escapeHTML(z.zone_name)}</h3>
              <span style="color: var(--text-muted); font-size: 0.85rem;">&#128205; ${escapeHTML(z.location)}</span>
            </div>
            <span class="badge badge-${z.status_class}">
              ${z.status_badge}
            </span>
          </div>

          <div class="zone-meter">
            <div class="zone-meter-labels">
              <span>Occupancy: ${z.occupancy_pct}%</span>
              <span><strong>${z.active_count}</strong> / ${z.capacity} Occupied</span>
            </div>
            <div class="progress-bar-container">
              <div class="progress-bar-fill fill-${z.status_class}" style="width: ${Math.min(100, z.occupancy_pct)}%;"></div>
            </div>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 1rem; padding-top: 0.75rem; border-top: 1px dashed var(--border); font-size: 0.875rem;">
            <div>
              <span style="color: var(--text-muted);">Available Bays:</span>
              <strong style="color: ${z.available_slots === 0 ? 'var(--danger)' : 'var(--success)'}; font-size: 1rem; margin-left: 0.25rem;">
                ${z.available_slots}
              </strong>
            </div>
            <div>
              <span style="color: var(--text-muted);">Fee:</span>
              <strong style="color: var(--dark); font-size: 1rem; margin-left: 0.25rem;">
                RS ${formatFee(z.permit_fee)}
              </strong>
            </div>
          </div>
        </div>
      `;
      zonesContainer.appendChild(card);
    });

    // Render Recent Permits Activity (limit 6)
    const recentTable = document.getElementById('dashboard-recent-permits');
    recentTable.innerHTML = '';
    const recent = permits.slice(0, 6);

    if (recent.length === 0) {
      recentTable.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 2rem;">No permit applications found. Click "+ New Application" to create one.</td></tr>`;
    } else {
      recent.forEach(p => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>#${p.permit_id}</strong></td>
          <td>
            <span style="font-weight: 700; color: var(--primary); font-family: monospace;">${escapeHTML(p.registration_number)}</span>
            <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(p.model)}</div>
          </td>
          <td>
            <div>${escapeHTML(p.owner_name)}</div>
            <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(p.email)}</div>
          </td>
          <td>${escapeHTML(p.zone_name)}</td>
          <td>${p.application_date}</td>
          <td>
            ${p.issue_date && p.expiry_date ? `${p.issue_date} to <strong>${p.expiry_date}</strong>` : `<span style="color: var(--text-light); font-style: italic;">Pending Review</span>`}
          </td>
          <td>
            <span class="badge ${getStatusBadgeClass(p.permit_status)}">${p.permit_status}</span>
          </td>
          <td>
            <div class="table-actions">
              <button class="btn btn-outline btn-sm" onclick="openPassCardModal(${p.permit_id})">Pass Card</button>
              ${p.permit_status === 'PENDING' ? `<button class="btn btn-warning btn-sm" onclick="navigateTo('admin-review')">Review</button>` : ''}
            </div>
          </td>
        `;
        recentTable.appendChild(tr);
      });
    }
  } catch (err) {
    showToast(`Error loading dashboard: ${err.message}`, 'danger');
  }
}

// -------------------------------------------------------------
// 3. OWNERS VIEW CONTROLLER
// -------------------------------------------------------------
async function loadOwners() {
  try {
    const searchVal = document.getElementById('owners-search-input')?.value || '';
    const res = await fetch(`/api/owners?q=${encodeURIComponent(searchVal)}`);
    const owners = await res.json();
    state.owners = owners;

    const tbody = document.getElementById('owners-table-body');
    tbody.innerHTML = '';

    if (owners.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 2rem;">No vehicle owners found.</td></tr>`;
      return;
    }

    owners.forEach(o => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>#${o.owner_id}</strong></td>
        <td>
          <a href="#" onclick="openOwnerViewModal(${o.owner_id}); return false;" style="font-weight: 700;">
            ${escapeHTML(o.owner_name)}
          </a>
        </td>
        <td>${escapeHTML(o.phone_number)}</td>
        <td>${escapeHTML(o.email)}</td>
        <td style="max-width: 250px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHTML(o.address)}">
          ${escapeHTML(o.address)}
        </td>
        <td><span class="badge badge-secondary">${o.vehicle_count} Vehicle(s)</span></td>
        <td><span class="badge badge-info">${o.permit_count} Permit(s)</span></td>
        <td>
          <div class="table-actions">
            <button class="btn btn-outline btn-sm" onclick="openOwnerViewModal(${o.owner_id})">View</button>
            <button class="btn btn-outline btn-sm" onclick="openOwnerModal(${o.owner_id})">Edit</button>
            <button class="btn btn-primary btn-sm" onclick="openVehicleModal(null, ${o.owner_id})" title="Add vehicle for this owner">+ Vehicle</button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    showToast(`Error loading owners: ${err.message}`, 'danger');
  }
}

async function loadOwnerDetailsView(ownerId) {
  try {
    const res = await fetch(`/api/owners/${ownerId}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);

    const { owner, vehicles, permits } = data;

    document.getElementById('owner-view-name').textContent = owner.owner_name;
    document.getElementById('owner-view-id').textContent = owner.owner_id;
    document.getElementById('owner-view-phone').textContent = owner.phone_number;
    document.getElementById('owner-view-email').textContent = owner.email;
    document.getElementById('owner-view-email').href = `mailto:${owner.email}`;
    document.getElementById('owner-view-address').textContent = owner.address;

    // Action buttons
    document.getElementById('owner-view-edit-btn').onclick = () => openOwnerModal(owner.owner_id);
    document.getElementById('owner-view-add-vehicle-btn').onclick = () => openVehicleModal(null, owner.owner_id);
    document.getElementById('owner-view-apply-permit-btn').onclick = () => openApplyModal(null, owner.owner_id);
    document.getElementById('owner-view-delete-btn').onclick = () => confirmDeleteOwner(owner.owner_id, owner.owner_name);

    // Vehicles table
    const vTable = document.getElementById('owner-view-vehicles-table');
    vTable.innerHTML = '';
    if (vehicles.length === 0) {
      vTable.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">No vehicles registered under this owner yet.</td></tr>`;
    } else {
      vehicles.forEach(v => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>
            <a href="#" onclick="openVehicleViewModal(${v.vehicle_id}); return false;" style="font-weight: 700; font-family: monospace; color: var(--primary);">
              ${escapeHTML(v.registration_number)}
            </a>
          </td>
          <td>
            <div>${escapeHTML(v.model)}</div>
            <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(v.vehicle_type)}</div>
          </td>
          <td>
            ${v.active_permit_id
              ? `<span class="badge badge-success">&#10004; ACTIVE in ${escapeHTML(v.active_zone_name)}</span>`
              : `<span class="badge badge-secondary">No Active Permit</span>`}
          </td>
          <td>
            <div class="table-actions">
              <button class="btn btn-outline btn-sm" onclick="openVehicleViewModal(${v.vehicle_id})">Details</button>
              ${!v.active_permit_id
                ? `<button class="btn btn-primary btn-sm" onclick="openApplyModal(${v.vehicle_id}, ${owner.owner_id})">Apply</button>`
                : `<button class="btn btn-outline-primary btn-sm" onclick="openPassCardModal(${v.active_permit_id})">Pass Card</button>`}
            </div>
          </td>
        `;
        vTable.appendChild(tr);
      });
    }

    // Permits history table
    const pTable = document.getElementById('owner-view-permits-table');
    pTable.innerHTML = '';
    if (permits.length === 0) {
      pTable.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">No permit applications found for this owner.</td></tr>`;
    } else {
      permits.forEach(p => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>#${p.permit_id}</strong></td>
          <td><strong>${escapeHTML(p.registration_number)}</strong></td>
          <td>${escapeHTML(p.zone_name)}</td>
          <td>${p.application_date}</td>
          <td>${p.issue_date && p.expiry_date ? `${p.issue_date} to ${p.expiry_date}` : '<span style="color: var(--text-light); font-style: italic;">Pending Review</span>'}</td>
          <td>RS ${formatFee(p.permit_fee)}</td>
          <td><span class="badge ${getStatusBadgeClass(p.permit_status)}">${p.permit_status}</span></td>
          <td><button class="btn btn-outline btn-sm" onclick="openPassCardModal(${p.permit_id})">View Pass</button></td>
        `;
        pTable.appendChild(tr);
      });
    }
  } catch (err) {
    showToast(`Failed to load owner profile: ${err.message}`, 'danger');
    navigateTo('owners');
  }
}

// -------------------------------------------------------------
// 4. VEHICLES VIEW CONTROLLER
// -------------------------------------------------------------
async function loadVehicles() {
  try {
    const searchVal = document.getElementById('vehicles-search-input')?.value || '';
    const res = await fetch(`/api/vehicles?q=${encodeURIComponent(searchVal)}`);
    const vehicles = await res.json();
    state.vehicles = vehicles;

    const tbody = document.getElementById('vehicles-table-body');
    tbody.innerHTML = '';

    if (vehicles.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 2rem;">No vehicles found.</td></tr>`;
      return;
    }

    vehicles.forEach(v => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>#${v.vehicle_id}</strong></td>
        <td>
          <a href="#" onclick="openVehicleViewModal(${v.vehicle_id}); return false;" style="font-weight: 800; font-family: monospace; font-size: 1.05rem; color: var(--primary);">
            ${escapeHTML(v.registration_number)}
          </a>
        </td>
        <td><span class="badge badge-secondary">${escapeHTML(v.vehicle_type)}</span></td>
        <td><strong>${escapeHTML(v.model)}</strong></td>
        <td>
          <a href="#" onclick="openOwnerViewModal(${v.owner_id}); return false;">${escapeHTML(v.owner_name)}</a>
          <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(v.phone_number)}</div>
        </td>
        <td>
          ${v.active_permit_id ? `
            <div><span class="badge badge-success">&#10004; ACTIVE</span></div>
            <div style="font-size: 0.8rem; font-weight: 600; color: var(--dark); margin-top: 0.2rem;">${escapeHTML(v.active_zone_name)}</div>
            <div style="font-size: 0.75rem; color: var(--text-muted);">Expires: ${v.active_expiry_date}</div>
          ` : `<span class="badge badge-secondary">No Active Permit</span>`}
        </td>
        <td>
          <div class="table-actions">
            <button class="btn btn-outline btn-sm" onclick="openVehicleViewModal(${v.vehicle_id})">Details</button>
            <button class="btn btn-outline btn-sm" onclick="openVehicleModal(${v.vehicle_id})">Edit</button>
            ${!v.active_permit_id
              ? `<button class="btn btn-primary btn-sm" onclick="openApplyModal(${v.vehicle_id}, ${v.owner_id})">+ Apply</button>`
              : `<button class="btn btn-outline-primary btn-sm" onclick="openPassCardModal(${v.active_permit_id})">Pass Card</button>`}
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    showToast(`Error loading vehicles: ${err.message}`, 'danger');
  }
}

async function loadVehicleDetailsView(vehicleId) {
  try {
    const res = await fetch(`/api/vehicles/${vehicleId}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);

    const { vehicle, active_permit, history } = data;

    document.getElementById('vehicle-view-reg').textContent = vehicle.registration_number;
    document.getElementById('vehicle-view-model-type').textContent = `${vehicle.model} • ${vehicle.vehicle_type}`;
    document.getElementById('vehicle-view-owner-name').textContent = vehicle.owner_name;
    document.getElementById('vehicle-view-owner-phone').textContent = vehicle.phone_number;
    document.getElementById('vehicle-view-owner-email').textContent = vehicle.email;
    document.getElementById('vehicle-view-owner-address').textContent = vehicle.address;

    // Active permit box
    const activeBox = document.getElementById('vehicle-view-active-box');
    if (active_permit) {
      activeBox.innerHTML = `
        <div class="card" style="border: 2px solid var(--success); background: #f0fdf4; margin-bottom: 0;">
          <div class="card-body">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem;">
              <div>
                <span class="badge badge-success">&#10004; Currently Active Permit</span>
                <h3 style="font-size: 1.25rem; margin-top: 0.4rem; color: #065f46;">
                  Permit #${active_permit.permit_id} • ${escapeHTML(active_permit.zone_name)}
                </h3>
              </div>
              <button class="btn btn-success btn-sm" onclick="openPassCardModal(${active_permit.permit_id})">
                Open Pass Card &rarr;
              </button>
            </div>
            <div class="grid grid-cols-3" style="font-size: 0.875rem; margin-top: 1rem; border-top: 1px dashed #bbf7d0; padding-top: 0.75rem;">
              <div><span style="color: var(--text-muted);">Issue Date:</span> <strong>${active_permit.issue_date}</strong></div>
              <div><span style="color: var(--text-muted);">Expiry Date:</span> <strong style="color: #065f46;">${active_permit.expiry_date}</strong></div>
              <div><span style="color: var(--text-muted);">Location:</span> <strong>${escapeHTML(active_permit.location)}</strong></div>
            </div>
          </div>
        </div>
      `;
    } else {
      activeBox.innerHTML = `
        <div class="rule-callout info" style="margin-bottom: 0;">
          <div class="rule-callout-title">&#8505;&#65039; No Active Permit Assigned</div>
          <p>This vehicle does not currently hold an active parking permit. It is eligible to submit a new application.</p>
          <div style="margin-top: 0.75rem;">
            <button class="btn btn-primary btn-sm" onclick="openApplyModal(${vehicle.vehicle_id}, ${vehicle.owner_id})">+ Apply for Permit</button>
          </div>
        </div>
      `;
    }

    // Vehicle action buttons
    document.getElementById('vehicle-view-edit-btn').onclick = () => openVehicleModal(vehicle.vehicle_id);
    document.getElementById('vehicle-view-delete-btn').onclick = () => confirmDeleteVehicle(vehicle.vehicle_id, vehicle.registration_number);

    // History Table
    const hTable = document.getElementById('vehicle-view-history-table');
    hTable.innerHTML = '';
    if (history.length === 0) {
      hTable.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">No historical permit records found for this vehicle.</td></tr>`;
    } else {
      history.forEach(p => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>#${p.permit_id}</strong></td>
          <td><strong>${escapeHTML(p.zone_name)}</strong></td>
          <td>${escapeHTML(p.location)}</td>
          <td>${p.application_date}</td>
          <td>${p.issue_date && p.expiry_date ? `${p.issue_date} to ${p.expiry_date}` : '<span style="color: var(--text-light); font-style: italic;">Pending Review</span>'}</td>
          <td><span class="badge ${getStatusBadgeClass(p.permit_status)}">${p.permit_status}</span></td>
          <td style="max-width: 200px; font-size: 0.825rem; color: var(--text-muted);">${escapeHTML(p.remarks || '-')}</td>
          <td><button class="btn btn-outline btn-sm" onclick="openPassCardModal(${p.permit_id})">View Pass</button></td>
        `;
        hTable.appendChild(tr);
      });
    }
  } catch (err) {
    showToast(`Failed to load vehicle details: ${err.message}`, 'danger');
    navigateTo('vehicles');
  }
}

// -------------------------------------------------------------
// 5. PARKING ZONES VIEW CONTROLLER
// -------------------------------------------------------------
async function loadZones() {
  try {
    const searchVal = document.getElementById('zones-search-input')?.value || '';
    const res = await fetch(`/api/zones?q=${encodeURIComponent(searchVal)}`);
    const zones = await res.json();
    state.zones = zones;

    const grid = document.getElementById('zones-cards-grid');
    grid.innerHTML = '';

    if (zones.length === 0) {
      grid.innerHTML = `<div class="card" style="grid-column: span 2; text-align: center; padding: 2.5rem; color: var(--text-muted);">No parking zones found. Click "+ Add New Parking Zone" to create one.</div>`;
      return;
    }

    zones.forEach(z => {
      const card = document.createElement('div');
      card.className = `card zone-card ${z.status_class === 'danger' ? 'full' : z.status_class === 'warning' ? 'warning' : 'available'}`;
      card.innerHTML = `
        <div class="card-header">
          <div>
            <div class="card-title">${escapeHTML(z.zone_name)}</div>
            <div style="font-size: 0.85rem; color: var(--text-muted);">&#128205; ${escapeHTML(z.location)}</div>
          </div>
          <span class="badge badge-${z.status_class}">
            ${z.status_badge}
          </span>
        </div>

        <div class="card-body">
          <div class="zone-meter">
            <div class="zone-meter-labels">
              <span>Occupancy: ${z.occupancy_pct}%</span>
              <span><strong>${z.active_count}</strong> of ${z.capacity} slots occupied</span>
            </div>
            <div class="progress-bar-container">
              <div class="progress-bar-fill fill-${z.status_class}" style="width: ${Math.min(100, z.occupancy_pct)}%;"></div>
            </div>
          </div>

          <div class="grid grid-cols-3" style="margin-top: 1.25rem; font-size: 0.875rem;">
            <div>
              <div style="color: var(--text-muted); font-size: 0.8rem;">TOTAL CAPACITY</div>
              <div style="font-size: 1.25rem; font-weight: 700;">${z.capacity}</div>
            </div>
            <div>
              <div style="color: var(--text-muted); font-size: 0.8rem;">FREE SLOTS</div>
              <div style="font-size: 1.25rem; font-weight: 700; color: ${z.available_slots === 0 ? 'var(--danger)' : 'var(--success)'};">
                ${z.available_slots}
              </div>
            </div>
            <div>
              <div style="color: var(--text-muted); font-size: 0.8rem;">PERMIT FEE</div>
              <div style="font-size: 1.25rem; font-weight: 700; color: var(--primary);">
                RS ${formatFee(z.permit_fee)}
              </div>
            </div>
          </div>
        </div>

        <div class="card-footer">
          <button class="btn btn-outline btn-sm" onclick="navigateTo('permits')">View Permits</button>
          <button class="btn btn-outline btn-sm" onclick="openZoneModal(${z.zone_id})">Edit</button>
          <button class="btn btn-outline-danger btn-sm" onclick="confirmDeleteZone(${z.zone_id}, '${escapeHTML(z.zone_name)}')">Delete</button>
        </div>
      `;
      grid.appendChild(card);
    });
  } catch (err) {
    showToast(`Error loading zones: ${err.message}`, 'danger');
  }
}

// -------------------------------------------------------------
// 6. ALL PERMITS VIEW CONTROLLER
// -------------------------------------------------------------
async function loadPermits() {
  try {
    const q = document.getElementById('permits-filter-q')?.value || '';
    const status = document.getElementById('permits-filter-status')?.value || '';
    const zoneId = document.getElementById('permits-filter-zone')?.value || '';
    const dateFrom = document.getElementById('permits-filter-from')?.value || '';
    const dateTo = document.getElementById('permits-filter-to')?.value || '';

    // Populate zone dropdown if empty
    const zoneSelect = document.getElementById('permits-filter-zone');
    if (zoneSelect && zoneSelect.options.length <= 1 && state.zones.length > 0) {
      state.zones.forEach(z => {
        const opt = document.createElement('option');
        opt.value = z.zone_id;
        opt.textContent = z.zone_name;
        zoneSelect.appendChild(opt);
      });
    }

    let url = `/api/permits?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}&zone_id=${encodeURIComponent(zoneId)}&date_from=${encodeURIComponent(dateFrom)}&date_to=${encodeURIComponent(dateTo)}`;
    const res = await fetch(url);
    const permits = await res.json();
    state.permits = permits;

    const tbody = document.getElementById('permits-table-body');
    tbody.innerHTML = '';

    if (permits.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: var(--text-muted); padding: 2rem;">No permits found matching the filter criteria.</td></tr>`;
      return;
    }

    permits.forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>#${p.permit_id}</strong></td>
        <td>
          <a href="#" onclick="openVehicleViewModal(${p.vehicle_id}); return false;" style="font-weight: 800; font-family: monospace; color: var(--primary);">
            ${escapeHTML(p.registration_number)}
          </a>
          <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(p.model)}</div>
        </td>
        <td>
          <a href="#" onclick="openOwnerViewModal(${p.owner_id}); return false;">${escapeHTML(p.owner_name)}</a>
          <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(p.phone_number)}</div>
        </td>
        <td>
          <div><strong>${escapeHTML(p.zone_name)}</strong></div>
          <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(p.location)}</div>
        </td>
        <td>${p.application_date}</td>
        <td>${p.issue_date && p.expiry_date ? `${p.issue_date} to <strong>${p.expiry_date}</strong>` : '<span style="color: var(--text-light); font-style: italic;">Not issued</span>'}</td>
        <td>RS ${formatFee(p.permit_fee)}</td>
        <td><span class="badge ${getStatusBadgeClass(p.permit_status)}">${p.permit_status}</span></td>
        <td>
          <div class="table-actions">
            <button class="btn btn-outline btn-sm" onclick="openPassCardModal(${p.permit_id})">Pass Card</button>
            ${p.permit_status === 'PENDING' ? `<button class="btn btn-warning btn-sm" onclick="navigateTo('admin-review')">Review</button>` : ''}
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    showToast(`Error loading permits: ${err.message}`, 'danger');
  }
}

// -------------------------------------------------------------
// 7. ADMIN REVIEW DASHBOARD VIEW CONTROLLER
// -------------------------------------------------------------
async function loadAdminReview() {
  try {
    const [metricsRes, permitsRes] = await Promise.all([
      fetch('/api/metrics'),
      fetch('/api/permits')
    ]);

    const metrics = await metricsRes.json();
    const permits = await permitsRes.json();

    document.getElementById('admin-metric-pending').textContent = metrics.pending_permits;
    document.getElementById('admin-metric-active').textContent = metrics.active_permits;
    document.getElementById('admin-metric-rejected').textContent = metrics.rejected_permits;
    document.getElementById('admin-metric-revenue').textContent = `RS ${formatFee(metrics.estimated_revenue)}`;

    // Pending Table
    const pendingList = permits.filter(p => p.permit_status === 'PENDING');
    document.getElementById('admin-pending-count-header').textContent = pendingList.length;

    const pendingTbody = document.getElementById('admin-pending-table-body');
    pendingTbody.innerHTML = '';

    if (pendingList.length === 0) {
      pendingTbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 2.5rem;">
            <div style="font-size: 2rem; margin-bottom: 0.5rem;">&#10004;&#65039;</div>
            <div style="font-weight: 700; font-size: 1.1rem; color: var(--dark);">All caught up!</div>
            <div>There are no pending permit requests requiring review.</div>
          </td>
        </tr>
      `;
    } else {
      pendingList.forEach(p => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>#${p.permit_id}</strong></td>
          <td>
            <span style="font-weight: 800; font-family: monospace; font-size: 1.05rem; color: var(--primary);">${escapeHTML(p.registration_number)}</span>
            <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(p.model)}</div>
          </td>
          <td>
            <div><strong>${escapeHTML(p.owner_name)}</strong></div>
            <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(p.email)}</div>
          </td>
          <td>
            <div><strong>${escapeHTML(p.zone_name)}</strong></div>
            <div style="font-size: 0.8rem; color: var(--text-muted);">Fee: RS ${formatFee(p.permit_fee)}</div>
          </td>
          <td>${p.application_date}</td>
          <td style="max-width: 200px; font-size: 0.85rem; color: var(--text-muted);">${escapeHTML(p.remarks || '-')}</td>
          <td>
            <div class="table-actions">
              <button class="btn btn-success btn-sm" onclick="openApproveModal(${p.permit_id}, '${escapeHTML(p.registration_number)}', '${escapeHTML(p.zone_name)}')">&#10004; Approve</button>
              <button class="btn btn-danger btn-sm" onclick="openRejectModal(${p.permit_id}, '${escapeHTML(p.registration_number)}')">&#10006; Reject</button>
              <button class="btn btn-outline btn-sm" onclick="openViewPermitModal(${p.permit_id})">View</button>
            </div>
          </td>
        `;
        pendingTbody.appendChild(tr);
      });
    }

    // Active Permits Table (Recent 20) with Revoke option
    const activeList = permits.filter(p => p.permit_status === 'ACTIVE').slice(0, 20);
    const activeTbody = document.getElementById('admin-active-table-body');
    activeTbody.innerHTML = '';

    if (activeList.length === 0) {
      activeTbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">No active permits found.</td></tr>`;
    } else {
      activeList.forEach(p => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>#${p.permit_id}</strong></td>
          <td>
            <span style="font-weight: 700; color: var(--primary); font-family: monospace;">${escapeHTML(p.registration_number)}</span>
            <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(p.model)}</div>
          </td>
          <td>${escapeHTML(p.owner_name)}</td>
          <td>${escapeHTML(p.zone_name)}</td>
          <td>${p.issue_date}</td>
          <td><strong style="color: #065f46;">${p.expiry_date}</strong></td>
          <td><span class="badge badge-success">&#10004; ACTIVE</span></td>
          <td>
            <div class="table-actions">
              <button class="btn btn-outline btn-sm" onclick="openPassCardModal(${p.permit_id})">Pass Card</button>
              <button class="btn btn-outline-danger btn-sm" onclick="openRevokeModal(${p.permit_id}, '${escapeHTML(p.registration_number)}', '${escapeHTML(p.zone_name)}')">Revoke</button>
            </div>
          </td>
        `;
        activeTbody.appendChild(tr);
      });
    }
  } catch (err) {
    showToast(`Error loading admin review dashboard: ${err.message}`, 'danger');
  }
}

// -------------------------------------------------------------
// 8. REPORTS VIEW CONTROLLER (Occupancy & Audit Search)
// -------------------------------------------------------------
async function loadReports() {
  switchReportTab(state.activeReportTab || 'occupancy');
}

function switchReportTab(tabName) {
  state.activeReportTab = tabName;
  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
  document.querySelectorAll('.report-pane').forEach(p => p.style.display = 'none');

  const btn = document.getElementById(`tab-btn-${tabName}`);
  const pane = document.getElementById(`report-pane-${tabName}`);
  if (btn) btn.classList.add('active');
  if (pane) pane.style.display = 'block';

  if (tabName === 'occupancy') {
    renderOccupancyReport();
  } else if (tabName === 'search') {
    renderSearchReport();
  }
}

async function renderOccupancyReport() {
  try {
    const res = await fetch('/api/zones');
    const zones = await res.json();

    const totalCap = zones.reduce((s, z) => s + z.capacity, 0);
    const totalActive = zones.reduce((s, z) => s + z.active_count, 0);
    const totalFree = zones.reduce((s, z) => s + z.available_slots, 0);
    const totalRev = zones.reduce((s, z) => s + z.total_revenue, 0);
    const overallPct = totalCap > 0 ? ((totalActive / totalCap) * 100).toFixed(1) : 0;

    document.getElementById('report-total-capacity').textContent = totalCap;
    document.getElementById('report-total-active').textContent = totalActive;
    document.getElementById('report-total-free').textContent = totalFree;
    document.getElementById('report-total-revenue').textContent = `RS ${formatFee(totalRev)}`;
    document.getElementById('report-overall-rate').textContent = `${overallPct}%`;

    const tbody = document.getElementById('report-occupancy-tbody');
    tbody.innerHTML = '';

    zones.forEach(z => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${escapeHTML(z.zone_name)}</strong></td>
        <td>${escapeHTML(z.location)}</td>
        <td><strong>${z.capacity}</strong></td>
        <td><strong style="color: var(--primary);">${z.active_count}</strong></td>
        <td><strong style="color: ${z.available_slots === 0 ? 'var(--danger)' : 'var(--success)'};">${z.available_slots}</strong></td>
        <td>
          <div style="display: flex; justify-content: space-between; font-size: 0.8rem; margin-bottom: 0.2rem;">
            <span>${z.occupancy_pct}%</span>
            <span>${z.active_count}/${z.capacity}</span>
          </div>
          <div class="progress-bar-container">
            <div class="progress-bar-fill fill-${z.status_class}" style="width: ${Math.min(100, z.occupancy_pct)}%;"></div>
          </div>
        </td>
        <td>RS ${formatFee(z.permit_fee)}</td>
        <td><strong>RS ${formatFee(z.total_revenue)}</strong></td>
        <td><span class="badge badge-${z.status_class}">${z.status_badge}</span></td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    showToast(`Error rendering occupancy report: ${err.message}`, 'danger');
  }
}

async function renderSearchReport() {
  try {
    const q = document.getElementById('report-search-q')?.value || '';
    const status = document.getElementById('report-search-status')?.value || '';
    const zoneId = document.getElementById('report-search-zone')?.value || '';
    const dateFrom = document.getElementById('report-search-from')?.value || '';
    const dateTo = document.getElementById('report-search-to')?.value || '';

    // Populate zone select if empty
    const zoneSelect = document.getElementById('report-search-zone');
    if (zoneSelect && zoneSelect.options.length <= 1 && state.zones.length > 0) {
      state.zones.forEach(z => {
        const opt = document.createElement('option');
        opt.value = z.zone_id;
        opt.textContent = z.zone_name;
        zoneSelect.appendChild(opt);
      });
    }

    const res = await fetch(`/api/permits?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}&zone_id=${encodeURIComponent(zoneId)}&date_from=${encodeURIComponent(dateFrom)}&date_to=${encodeURIComponent(dateTo)}`);
    const results = await res.json();

    document.getElementById('report-search-count').textContent = results.length;
    const tbody = document.getElementById('report-search-tbody');
    tbody.innerHTML = '';

    if (results.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: var(--text-muted); padding: 2rem;">No matching permits found. Modify parameters above.</td></tr>`;
      return;
    }

    results.forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>#${p.permit_id}</strong></td>
        <td>
          <span style="font-family: monospace; font-weight: 700; color: var(--primary);">${escapeHTML(p.registration_number)}</span>
          <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHTML(p.model)}</div>
        </td>
        <td>${escapeHTML(p.owner_name)}</td>
        <td style="font-size: 0.85rem; color: var(--text-muted);">
          <div>${escapeHTML(p.phone_number)}</div>
          <div>${escapeHTML(p.email)}</div>
        </td>
        <td>${escapeHTML(p.zone_name)}</td>
        <td><span class="badge ${getStatusBadgeClass(p.permit_status)}">${p.permit_status}</span></td>
        <td>${p.issue_date && p.expiry_date ? `${p.issue_date} to ${p.expiry_date}` : 'Pending'}</td>
        <td>RS ${formatFee(p.permit_fee)}</td>
        <td><button class="btn btn-outline btn-sm" onclick="openPassCardModal(${p.permit_id})">Pass Card</button></td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    showToast(`Error running audit search: ${err.message}`, 'danger');
  }
}

// Export CSV features
function exportOccupancyCSV() {
  fetch('/api/zones')
    .then(r => r.json())
    .then(zones => {
      let csv = 'Zone ID,Zone Name,Location,Capacity,Active Permits,Available Slots,Occupancy Rate (%),Permit Fee (RS),Total Revenue ($),Status\n';
      zones.forEach(z => {
        csv += `"${z.zone_id}","${z.zone_name}","${z.location}",${z.capacity},${z.active_count},${z.available_slots},"${z.occupancy_pct}%",${formatFee(z.permit_fee)},${formatFee(z.total_revenue)},"${z.status_badge}"\n`;
      });
      downloadBlob(csv, 'zone_occupancy_report.csv', 'text/csv');
      showToast('Occupancy report exported to CSV successfully!', 'success');
    });
}

function exportSearchCSV() {
  const q = document.getElementById('report-search-q')?.value || '';
  const status = document.getElementById('report-search-status')?.value || '';
  const zoneId = document.getElementById('report-search-zone')?.value || '';
  const dateFrom = document.getElementById('report-search-from')?.value || '';
  const dateTo = document.getElementById('report-search-to')?.value || '';

  fetch(`/api/permits?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}&zone_id=${encodeURIComponent(zoneId)}&date_from=${encodeURIComponent(dateFrom)}&date_to=${encodeURIComponent(dateTo)}`)
    .then(r => r.json())
    .then(permits => {
      let csv = 'Permit ID,Status,Registration Plate,Vehicle Type,Model,Owner Name,Email,Phone,Zone,Application Date,Issue Date,Expiry Date,Fee (RS),Remarks\n';
      permits.forEach(p => {
        csv += `"${p.permit_id}","${p.permit_status}","${p.registration_number}","${p.vehicle_type}","${p.model}","${p.owner_name}","${p.email}","${p.phone_number}","${p.zone_name}","${p.application_date}","${p.issue_date || ''}","${p.expiry_date || ''}",${formatFee(p.permit_fee)},"${p.remarks || ''}"\n`;
      });
      downloadBlob(csv, 'permit_records_audit.csv', 'text/csv');
      showToast('Permit records exported to CSV successfully!', 'success');
    });
}

function downloadBlob(content, filename, contentType) {
  const blob = new Blob([content], { type: contentType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// -------------------------------------------------------------
// 9. PRINTABLE OFFICIAL PERMIT PASS CARD
// -------------------------------------------------------------
async function loadPermitPass(permitId) {
  try {
    const res = await fetch(`/api/permits/${permitId}`);
    const p = await res.json();
    if (p.error) throw new Error(p.error);

    document.getElementById('pass-permit-id').textContent = p.permit_id;
    document.getElementById('pass-permit-number').textContent = `#PK-${String(p.permit_id).padStart(5, '0')}`;
    document.getElementById('pass-zone-name').textContent = p.zone_name;
    document.getElementById('pass-location').textContent = p.location;
    document.getElementById('pass-registration').textContent = p.registration_number;
    document.getElementById('pass-model-type').textContent = `${p.model} • ${p.vehicle_type}`;
    document.getElementById('pass-owner-name').textContent = p.owner_name;
    document.getElementById('pass-owner-phone').textContent = p.phone_number;
    document.getElementById('pass-issue-date').textContent = p.issue_date || 'Pending';
    document.getElementById('pass-expiry-date').textContent = p.expiry_date || 'Pending Review';
    document.getElementById('pass-rate').textContent = `RS ${formatFee(p.permit_fee)}`;
    document.getElementById('pass-sec-code').textContent = `SEC-VERIFY-${p.permit_id}-${p.registration_number}`;
    document.getElementById('pass-remarks').textContent = p.remarks || 'No remarks recorded.';
    document.getElementById('pass-app-date').textContent = p.application_date;

    const badge = document.getElementById('pass-status-badge');
    badge.className = `badge ${getStatusBadgeClass(p.permit_status)}`;
    badge.textContent = p.permit_status;
  } catch (err) {
    showToast(`Error loading permit pass: ${err.message}`, 'danger');
    navigateTo('permits');
  }
}

// -------------------------------------------------------------
// 10. DYNAMIC PERMIT APPLICATION PORTAL & RULE VALIDATION
// -------------------------------------------------------------
function initApplicationPortalRules() {
  const ownerSelect = document.getElementById('apply_owner_select');
  const vehicleSelect = document.getElementById('apply_vehicle_select');
  const zoneSelect = document.getElementById('apply_zone_select');
  const vehicleAlert = document.getElementById('apply_vehicle_alert');
  const zoneAlert = document.getElementById('apply_zone_alert');
  const submitBtn = document.getElementById('apply_submit_btn');
  const feeDisplay = document.getElementById('apply_fee_display');
  const capDisplay = document.getElementById('apply_cap_display');

  let vehicleBlocked = false;
  let zoneBlocked = false;

  function updateButtonState() {
    if (submitBtn) {
      submitBtn.disabled = vehicleBlocked || zoneBlocked;
      submitBtn.style.opacity = (vehicleBlocked || zoneBlocked) ? '0.5' : '1';
      submitBtn.style.cursor = (vehicleBlocked || zoneBlocked) ? 'not-allowed' : 'pointer';
    }
  }

  // 1. Dynamic Vehicle Filtering when Owner is Selected
  if (ownerSelect) {
    ownerSelect.addEventListener('change', async () => {
      const ownerId = ownerSelect.value;
      if (!ownerId) {
        populateVehicleDropdown(state.vehicles);
        return;
      }
      try {
        const res = await fetch(`/api/vehicles?owner_id=${ownerId}`);
        const vehicles = await res.json();
        populateVehicleDropdown(vehicles);
      } catch (err) {
        console.error('Error fetching owner vehicles:', err);
      }
    });
  }

  // 2. Single Active Permit Rule Check on Vehicle Change
  if (vehicleSelect) {
    vehicleSelect.addEventListener('change', async () => {
      const vehicleId = vehicleSelect.value;
      if (!vehicleId) {
        vehicleAlert.style.display = 'none';
        vehicleBlocked = false;
        updateButtonState();
        return;
      }

      try {
        const res = await fetch(`/api/vehicles/${vehicleId}/status`);
        const data = await res.json();

        if (data.has_active_permit) {
          vehicleBlocked = true;
          const p = data.active_permit;
          vehicleAlert.innerHTML = `
            <strong>Single Active Permit Policy Violation:</strong> 
            This vehicle already holds an ACTIVE permit (<strong>#${p.permit_id}</strong> in <em>${escapeHTML(p.zone_name)}</em>) 
            valid through <strong>${p.expiry_date}</strong>. System policy strictly prohibits multiple active permits for the same vehicle.
          `;
          vehicleAlert.style.display = 'block';
        } else {
          vehicleBlocked = false;
          vehicleAlert.style.display = 'none';
        }
        updateButtonState();
      } catch (err) {
        console.error('Error verifying vehicle status:', err);
      }
    });
  }

  // 3. Zone Capacity Enforcement on Zone Change
  if (zoneSelect) {
    zoneSelect.addEventListener('change', async () => {
      const zoneId = zoneSelect.value;
      if (!zoneId) {
        zoneAlert.style.display = 'none';
        feeDisplay.textContent = 'RS 0.00';
        capDisplay.textContent = '--';
        zoneBlocked = false;
        updateButtonState();
        return;
      }

      try {
        const res = await fetch(`/api/zones/${zoneId}/capacity`);
        const data = await res.json();

        feeDisplay.textContent = `RS ${formatFee(data.permit_fee)}`;
        capDisplay.textContent = `${data.free_slots} / ${data.capacity} spots available`;

        if (!data.has_space || data.free_slots <= 0) {
          zoneBlocked = true;
          zoneAlert.innerHTML = `
            <strong>Zone Capacity Full:</strong> 
            <em>${escapeHTML(data.zone_name)}</em> has reached its maximum capacity of <strong>${data.capacity} vehicles</strong> (0 spots free). 
            No new applications can be accepted or approved for this zone until space is freed.
          `;
          zoneAlert.style.display = 'block';
        } else {
          zoneBlocked = false;
          zoneAlert.style.display = 'none';
        }
        updateButtonState();
      } catch (err) {
        console.error('Error checking zone capacity:', err);
      }
    });
  }
}

function populateVehicleDropdown(vehiclesList, selectedVehicleId = null) {
  const select = document.getElementById('apply_vehicle_select');
  if (!select) return;

  select.innerHTML = '<option value="">-- Choose a Vehicle --</option>';
  vehiclesList.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v.vehicle_id;
    opt.textContent = `${v.registration_number} - ${v.model} (${v.vehicle_type}) [Owner: ${v.owner_name || 'Assigned'}]`;
    if (v.active_permit_id) {
      opt.textContent += ` [ACTIVE IN ${v.active_zone_name || 'Zone'}]`;
    }
    if (selectedVehicleId && v.vehicle_id == selectedVehicleId) opt.selected = true;
    select.appendChild(opt);
  });
  select.disabled = false;
}

// -------------------------------------------------------------
// 11. MODAL CONTROLLERS & FORM SUBMISSIONS
// -------------------------------------------------------------
function initModalListeners() {
  // Close modals on close button or cancel
  document.querySelectorAll('.modal-close, [data-modal-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      const modal = btn.closest('.modal-backdrop');
      if (modal) modal.classList.remove('active');
    });
  });

  // Close modal when clicking backdrop (except mandatory login modal)
  document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop && backdrop.id !== 'modal-login') {
        backdrop.classList.remove('active');
      }
    });
  });

  // Escape key closes modal (except mandatory login modal)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop.active').forEach(m => {
        if (m.id !== 'modal-login') m.classList.remove('active');
      });
    }
  });

  // Apply Form Submission
  const applyForm = document.getElementById('apply_permit_form');
  if (applyForm) {
    applyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const vehicle_id = document.getElementById('apply_vehicle_select').value;
      const zone_id = document.getElementById('apply_zone_select').value;
      const remarks = document.getElementById('apply_remarks').value;

      try {
        const res = await fetch('/api/permits/apply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ vehicle_id, zone_id, remarks })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to submit application.');

        showToast(data.message, 'success');
        closeModal('modal-apply-permit');
        applyForm.reset();
        navigateTo('permits');
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }

  // Owner Form Submission
  const ownerForm = document.getElementById('owner_form');
  if (ownerForm) {
    ownerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('owner_form_id').value;
      const body = {
        owner_name: document.getElementById('owner_form_name').value,
        phone_number: document.getElementById('owner_form_phone').value,
        email: document.getElementById('owner_form_email').value,
        address: document.getElementById('owner_form_address').value
      };

      try {
        const url = id ? `/api/owners/${id}` : '/api/owners';
        const method = id ? 'PUT' : 'POST';
        const res = await fetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save owner.');

        showToast(id ? 'Owner profile updated successfully!' : 'Owner registered successfully!', 'success');
        closeModal('modal-owner');
        ownerForm.reset();
        loadOwners();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }

  // Vehicle Form Submission
  const vehicleForm = document.getElementById('vehicle_form');
  if (vehicleForm) {
    vehicleForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('vehicle_form_id').value;
      const body = {
        registration_number: document.getElementById('vehicle_form_reg').value,
        vehicle_type: document.getElementById('vehicle_form_type').value,
        model: document.getElementById('vehicle_form_model').value,
        owner_id: document.getElementById('vehicle_form_owner').value
      };

      try {
        const url = id ? `/api/vehicles/${id}` : '/api/vehicles';
        const method = id ? 'PUT' : 'POST';
        const res = await fetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save vehicle.');

        showToast(id ? 'Vehicle updated successfully!' : 'Vehicle registered and linked to owner!', 'success');
        closeModal('modal-vehicle');
        vehicleForm.reset();
        loadVehicles();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }

  // Zone Form Submission
  const zoneForm = document.getElementById('zone_form');
  if (zoneForm) {
    zoneForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('zone_form_id').value;
      const body = {
        zone_name: document.getElementById('zone_form_name').value,
        location: document.getElementById('zone_form_location').value,
        capacity: document.getElementById('zone_form_capacity').value,
        permit_fee: document.getElementById('zone_form_fee').value
      };

      try {
        const url = id ? `/api/zones/${id}` : '/api/zones';
        const method = id ? 'PUT' : 'POST';
        const res = await fetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save parking zone.');

        showToast(id ? 'Parking zone updated successfully!' : 'New parking zone established!', 'success');
        closeModal('modal-zone');
        zoneForm.reset();
        loadZones();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }

  // Approve Permit Form Submission
  const approveForm = document.getElementById('approve_form');
  if (approveForm) {
    approveForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const permitId = document.getElementById('approve_permit_id').value;
      const issue_date = document.getElementById('approve_issue_date').value;
      const expiry_date = document.getElementById('approve_expiry_date').value;
      const remarks = document.getElementById('approve_remarks').value;

      try {
        const res = await fetch(`/api/permits/${permitId}/approve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ issue_date, expiry_date, remarks })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Approval failed.');

        showToast(data.message, 'success');
        closeModal('modal-approve');
        loadAdminReview();
        updatePendingBadgeCounter();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }

  // Reject Permit Form Submission
  const rejectForm = document.getElementById('reject_form');
  if (rejectForm) {
    rejectForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const permitId = document.getElementById('reject_permit_id').value;
      const rejection_reason = document.getElementById('reject_reason').value;

      try {
        const res = await fetch(`/api/permits/${permitId}/reject`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rejection_reason })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Rejection failed.');

        showToast(data.message, 'warning');
        closeModal('modal-reject');
        loadAdminReview();
        updatePendingBadgeCounter();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }

  // Revoke Permit Form Submission
  const revokeForm = document.getElementById('revoke_form');
  if (revokeForm) {
    revokeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const permitId = document.getElementById('revoke_permit_id').value;
      const revocation_reason = document.getElementById('revoke_reason').value;

      try {
        const res = await fetch(`/api/permits/${permitId}/revoke`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ revocation_reason })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Revocation failed.');

        showToast(data.message, 'info');
        closeModal('modal-revoke');
        loadAdminReview();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }
}

// Open Apply for Permit Modal
async function openApplyModal(presetVehicleId = null, presetOwnerId = null) {
  try {
    const [ownersRes, vehiclesRes, zonesRes] = await Promise.all([
      fetch('/api/owners'),
      fetch('/api/vehicles'),
      fetch('/api/zones')
    ]);

    const owners = await ownersRes.json();
    const vehicles = await vehiclesRes.json();
    const zones = await zonesRes.json();

    state.owners = owners;
    state.vehicles = vehicles;
    state.zones = zones;

    // Populate Owner filter
    const ownerSelect = document.getElementById('apply_owner_select');
    ownerSelect.innerHTML = '<option value="">-- Choose an Owner to Filter Vehicles, or Pick Below --</option>';
    owners.forEach(o => {
      const opt = document.createElement('option');
      opt.value = o.owner_id;
      opt.textContent = `${o.owner_name} (${o.email} • ${o.phone_number})`;
      if (presetOwnerId && o.owner_id == presetOwnerId) opt.selected = true;
      ownerSelect.appendChild(opt);
    });

    // Populate Vehicles
    let vList = vehicles;
    if (presetOwnerId) {
      vList = vehicles.filter(v => v.owner_id == presetOwnerId);
    }
    populateVehicleDropdown(vList, presetVehicleId);

    // Populate Zones
    const zoneSelect = document.getElementById('apply_zone_select');
    zoneSelect.innerHTML = '<option value="">-- Select Parking Zone --</option>';
    zones.forEach(z => {
      const opt = document.createElement('option');
      opt.value = z.zone_id;
      opt.textContent = `${z.zone_name} • Fee: RS ${formatFee(z.permit_fee)} (${z.available_slots}/${z.capacity} free) ${z.is_full ? '[FULL]' : ''}`;
      if (z.is_full) opt.disabled = true;
      zoneSelect.appendChild(opt);
    });

    // Reset warnings
    document.getElementById('apply_vehicle_alert').style.display = 'none';
    document.getElementById('apply_zone_alert').style.display = 'none';
    document.getElementById('apply_fee_display').textContent = 'RS 0.00';
    document.getElementById('apply_cap_display').textContent = '--';
    document.getElementById('apply_remarks').value = '';

    // Ensure submit button is active and clearly styled
    const submitBtn = document.getElementById('apply_submit_btn');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.style.opacity = '1';
      submitBtn.style.cursor = 'pointer';
      submitBtn.innerHTML = '&#10010; Add Permit (Save to SQL)';
    }

    openModal('modal-apply-permit');

    // Trigger checks if pre-selected
    if (presetVehicleId) {
      document.getElementById('apply_vehicle_select').dispatchEvent(new Event('change'));
    }
  } catch (err) {
    showToast(`Failed to open application modal: ${err.message}`, 'danger');
  }
}

// Open Owner Modal (Add or Edit)
async function openOwnerModal(ownerId = null) {
  const modal = document.getElementById('modal-owner');
  const title = document.getElementById('owner_modal_title');
  const form = document.getElementById('owner_form');
  const submitBtn = document.getElementById('owner_submit_btn');
  form.reset();

  if (ownerId) {
    title.textContent = 'Edit Owner Profile';
    if (submitBtn) submitBtn.innerHTML = '&#10004; Update Owner (Save to SQL)';
    try {
      const res = await fetch(`/api/owners/${ownerId}`);
      const data = await res.json();
      const o = data.owner;
      document.getElementById('owner_form_id').value = o.owner_id;
      document.getElementById('owner_form_name').value = o.owner_name;
      document.getElementById('owner_form_phone').value = o.phone_number;
      document.getElementById('owner_form_email').value = o.email;
      document.getElementById('owner_form_address').value = o.address;
    } catch (err) {
      showToast('Error loading owner details', 'danger');
      return;
    }
  } else {
    title.textContent = 'Register New Owner';
    if (submitBtn) submitBtn.innerHTML = '&#10010; Add Owner (Save to SQL)';
    document.getElementById('owner_form_id').value = '';
  }

  openModal('modal-owner');
}

// Open Vehicle Modal (Add or Edit)
async function openVehicleModal(vehicleId = null, presetOwnerId = null) {
  const title = document.getElementById('vehicle_modal_title');
  const form = document.getElementById('vehicle_form');
  const submitBtn = document.getElementById('vehicle_submit_btn');
  form.reset();

  try {
    const res = await fetch('/api/owners');
    const owners = await res.json();

    const ownerSelect = document.getElementById('vehicle_form_owner');
    ownerSelect.innerHTML = '<option value="">-- Choose Registered Owner --</option>';
    owners.forEach(o => {
      const opt = document.createElement('option');
      opt.value = o.owner_id;
      opt.textContent = `${o.owner_name} (${o.email})`;
      if (presetOwnerId && o.owner_id == presetOwnerId) opt.selected = true;
      ownerSelect.appendChild(opt);
    });

    if (vehicleId) {
      title.textContent = 'Edit Vehicle';
      if (submitBtn) submitBtn.innerHTML = '&#10004; Update Vehicle (Save to SQL)';
      const vRes = await fetch(`/api/vehicles/${vehicleId}`);
      const data = await vRes.json();
      const v = data.vehicle;
      document.getElementById('vehicle_form_id').value = v.vehicle_id;
      document.getElementById('vehicle_form_reg').value = v.registration_number;
      document.getElementById('vehicle_form_type').value = v.vehicle_type;
      document.getElementById('vehicle_form_model').value = v.model;
      ownerSelect.value = v.owner_id;
    } else {
      title.textContent = 'Register New Vehicle';
      if (submitBtn) submitBtn.innerHTML = '&#10010; Add Vehicle (Save to SQL)';
      document.getElementById('vehicle_form_id').value = '';
    }

    openModal('modal-vehicle');
  } catch (err) {
    showToast(`Error initializing vehicle modal: ${err.message}`, 'danger');
  }
}

// Open Zone Modal (Add or Edit)
async function openZoneModal(zoneId = null) {
  const title = document.getElementById('zone_modal_title');
  const form = document.getElementById('zone_form');
  const submitBtn = document.getElementById('zone_submit_btn');
  form.reset();

  if (zoneId) {
    title.textContent = 'Edit Parking Zone';
    if (submitBtn) submitBtn.innerHTML = '&#10004; Update Zone (Save to SQL)';
    try {
      const res = await fetch(`/api/zones/${zoneId}`);
      const z = await res.json();
      document.getElementById('zone_form_id').value = z.zone_id;
      document.getElementById('zone_form_name').value = z.zone_name;
      document.getElementById('zone_form_location').value = z.location;
      document.getElementById('zone_form_capacity').value = z.capacity;
      document.getElementById('zone_form_fee').value = formatFee(z.permit_fee);
    } catch (err) {
      showToast('Error loading zone details', 'danger');
      return;
    }
  } else {
    title.textContent = 'Add New Parking Zone';
    if (submitBtn) submitBtn.innerHTML = '&#10010; Add Zone (Save to SQL)';
    document.getElementById('zone_form_id').value = '';
    document.getElementById('zone_form_capacity').value = 25;
    document.getElementById('zone_form_fee').value = '50.00';
  }

  openModal('modal-zone');
}

// Admin Approve Modal
function openApproveModal(permitId, regNumber, zoneName) {
  document.getElementById('approve_permit_id').value = permitId;
  document.getElementById('approve_permit_text').textContent = `#${permitId}`;
  document.getElementById('approve_vehicle_text').textContent = regNumber;
  document.getElementById('approve_zone_text').textContent = zoneName;

  const today = new Date().toISOString().split('T')[0];
  document.getElementById('approve_issue_date').value = today;

  // Preset 6 months
  setPresetExpiry(180);
  document.getElementById('approve_remarks').value = 'Standard term permit approved.';

  openModal('modal-approve');
}

function setPresetExpiry(days) {
  const issueInput = document.getElementById('approve_issue_date');
  let baseDate = issueInput.value ? new Date(issueInput.value) : new Date();
  baseDate.setDate(baseDate.getDate() + days);
  document.getElementById('approve_expiry_date').value = baseDate.toISOString().split('T')[0];
}

// Admin Reject Modal
function openRejectModal(permitId, regNumber) {
  document.getElementById('reject_permit_id').value = permitId;
  document.getElementById('reject_permit_text').textContent = `#${permitId}`;
  document.getElementById('reject_vehicle_text').textContent = regNumber;
  document.getElementById('reject_reason').value = '';
  openModal('modal-reject');
}

// Permit Application Details Pop-up Modal
let currentViewPermit = null;

async function openViewPermitModal(permitId) {
  try {
    const res = await fetch(`/api/permits/${permitId}`);
    const p = await res.json();
    if (!res.ok || p.error) throw new Error(p.error || 'Failed to fetch permit details');

    currentViewPermit = p;

    document.getElementById('vp_modal_permit_num').textContent = `#PK-${String(p.permit_id).padStart(5, '0')}`;

    const badge = document.getElementById('vp_modal_status_badge');
    badge.className = `badge ${getStatusBadgeClass(p.permit_status)}`;
    badge.textContent = p.permit_status;

    document.getElementById('vp_modal_plate').textContent = p.registration_number;
    document.getElementById('vp_modal_model').textContent = `${p.model || ''} • ${p.vehicle_type || ''}`;
    document.getElementById('vp_modal_zone').textContent = p.zone_name;
    document.getElementById('vp_modal_location').textContent = p.location || '-';
    document.getElementById('vp_modal_fee').textContent = `Fee: RS ${formatFee(p.permit_fee)}`;

    document.getElementById('vp_modal_owner_name').textContent = p.owner_name;
    document.getElementById('vp_modal_owner_phone').textContent = p.phone_number;
    document.getElementById('vp_modal_owner_email').textContent = p.email;
    document.getElementById('vp_modal_owner_address').textContent = p.address;

    document.getElementById('vp_modal_app_date').textContent = p.application_date || '-';
    document.getElementById('vp_modal_issue_date').textContent = p.issue_date || 'Pending Approval';
    document.getElementById('vp_modal_expiry_date').textContent = p.expiry_date || 'Pending Approval';
    document.getElementById('vp_modal_remarks').textContent = p.remarks || 'No remarks provided.';

    const actionsContainer = document.getElementById('vp_modal_action_buttons');
    actionsContainer.innerHTML = '';

    if (p.permit_status === 'PENDING') {
      const approveBtn = document.createElement('button');
      approveBtn.className = 'btn btn-success btn-sm';
      approveBtn.innerHTML = '&#10004; Approve';
      approveBtn.onclick = () => {
        closeModal('modal-view-permit');
        openApproveModal(p.permit_id, p.registration_number, p.zone_name);
      };

      const rejectBtn = document.createElement('button');
      rejectBtn.className = 'btn btn-danger btn-sm';
      rejectBtn.innerHTML = '&#10006; Reject';
      rejectBtn.onclick = () => {
        closeModal('modal-view-permit');
        openRejectModal(p.permit_id, p.registration_number);
      };

      actionsContainer.appendChild(approveBtn);
      actionsContainer.appendChild(rejectBtn);
    } else if (p.permit_status === 'ACTIVE') {
      const passBtn = document.createElement('button');
      passBtn.className = 'btn btn-primary btn-sm';
      passBtn.innerHTML = '&#128179; Pass Card';
      passBtn.onclick = () => {
        closeModal('modal-view-permit');
        openPassCardModal(p.permit_id);
      };
      actionsContainer.appendChild(passBtn);
    }

    openModal('modal-view-permit');
  } catch (err) {
    showToast(`Error viewing permit details: ${err.message}`, 'danger');
  }
}

// Pass Card Pop-up Modal Controller
let currentPassCardPermitId = null;

async function openPassCardModal(permitId) {
  try {
    const res = await fetch(`/api/permits/${permitId}`);
    const p = await res.json();
    if (!res.ok || p.error) throw new Error(p.error || 'Failed to fetch permit');

    currentPassCardPermitId = p.permit_id;

    document.getElementById('mpc_permit_num').textContent = `#${p.permit_id}`;
    document.getElementById('mpc_permit_code').textContent = `#PK-${String(p.permit_id).padStart(5, '0')}`;

    const badge = document.getElementById('mpc_status_badge');
    badge.className = `badge ${getStatusBadgeClass(p.permit_status)}`;
    badge.textContent = p.permit_status;

    document.getElementById('mpc_zone_name').textContent = p.zone_name;
    document.getElementById('mpc_location').textContent = p.location;
    document.getElementById('mpc_registration').textContent = p.registration_number;
    document.getElementById('mpc_model_type').textContent = `${p.model} • ${p.vehicle_type}`;

    document.getElementById('mpc_owner_name').textContent = p.owner_name;
    document.getElementById('mpc_owner_phone').textContent = p.phone_number;
    document.getElementById('mpc_issue_date').textContent = p.issue_date || 'Pending';
    document.getElementById('mpc_expiry_date').textContent = p.expiry_date || 'Pending Review';
    document.getElementById('mpc_rate').textContent = `RS ${formatFee(p.permit_fee)}`;
    document.getElementById('mpc_app_date').textContent = p.application_date || '-';

    document.getElementById('mpc_sec_code').textContent = `SEC-VERIFY-${p.permit_id}-${p.registration_number}`;
    document.getElementById('mpc_remarks').textContent = p.remarks || 'No remarks recorded.';

    openModal('modal-pass-card');
  } catch (err) {
    showToast(`Error opening pass card: ${err.message}`, 'danger');
  }
}

function printFromPassModal() {
  if (currentPassCardPermitId) {
    closeModal('modal-pass-card');
    navigateTo('permit-pass', { permitId: currentPassCardPermitId });
    setTimeout(() => {
      window.print();
    }, 300);
  }
}

// View Owner Details Pop-up Modal Controller
let currentViewOwnerId = null;

async function openOwnerViewModal(ownerId) {
  try {
    const res = await fetch(`/api/owners/${ownerId}`);
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Failed to fetch owner details');

    const { owner, vehicles, permits } = data;
    currentViewOwnerId = owner.owner_id;

    document.getElementById('mvo_owner_name').textContent = owner.owner_name;
    document.getElementById('mvo_owner_id').textContent = `(#${owner.owner_id})`;
    document.getElementById('mvo_phone').textContent = owner.phone_number || '-';
    document.getElementById('mvo_email').textContent = owner.email || '-';
    document.getElementById('mvo_registered').textContent = owner.created_at ? String(owner.created_at).split('T')[0] : 'Recorded';
    document.getElementById('mvo_address').textContent = owner.address || '-';

    document.getElementById('mvo_vehicles_count').textContent = vehicles.length;
    document.getElementById('mvo_permits_count').textContent = permits.length;

    // Set actions
    document.getElementById('mvo_edit_profile_btn').onclick = () => {
      closeModal('modal-view-owner');
      openOwnerModal(owner.owner_id);
    };
    document.getElementById('mvo_add_vehicle_btn').onclick = () => {
      closeModal('modal-view-owner');
      openVehicleModal(null, owner.owner_id);
    };
    document.getElementById('mvo_apply_permit_btn').onclick = () => {
      closeModal('modal-view-owner');
      openApplyModal(null, owner.owner_id);
    };

    // Render vehicles table
    const vTbody = document.getElementById('mvo_vehicles_tbody');
    vTbody.innerHTML = '';
    if (vehicles.length === 0) {
      vTbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 1rem;">No vehicles registered yet.</td></tr>`;
    } else {
      vehicles.forEach(v => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong style="font-family: monospace; color: var(--primary);">${escapeHTML(v.registration_number)}</strong></td>
          <td>${escapeHTML(v.model)}</td>
          <td><span class="badge badge-secondary">${escapeHTML(v.vehicle_type)}</span></td>
          <td>
            ${v.active_permit_id
              ? `<span class="badge badge-success">&#10004; Active in ${escapeHTML(v.active_zone_name || 'Zone')}</span>`
              : `<span class="badge badge-warning" style="background:#fef3c7; color:#92400e;">No Active Permit</span>`}
          </td>
          <td>
            ${v.active_permit_id
              ? `<button class="btn btn-outline btn-sm" onclick="closeModal('modal-view-owner'); openPassCardModal(${v.active_permit_id})">Pass Card</button>`
              : `<button class="btn btn-primary btn-sm" onclick="closeModal('modal-view-owner'); openApplyModal(${v.vehicle_id}, ${owner.owner_id})">+ Apply</button>`}
          </td>
        `;
        vTbody.appendChild(tr);
      });
    }

    // Render permits table
    const pTbody = document.getElementById('mvo_permits_tbody');
    pTbody.innerHTML = '';
    if (permits.length === 0) {
      pTbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 1rem;">No permit applications found.</td></tr>`;
    } else {
      permits.forEach(p => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>#${p.permit_id}</strong></td>
          <td><span style="font-family: monospace; font-weight: 700; color: var(--primary);">${escapeHTML(p.registration_number)}</span></td>
          <td>${escapeHTML(p.zone_name)}</td>
          <td>${p.application_date}</td>
          <td><span class="badge ${getStatusBadgeClass(p.permit_status)}">${p.permit_status}</span></td>
          <td>
            <button class="btn btn-outline btn-sm" onclick="closeModal('modal-view-owner'); openPassCardModal(${p.permit_id})">Pass Card</button>
          </td>
        `;
        pTbody.appendChild(tr);
      });
    }

    openModal('modal-view-owner');
  } catch (err) {
    showToast(`Error viewing owner details: ${err.message}`, 'danger');
  }
}

// View Vehicle Details Pop-up Modal Controller
async function openVehicleViewModal(vehicleId) {
  try {
    const res = await fetch(`/api/vehicles/${vehicleId}`);
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Failed to fetch vehicle details');

    const { vehicle, active_permit, history } = data;

    document.getElementById('mvv_reg').textContent = vehicle.registration_number;
    document.getElementById('mvv_id').textContent = `(#${vehicle.vehicle_id})`;
    document.getElementById('mvv_type_badge').textContent = vehicle.vehicle_type || '-';

    document.getElementById('mvv_plate').textContent = vehicle.registration_number;
    document.getElementById('mvv_model').textContent = vehicle.model || '-';
    document.getElementById('mvv_type').textContent = vehicle.vehicle_type || '-';

    document.getElementById('mvv_owner_name').textContent = vehicle.owner_name || '-';
    document.getElementById('mvv_owner_phone').textContent = vehicle.phone_number || '-';
    document.getElementById('mvv_owner_email').textContent = vehicle.email || '-';
    document.getElementById('mvv_owner_address').textContent = vehicle.address || '-';

    const activeBox = document.getElementById('mvv_active_permit_box');
    if (active_permit) {
      activeBox.innerHTML = `
        <div style="border: 2px solid var(--success); background: #f0fdf4; border-radius: var(--radius-md); padding: 0.9rem 1rem;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; flex-wrap: wrap;">
            <div>
              <span class="badge badge-success">&#10004; Currently Active Permit</span>
              <div style="font-size: 1.05rem; font-weight: 800; margin-top: 0.35rem; color: #065f46;">
                Permit #${active_permit.permit_id} • ${escapeHTML(active_permit.zone_name)}
              </div>
            </div>
            <button type="button" class="btn btn-success btn-sm" onclick="closeModal('modal-view-vehicle'); openPassCardModal(${active_permit.permit_id})">
              Pass Card &rarr;
            </button>
          </div>
          <div class="grid grid-cols-3" style="font-size: 0.85rem; margin-top: 0.75rem; border-top: 1px dashed #bbf7d0; padding-top: 0.6rem; gap: 0.5rem;">
            <div><span style="color: var(--text-muted);">Issue Date:</span> <strong>${active_permit.issue_date || '-'}</strong></div>
            <div><span style="color: var(--text-muted);">Expiry Date:</span> <strong style="color: #065f46;">${active_permit.expiry_date || '-'}</strong></div>
            <div><span style="color: var(--text-muted);">Location:</span> <strong>${escapeHTML(active_permit.location || '-')}</strong></div>
          </div>
        </div>
      `;
    } else {
      activeBox.innerHTML = `
        <div class="rule-callout info" style="margin-bottom: 0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem;">
          <div>
            <div class="rule-callout-title">&#8505;&#65039; No Active Permit Assigned</div>
            <p style="margin: 0; font-size: 0.85rem;">This vehicle does not currently hold an active parking permit.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="closeModal('modal-view-vehicle'); openApplyModal(${vehicle.vehicle_id}, ${vehicle.owner_id})">
            + Apply for Permit
          </button>
        </div>
      `;
    }

    document.getElementById('mvv_history_count').textContent = history.length;
    const hTbody = document.getElementById('mvv_history_tbody');
    hTbody.innerHTML = '';
    if (history.length === 0) {
      hTbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 1rem;">No permit records found for this vehicle.</td></tr>`;
    } else {
      history.forEach(p => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>#${p.permit_id}</strong></td>
          <td>
            <div><strong>${escapeHTML(p.zone_name)}</strong></div>
            <div style="font-size: 0.75rem; color: var(--text-muted);">${escapeHTML(p.location || '')}</div>
          </td>
          <td>${p.application_date || '-'}</td>
          <td>${p.issue_date && p.expiry_date ? `${p.issue_date} to ${p.expiry_date}` : '<span style="color: var(--text-light); font-style: italic;">Pending Review</span>'}</td>
          <td><span class="badge ${getStatusBadgeClass(p.permit_status)}">${p.permit_status}</span></td>
          <td>
            <button type="button" class="btn btn-outline btn-sm" onclick="closeModal('modal-view-vehicle'); openPassCardModal(${p.permit_id})">Pass Card</button>
          </td>
        `;
        hTbody.appendChild(tr);
      });
    }

    document.getElementById('mvv_edit_btn').onclick = () => {
      closeModal('modal-view-vehicle');
      openVehicleModal(vehicle.vehicle_id);
    };
    document.getElementById('mvv_delete_btn').onclick = () => {
      closeModal('modal-view-vehicle');
      confirmDeleteVehicle(vehicle.vehicle_id, vehicle.registration_number);
    };

    openModal('modal-view-vehicle');
  } catch (err) {
    showToast(`Error viewing vehicle details: ${err.message}`, 'danger');
  }
}

let currentMysqlPermit = null;

// Authentication & Logout Handler
function openLoginModal() {
  const userInput = document.getElementById('login_username');
  const passInput = document.getElementById('login_password');
  const errorBox = document.getElementById('login_error_msg');
  const toggleBtn = document.getElementById('login_toggle_pass_btn');

  if (userInput) userInput.value = '';
  if (passInput) {
    passInput.value = '';
    passInput.type = 'password';
  }
  if (toggleBtn) toggleBtn.textContent = 'Show';
  if (errorBox) {
    errorBox.textContent = '';
    errorBox.style.display = 'none';
  }
  openModal('modal-login');
}

function toggleLoginPasswordVisibility() {
  const passInput = document.getElementById('login_password');
  const toggleBtn = document.getElementById('login_toggle_pass_btn');
  if (!passInput || !toggleBtn) return;

  if (passInput.type === 'password') {
    passInput.type = 'text';
    toggleBtn.textContent = 'Hide';
  } else {
    passInput.type = 'password';
    toggleBtn.textContent = 'Show';
  }
}

function initAuth() {
  const isLoggedOut = localStorage.getItem('park_permit_logged_out') === 'true';
  if (isLoggedOut) {
    openLoginModal();
  }
}

function handleLogout() {
  localStorage.setItem('park_permit_logged_out', 'true');
  showToast('You have been logged out of the administrator portal.', 'info');
  openLoginModal();
}

function handleLoginSubmit(event) {
  event.preventDefault();
  const user = document.getElementById('login_username').value.trim();
  const pass = document.getElementById('login_password').value;
  const errorBox = document.getElementById('login_error_msg');

  const showLoginError = (msg) => {
    if (errorBox) {
      errorBox.textContent = msg;
      errorBox.style.display = 'block';
    }
    showToast(msg, 'warning');
  };

  if (!user) {
    showLoginError('Please enter your username.');
    return;
  }

  const hasMinLength = pass.length >= 8;
  const hasLetters = /[A-Za-z]/.test(pass);
  const hasDigits = /[0-9]/.test(pass);

  if (!hasMinLength || !hasLetters || !hasDigits) {
    showLoginError('Password must be at least 8 characters long and include both letters and numbers.');
    return;
  }

  if (errorBox) {
    errorBox.textContent = '';
    errorBox.style.display = 'none';
  }

  localStorage.removeItem('park_permit_logged_out');
  closeModal('modal-login');
  showToast(`Welcome back, ${user}! Administrator session active.`, 'success');
  navigateTo(state.currentView || 'dashboard');
}

// Direct One-Click Permit Approval
async function directApprovePermit(permitId, regNumber) {
  if (!confirm(`Directly approve permit #${permitId} for vehicle "${regNumber}" for 90 days?`)) {
    return;
  }

  const today = new Date().toISOString().split('T')[0];
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + 90);
  const expiryStr = expiryDate.toISOString().split('T')[0];

  try {
    const res = await fetch(`/api/permits/${permitId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        issue_date: today,
        expiry_date: expiryStr,
        remarks: 'Directly approved by Administrator'
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Direct approval failed');

    showToast(`Permit #${permitId} (${regNumber}) directly approved! Valid until ${expiryStr}.`, 'success');
    loadAdminReview();
    updatePendingBadgeCounter();
  } catch (err) {
    showToast(`Approval failed: ${err.message}`, 'danger');
  }
}

// MySQL Option Modal for Permit Review (Approve/Reject via MySQL)
function openMysqlReviewModal(permitId, regNumber, ownerName, zoneName) {
  currentMysqlPermit = { permitId, regNumber, ownerName, zoneName };

  document.getElementById('mysql_permit_badge').textContent = `#${permitId}`;
  document.getElementById('mysql_vehicle_text').textContent = regNumber;
  document.getElementById('mysql_owner_text').textContent = ownerName;
  document.getElementById('mysql_zone_text').textContent = zoneName;

  const today = new Date().toISOString().split('T')[0];
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + 90);
  const expiryStr = expiryDate.toISOString().split('T')[0];

  const approveSql = `-- Option A: Approve permit in MySQL (ACTIVE for 90 days)
UPDATE permits
SET permit_status = 'ACTIVE',
    issue_date = '${today}',
    expiry_date = '${expiryStr}',
    remarks = 'Approved by Admin in MySQL',
    updated_at = NOW()
WHERE permit_id = ${permitId};`;

  const rejectSql = `-- Option B: Reject permit application in MySQL
UPDATE permits
SET permit_status = 'REJECTED',
    remarks = 'Declined by Administrator via MySQL',
    updated_at = NOW()
WHERE permit_id = ${permitId};`;

  document.getElementById('sql_approve_code').textContent = approveSql;
  document.getElementById('sql_reject_code').textContent = rejectSql;

  openModal('modal-mysql-review');
}

function copySqlSnippet(elementId, btn) {
  const codeEl = document.getElementById(elementId);
  if (!codeEl) return;
  navigator.clipboard.writeText(codeEl.textContent).then(() => {
    const originalText = btn.innerHTML;
    btn.innerHTML = '&#10004; Copied!';
    setTimeout(() => {
      btn.innerHTML = originalText;
    }, 2000);
    showToast('SQL statement copied to clipboard for MySQL Workbench/CLI!', 'success');
  }).catch(() => {
    showToast('Failed to copy to clipboard', 'warning');
  });
}

async function runMysqlAction(action) {
  if (!currentMysqlPermit) return;
  const permitId = currentMysqlPermit.permitId;
  const regNumber = currentMysqlPermit.regNumber;

  const today = new Date().toISOString().split('T')[0];
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + 90);
  const expiryStr = expiryDate.toISOString().split('T')[0];

  try {
    if (action === 'approve') {
      const res = await fetch(`/api/permits/${permitId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issue_date: today,
          expiry_date: expiryStr,
          remarks: 'Approved by Administrator in MySQL'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'MySQL approval query failed');
      showToast(`Permit #${permitId} (${regNumber}) successfully APPROVED in MySQL!`, 'success');
    } else {
      const res = await fetch(`/api/permits/${permitId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rejection_reason: 'Declined by Administrator via MySQL'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'MySQL rejection query failed');
      showToast(`Permit #${permitId} (${regNumber}) successfully REJECTED in MySQL!`, 'info');
    }
    closeModal('modal-mysql-review');
    loadAdminReview();
    updatePendingBadgeCounter();
  } catch (err) {
    showToast(`Error executing in MySQL: ${err.message}`, 'danger');
  }
}

// Admin Revoke Modal
function openRevokeModal(permitId, regNumber, zoneName) {
  document.getElementById('revoke_permit_id').value = permitId;
  document.getElementById('revoke_permit_text').textContent = `#${permitId}`;
  document.getElementById('revoke_vehicle_text').textContent = regNumber;
  document.getElementById('revoke_zone_text').textContent = zoneName;
  document.getElementById('revoke_reason').value = '';
  openModal('modal-revoke');
}

// Delete Confirmations
function confirmDeleteOwner(ownerId, ownerName) {
  if (confirm(`Are you sure you want to delete owner "${ownerName}"? All their registered vehicles and permits will be deleted.`)) {
    fetch(`/api/owners/${ownerId}`, { method: 'DELETE' })
      .then(r => r.json())
      .then(d => {
        showToast(d.message || 'Owner deleted', 'info');
        loadOwners();
        navigateTo('owners');
      })
      .catch(e => showToast(e.message, 'danger'));
  }
}

function confirmDeleteVehicle(vehicleId, regNumber) {
  if (confirm(`Are you sure you want to delete vehicle "${regNumber}"? Associated permits will also be removed.`)) {
    fetch(`/api/vehicles/${vehicleId}`, { method: 'DELETE' })
      .then(r => r.json())
      .then(d => {
        showToast(d.message || 'Vehicle deleted', 'info');
        loadVehicles();
        navigateTo('vehicles');
      })
      .catch(e => showToast(e.message, 'danger'));
  }
}

function confirmDeleteZone(zoneId, zoneName) {
  if (confirm(`Are you sure you want to delete parking facility "${zoneName}"?`)) {
    fetch(`/api/zones/${zoneId}`, { method: 'DELETE' })
      .then(r => r.json())
      .then(d => {
        if (d.error) throw new Error(d.error);
        showToast(d.message || 'Parking zone deleted', 'info');
        loadZones();
      })
      .catch(e => showToast(e.message, 'danger'));
  }
}

// One-click Reset / Re-seed SQL Database
async function resetDatabase() {
  if (confirm('Reset and seed SQL database with fresh realistic sample data? (All SQL tables will refresh)')) {
    try {
      const res = await fetch('/api/seed/reset', { method: 'POST' });
      const data = await res.json();
      showToast('SQL database reset and re-seeded successfully!', 'success');
      loadDashboard();
    } catch (err) {
      showToast(`Database reset failed: ${err.message}`, 'danger');
    }
  }
}

// -------------------------------------------------------------
// 12. UTILITY & TOAST HELPERS
// -------------------------------------------------------------
function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('active');
    document.body.style.overflow = 'auto';
  }
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toasts-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <div style="flex: 1;">${escapeHTML(message)}</div>
    <button class="toast-close">&times;</button>
  `;

  toast.querySelector('.toast-close').addEventListener('click', () => toast.remove());
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(50px)';
    setTimeout(() => toast.remove(), 400);
  }, 5000);
}

function getStatusBadgeClass(status) {
  switch (status) {
    case 'ACTIVE': return 'badge-success';
    case 'PENDING': return 'badge-warning';
    case 'REJECTED': return 'badge-danger';
    case 'EXPIRED': return 'badge-secondary';
    case 'REVOKED': return 'badge-dark';
    default: return 'badge-info';
  }
}

function escapeHTML(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

