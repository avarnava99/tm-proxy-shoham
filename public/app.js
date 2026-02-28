const API = '';

// --- Tab navigation ---
document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
    refresh();
  });
});

// --- Helpers ---
async function api(path, opts) {
  const res = await fetch(API + path, opts);
  return res.json();
}

function post(path, body) {
  return api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

function patch(path, body) {
  return api(path, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

function del(path) {
  return api(path, { method: 'DELETE' });
}

// --- Populate dropdowns ---
async function populateDropdowns() {
  const [cities, types] = await Promise.all([api('/api/cities'), api('/api/truck-types')]);

  document.querySelectorAll('select[name="base_city"], select[name="pickup_city"], select[name="delivery_city"]').forEach(sel => {
    const first = sel.options[0];
    sel.innerHTML = '';
    sel.appendChild(first);
    cities.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      sel.appendChild(opt);
    });
  });

  document.querySelectorAll('select[name="truck_type"], select[name="truck_type_needed"]').forEach(sel => {
    const first = sel.options[0];
    sel.innerHTML = '';
    sel.appendChild(first);
    types.forEach(t => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      sel.appendChild(opt);
    });
  });
}

// --- Dashboard ---
async function loadDashboard() {
  const stats = await api('/api/stats');
  document.getElementById('stat-truckers').textContent = stats.truckers;
  document.getElementById('stat-available').textContent = stats.available_truckers;
  document.getElementById('stat-open').textContent = stats.open_cargo;
  document.getElementById('stat-matched').textContent = stats.matched_cargo;

  const matches = await api('/api/matches');
  const list = document.getElementById('matches-list');
  if (matches.length === 0) {
    list.innerHTML = '<div class="empty-msg">No matches yet. Post cargo and register truckers to get started.</div>';
    return;
  }
  list.innerHTML = matches.map(m => `
    <div class="card">
      <div class="info">
        <strong>${esc(m.cargo_desc)}</strong>
        <small>${esc(m.pickup_city)} &rarr; ${esc(m.delivery_city)} &bull; ${esc(m.pickup_date)}</small>
        <small>Trucker: ${esc(m.trucker_name)} (${esc(m.license_plate)}) &bull; ${esc(m.truck_type)}</small>
      </div>
      <span class="badge matched">${m.status}</span>
    </div>
  `).join('');
}

// --- Truckers ---
async function loadTruckers() {
  const truckers = await api('/api/truckers');
  const list = document.getElementById('truckers-list');
  if (truckers.length === 0) {
    list.innerHTML = '<div class="empty-msg">No truckers registered yet.</div>';
    return;
  }
  list.innerHTML = truckers.map(t => `
    <div class="card">
      <div class="info">
        <strong>${esc(t.name)}</strong> &mdash; ${esc(t.truck_type)} (${t.capacity_tons}t)
        <small>${esc(t.base_city)} &bull; ${esc(t.license_plate)} &bull; ${esc(t.phone)}</small>
      </div>
      <div class="actions">
        <span class="badge ${t.available ? 'available' : 'unavailable'}">${t.available ? 'Available' : 'Busy'}</span>
        <button class="btn btn-toggle" onclick="toggleAvail(${t.id}, ${t.available})">${t.available ? 'Set Busy' : 'Set Free'}</button>
        <button class="btn btn-delete" onclick="deleteTrucker(${t.id})">Remove</button>
      </div>
    </div>
  `).join('');
}

document.getElementById('trucker-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = Object.fromEntries(fd);
  data.capacity_tons = parseFloat(data.capacity_tons);
  await post('/api/truckers', data);
  e.target.reset();
  refresh();
});

async function toggleAvail(id, current) {
  await patch(`/api/truckers/${id}/availability`, { available: !current });
  refresh();
}

async function deleteTrucker(id) {
  if (confirm('Remove this trucker?')) {
    await del(`/api/truckers/${id}`);
    refresh();
  }
}

// --- Cargo ---
async function loadCargo() {
  const cargo = await api('/api/cargo');
  const list = document.getElementById('cargo-list');
  if (cargo.length === 0) {
    list.innerHTML = '<div class="empty-msg">No cargo posted yet.</div>';
    return;
  }
  list.innerHTML = cargo.map(c => `
    <div class="card">
      <div class="info">
        <strong>${esc(c.description)}</strong> (${c.weight_tons}t)
        <small>${esc(c.pickup_city)} &rarr; ${esc(c.delivery_city)} &bull; ${esc(c.pickup_date)}</small>
        <small>Shipper: ${esc(c.shipper_name)} &bull; ${esc(c.shipper_phone)}${c.truck_type_needed ? ' &bull; Needs: ' + esc(c.truck_type_needed) : ''}</small>
      </div>
      <div class="actions">
        <span class="badge ${c.status}">${c.status}</span>
        ${c.status === 'open' ? `<button class="btn btn-delete" onclick="deleteCargo(${c.id})">Cancel</button>` : ''}
      </div>
    </div>
  `).join('');

  // Also populate matching dropdown
  const sel = document.getElementById('match-cargo-select');
  const openCargo = cargo.filter(c => c.status === 'open');
  sel.innerHTML = '<option value="">Select Cargo…</option>' +
    openCargo.map(c => `<option value="${c.id}">${esc(c.description)} (${c.weight_tons}t) — ${esc(c.pickup_city)} → ${esc(c.delivery_city)}</option>`).join('');
}

document.getElementById('cargo-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = Object.fromEntries(fd);
  data.weight_tons = parseFloat(data.weight_tons);
  await post('/api/cargo', data);
  e.target.reset();
  refresh();
});

async function deleteCargo(id) {
  if (confirm('Cancel this cargo posting?')) {
    await del(`/api/cargo/${id}`);
    refresh();
  }
}

// --- Matching ---
document.getElementById('find-matches-btn').addEventListener('click', async () => {
  const cargoId = document.getElementById('match-cargo-select').value;
  if (!cargoId) return alert('Please select cargo first');
  const matches = await api(`/api/cargo/${cargoId}/matches`);
  const results = document.getElementById('match-results');
  if (matches.length === 0) {
    results.innerHTML = '<div class="empty-msg">No matching truckers found. Try adjusting cargo requirements.</div>';
    return;
  }
  results.innerHTML = matches.map(t => `
    <div class="card">
      <div class="info">
        <strong>${esc(t.name)}</strong> &mdash; ${esc(t.truck_type)} (${t.capacity_tons}t)
        <small>${esc(t.base_city)} &bull; ${esc(t.license_plate)} &bull; ${esc(t.phone)}</small>
      </div>
      <div class="actions">
        ${t.distance_km !== null ? `<span class="distance-tag">${t.distance_km} km away</span>` : ''}
        <button class="btn btn-match" onclick="assignMatch(${cargoId}, ${t.id})">Assign</button>
      </div>
    </div>
  `).join('');
});

async function assignMatch(cargoId, truckerId) {
  await post('/api/matches', { cargo_id: cargoId, trucker_id: truckerId });
  document.getElementById('match-results').innerHTML = '<div class="empty-msg">Match assigned!</div>';
  refresh();
}

// --- Refresh ---
function refresh() {
  loadDashboard();
  loadTruckers();
  loadCargo();
}

// --- XSS protection ---
function esc(str) {
  if (str == null) return '';
  const d = document.createElement('div');
  d.textContent = String(str);
  return d.innerHTML;
}

// --- Init ---
populateDropdowns();
refresh();
