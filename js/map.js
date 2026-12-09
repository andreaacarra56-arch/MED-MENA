/* MED-MENA Command v0.8.5b — Cartographic Engine (Leaflet Canvas + Voronoi) */
window.MMC = window.MMC || {};

(function (MMC) {
  'use strict';

  const WORLD_CDNS = [
    'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json',
    'https://unpkg.com/world-atlas@2/countries-50m.json',
    'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json'
  ];

  // Theater bounding box (excludes French Guiana & distant overseas islands)
  const THEATER_BOUNDS = { minLat: 11.0, maxLat: 52.5, minLng: -11.5, maxLng: 64.5 };

  let map = null;
  let canvasRenderer = null;
  let bgLayer = null;
  let subLayers = {};      // subId -> L.GeoJSON / L.Polygon
  let subLabels = {};      // subId -> L.Marker (unit badge)
  let seaLayers = {};      // seaId -> L.Marker
  let seaLinesLayer = null;
  let viewMode = 'sub';    // 'sub' | 'macro'
  let showSeas = true;
  let cachedNationGeoms = {}; // nationCode -> array of outer rings [[lng, lat], ...]
  let selectedSubId = null;
  let selectedSeaId = null;
  let targetSubIds = [];
  let targetSeaIds = [];
  let onSelectSubCb = null;
  let onSelectSeaCb = null;

  function fetchWithTimeout(url, ms) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    return fetch(url, { signal: ctrl.signal })
      .then(res => {
        clearTimeout(t);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .catch(err => {
        clearTimeout(t);
        throw err;
      });
  }

  async function loadWorldTopology(statusCb) {
    for (let i = 0; i < WORLD_CDNS.length; i++) {
      const url = WORLD_CDNS[i];
      if (statusCb) statusCb(`Caricamento mappa (${i + 1}/${WORLD_CDNS.length})...`);
      try {
        const topo = await fetchWithTimeout(url, 8000);
        if (topo && topo.objects && topo.objects.countries) return topo;
      } catch (e) {
        console.warn('[MMC Map] CDN fallback:', url, e.message);
      }
    }
    return null;
  }

  function ringInTheater(ring) {
    if (!ring || ring.length < 3) return false;
    let sumLng = 0, sumLat = 0;
    for (let i = 0; i < ring.length; i++) {
      sumLng += ring[i][0];
      sumLat += ring[i][1];
    }
    const cLng = sumLng / ring.length;
    const cLat = sumLat / ring.length;
    return (
      cLat >= THEATER_BOUNDS.minLat && cLat <= THEATER_BOUNDS.maxLat &&
      cLng >= THEATER_BOUNDS.minLng && cLng <= THEATER_BOUNDS.maxLng
    );
  }

  function extractTheaterRings(geom) {
    const rings = [];
    if (!geom) return rings;
    if (geom.type === 'Polygon') {
      if (ringInTheater(geom.coordinates[0])) rings.push(geom.coordinates[0]);
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        if (poly && poly[0] && ringInTheater(poly[0])) rings.push(poly[0]);
      }
    }
    return rings;
  }

  // Sutherland-Hodgman polygon clipping by half-plane: dot(p - mid, normal) <= 0
  // Keeps points closer to seed A than seed B (in weighted lon/lat space)
  function clipRingByBisector(ring, aLng, aLat, bLng, bLat) {
    if (!ring || ring.length < 3) return [];
    const cosLat = Math.cos(((aLat + bLat) * 0.5) * Math.PI / 180);
    const ax = aLng * cosLat, ay = aLat;
    const bx = bLng * cosLat, by = bLat;
    const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
    const nx = bx - ax, ny = by - ay; // points toward B; inside means <= 0

    const evalPt = (p) => (p[0] * cosLat - mx) * nx + (p[1] - my) * ny;

    const out = [];
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const curr = ring[i];
      const prev = ring[(i + n - 1) % n];
      const dc = evalPt(curr);
      const dp = evalPt(prev);
      const currIn = dc <= 0;
      const prevIn = dp <= 0;

      if (currIn !== prevIn) {
        const denom = dp - dc;
        if (Math.abs(denom) > 1e-12) {
          const t = dp / denom;
          out.push([
            prev[0] + t * (curr[0] - prev[0]),
            prev[1] + t * (curr[1] - prev[1])
          ]);
        }
      }
      if (currIn) out.push(curr);
    }
    return out.length >= 3 ? out : [];
  }

  function computeVoronoiForSub(nationRings, sub, allNationSubs) {
    if (allNationSubs.length === 1) {
      return nationRings.map(r => r.map(p => [p[1], p[0]]));
    }
    const resultLatLngs = [];
    for (const baseRing of nationRings) {
      // Remove duplicate closing point if present
      let poly = baseRing.slice();
      if (poly.length > 3 && poly[0][0] === poly[poly.length - 1][0] && poly[0][1] === poly[poly.length - 1][1]) {
        poly.pop();
      }
      for (const other of allNationSubs) {
        if (other.id === sub.id) continue;
        poly = clipRingByBisector(poly, sub.lng, sub.lat, other.lng, other.lat);
        if (poly.length < 3) break;
      }
      if (poly.length >= 3) {
        resultLatLngs.push(poly.map(p => [p[1], p[0]]));
      }
    }
    return resultLatLngs;
  }

  function makeFallbackCircleLatLngs(lat, lng, radiusDeg) {
    const pts = [];
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      pts.push([lat + Math.sin(ang) * radiusDeg, lng + Math.cos(ang) * radiusDeg * 1.15]);
    }
    return [pts];
  }

  function hexToRgba(hex, alpha) {
    const c = (hex || '#475569').replace('#', '');
    const n = parseInt(c, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function init(containerId, callbacks, statusCb) {
    onSelectSubCb = callbacks.onSelectSub;
    onSelectSeaCb = callbacks.onSelectSea;

    if (map) {
      map.remove();
      map = null;
    }
    subLayers = {};
    subLabels = {};
    seaLayers = {};
    cachedNationGeoms = {};

    canvasRenderer = L.canvas({ padding: 0.4 });
    map = L.map(containerId, {
      center: [34.5, 22.0],
      zoom: 4,
      minZoom: 3,
      maxZoom: 8,
      zoomControl: false,
      attributionControl: false,
      preferCanvas: true,
      maxBounds: [[8, -18], [58, 70]],
      maxBoundsViscosity: 0.85
    });

    // Dedicated panes for clean z-ordering
    map.createPane('bgPane').style.zIndex = 210;
    map.createPane('seaPane').style.zIndex = 260;
    map.createPane('subPane').style.zIndex = 320;
    map.createPane('badgePane').style.zIndex = 460;

    return loadWorldTopology(statusCb).then(topo => {
      buildMapLayers(topo);
      return true;
    });
  }

  function buildMapLayers(topo) {
    const bgFeatures = [];
    if (topo && window.topojson) {
      const geo = window.topojson.feature(topo, topo.objects.countries);
      for (const feat of geo.features) {
        const rawId = String(feat.id || '').padStart(3, '0');
        const nationCode = MMC.ISO_TO_NATION[rawId];
        if (nationCode) {
          const rings = extractTheaterRings(feat.geometry);
          if (rings.length > 0) {
            cachedNationGeoms[nationCode] = (cachedNationGeoms[nationCode] || []).concat(rings);
          }
        } else {
          // Neutral Europe / Sahara / Rest of world in dark slate gray
          bgFeatures.push(feat);
        }
      }
    }

    // Ensure micro-nations always have polygons
    for (const code in MMC.MICRO_FALLBACK_POLY) {
      if (!cachedNationGeoms[code] || cachedNationGeoms[code].length === 0) {
        cachedNationGeoms[code] = MMC.MICRO_FALLBACK_POLY[code];
      }
    }

    // Background layer (Europe & Sahara neutral dark gray)
    if (bgFeatures.length > 0) {
      bgLayer = L.geoJSON({ type: 'FeatureCollection', features: bgFeatures }, {
        pane: 'bgPane',
        renderer: canvasRenderer,
        interactive: false,
        style: {
          fillColor: '#1b222e',
          fillOpacity: 0.92,
          color: '#2b3648',
          weight: 0.8
        }
      }).addTo(map);
    }

    // Build all 114 Sub-Province Voronoi polygons
    const subsByNation = {};
    for (const sid in MMC.SUBS) {
      const s = MMC.SUBS[sid];
      (subsByNation[s.nation] = subsByNation[s.nation] || []).push(s);
    }

    for (const code in subsByNation) {
      const nationSubs = subsByNation[code];
      const nationRings = cachedNationGeoms[code] || [];
      for (const sub of nationSubs) {
        let polys = nationRings.length > 0 ? computeVoronoiForSub(nationRings, sub, nationSubs) : [];
        if (polys.length === 0) {
          polys = makeFallbackCircleLatLngs(sub.lat, sub.lng, 0.55);
        }
        const polyLayer = L.polygon(polys, {
          pane: 'subPane',
          renderer: canvasRenderer,
          color: '#0b111a',
          weight: 1.1,
          fillColor: MMC.NATIONS[sub.nation].color,
          fillOpacity: 0.72
        }).addTo(map);

        polyLayer.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (onSelectSubCb) onSelectSubCb(sub.id);
        });
        subLayers[sub.id] = polyLayer;

        // Compact unit badge marker
        const badgeIcon = L.divIcon({
          className: 'sub-badge-wrap',
          html: `<div class="sub-badge" data-sub="${sub.id}"></div>`,
          iconSize: [32, 18],
          iconAnchor: [16, 9]
        });
        const mkr = L.marker([sub.lat, sub.lng], {
          pane: 'badgePane',
          icon: badgeIcon,
          interactive: true
        }).addTo(map);
        mkr.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (onSelectSubCb) onSelectSubCb(sub.id);
        });
        subLabels[sub.id] = mkr;
      }
    }

    // Build 12 Sea Zones & sea lane dashed connectors
    seaLinesLayer = L.layerGroup().addTo(map);
    const drawnPairs = new Set();
    for (const zid in MMC.SEA_ZONES) {
      const z = MMC.SEA_ZONES[zid];
      for (const adjId of z.adj) {
        const key = [zid, adjId].sort().join('|');
        if (drawnPairs.has(key)) continue;
        drawnPairs.add(key);
        const other = MMC.SEA_ZONES[adjId];
        if (!other) continue;
        L.polyline([[z.lat, z.lng], [other.lat, other.lng]], {
          pane: 'seaPane',
          renderer: canvasRenderer,
          color: '#38bdf8',
          opacity: 0.22,
          weight: 1.3,
          dashArray: '4 6',
          interactive: false
        }).addTo(seaLinesLayer);
      }

      const icon = L.divIcon({
        className: 'sea-badge-wrap',
        html: `<div class="sea-badge" data-sea="${zid}">⚓</div>`,
        iconSize: [54, 24],
        iconAnchor: [27, 12]
      });
      const sm = L.marker([z.lat, z.lng], {
        pane: 'badgePane',
        icon,
        interactive: true
      }).addTo(map);
      sm.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (onSelectSeaCb) onSelectSeaCb(zid);
      });
      seaLayers[zid] = sm;
    }

    map.on('zoomend', () => updateZoomVisibility());
    updateZoomVisibility();
  }

  function updateZoomVisibility() {
    if (!map) return;
    const z = map.getZoom();
    const el = map.getContainer();
    el.classList.toggle('zoom-low', z <= 4);
    el.classList.toggle('zoom-high', z >= 6);
  }

  function refresh(state) {
    if (!map || !state) return;

    // 1. Update Sub-Province polygons & troop pills
    for (const sid in state.subs) {
      const sState = state.subs[sid];
      const sDef = MMC.SUBS[sid];
      const layer = subLayers[sid];
      if (!layer) continue;

      const ownerColor = MMC.NATIONS[sState.owner] ? MMC.NATIONS[sState.owner].color : '#64748b';
      const isSelected = sid === selectedSubId;
      const isMacroSelected = selectedSubId && MMC.SUBS[selectedSubId] && MMC.SUBS[selectedSubId].macro === sDef.macro && viewMode === 'macro';
      const isTarget = targetSubIds.includes(sid);

      let stroke = '#0a0f18';
      let weight = viewMode === 'macro' ? 0.45 : 1.05;
      let fillOp = 0.72;

      if (isTarget) {
        stroke = '#facc15';
        weight = 2.6;
        fillOp = 0.88;
      } else if (isSelected || isMacroSelected) {
        stroke = '#ffffff';
        weight = 2.4;
        fillOp = 0.90;
      }

      layer.setStyle({
        fillColor: ownerColor,
        fillOpacity: fillOp,
        color: stroke,
        weight
      });
      if (isSelected || isTarget) layer.bringToFront();

      // Update troop count badge
      const totalUnits = Object.values(sState.units || {}).reduce((a, b) => a + b, 0);
      const mkr = subLabels[sid];
      if (mkr) {
        const el = mkr.getElement();
        if (el) {
          const pill = el.querySelector('.sub-badge');
          if (pill) {
            const isPlayer = sState.owner === state.playerNation;
            pill.className = 'sub-badge' +
              (isPlayer ? ' own' : '') +
              (isSelected ? ' sel' : '') +
              (isTarget ? ' target' : '') +
              (totalUnits === 0 ? ' empty' : '');
            pill.style.borderColor = isTarget ? '#facc15' : ownerColor;
            pill.innerHTML = totalUnits > 0
              ? `<span class="cnt">${totalUnits}</span><span class="nm">${sDef.name}</span>`
              : `<span class="nm">${sDef.name}</span>`;
          }
        }
      }
    }

    // 2. Update 12 Sea Zones
    for (const zid in MMC.SEA_ZONES) {
      const mkr = seaLayers[zid];
      if (!mkr) continue;
      if (showSeas) {
        if (!map.hasLayer(mkr)) mkr.addTo(map);
      } else {
        if (map.hasLayer(mkr)) map.removeLayer(mkr);
        continue;
      }
      const el = mkr.getElement();
      if (!el) continue;
      const badge = el.querySelector('.sea-badge');
      if (!badge) continue;

      const sea = state.seas[zid];
      let totalShips = 0;
      let playerShips = 0;
      for (const c in sea.fleets) {
        const cnt = Object.values(sea.fleets[c]).reduce((a, b) => a + b, 0);
        totalShips += cnt;
        if (c === state.playerNation) playerShips += cnt;
      }
      const sup = MMC.Economy.getSeaSuperiority(state, zid);
      const leaderColor = sup.leader && MMC.NATIONS[sup.leader] ? MMC.NATIONS[sup.leader].color : '#38bdf8';
      const zDef = MMC.SEA_ZONES[zid];
      const isSel = zid === selectedSeaId;
      const isTgt = targetSeaIds.includes(zid);

      badge.className = 'sea-badge' +
        (isSel ? ' sel' : '') +
        (isTgt ? ' target' : '') +
        (zDef.chokepoint ? ' choke' : '');
      badge.style.borderColor = isTgt ? '#facc15' : leaderColor;
      const tag = zDef.chokepoint === 'SUEZ' ? 'SUEZ' : (zDef.chokepoint === 'HORMUZ' ? 'HORMUZ' : '');
      badge.innerHTML = `⚓${totalShips > 0 ? totalShips : ''}${tag ? ` <small>${tag}</small>` : ''}`;
    }

    if (seaLinesLayer) {
      if (showSeas && !map.hasLayer(seaLinesLayer)) seaLinesLayer.addTo(map);
      if (!showSeas && map.hasLayer(seaLinesLayer)) map.removeLayer(seaLinesLayer);
    }
  }

  // Pan to coordinate accounting for top HUD & bottom tactical drawer so Northern France stays accessible
  function panToSafeArea(lat, lng, targetZoom) {
    if (!map) return;
    const z = targetZoom || Math.max(map.getZoom(), 5);
    const point = map.project([lat, lng], z);
    // Offset slightly downward on screen to clear top HUD, and upward if bottom sheet is open
    const sheetOpen = document.getElementById('bottom-sheet')?.classList.contains('open');
    const offsetY = sheetOpen ? 85 : -18;
    const adjusted = map.unproject([point.x, point.y + offsetY], z);
    map.setView(adjusted, z, { animate: true, duration: 0.35 });
  }

  function focusNation(code) {
    const subs = Object.values(MMC.SUBS).filter(s => s.nation === code);
    if (subs.length === 0) return;
    let avgLat = 0, avgLng = 0;
    subs.forEach(s => { avgLat += s.lat; avgLng += s.lng; });
    avgLat /= subs.length;
    avgLng /= subs.length;
    const zoom = subs.length <= 2 ? 6 : (subs.length <= 5 ? 5 : 4.6);
    panToSafeArea(avgLat, avgLng, zoom);
  }

  function setSelection(subId, seaId, moveTargets, seaTargets) {
    selectedSubId = subId || null;
    selectedSeaId = seaId || null;
    targetSubIds = moveTargets || [];
    targetSeaIds = seaTargets || [];
  }

  function setViewMode(mode) {
    viewMode = mode === 'macro' ? 'macro' : 'sub';
    return viewMode;
  }

  function toggleSeas() {
    showSeas = !showSeas;
    return showSeas;
  }

  function zoomIn() { if (map) map.zoomIn(); }
  function zoomOut() { if (map) map.zoomOut(); }

  MMC.Map = {
    init,
    refresh,
    panToSafeArea,
    focusNation,
    setSelection,
    setViewMode,
    toggleSeas,
    zoomIn,
    zoomOut,
    getViewMode: () => viewMode,
    getShowSeas: () => showSeas
  };
})(window.MMC);
