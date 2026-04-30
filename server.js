'use strict';

const express = require('express');
const fetch = require('node-fetch');
const https = require('https');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Some public feeds use self-signed or outdated TLS certs
const httpsAgent = new https.Agent({ rejectUnauthorized: false });

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// ─── Feed Registry ─────────────────────────────────────────────────────────────
// Sources: USDOT WZDx Feed Registry (datahub.transportation.gov/resource/69qe-yiui.json)
// and individual state DOT websites. Version reflects registry data as of 2025.
const FEEDS = [
  {
    id: 'ncdot', name: 'NC DOT', agency: 'North Carolina DOT',
    state: 'NC', lat: 35.7796, lon: -78.6382,
    version: '3.1', updateFreqMin: 4, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://us-datacloud.one.network/wzdx-north-carolina.json?app_key=db73336d-85c4-7d0b-258b71e36573',
  },
  {
    id: 'odot', name: 'OK DOT', agency: 'Oklahoma DOT',
    state: 'OK', lat: 35.4676, lon: -97.5164,
    version: '4.0', updateFreqMin: 1, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://oktraffic.org/api/Geojsons/workzones?&access_token=feOPynfHRJ5sdx8tf3IN5yOsGz89TAUuzHsN3V0jo1Fg41LcpoLhIRltaTPmDngD',
  },
  {
    id: 'cdot', name: 'CO DOT', agency: 'Colorado DOT',
    state: 'CO', lat: 39.7392, lon: -104.9903,
    version: '4.2', updateFreqMin: 5, requiresKey: true, status: 'active', feedType: 'WZDxFeed',
    url: 'https://data.cotrip.org/api/v1/wzdx?apiKey=',
    keyInfo: 'Register at https://dtdapps.coloradodot.info/otis/about',
  },
  {
    id: 'udot', name: 'UT DOT', agency: 'Utah DOT',
    state: 'UT', lat: 40.7608, lon: -111.8910,
    version: '4.0', updateFreqMin: 15, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://udottraffic.utah.gov/wzdx/udot/v40/data',
  },
  {
    id: 'idot', name: 'Iowa DOT', agency: 'Iowa DOT',
    state: 'IA', lat: 41.5868, lon: -93.6250,
    version: '4.0', updateFreqMin: 1, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://iowa-atms.cloud-q-free.com/api/rest/dataprism/wzdx/wzdxfeed',
  },
  {
    id: 'nps', name: 'Natl Park Service', agency: 'National Park Service',
    state: 'US', lat: 38.8977, lon: -77.0366,
    version: '4.0', updateFreqMin: 60, requiresKey: true, status: 'active', feedType: 'WZDxFeed',
    url: 'https://developer.nps.gov/api/v1/roadevents?type=workzone&api_key=',
    keyInfo: 'Register at https://www.nps.gov/subjects/developer/get-started.htm',
  },
  {
    id: 'fldot', name: 'FL DOT', agency: 'Florida DOT',
    state: 'FL', lat: 30.3322, lon: -81.6557,
    version: '4.2', updateFreqMin: 4, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://us-datacloud.one.network/fdot/feed.json?app_key=c4090b04-26de-c9ee-873b2bd9a38c',
  },
  {
    id: 'mndot', name: 'MN DOT', agency: 'Minnesota DOT',
    state: 'MN', lat: 44.9537, lon: -93.0900,
    version: '4.0', updateFreqMin: 1, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://mn.carsprogram.org/carsapi_v1/api/wzdx',
  },
  {
    id: 'mtc', name: 'CA MTC (Bay Area)', agency: 'Metropolitan Transportation Commission',
    state: 'CA', lat: 37.7749, lon: -122.4194,
    version: '4.1', updateFreqMin: 5, requiresKey: true, status: 'active', feedType: 'WZDxFeed',
    url: 'https://api.511.org/traffic/wzdx?api_key=',
    keyInfo: 'Register at https://511.org/open-data/token',
  },
  {
    id: 'mdot_md', name: 'MD DOT', agency: 'Maryland DOT',
    state: 'MD', lat: 38.9784, lon: -76.4922,
    version: '4.1', updateFreqMin: 1, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://filter.ritis.org/wzdx_v4.1/mdot.geojson',
  },
  {
    id: 'modot', name: 'MO DOT', agency: 'Missouri DOT',
    state: 'MO', lat: 38.5767, lon: -92.1735,
    version: '4.1', updateFreqMin: 3, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://traveler.modot.org/timconfig/feed/desktop/mo_wzdx.json',
  },
  {
    id: 'mcdot', name: 'Maricopa Co. DOT', agency: 'Maricopa County DOT (AZ)',
    state: 'AZ', lat: 33.4484, lon: -112.0740,
    version: '4.2', updateFreqMin: 1, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://wzdxapi.aztech.org/construction',
  },
  {
    id: 'wisdot', name: 'WI DOT', agency: 'Wisconsin DOT',
    state: 'WI', lat: 43.0731, lon: -89.4012,
    version: '4.1', updateFreqMin: 5, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://511wi.gov/api/wzdx',
  },
  {
    id: 'vdot', name: 'VA DOT', agency: 'Virginia DOT',
    state: 'VA', lat: 37.5407, lon: -77.4360,
    version: '4.0', updateFreqMin: 1, requiresKey: true, status: 'active', feedType: 'WZDxFeed',
    url: 'https://data.511-atis-ttrip-prod.iteriscloud.com/smarterRoads/workzone/workZoneJSON/current/workZone.json',
    keyInfo: 'Contact Virginia DOT ITS Division at vitrishelp@vdot.virginia.gov',
  },
  {
    id: 'nmdot', name: 'NM DOT', agency: 'New Mexico DOT',
    state: 'NM', lat: 35.6870, lon: -105.9378,
    version: '4.1', updateFreqMin: 72 * 60, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://ai.blyncsy.io/wzdx/nmdot/feed',
  },
  {
    id: 'michigandot_inactive', name: 'MI DOT (Inactive)', agency: 'Michigan DOT (legacy feed)',
    state: 'MI', lat: 42.7325, lon: -84.5555,
    version: null, updateFreqMin: null, requiresKey: false, status: 'inactive', feedType: 'WZDxFeed',
    url: null,
  },
  {
    id: 'hidot', name: 'HI DOT', agency: 'Hawaii DOT',
    state: 'HI', lat: 21.3069, lon: -157.8583,
    version: '4.1', updateFreqMin: 168 * 60, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://ai.blyncsy.io/wzdx/hidot/feed',
  },
  {
    id: 'nysdot', name: 'NY DOT', agency: 'New York State DOT',
    state: 'NY', lat: 42.6526, lon: -73.7562,
    version: '4.1', updateFreqMin: 15, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://511ny.org/api/wzdx',
  },
  {
    id: 'ptc', name: 'PA Turnpike', agency: 'Pennsylvania Turnpike Commission',
    state: 'PA', lat: 40.2732, lon: -76.8867,
    version: '4.1', updateFreqMin: 1, requiresKey: true, status: 'active', feedType: 'WZDxFeed',
    url: 'https://atms.paturnpike.com/api/WZDxWorkZoneFeed',
    keyInfo: 'Contact Pennsylvania Turnpike Commission at opendata@paturnpike.com',
  },
  {
    id: 'txdot', name: 'TX DOT', agency: 'Texas DOT',
    state: 'TX', lat: 30.2747, lon: -97.7400,
    version: '4.2', updateFreqMin: 5, requiresKey: true, status: 'active', feedType: 'WZDxFeed',
    url: 'https://api.drivetexas.org/api/conditions.wzdx.geojson?key=',
    keyInfo: 'Register at https://api.drivetexas.org/',
  },
  {
    id: 'wsdot', name: 'WA DOT', agency: 'Washington State DOT',
    state: 'WA', lat: 47.0379, lon: -122.9007,
    version: '4.2', updateFreqMin: 1, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://wzdx.wsdot.wa.gov/api/v4/WorkZoneFeed',
  },
  {
    id: 'stcharlesco', name: 'St. Charles Co.', agency: 'St. Charles County (MO)',
    state: 'MO', lat: 38.7882, lon: -90.4974,
    version: '4.0', updateFreqMin: 60, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://scc.ridsi-dash.com:5000/wzdx.geojson',
  },
  {
    id: 'njdot', name: 'NJ DOT (NJIT)', agency: 'NJ Smart Work Zones (NJIT)',
    state: 'NJ', lat: 40.7282, lon: -74.1776,
    version: '4.1', updateFreqMin: 2, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://smartworkzones.njit.edu/nj/wzdx',
  },
  {
    id: 'kytc', name: 'KY Transp. Cabinet', agency: 'Kentucky Transportation Cabinet',
    state: 'KY', lat: 38.2527, lon: -85.7585,
    version: '4.1', updateFreqMin: 30, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://storage.googleapis.com/kytc-its-2020-openrecords/public/feeds/WZDx/kytc_wzdx_v4.1.geojson',
  },
  {
    id: 'kdot', name: 'KS DOT', agency: 'Kansas DOT',
    state: 'KS', lat: 39.0473, lon: -95.6752,
    version: '4.0', updateFreqMin: 1, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://ks.carsprogram.org/carsapi_v1/api/wzdx',
  },
  {
    id: 'austin', name: 'City of Austin', agency: 'City of Austin TX',
    state: 'TX', lat: 30.2200, lon: -97.8200,
    version: '4.2', updateFreqMin: 60, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://data.austintexas.gov/download/d9mm-cjw9',
  },
  {
    id: 'iltollway', name: 'IL Tollway', agency: 'Illinois Tollway',
    state: 'IL', lat: 41.8781, lon: -87.6298,
    version: '4.2', updateFreqMin: 60, requiresKey: true, status: 'active', feedType: 'WZDxFeed',
    url: 'https://tims2go.tollway.state.il.us/wzdx/v4.2',
    keyInfo: 'Contact Illinois Tollway at opendata@illinoistollway.com',
  },
  {
    id: 'ohiodot', name: 'OH DOT', agency: 'Ohio DOT',
    state: 'OH', lat: 39.9612, lon: -82.9988,
    version: '4.2', updateFreqMin: 60, requiresKey: true, status: 'active', feedType: 'WZDxFeed',
    url: 'https://publicapi.ohgo.com/api/work-zones/wzdx/4.2',
    keyInfo: 'Register at https://publicapi.ohgo.com/',
  },
  {
    id: 'dedot', name: 'DE DOT', agency: 'Delaware DOT',
    state: 'DE', lat: 39.1582, lon: -75.5244,
    version: '4.1', updateFreqMin: 10, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://wzdx.e-dot.com/del_dot_feed_wzdx_v4.1.geojson',
  },
  {
    id: 'ladotd', name: 'LA DOTD', agency: 'Louisiana DOTD',
    state: 'LA', lat: 30.4515, lon: -91.1871,
    version: '4.1', updateFreqMin: 10, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://wzdx.e-dot.com/la_dot_d_feed_wzdx_v4.1.geojson',
  },
  {
    id: 'cdot_cwz', name: 'CO DOT (CWZ)', agency: 'Colorado DOT – Connected Work Zones',
    state: 'CO', lat: 39.7800, lon: -104.8500,
    version: 'CWZ 1.0', updateFreqMin: 5, requiresKey: true, status: 'active', feedType: 'SwzDeviceFeed',
    url: 'https://data.cotrip.org/api/v1/cwz?apiKey=',
    keyInfo: 'Register at https://dtdapps.coloradodot.info/otis/about',
  },
  {
    id: 'iddot', name: 'ID DOT', agency: 'Idaho DOT',
    state: 'ID', lat: 43.6150, lon: -116.2023,
    version: '4.1', updateFreqMin: 1, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://511.idaho.gov/api/wzdx',
  },
  {
    id: 'indot', name: 'IN DOT', agency: 'Indiana DOT',
    state: 'IN', lat: 39.7684, lon: -86.1581,
    version: '4.1', updateFreqMin: 1, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://in.carsprogram.org/carsapi_v1/api/wzdx',
  },
  {
    id: 'mdot_mi', name: 'MI DOT', agency: 'Michigan DOT',
    state: 'MI', lat: 42.3314, lon: -83.0458,
    version: '4.0', updateFreqMin: 5, requiresKey: true, status: 'active', feedType: 'WZDxFeed',
    url: 'https://mdotridedata.state.mi.us/api/v1/organization/michigan_department_of_transportation/dataset/work_zone_information/query?limit=200&_format=json',
    keyInfo: 'Contact Michigan DOT at MDOT-OpenData@michigan.gov',
  },
  {
    id: 'massdot_cwz', name: 'MA DOT (CWZ)', agency: 'Massachusetts DOT – Smart Work Zones',
    state: 'MA', lat: 42.3601, lon: -71.0589,
    version: 'CWZ 1.0', updateFreqMin: 1, requiresKey: true, status: 'active', feedType: 'SwzDeviceFeed',
    url: 'https://api.massdot-swzm.com/api/v1/cwz/work-zone-feed',
    keyInfo: 'Contact MassDOT at WZDxSupport@dot.gov',
  },
  {
    id: 'pbs', name: 'PurposeBuilt Systems', agency: 'PurposeBuilt Systems LLC',
    state: 'US', lat: 38.9072, lon: -77.0369,
    version: 'CWZ 1.0', updateFreqMin: 1, requiresKey: false, status: 'active', feedType: 'SwzDeviceFeed',
    url: 'https://us-central1-digital-traffic-control-f1cc2.cloudfunctions.net/getWZDxFeed',
  },
  {
    id: 'quebec', name: 'Québec City', agency: 'Ville de Québec (Canada)',
    state: 'QC', lat: 46.8139, lon: -71.2082,
    version: '3.1', updateFreqMin: null, requiresKey: false, status: 'active', feedType: 'WZDxFeed',
    url: 'https://quebec.gewi.com/wzdx/pull',
  },
];

// City/county/authority/national feeds that show as circle markers rather than state fill
const CITY_LEVEL_IDS = new Set(['mcdot', 'stcharlesco', 'austin', 'nps', 'pbs', 'mtc', 'quebec']);

// ─── WZDx v4.0 Field Definitions ───────────────────────────────────────────────
const FEED_INFO_REQUIRED = ['publisher', 'version', 'update_date', 'data_sources'];
const FEED_INFO_OPTIONAL = ['license', 'update_frequency', 'contact_name', 'contact_email'];
const CORE_REQUIRED = ['event_type', 'data_source_id', 'road_names', 'direction'];
const CORE_OPTIONAL = ['update_date', 'name', 'description', 'related_road_events'];
const WZ_REQUIRED = ['start_date', 'end_date', 'location_method', 'vehicle_impact'];
const WZ_VERIFICATION = [
  ['is_start_date_verified', 'start_date_accuracy'],
  ['is_end_date_verified', 'end_date_accuracy'],
  ['is_start_position_verified', 'beginning_accuracy'],
  ['is_end_position_verified', 'ending_accuracy'],
];
const WZ_OPTIONAL = [
  'work_zone_type', 'types_of_work', 'lanes', 'worker_presence',
  'reduced_speed_limit_kph', 'restrictions', 'beginning_cross_street',
  'ending_cross_street', 'beginning_milepost', 'ending_milepost',
];

// ─── Feature Analysis ──────────────────────────────────────────────────────────
function analyzeFeature(feature, version) {
  const missing = [];
  const optionalPresent = [];
  const isV4 = parseFloat(version) >= 4.0;

  // Geometry
  if (!feature.geometry) {
    missing.push('geometry');
  } else {
    if (!feature.geometry.type) missing.push('geometry.type');
    const coords = feature.geometry.coordinates;
    if (!coords || !Array.isArray(coords) || coords.length === 0) {
      missing.push('geometry.coordinates');
    }
  }

  const props = feature.properties || {};

  if (isV4) {
    const core = props.core_details;
    if (!core) {
      missing.push('core_details');
      CORE_REQUIRED.forEach(f => missing.push(`core_details.${f}`));
    } else {
      for (const f of CORE_REQUIRED) {
        const v = core[f];
        if (v === undefined || v === null || (Array.isArray(v) && v.length === 0)) {
          missing.push(`core_details.${f}`);
        }
      }
      for (const f of CORE_OPTIONAL) {
        if (core[f]) optionalPresent.push(`core_details.${f}`);
      }
    }

    for (const f of WZ_REQUIRED) {
      if (!props[f]) missing.push(f);
    }
    for (const [nf, lf] of WZ_VERIFICATION) {
      if (props[nf] === undefined && props[lf] === undefined) missing.push(nf);
    }
    for (const f of WZ_OPTIONAL) {
      if (props[f] !== undefined && props[f] !== null) optionalPresent.push(f);
    }
  } else {
    // v3.x basic checks
    const basicRequired = ['data_source_id', 'road_names', 'direction', 'start_date', 'end_date'];
    for (const f of basicRequired) {
      const v = props[f];
      if (!v || (Array.isArray(v) && v.length === 0)) missing.push(f);
    }
  }

  const total = isV4
    ? 2 + CORE_REQUIRED.length + WZ_REQUIRED.length + WZ_VERIFICATION.length  // 14
    : 2 + 5;  // 7 for v3.x
  const present = Math.max(0, total - missing.length);
  return { missing, optionalPresent, completeness: Math.round((present / total) * 100) };
}

function calcTimelinessScore(ageMin, freqMin) {
  if (ageMin === null || freqMin === null || freqMin <= 0) return null;
  const r = ageMin / freqMin;
  if (r <= 1.5) return 100;
  if (r <= 3.0) return 75;
  if (r <= 6.0) return 50;
  if (r <= 12.0) return 25;
  return 0;
}

// ─── Cache ─────────────────────────────────────────────────────────────────────
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

async function checkFeed(feed) {
  const now = Date.now();
  const cached = cache.get(feed.id);
  if (cached && now - cached.ts < CACHE_TTL) return cached.data;

  const result = {
    id: feed.id,
    checked: new Date().toISOString(),
    accessible: null,
    requiresKey: feed.requiresKey,
    registryStatus: feed.status,
    dataStale: false,
    error: null,
    responseTimeMs: null,
    httpStatus: null,
    feedInfo: null,
    featureCount: 0,
    workZoneCount: 0,
    detourCount: 0,
    scores: { feedInfo: 0, timeliness: 0, features: 0, overall: 0 },
    timeliness: null,
    feedLevelMissing: [],
    featureLevelMissing: {},
    optionalFieldCoverage: { feed: [], feature: [] },
    sampleSize: 0,
    v4Compliant: false,
  };

  if (feed.status === 'inactive') {
    result.error = 'Feed marked inactive in registry';
    cache.set(feed.id, { ts: now, data: result });
    return result;
  }
  if (feed.requiresKey) {
    result.error = 'API key required — not checked';
    cache.set(feed.id, { ts: now, data: result });
    return result;
  }
  if (!feed.url) {
    result.error = 'No URL available';
    cache.set(feed.id, { ts: now, data: result });
    return result;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const t0 = Date.now();
    const res = await fetch(feed.url, {
      signal: controller.signal,
      agent: httpsAgent,
      headers: { Accept: 'application/json, application/geo+json, */*' },
    });
    result.responseTimeMs = Date.now() - t0;
    result.httpStatus = res.status;

    if (!res.ok) {
      result.accessible = false;
      result.error = `HTTP ${res.status} ${res.statusText}`.trim();
      cache.set(feed.id, { ts: now, data: result });
      return result;
    }

    let data;
    try {
      const bodyTimeout = new Promise((_, rej) =>
        setTimeout(() => rej(new Error('Response body read timeout')), 10000));
      data = await Promise.race([res.json(), bodyTimeout]);
    } catch (e) {
      result.accessible = true;
      result.error = `Invalid JSON response: ${e.message}`;
      cache.set(feed.id, { ts: now, data: result });
      return result;
    }
    result.accessible = true;

    // ── Feed Info ───────────────────────────────────────────────────────────
    const fi = data.road_event_feed_info || data.feed_info;
    if (!fi) {
      result.feedLevelMissing.push('road_event_feed_info');
      result.scores.feedInfo = 0;
    } else {
      result.feedInfo = {
        publisher: fi.publisher || null,
        version: fi.version || null,
        updateDate: fi.update_date || null,
        dataSources: fi.data_sources || null,
        updateFrequency: fi.update_frequency || null,
        license: fi.license || null,
        contactName: fi.contact_name || null,
        contactEmail: fi.contact_email || null,
      };
      let fiPresent = 0;
      for (const f of FEED_INFO_REQUIRED) {
        if (fi[f]) { fiPresent++; } else { result.feedLevelMissing.push(`feed_info.${f}`); }
      }
      result.scores.feedInfo = Math.round((fiPresent / FEED_INFO_REQUIRED.length) * 100);
      for (const f of FEED_INFO_OPTIONAL) {
        if (fi[f]) result.optionalFieldCoverage.feed.push(f);
      }
    }
    if (!data.type) result.feedLevelMissing.push('type (FeatureCollection)');

    // ── Features ────────────────────────────────────────────────────────────
    const features = Array.isArray(data.features) ? data.features : [];
    result.featureCount = features.length;

    const eventTypeOf = f =>
      f?.properties?.core_details?.event_type || f?.properties?.event_type || 'work-zone';
    result.workZoneCount = features.filter(f => eventTypeOf(f) === 'work-zone').length;
    result.detourCount = features.filter(f => eventTypeOf(f) === 'detour').length;

    const effectiveVersion = result.feedInfo?.version || feed.version || '4.0';
    result.v4Compliant = parseFloat(effectiveVersion) >= 4.0;

    const sample = features.slice(0, 50);
    result.sampleSize = sample.length;

    if (sample.length > 0) {
      const analyses = sample.map(f => analyzeFeature(f, effectiveVersion));
      const avgComp = analyses.reduce((s, a) => s + a.completeness, 0) / analyses.length;
      result.scores.features = Math.round(avgComp);

      const missingCounts = {};
      const optSet = new Set();
      for (const a of analyses) {
        for (const f of a.missing) missingCounts[f] = (missingCounts[f] || 0) + 1;
        for (const f of a.optionalPresent) optSet.add(f);
      }
      result.featureLevelMissing = missingCounts;
      result.optionalFieldCoverage.feature = Array.from(optSet);
    } else {
      result.scores.features = 100;
    }

    // ── Timeliness ──────────────────────────────────────────────────────────
    const udStr = result.feedInfo?.updateDate;
    if (udStr) {
      const ud = new Date(udStr);
      if (!isNaN(ud)) {
        const ageMin = Math.round((Date.now() - ud.getTime()) / 60000);
        const freqMin = feed.updateFreqMin
          || (result.feedInfo?.updateFrequency ? result.feedInfo.updateFrequency / 60 : null)
          || 60;
        const ts = calcTimelinessScore(ageMin, freqMin);
        result.scores.timeliness = ts ?? 50;
        result.timeliness = {
          updateDate: udStr,
          ageMin,
          expectedFreqMin: freqMin,
          ratio: Math.round((ageMin / freqMin) * 10) / 10,
        };
        if (ageMin > 60 * 24 * 60) result.dataStale = true;
      }
    }

    // ── Overall ─────────────────────────────────────────────────────────────
    result.scores.overall = Math.round(
      result.scores.feedInfo * 0.20 +
      result.scores.timeliness * 0.40 +
      result.scores.features * 0.40
    );

  } catch (err) {
    result.accessible = false;
    result.error = err.name === 'AbortError' ? 'Request timeout (>15s)' : err.message;
  } finally {
    clearTimeout(timer);
  }

  cache.set(feed.id, { ts: now, data: result });
  return result;
}

// ─── API Routes ────────────────────────────────────────────────────────────────
app.get('/api/feeds', (_req, res) => {
  res.json(FEEDS.map(f => ({
    id: f.id, name: f.name, agency: f.agency,
    state: f.state, lat: f.lat, lon: f.lon,
    version: f.version, updateFreqMin: f.updateFreqMin,
    requiresKey: f.requiresKey, status: f.status,
    feedType: f.feedType, keyInfo: f.keyInfo || null,
    stateLevel: !CITY_LEVEL_IDS.has(f.id),
  })));
});

app.get('/api/feeds/:id/check', async (req, res) => {
  const feed = FEEDS.find(f => f.id === req.params.id);
  if (!feed) return res.status(404).json({ error: 'Feed not found' });
  try {
    res.json(await checkFeed(feed));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/feeds/:id/cache', (req, res) => {
  cache.delete(req.params.id);
  res.json({ ok: true });
});

// Returns raw GeoJSON features for corridor map rendering (server-proxied, CORS-free)
app.get('/api/feeds/:id/features', async (req, res) => {
  const feed = FEEDS.find(f => f.id === req.params.id);
  if (!feed) return res.status(404).json({ error: 'Feed not found' });
  if (feed.requiresKey || !feed.url || feed.status === 'inactive') {
    return res.status(403).json({ error: 'Feed not available for corridor view' });
  }

  const cacheKey = `feat_${feed.id}`;
  const now = Date.now();
  const cached = cache.get(cacheKey);
  if (cached && now - cached.ts < CACHE_TTL) return res.json(cached.data);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const r = await fetch(feed.url, {
      signal: controller.signal,
      agent: httpsAgent,
      headers: { Accept: 'application/json, application/geo+json' },
    });
    clearTimeout(timer);
    if (!r.ok) return res.status(r.status).json({ error: `HTTP ${r.status}` });
    const data = await r.json();
    const features = (data.features || []).slice(0, 2000);
    const result = { type: 'FeatureCollection', features };
    cache.set(cacheKey, { ts: now, data: result });
    res.json(result);
  } catch (err) {
    clearTimeout(timer);
    res.status(500).json({ error: err.name === 'AbortError' ? 'Timeout' : err.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n  WZDx Feed Monitor → http://localhost:${PORT}\n`);
});
