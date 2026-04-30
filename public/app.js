'use strict';

// ── State ─────────────────────────────────────────────────────────────────────
const state = {
  feeds: [],            // metadata from /api/feeds
  results: {},          // id → check result
  selected: null,       // currently selected feed id
  checkingSet: new Set(),
  filters: { state: '', status: '', version: '' },
};

// ── Corridor Layer ────────────────────────────────────────────────────────────
let corridorLayer = null;
let corridorFeedId = null;

const IMPACT_COLORS = {
  'all-lanes-closed':              '#ef4444',
  'some-lanes-closed':             '#f97316',
  'some-lanes-closed-merge-left':  '#f97316',
  'some-lanes-closed-merge-right': '#f97316',
  'reduced-speed-limit':           '#eab308',
  'lanes-open-shift-left':         '#eab308',
  'lanes-open-shift-right':        '#eab308',
  'alternating-one-way':           '#eab308',
  'all-lanes-open':                '#22c55e',
  'unknown':                       '#64748b',
};

async function toggleCorridors(feedId) {
  if (corridorFeedId === feedId) {
    clearCorridors();
    refreshCorridorButton();
    return;
  }
  await loadCorridors(feedId);
}

async function loadCorridors(feedId) {
  clearCorridors();
  const btn = document.getElementById('btn-corridors');
  if (btn) { btn.disabled = true; btn.textContent = 'Loading work zones…'; }

  try {
    const res = await fetch(`/api/feeds/${feedId}/features`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const geojson = await res.json();

    if (!geojson.features?.length) {
      if (btn) { btn.disabled = false; btn.textContent = '⚠ No geometry in feed'; }
      return;
    }

    corridorLayer = L.geoJSON(geojson, {
      style: corridorStyle,
      pointToLayer: (_f, latlng) => L.circleMarker(latlng, { radius: 5 }),
      onEachFeature: (feature, layer) => {
        layer.bindPopup(() => buildCorridorPopup(feature), { maxWidth: 300 });
        layer.on('mouseover', function () { this.setStyle({ weight: 5, opacity: 1 }); this.bringToFront(); });
        layer.on('mouseout',  function () { corridorLayer?.resetStyle(this); });
      },
    }).addTo(map);

    const bounds = corridorLayer.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 11 });

    corridorFeedId = feedId;
    document.getElementById('corridor-legend').hidden = false;
    refreshCorridorButton();
  } catch (err) {
    if (btn) { btn.disabled = false; btn.textContent = `⚠ ${err.message}`; }
  }
}

function clearCorridors() {
  if (corridorLayer) { map.removeLayer(corridorLayer); corridorLayer = null; }
  corridorFeedId = null;
  const cl = document.getElementById('corridor-legend');
  if (cl) cl.hidden = true;
}

function refreshCorridorButton() {
  const btn = document.getElementById('btn-corridors');
  if (!btn) return;
  const feedId = btn.dataset.feedId;
  const isActive = corridorFeedId === feedId;
  btn.disabled = false;
  btn.textContent = isActive ? '✕ Clear Work Zones from Map' : `📍 View Work Zones on Map`;
  btn.classList.toggle('active', isActive);
}

function corridorStyle(feature) {
  const impact = feature.properties?.vehicle_impact
               || feature.properties?.core_details?.vehicle_impact
               || 'unknown';
  const color = IMPACT_COLORS[impact] || '#6366f1';
  return { color, fillColor: color, weight: 3, opacity: 0.85, fillOpacity: 0.7 };
}

function buildCorridorPopup(feature) {
  const p = feature.properties || {};
  const core = p.core_details || {};
  const roads = Array.isArray(core.road_names)
    ? core.road_names.join(', ')
    : (core.road_names || p.road_names || '');
  const dir = core.direction ? ` · ${core.direction}` : '';
  const impact = p.vehicle_impact || 'unknown';
  const color = IMPACT_COLORS[impact] || '#64748b';
  const fmt = d => d
    ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : '?';
  const desc = core.description || p.description || '';
  const types = Array.isArray(p.types_of_work)
    ? p.types_of_work.map(t => t.type_name || t).join(', ')
    : '';
  const speedMph = p.reduced_speed_limit_kph
    ? `${Math.round(p.reduced_speed_limit_kph * 0.621)} mph`
    : '';
  const locationMethod = p.location_method ? `<div style="font-size:10px;color:#64748b">Location: ${escHtml(p.location_method.replace(/-/g,' '))}</div>` : '';
  const laneCount = Array.isArray(p.lanes) ? `<div style="font-size:11px;color:#94a3b8">${p.lanes.length} lane(s) described</div>` : '';

  return `<div>
    <div style="font-weight:700;margin-bottom:3px">${escHtml(roads)}${escHtml(dir)}</div>
    ${desc ? `<div style="color:#94a3b8;font-size:11px;margin-bottom:4px;max-width:260px">${escHtml(desc.slice(0,120))}${desc.length > 120 ? '…' : ''}</div>` : ''}
    <div style="color:${color};font-weight:600;margin-bottom:4px">${escHtml(impact.replace(/-/g, ' '))}</div>
    ${types ? `<div style="font-size:11px;color:#94a3b8">Work: ${escHtml(types)}</div>` : ''}
    ${speedMph ? `<div style="font-size:11px;color:#94a3b8">Speed limit: ${speedMph}</div>` : ''}
    ${laneCount}
    ${locationMethod}
    <div style="color:#64748b;font-size:10px;margin-top:4px">${fmt(p.start_date)} → ${fmt(p.end_date)}</div>
  </div>`;
}

// ── State Choropleth ──────────────────────────────────────────────────────────
const STATE_ABBREVS = {
  Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA',
  Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', Florida: 'FL', Georgia: 'GA',
  Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA',
  Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD',
  Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO',
  Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ',
  'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND',
  Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA', 'Rhode Island': 'RI',
  'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT',
  Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV',
  Wisconsin: 'WI', Wyoming: 'WY',
};

let stateGeojsonData = null;
let stateLayer = null;

async function initStateChoropleth() {
  try {
    const r = await fetch('https://cdn.jsdelivr.net/gh/PublicaMundi/MappingAPI@master/data/geojson/us-states.json');
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    stateGeojsonData = await r.json();
    stateLayer = L.geoJSON(stateGeojsonData, {
      pane: 'statePane',
      style: feature => stateStyle(STATE_ABBREVS[feature.properties.name] || ''),
      onEachFeature: (feature, layer) => {
        const abbrev = STATE_ABBREVS[feature.properties.name] || '';
        const hasFeeds = abbrev && state.feeds.some(f => f.state === abbrev && f.stateLevel);
        if (hasFeeds) {
          layer.bindTooltip(() => buildStateTooltip(abbrev), { sticky: true, opacity: 0.92 });
          layer.on('click', () => stateClick(abbrev));
        }
      },
    }).addTo(map);
  } catch (e) {
    console.warn('State choropleth unavailable:', e.message);
  }
}

function updateStateChoropleth() {
  if (!stateLayer) return;
  stateLayer.eachLayer(layer => {
    const abbrev = STATE_ABBREVS[layer.feature.properties.name] || '';
    layer.setStyle(stateStyle(abbrev));
  });
}

function stateStatus(abbrev) {
  if (!abbrev) return 'none';
  const feeds = state.feeds.filter(f => f.state === abbrev && f.stateLevel);
  if (!feeds.length) return 'none';
  const statuses = feeds.map(f => {
    if (f.status === 'inactive') return 'inactive';
    const r = state.results[f.id];
    if (!r) return 'pending';
    if (r.requiresKey) return 'key';
    if (r.accessible && !r.dataStale) return 'active';
    return 'inactive';
  });
  if (statuses.includes('active'))  return 'active';
  if (statuses.includes('pending')) return 'pending';
  if (statuses.includes('key'))     return 'key';
  return 'inactive';
}

function stateStyle(abbrev) {
  const s = stateStatus(abbrev);
  const base = { weight: 1, opacity: 0.6 };
  if (s === 'active')   return { ...base, color: '#22c55e', fillColor: '#22c55e', fillOpacity: 0.15 };
  if (s === 'key')      return { ...base, color: '#6366f1', fillColor: '#6366f1', fillOpacity: 0.15 };
  if (s === 'inactive') return { ...base, color: '#475569', fillColor: '#475569', fillOpacity: 0.15 };
  if (s === 'pending')  return { weight: 0.5, opacity: 0.3, color: '#94a3b8', fillColor: '#94a3b8', fillOpacity: 0.06 };
  return { weight: 0.5, opacity: 0.2, color: '#334155', fillColor: 'transparent', fillOpacity: 0 };
}

function buildStateTooltip(abbrev) {
  const feeds = state.feeds.filter(f => f.state === abbrev && f.stateLevel);
  if (!feeds.length) return '';
  const s = stateStatus(abbrev);
  const label = { active: '✓ Active', key: '🔑 Key Required', inactive: '✕ Inactive / Error', pending: 'Checking…' }[s] || '';
  const names = feeds.map(f => f.name).join(', ');
  return `<b>${abbrev}</b> — ${label}<br><span style="font-size:11px;color:#94a3b8">${escHtml(names)}</span>`;
}

function stateClick(abbrev) {
  const feeds = state.feeds.filter(f => f.state === abbrev && f.stateLevel);
  if (!feeds.length) return;
  const best = feeds.find(f => { const r = state.results[f.id]; return r?.accessible && !r.dataStale; })
             || feeds.find(f => { const r = state.results[f.id]; return r?.requiresKey; })
             || feeds[0];
  selectFeed(best.id);
}

// ── Map ───────────────────────────────────────────────────────────────────────
let map;
const markers = {};   // id → L.circleMarker

function initMap() {
  map = L.map('map', {
    center: [39.5, -98.35],
    zoom: 4,
    zoomControl: true,
  });

  map.createPane('statePane');
  map.getPane('statePane').style.zIndex = 350;

  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 19,
  }).addTo(map);
}

function markerColor(result, feed) {
  if (!result) return '#94a3b8';                      // not yet checked
  if (feed.status === 'inactive') return '#475569';
  if (result.dataStale) return '#475569';
  if (result.requiresKey) return '#6366f1';
  if (!result.accessible) return '#ef4444';
  const s = result.scores.overall;
  if (s >= 80) return '#22c55e';
  if (s >= 60) return '#eab308';
  if (s >= 40) return '#f97316';
  return '#ef4444';
}

function addMarker(feed) {
  if (feed.stateLevel) return;
  const color = '#94a3b8';
  const m = L.circleMarker([feed.lat, feed.lon], {
    radius: 9,
    color,
    fillColor: color,
    fillOpacity: 0.85,
    weight: 2,
    opacity: 0.9,
    className: `marker-${feed.id}`,
  }).addTo(map);

  m.bindPopup(() => buildPopup(feed), { maxWidth: 240 });
  m.on('click', () => selectFeed(feed.id));
  markers[feed.id] = m;
}

function updateMarker(feedId) {
  const m = markers[feedId];
  const feed = state.feeds.find(f => f.id === feedId);
  const result = state.results[feedId];
  if (!m || !feed) return;

  const c = markerColor(result, feed);
  m.setStyle({ color: c, fillColor: c });

  if (state.checkingSet.has(feedId)) {
    m.getElement()?.classList.add('checking');
  } else {
    m.getElement()?.classList.remove('checking');
  }
}

function buildPopup(feed) {
  const result = state.results[feed.id];
  let statusLine = 'Checking…';
  if (result) {
    if (feed.status === 'inactive') statusLine = 'Inactive';
    else if (result.dataStale)      statusLine = `⚠ Stale (${formatAge(result.timeliness?.ageMin)} old)`;
    else if (result.requiresKey)    statusLine = '🔑 API Key Required';
    else if (!result.accessible)    statusLine = `✕ ${result.error || 'Unreachable'}`;
    else                            statusLine = `Score: <b style="color:${markerColor(result, feed)}">${result.scores.overall}/100</b>`;
  }

  let extraLine = '';
  if (result?.accessible) {
    extraLine = `<div class="popup-row"><b>${result.featureCount}</b> work zone events</div>`;
    if (result.timeliness) {
      const age = formatAge(result.timeliness.ageMin);
      extraLine += `<div class="popup-row">Updated: <b>${age} ago</b></div>`;
    }
  }

  return `
    <div>
      <div class="popup-title">${feed.name}</div>
      <div class="popup-row" style="margin-bottom:4px">${feed.agency}</div>
      <div class="popup-row">${statusLine}</div>
      ${extraLine}
      <div class="popup-row" style="margin-top:4px;color:#64748b">v${feed.version || '?'} · ${feed.state}</div>
    </div>`;
}

// ── Feed List ─────────────────────────────────────────────────────────────────
function renderFeedList() {
  const container = document.getElementById('feed-list');
  const visible = filteredFeeds();
  container.innerHTML = visible.length
    ? visible.map(f => buildCard(f)).join('')
    : '<div style="padding:20px;text-align:center;color:var(--tx3)">No feeds match filters</div>';

  container.querySelectorAll('.feed-card').forEach(el => {
    el.addEventListener('click', () => selectFeed(el.dataset.id));
  });
}

function filteredFeeds() {
  const { state: st, status, version } = state.filters;
  return state.feeds.filter(f => {
    if (st && f.state !== st) return false;
    if (version) {
      const v = (f.version || '').toLowerCase();
      if (version === 'cwz' && !v.includes('cwz')) return false;
      if (version === '3' && !(v.startsWith('3') && !v.includes('cwz'))) return false;
      if (version === '4.0' && v !== '4.0' && v !== '4') return false;
      if (version === '4.1' && v !== '4.1') return false;
      if (version === '4.2' && v !== '4.2') return false;
    }
    if (status) {
      const r = state.results[f.id];
      if (status === 'ok' && (!r || !r.accessible || r.requiresKey || r.dataStale)) return false;
      if (status === 'key' && !f.requiresKey) return false;
      if (status === 'error' && f.requiresKey) return false;
      if (status === 'error' && f.status === 'active' && r?.accessible && !r.dataStale) return false;
    }
    return true;
  });
}

function buildCard(feed) {
  const result = state.results[feed.id];
  const checking = state.checkingSet.has(feed.id);
  const dotColor = markerColor(result, feed);
  const isSelected = state.selected === feed.id;

  const vCls = versionClass(feed.version);
  const { badge, sub } = cardScore(feed, result, checking);

  return `
    <div class="feed-card ${isSelected ? 'selected' : ''}" data-id="${feed.id}">
      <div class="card-row1">
        <span class="card-dot ${checking ? 'checking' : ''}" style="background:${dotColor}"></span>
        <span class="card-name">${feed.name}</span>
        <span class="ver-badge ${vCls}">${feed.version || '?'}</span>
      </div>
      <div class="card-agency">${feed.agency}</div>
      <div class="card-row2">
        <span class="state-pill">${feed.state}</span>
        ${feed.feedType === 'SwzDeviceFeed' ? '<span class="state-pill" style="background:rgba(99,102,241,.2);color:#a5b4fc">SWZ</span>' : ''}
        ${badge}
      </div>
      ${sub}
    </div>`;
}

function cardScore(feed, result, checking) {
  if (checking) return { badge: '<span class="score-badge score-checking">Checking…</span>', sub: '' };
  if (!result)  return { badge: '<span class="score-badge score-checking">—</span>', sub: '' };

  if (feed.status === 'inactive')  return { badge: '<span class="score-badge score-inactive">Inactive</span>', sub: '' };
  if (result.dataStale)            return { badge: '<span class="score-badge score-inactive">Stale Data</span>', sub: '' };
  if (result.requiresKey)          return { badge: '<span class="score-badge score-key">🔑 Key Req\'d</span>', sub: '' };
  if (!result.accessible)          return { badge: `<span class="score-badge score-poor">✕ Error</span>`, sub: '' };

  const s = result.scores;
  const cls = scoreClass(s.overall);
  const badge = `<span class="score-badge ${cls}">${s.overall}%</span>`;
  const sub = `
    <div class="sub-scores">
      <span class="sub-lbl">Info: <span>${s.feedInfo}%</span></span>
      <span class="sub-lbl">Time: <span>${s.timeliness}%</span></span>
      <span class="sub-lbl">Data: <span>${s.features}%</span></span>
    </div>`;
  return { badge, sub };
}

function versionClass(ver) {
  if (!ver) return 'ver-v3';
  const v = String(ver).toLowerCase();
  if (v.includes('cwz')) return 'ver-cwz';
  if (v.startsWith('4.2')) return 'ver-v42';
  if (v.startsWith('4.1')) return 'ver-v41';
  if (v.startsWith('4'))   return 'ver-v4';
  return 'ver-v3';
}

function scoreClass(s) {
  if (s === null || s === undefined) return 'score-checking';
  if (s >= 80) return 'score-excellent';
  if (s >= 60) return 'score-good';
  if (s >= 40) return 'score-fair';
  return 'score-poor';
}

// ── Detail Panel ──────────────────────────────────────────────────────────────
function selectFeed(id) {
  state.selected = id;
  const feed = state.feeds.find(f => f.id === id);
  if (!feed) return;

  // Highlight sidebar card
  document.querySelectorAll('.feed-card').forEach(el => {
    el.classList.toggle('selected', el.dataset.id === id);
  });

  // Scroll to card
  const card = document.querySelector(`.feed-card[data-id="${id}"]`);
  card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

  // Open panel
  showDetailPanel(feed, state.results[id]);

  // Pan map
  if (markers[id]) {
    map.panTo(markers[id].getLatLng(), { animate: true });
    markers[id].openPopup();
  }
}

function showDetailPanel(feed, result) {
  document.getElementById('detail-panel').classList.remove('panel-hidden');
  document.getElementById('panel-body').innerHTML = buildDetailHTML(feed, result);
  const btn = document.getElementById('btn-corridors');
  if (btn) btn.addEventListener('click', () => toggleCorridors(feed.id));
}

function hideDetailPanel() {
  document.getElementById('detail-panel').classList.add('panel-hidden');
  state.selected = null;
  document.querySelectorAll('.feed-card').forEach(el => el.classList.remove('selected'));
  clearCorridors();
}

function buildDetailHTML(feed, result) {
  const vCls = versionClass(feed.version);

  // Top badges
  let statusBadge = '';
  if (feed.status === 'inactive') {
    statusBadge = '<span class="dp-badge badge-inactive">Inactive</span>';
  } else if (!result) {
    statusBadge = '<span class="dp-badge" style="background:var(--bg3);color:var(--tx2)">Checking…</span>';
  } else if (result.dataStale) {
    statusBadge = '<span class="dp-badge badge-inactive">⚠ Stale Data</span>';
  } else if (result.requiresKey) {
    statusBadge = '<span class="dp-badge badge-key">🔑 API Key Required</span>';
  } else if (!result.accessible) {
    statusBadge = `<span class="dp-badge badge-error">✕ Unreachable</span>`;
  } else {
    statusBadge = '<span class="dp-badge badge-active">✓ Active</span>';
  }

  const v4Badge = result?.v4Compliant
    ? '<span class="dp-badge badge-v4ok">✓ v4.0 Compatible</span>'
    : `<span class="dp-badge badge-v3warn">⚠ Pre-v4.0 Schema</span>`;

  const typeBadge = `<span class="dp-badge badge-type">${feed.feedType}</span>`;

  const header = `
    <div class="dp-header">
      <div class="dp-state-badge">${feed.state}</div>
      <div class="dp-title">${feed.name}</div>
      <div class="dp-agency">${feed.agency}</div>
      <div class="dp-badges">
        ${statusBadge}
        <span class="dp-badge ${vCls}" style="border-radius:4px">${feed.version || '?'}</span>
        ${result ? v4Badge : ''}
        ${typeBadge}
      </div>
    </div>`;

  // Error / key info blocks
  let alertBlock = '';
  if (result?.error && !result.requiresKey) {
    alertBlock = `<div class="dp-error">⚠ ${escHtml(result.error)}</div>`;
  }
  if (result?.dataStale) {
    alertBlock += `<div class="dp-error">⚠ Data not updated in ${formatAge(result.timeliness?.ageMin)} — feed considered inactive (threshold: 60 days)</div>`;
  }
  if (result?.requiresKey && feed.keyInfo) {
    alertBlock = `<div class="dp-key-info">🔑 ${escHtml(feed.keyInfo)}</div>`;
  }

  if (!result || (!result.accessible && !result.requiresKey && feed.status !== 'inactive')) {
    return header + alertBlock + buildMetaSection(feed, result);
  }
  if (result.requiresKey || feed.status === 'inactive' || result.dataStale) {
    return header + alertBlock + buildMetaSection(feed, result);
  }

  return header + buildScoreSection(result) + alertBlock + buildMetaSection(feed, result)
       + buildMissingSection(result) + buildOptionalSection(result)
       + buildCorridorSection(feed, result);
}

function buildCorridorSection(feed, result) {
  if (!result?.accessible || !result.featureCount) return '';
  const isActive = corridorFeedId === feed.id;
  const label = isActive
    ? '✕ Clear Work Zones from Map'
    : `📍 View ${result.featureCount.toLocaleString()} Work Zones on Map`;
  const hint = isActive
    ? '<div style="font-size:11px;color:var(--tx3);margin-top:6px">Work zones shown on map, color-coded by vehicle impact. Hover lines for details.</div>'
    : '<div style="font-size:11px;color:var(--tx3);margin-top:6px">Zooms the map to this feed\'s coverage area and overlays individual work zone corridors.</div>';
  return `
    <div class="dp-section">
      <div class="dp-section-title">Corridor Map View</div>
      <button id="btn-corridors" class="btn-corridors ${isActive ? 'active' : ''}" data-feed-id="${feed.id}">${label}</button>
      ${hint}
    </div>`;
}

function buildScoreSection(result) {
  const s = result.scores;
  const circleCls = s.overall >= 80 ? 'sc-excellent'
                  : s.overall >= 60 ? 'sc-good'
                  : s.overall >= 40 ? 'sc-fair'
                  : 'sc-poor';
  const circleColor = markerColor(result, { status: 'active' });

  return `
    <div class="dp-score-section">
      <div class="dp-score-circle ${circleCls}">
        <span class="sc-num" style="color:${circleColor}">${s.overall}</span>
        <span class="sc-lbl">/ 100</span>
      </div>
      <div class="dp-sub-scores">
        ${subBar('Feed Info', s.feedInfo)}
        ${subBar('Timeliness', s.timeliness)}
        ${subBar('Data Quality', s.features)}
      </div>
    </div>`;
}

function subBar(label, score) {
  const c = score >= 80 ? '#22c55e' : score >= 60 ? '#eab308' : score >= 40 ? '#f97316' : '#ef4444';
  return `
    <div class="sub-row">
      <div class="sub-row-hd">
        <span class="sub-row-name">${label}</span>
        <span class="sub-row-val" style="color:${c}">${score}%</span>
      </div>
      <div class="sub-bar"><div class="sub-bar-fill" style="width:${score}%;background:${c}"></div></div>
    </div>`;
}

function buildMetaSection(feed, result) {
  const freqStr = feed.updateFreqMin !== null && feed.updateFreqMin !== undefined
    ? formatFreq(feed.updateFreqMin) : 'Unknown';

  let rows = `
    <div class="dp-kv"><span class="dp-k">WZDx Version</span><span class="dp-v">${feed.version || 'Unknown'}</span></div>
    <div class="dp-kv"><span class="dp-k">Update Frequency</span><span class="dp-v">${freqStr}</span></div>`;

  if (result?.accessible) {
    rows += `
      <div class="dp-kv"><span class="dp-k">Work Zones</span><span class="dp-v">${result.featureCount} features</span></div>`;
    if (result.detourCount > 0) {
      rows += `<div class="dp-kv"><span class="dp-k">Detours</span><span class="dp-v">${result.detourCount}</span></div>`;
    }
    if (result.feedInfo?.publisher) {
      rows += `<div class="dp-kv"><span class="dp-k">Publisher</span><span class="dp-v">${escHtml(result.feedInfo.publisher)}</span></div>`;
    }
    if (result.timeliness) {
      rows += `
        <div class="dp-kv"><span class="dp-k">Last Updated</span><span class="dp-v">${formatAge(result.timeliness.ageMin)} ago</span></div>
        <div class="dp-kv"><span class="dp-k">Staleness Ratio</span><span class="dp-v">${result.timeliness.ratio}× expected freq</span></div>`;
    }
    if (result.responseTimeMs !== null) {
      rows += `<div class="dp-kv"><span class="dp-k">Response Time</span><span class="dp-v">${result.responseTimeMs} ms</span></div>`;
    }
    if (result.feedInfo?.license) {
      rows += `<div class="dp-kv"><span class="dp-k">License</span><span class="dp-v">${escHtml(result.feedInfo.license)}</span></div>`;
    }
    if (result.feedInfo?.contactEmail) {
      rows += `<div class="dp-kv"><span class="dp-k">Contact</span><span class="dp-v">${escHtml(result.feedInfo.contactEmail)}</span></div>`;
    }
  }

  if (result?.checked) {
    rows += `<div class="dp-kv"><span class="dp-k">Last Checked</span><span class="dp-v">${formatAge(Math.round((Date.now() - new Date(result.checked).getTime()) / 60000))} ago</span></div>`;
  }

  return `<div class="dp-section"><div class="dp-section-title">Feed Details</div>${rows}</div>`;
}

function buildMissingSection(result) {
  if (!result.accessible) return '';

  const feedMissing = (result.feedLevelMissing || []);
  const featureMissing = result.featureLevelMissing || {};
  const total = (result.sampleSize || 1);

  const allMissing = [
    ...feedMissing.map(f => ({ field: f, pct: 100, level: 'feed' })),
    ...Object.entries(featureMissing)
      .map(([f, cnt]) => ({ field: f, pct: Math.round((cnt / total) * 100), level: 'feature' }))
      .sort((a, b) => b.pct - a.pct),
  ];

  if (allMissing.length === 0) {
    return `
      <div class="dp-section">
        <div class="dp-section-title">Required Fields (WZDx v4.0)</div>
        <div class="all-good">✓ All required fields present</div>
      </div>`;
  }

  const items = allMissing.map(m => `
    <div class="missing-item">
      <span class="missing-field">${escHtml(m.field)}</span>
      <span class="missing-pct">${m.level === 'feed' ? 'feed-level' : `${m.pct}% of features`}</span>
    </div>`).join('');

  return `
    <div class="dp-section">
      <div class="dp-section-title">Missing Required Fields</div>
      <div class="missing-list">${items}</div>
    </div>`;
}

function buildOptionalSection(result) {
  if (!result.accessible) return '';

  const ALL_OPTIONAL = [
    'work_zone_type', 'types_of_work', 'lanes', 'worker_presence',
    'reduced_speed_limit_kph', 'restrictions', 'beginning_cross_street',
    'ending_cross_street', 'beginning_milepost', 'ending_milepost',
    'core_details.update_date', 'core_details.name', 'core_details.description',
  ];
  const FEED_OPT = ['license', 'update_frequency', 'contact_name', 'contact_email'];

  const presentFeature = new Set(result.optionalFieldCoverage?.feature || []);
  const presentFeed    = new Set(result.optionalFieldCoverage?.feed    || []);
  const allPresent     = new Set([...presentFeature, ...presentFeed]);

  const total   = ALL_OPTIONAL.length + FEED_OPT.length;
  const present = allPresent.size;
  const pct     = Math.round((present / total) * 100);

  const tags = [...ALL_OPTIONAL, ...FEED_OPT].map(f => {
    const has = allPresent.has(f) || allPresent.has(f.replace('core_details.', 'core_details.'));
    return `<span class="opt-tag ${has ? 'present' : 'absent'}">${escHtml(f)}</span>`;
  }).join('');

  return `
    <div class="dp-section">
      <div class="dp-section-title">Optional Field Coverage</div>
      <div class="opt-bar-wrap">
        <div class="opt-bar"><div class="opt-bar-fill" style="width:${pct}%"></div></div>
        <span class="opt-bar-pct">${pct}%</span>
      </div>
      <div style="font-size:11px;color:var(--tx3);margin-bottom:6px">${present} of ${total} optional fields populated</div>
      <div class="opt-tags">${tags}</div>
    </div>`;
}

// ── Nav Chips & Progress ──────────────────────────────────────────────────────
function updateNavChips() {
  const feeds = state.feeds;
  const results = Object.values(state.results);
  const accessible = results.filter(r => r.accessible === true && !r.dataStale);
  const scores = accessible.filter(r => r.scores.overall > 0).map(r => r.scores.overall);
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;

  setText('chip-total',  feeds.length.toString(), 'span');
  setText('chip-active', accessible.length.toString(), 'span');
  setText('chip-key',    feeds.filter(f => f.requiresKey).length.toString(), 'span');
  setText('chip-score',  avg !== null ? `${avg}%` : '—', 'span');
}

function setText(id, text, selector) {
  const el = document.getElementById(id)?.querySelector(selector);
  if (el) el.textContent = text;
}

function updateProgress(done, total) {
  const area = document.getElementById('check-progress');
  const fill = document.getElementById('progress-fill');
  const count = document.getElementById('progress-count');
  const label = document.getElementById('progress-label');

  if (done >= total) {
    area.hidden = true;
    const el = document.getElementById('last-refresh');
    if (el) el.textContent = `Checked ${new Date().toLocaleTimeString()}`;
  } else {
    area.hidden = false;
    const pct = Math.round((done / total) * 100);
    fill.style.width = `${pct}%`;
    count.textContent = `${done}/${total}`;
    label.textContent = 'Checking feeds…';
  }
}

// ── Filters ───────────────────────────────────────────────────────────────────
function buildStateFilter() {
  const states = [...new Set(state.feeds.map(f => f.state))].sort();
  const sel = document.getElementById('filter-state');
  sel.innerHTML = '<option value="">All States</option>'
    + states.map(s => `<option value="${s}">${s}</option>`).join('');
}

function bindFilters() {
  ['filter-state', 'filter-status', 'filter-version'].forEach(id => {
    document.getElementById(id).addEventListener('change', e => {
      const key = id.replace('filter-', '');
      state.filters[key] = e.target.value;
      renderFeedList();
    });
  });
}

// ── Progressive Check ─────────────────────────────────────────────────────────
const BATCH = 5;

async function runChecks(feeds) {
  let done = 0;
  updateProgress(0, feeds.length);

  for (let i = 0; i < feeds.length; i += BATCH) {
    const batch = feeds.slice(i, i + BATCH);
    batch.forEach(f => state.checkingSet.add(f.id));
    renderFeedList();
    batch.forEach(f => updateMarker(f.id));

    await Promise.all(batch.map(async feed => {
      const ctrl = new AbortController();
      const tid = setTimeout(() => ctrl.abort(), 35000);
      try {
        const res = await fetch(`/api/feeds/${feed.id}/check`, { signal: ctrl.signal });
        const data = await res.json();
        state.results[feed.id] = data;
      } catch (e) {
        state.results[feed.id] = {
          id: feed.id, accessible: false,
          error: e.name === 'AbortError' ? 'Check timed out (>35s)' : e.message,
          scores: { feedInfo: 0, timeliness: 0, features: 0, overall: 0 },
          requiresKey: feed.requiresKey, registryStatus: feed.status, checked: new Date().toISOString(),
        };
      } finally {
        clearTimeout(tid);
      }
      state.checkingSet.delete(feed.id);
      done++;
      updateProgress(done, feeds.length);
      updateMarker(feed.id);
      updateNavChips();
      renderFeedList();
      updateStateChoropleth();

      // Refresh detail panel if this feed is selected
      if (state.selected === feed.id) {
        const f = state.feeds.find(x => x.id === feed.id);
        if (f) showDetailPanel(f, state.results[feed.id]);
      }
    }));
  }
}

// ── Init ──────────────────────────────────────────────────────────────────────
async function init() {
  initMap();

  // Load feed metadata
  const res = await fetch('/api/feeds');
  state.feeds = await res.json();

  // Populate state filter dropdown
  buildStateFilter();
  bindFilters();

  // Render initial list and markers
  renderFeedList();
  state.feeds.forEach(addMarker);
  initStateChoropleth();

  // Close detail panel
  document.getElementById('panel-close').addEventListener('click', hideDetailPanel);

  // Refresh button
  document.getElementById('refresh-btn').addEventListener('click', () => {
    state.results = {};
    renderFeedList();
    state.feeds.forEach(f => updateMarker(f.id));
    updateStateChoropleth();
    runChecks(state.feeds);
  });

  // Start progressive checks
  await runChecks(state.feeds);
}

// ── Utilities ─────────────────────────────────────────────────────────────────
function formatAge(minutes) {
  if (minutes === null || minutes === undefined) return 'Unknown';
  if (minutes < 1)    return 'just now';
  if (minutes < 60)   return `${minutes}m`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

function formatFreq(minutes) {
  if (!minutes && minutes !== 0) return 'Unknown';
  if (minutes < 1)    return `${Math.round(minutes * 60)}s`;
  if (minutes < 60)   return `${minutes}m`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

document.addEventListener('DOMContentLoaded', init);
