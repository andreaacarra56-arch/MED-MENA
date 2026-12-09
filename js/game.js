/* MED-MENA Command v0.8.5b — Core Game Controller & UI */
window.MMC = window.MMC || {};

(function (MMC) {
  'use strict';

  const SPEED_MS = { 0: 0, 1: 60000, 4: 15000, 12: 5000 };

  let state = null;
  let speed = 0; // 0 = paused, 1, 4, 12
  let tickTimer = null;
  let selectedSubId = null;
  let selectedSeaId = null;
  let activeSheetTab = 'tactics'; // 'tactics' | 'macro' | 'naval'
  let moveMode = null; // null | { type: 'land', fromSub } | { type: 'naval', fromSea }
  let sendRatio = 0.75; // 0.5 | 0.75 | 1.0
  let debugLastResult = null;
  let debugSortKey = 'netFundsH';
  let debugSortAsc = false;
  let liveConfirmPending = false;
  let showAllNationsLobby = false;

  const $ = (id) => document.getElementById(id);

  function fmt(n) {
    return Math.round(n).toLocaleString('it-IT');
  }

  function fmtSigned(n, dec) {
    const v = dec ? Number(n).toFixed(dec) : Math.round(n).toLocaleString('it-IT');
    return (n > 0 ? '+' : '') + v;
  }

  function showToast(msg, type) {
    const box = $('toast-container');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type || 'info');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.classList.add('show'), 20);
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 300);
    }, 3400);
  }

  function pushLog(msg) {
    if (!state) return;
    const day = Math.floor(state.hour / 24) + 1;
    const hr = state.hour % 24;
    state.log.unshift(`G${day} ${String(hr).padStart(2, '0')}h — ${msg}`);
    if (state.log.length > 40) state.log.pop();
  }

  function createInitialState(playerNation) {
    const nations = {};
    for (const code in MMC.NATIONS) {
      const n = MMC.NATIONS[code];
      nations[code] = {
        funds: n.startFunds,
        oil: n.startOil,
        mp: n.startMp,
        autoImport: true,
        autoExport: true,
        fuelCrisis: false,
        defaultCrisis: false,
        defaultHours: 0,
        atWarWith: []
      };
    }

    const macros = {};
    for (const mid in MMC.MACROS) {
      const m = MMC.MACROS[mid];
      macros[mid] = {
        id: mid,
        owner: m.nation,
        buildings: Object.assign({}, m.initBuildings),
        queue: []
      };
    }

    const subs = {};
    const subsByNation = {};
    for (const sid in MMC.SUBS) {
      const s = MMC.SUBS[sid];
      subs[sid] = {
        id: sid,
        owner: s.nation,
        units: { inf: 0, mech: 0, arm: 0, art: 0, pmc: 0 }
      };
      (subsByNation[s.nation] = subsByNation[s.nation] || []).push(sid);
    }

    // Distribute each nation's starting army across its sub-provinces
    for (const code in MMC.NATIONS) {
      const list = subsByNation[code] || [];
      if (list.length === 0) continue;
      const army = MMC.NATIONS[code].startArmy || {};
      let idx = 0;
      for (const ut in army) {
        let rem = army[ut] || 0;
        while (rem > 0) {
          const sid = list[idx % list.length];
          subs[sid].units[ut] = (subs[sid].units[ut] || 0) + 1;
          idx++;
          rem--;
        }
      }
    }

    // Initialize 12 Sea Zones with starting fleets
    const seas = {};
    for (const zid in MMC.SEA_ZONES) {
      seas[zid] = { id: zid, fleets: {} };
    }
    for (const code in MMC.NATIONS) {
      const n = MMC.NATIONS[code];
      if (n.homeSea && seas[n.homeSea] && n.startNavy) {
        seas[n.homeSea].fleets[code] = Object.assign({ frg: 0, des: 0, sub: 0, cv: 0 }, n.startNavy);
      }
    }

    return {
      version: MMC.VERSION,
      playerNation,
      hour: 0,
      nations,
      macros,
      subs,
      seas,
      marches: [],
      market: {
        price: MMC.OIL_PRICE_INIT,
        history: [MMC.OIL_PRICE_INIT],
        extraTheaterDemand: MMC.EXTRA_THEATER_BASE,
        regionalDemand: 290,
        regionalSupply: 720,
        chokeRisk: 0,
        chokeAlerts: []
      },
      log: [`Partita avviata come ${MMC.NATIONS[playerNation].flag} ${MMC.NATIONS[playerNation].name} (${MMC.VERSION}).`]
    };
  }

  function saveState(silent) {
    if (!state) return;
    try {
      localStorage.setItem(MMC.SAVE_KEY, JSON.stringify(state));
      if (!silent) showToast('Partita salvata localmente.', 'ok');
    } catch (e) {
      showToast('Errore salvataggio: spazio esaurito.', 'err');
    }
  }

  function loadSavedState() {
    try {
      const raw = localStorage.getItem(MMC.SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.nations && parsed.subs && parsed.macros && parsed.seas) return parsed;
    } catch (e) {
      console.warn('Save parse failed:', e);
    }
    return null;
  }

  function setSpeed(newSpeed) {
    speed = newSpeed;
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    if (speed > 0 && SPEED_MS[speed]) {
      tickTimer = setInterval(() => advanceOneHour(), SPEED_MS[speed]);
    }
    document.querySelectorAll('.spd-btn').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.speed) === speed);
    });
  }

  function advanceOneHour() {
    if (!state) return;
    state.hour += 1;
    const events = MMC.Economy.processEconomyTick(state);

    // Light AI reinvestment every 6h for non-player nations so world stays alive
    if (state.hour % 6 === 0) {
      for (const code in state.nations) {
        if (code !== state.playerNation) {
          MMC.Economy.runAiReinvestmentStep(state, code);
        }
      }
      saveState(true);
    }

    events.forEach(ev => {
      pushLog(ev);
      showToast(ev, ev.includes('CRISI') || ev.includes('DEFAULT') ? 'err' : 'info');
    });

    updateAllUI();
  }

  // ---- Combat & Actions ----
  function declareWarIfNeeded(a, b) {
    if (a === b) return;
    const na = state.nations[a];
    const nb = state.nations[b];
    if (!na.atWarWith.includes(b)) {
      na.atWarWith.push(b);
      nb.atWarWith.push(a);
      const msg = `⚔️ GUERRA dichiarata tra ${MMC.NATIONS[a].name} e ${MMC.NATIONS[b].name}!`;
      pushLog(msg);
      showToast(msg, 'err');
    }
  }

  function calcLandPower(units, nationCode, isDefender, fortLv) {
    const nState = state.nations[nationCode];
    let p = 0;
    for (const ut in units) {
      const cnt = units[ut] || 0;
      if (cnt <= 0) continue;
      const def = MMC.LAND_UNITS[ut];
      if (!def) continue;
      let val = isDefender ? def.def : def.atk;
      if (def.fuelSensitive && nState.fuelCrisis) val *= 0.40; // -60% armor/mech out of fuel
      if (def.isPmc && nState.defaultCrisis) val *= 0.30;      // -70% PMC in default
      p += cnt * val;
    }
    if (isDefender && fortLv > 0) {
      p *= (1 + 0.18 * fortLv);
    }
    return p;
  }

  function applyCasualties(units, lossFraction) {
    const clamped = Math.max(0, Math.min(1, lossFraction));
    let lostTotal = 0;
    for (const ut in units) {
      const c = units[ut] || 0;
      if (c <= 0) continue;
      const lost = Math.min(c, Math.floor(c * clamped + (Math.random() < (c * clamped) % 1 ? 1 : 0)));
      units[ut] = c - lost;
      lostTotal += lost;
    }
    return lostTotal;
  }

  function syncMacroOwner(macroId) {
    const subIds = Object.keys(MMC.SUBS).filter(sid => MMC.SUBS[sid].macro === macroId);
    const counts = {};
    subIds.forEach(sid => {
      const o = state.subs[sid].owner;
      counts[o] = (counts[o] || 0) + 1;
    });
    let best = state.macros[macroId].owner;
    let bestCnt = 0;
    for (const o in counts) {
      if (counts[o] > bestCnt) {
        bestCnt = counts[o];
        best = o;
      }
    }
    state.macros[macroId].owner = best;
  }

  function executeLandMoveOrAttack(fromId, toId) {
    const fromSub = state.subs[fromId];
    const toSub = state.subs[toId];
    if (!fromSub || !toSub || fromSub.owner !== state.playerNation) return;

    // Extract moving force according to sendRatio
    const force = {};
    let totalSent = 0;
    for (const ut in fromSub.units) {
      const avail = fromSub.units[ut] || 0;
      if (avail <= 0) continue;
      const take = sendRatio >= 1 ? avail : Math.max(1, Math.floor(avail * sendRatio));
      force[ut] = take;
      fromSub.units[ut] -= take;
      totalSent += take;
    }
    if (totalSent === 0) {
      showToast('Nessuna truppa disponibile da spostare.', 'err');
      return;
    }

    if (toSub.owner === state.playerNation) {
      // Friendly redeployment
      for (const ut in force) {
        toSub.units[ut] = (toSub.units[ut] || 0) + force[ut];
      }
      showToast(`Spostate ${totalSent} div. → ${MMC.SUBS[toId].name}`, 'ok');
      pushLog(`Spostamento: ${totalSent} div. da ${MMC.SUBS[fromId].name} a ${MMC.SUBS[toId].name}.`);
    } else {
      // Combat resolution
      const defenderCode = toSub.owner;
      declareWarIfNeeded(state.playerNation, defenderCode);
      const targetMacro = state.macros[MMC.SUBS[toId].macro];
      const fortLv = targetMacro ? (targetMacro.buildings.fort || 0) : 0;

      const atkPower = calcLandPower(force, state.playerNation, false, 0);
      const defPower = calcLandPower(toSub.units, defenderCode, true, fortLv);

      if (defPower <= 0 || atkPower > defPower * 0.98) {
        // Attacker wins
        const ratio = defPower / Math.max(1, atkPower);
        const atkLoss = applyCasualties(force, Math.min(0.65, ratio * 0.45));
        const defLoss = applyCasualties(toSub.units, 0.85);
        toSub.owner = state.playerNation;
        toSub.units = Object.assign({ inf: 0, mech: 0, arm: 0, art: 0, pmc: 0 }, force);
        syncMacroOwner(MMC.SUBS[toId].macro);
        const msg = `🏆 Conquistata ${MMC.SUBS[toId].name}! (Perdite: -${atkLoss} tue, -${defLoss} nemiche)`;
        pushLog(msg);
        showToast(msg, 'ok');
      } else {
        // Defender holds
        const ratio = atkPower / Math.max(1, defPower);
        const atkLoss = applyCasualties(force, Math.min(0.75, 0.35 + (1 - ratio) * 0.40));
        const defLoss = applyCasualties(toSub.units, Math.min(0.55, ratio * 0.38));
        // Survivors retreat to origin
        for (const ut in force) {
          fromSub.units[ut] = (fromSub.units[ut] || 0) + force[ut];
        }
        const msg = `🛡️ Attacco su ${MMC.SUBS[toId].name} respinto (Fort Lv.${fortLv}). Perdite: -${atkLoss} tue, -${defLoss} nemiche.`;
        pushLog(msg);
        showToast(msg, 'err');
      }
    }

    moveMode = null;
    selectedSubId = toId;
    syncMapSelection();
    updateAllUI();
  }

  function executeNavalMoveOrBattle(fromSeaId, toSeaId) {
    const pCode = state.playerNation;
    const fromFl = state.seas[fromSeaId].fleets[pCode];
    if (!fromFl) return;
    const totalShips = Object.values(fromFl).reduce((a, b) => a + b, 0);
    if (totalShips === 0) {
      showToast('Nessuna nave in questa zona.', 'err');
      return;
    }

    // Move entire player fleet from origin to destination
    const destFl = state.seas[toSeaId].fleets[pCode] = state.seas[toSeaId].fleets[pCode] || { frg: 0, des: 0, sub: 0, cv: 0 };
    for (const st in fromFl) {
      destFl[st] = (destFl[st] || 0) + (fromFl[st] || 0);
      fromFl[st] = 0;
    }

    // Check if an enemy nation at war has ships in destination
    const pState = state.nations[pCode];
    let battleMsg = '';
    for (const otherCode in state.seas[toSeaId].fleets) {
      if (otherCode === pCode) continue;
      if (!pState.atWarWith.includes(otherCode)) continue;
      const eFl = state.seas[toSeaId].fleets[otherCode];
      const eCnt = Object.values(eFl).reduce((a, b) => a + b, 0);
      if (eCnt <= 0) continue;

      const calcNavalP = (fl, c) => {
        let p = 0;
        for (const st in fl) p += (fl[st] || 0) * (MMC.NAVAL_UNITS[st]?.power || 0);
        if (state.nations[c].fuelCrisis) p *= 0.35; // -65% out of fuel
        return p;
      };
      const myP = calcNavalP(destFl, pCode);
      const enP = calcNavalP(eFl, otherCode);
      if (myP >= enP) {
        const myLost = applyCasualties(destFl, Math.min(0.55, (enP / Math.max(1, myP)) * 0.4));
        const enLost = applyCasualties(eFl, 0.70);
        battleMsg = `⚓ Vittoria navale in ${MMC.SEA_ZONES[toSeaId].name} vs ${MMC.NATIONS[otherCode].name}! (-${myLost} tue, -${enLost} nemiche)`;
      } else {
        const myLost = applyCasualties(destFl, 0.65);
        const enLost = applyCasualties(eFl, Math.min(0.50, (myP / Math.max(1, enP)) * 0.38));
        battleMsg = `💥 Sconfitta navale in ${MMC.SEA_ZONES[toSeaId].name} vs ${MMC.NATIONS[otherCode].name}! (-${myLost} tue, -${enLost} nemiche)`;
      }
      pushLog(battleMsg);
      showToast(battleMsg, battleMsg.includes('Vittoria') ? 'ok' : 'err');
    }

    if (!battleMsg) {
      showToast(`Flotta (${totalShips} navi) spostata → ${MMC.SEA_ZONES[toSeaId].name}`, 'ok');
    }

    moveMode = null;
    selectedSeaId = toSeaId;
    syncMapSelection();
    updateAllUI();
  }

  function recruitLand(subId, unitId) {
    const pCode = state.playerNation;
    const sub = state.subs[subId];
    if (!sub || sub.owner !== pCode) return;
    const def = MMC.LAND_UNITS[unitId];
    if (!def) return;

    if (def.isPmc) {
      const pmc = MMC.Economy.getPmcStats(state, pCode);
      if (pmc.atCap) {
        showToast(`Tetto PMC raggiunto (${pmc.count}/${pmc.cap}). Conquista o gestisci più Macro-Regioni.`, 'err');
        return;
      }
    }

    const cost = MMC.Economy.getUnitCost(state, pCode, unitId, false);
    const nState = state.nations[pCode];
    if (nState.funds < cost.funds || nState.oil < cost.oil || nState.mp < cost.mp) {
      showToast(`Risorse insufficienti per ${def.name}.`, 'err');
      return;
    }
    nState.funds -= cost.funds;
    nState.oil -= cost.oil;
    nState.mp -= cost.mp;
    sub.units[unitId] = (sub.units[unitId] || 0) + 1;
    showToast(`${def.icon} +1 ${def.name} schierata a ${MMC.SUBS[subId].name}`, 'ok');
    updateAllUI();
  }

  function buildShip(seaId, shipId) {
    const pCode = state.playerNation;
    const def = MMC.NAVAL_UNITS[shipId];
    if (!def || !state.seas[seaId]) return;
    const cost = MMC.Economy.getUnitCost(state, pCode, shipId, true);
    const nState = state.nations[pCode];
    if (nState.funds < cost.funds || nState.oil < cost.oil || nState.mp < cost.mp) {
      showToast(`Risorse insufficienti per ${def.name}.`, 'err');
      return;
    }
    nState.funds -= cost.funds;
    nState.oil -= cost.oil;
    nState.mp -= cost.mp;
    const fl = state.seas[seaId].fleets[pCode] = state.seas[seaId].fleets[pCode] || { frg: 0, des: 0, sub: 0, cv: 0 };
    fl[shipId] = (fl[shipId] || 0) + 1;
    showToast(`${def.icon} +1 ${def.name} varata in ${MMC.SEA_ZONES[seaId].name}`, 'ok');
    updateAllUI();
  }

  function queueBuilding(macroId, bId) {
    const pCode = state.playerNation;
    const m = state.macros[macroId];
    const bDef = MMC.BUILDINGS[bId];
    if (!m || m.owner !== pCode || !bDef) return;
    const curLv = (m.buildings[bId] || 0) + m.queue.filter(q => q.building === bId).length;
    if (curLv >= bDef.maxLv) {
      showToast(`${bDef.name} già al livello massimo (${bDef.maxLv}).`, 'err');
      return;
    }
    const nState = state.nations[pCode];
    if (nState.funds < bDef.cost.funds || nState.oil < bDef.cost.oil) {
      showToast(`Servono ${fmt(bDef.cost.funds)}💰 e ${bDef.cost.oil}🛢️.`, 'err');
      return;
    }
    nState.funds -= bDef.cost.funds;
    nState.oil -= bDef.cost.oil;
    m.queue.push({ building: bId, remaining: bDef.hours, total: bDef.hours });
    showToast(`🏗️ ${bDef.name} in coda (${bDef.hours}h) in ${MMC.MACROS[macroId].name}`, 'ok');
    updateAllUI();
  }

  // ---- Selection & Map Sync ----
  function syncMapSelection() {
    let subTargets = [];
    let seaTargets = [];
    if (moveMode && moveMode.type === 'land') {
      subTargets = MMC.SUBS[moveMode.fromSub].neighbors.slice();
    } else if (moveMode && moveMode.type === 'naval') {
      seaTargets = MMC.SEA_ZONES[moveMode.fromSea].adj.slice();
    }
    MMC.Map.setSelection(selectedSubId, selectedSeaId, subTargets, seaTargets);
    MMC.Map.refresh(state);
  }

  function onSelectSub(subId) {
    if (moveMode && moveMode.type === 'land') {
      if (MMC.SUBS[moveMode.fromSub].neighbors.includes(subId)) {
        executeLandMoveOrAttack(moveMode.fromSub, subId);
        return;
      } else {
        moveMode = null;
      }
    }
    selectedSubId = subId;
    selectedSeaId = null;
    if (activeSheetTab === 'naval' && !MMC.SUBS[subId].seaZone) activeSheetTab = 'tactics';
    openBottomSheet();
    syncMapSelection();
    renderBottomSheet();
    MMC.Map.panToSafeArea(MMC.SUBS[subId].lat, MMC.SUBS[subId].lng);
  }

  function onSelectSea(seaId) {
    if (moveMode && moveMode.type === 'naval') {
      if (MMC.SEA_ZONES[moveMode.fromSea].adj.includes(seaId)) {
        executeNavalMoveOrBattle(moveMode.fromSea, seaId);
        return;
      } else {
        moveMode = null;
      }
    }
    selectedSeaId = seaId;
    selectedSubId = null;
    activeSheetTab = 'naval';
    openBottomSheet();
    syncMapSelection();
    renderBottomSheet();
    MMC.Map.panToSafeArea(MMC.SEA_ZONES[seaId].lat, MMC.SEA_ZONES[seaId].lng);
  }

  function openBottomSheet() {
    $('bottom-sheet')?.classList.add('open');
  }

  function closeBottomSheet() {
    $('bottom-sheet')?.classList.remove('open');
    moveMode = null;
    selectedSubId = null;
    selectedSeaId = null;
    syncMapSelection();
  }

  // ---- UI Rendering ----
  function updateAllUI() {
    if (!state) return;
    renderHUD();
    MMC.Map.refresh(state);
    if ($('bottom-sheet')?.classList.contains('open')) renderBottomSheet();
    if ($('modal-balance')?.classList.contains('open')) renderBalanceModal();
    if ($('modal-market')?.classList.contains('open')) renderMarketModal();
  }

  function renderHUD() {
    const pCode = state.playerNation;
    const nDef = MMC.NATIONS[pCode];
    const nState = state.nations[pCode];
    const bd = MMC.Economy.getEconomyBreakdown(state, pCode);

    $('hud-nation').innerHTML = `<span class="flag">${nDef.flag}</span><span class="name">${nDef.name}</span>`;
    const day = Math.floor(state.hour / 24) + 1;
    const hr = state.hour % 24;
    $('hud-clock').textContent = `G${day} · ${String(hr).padStart(2, '0')}h`;

    $('hud-funds').innerHTML = `<strong>${fmt(nState.funds)}</strong><small class="${bd.netFundsH >= 0 ? 'pos' : 'neg'}">${fmtSigned(bd.netFundsH)}/h</small>`;
    $('hud-oil').innerHTML = `<strong>${fmt(nState.oil)}</strong><small class="${bd.rawOilBal >= 0 ? 'pos' : 'neg'}">${fmtSigned(bd.rawOilBal, 1)}/h</small>`;
    $('hud-mp').innerHTML = `<strong>${fmt(nState.mp)}</strong><small class="pos">+${bd.mpH}/h</small>`;

    // Crisis & Sanctions pills
    const pills = [];
    if (bd.fuelCrisis) pills.push('<span class="pill err">⛽ SECCO</span>');
    if (bd.defaultCrisis) pills.push('<span class="pill err">💸 DEFAULT</span>');
    if (bd.blockaded) pills.push('<span class="pill warn">⚓ BLOCCO</span>');
    if (bd.sanctioned) pills.push('<span class="pill warn">⚠️ SANZIONI -25%</span>');
    $('hud-alerts').innerHTML = pills.join('');
    $('hud-oil-price').textContent = `${state.market.price.toFixed(2)}💰`;
  }

  function renderBottomSheet() {
    const body = $('sheet-body');
    const title = $('sheet-title');
    const tabs = $('sheet-tabs');
    if (!body || !title) return;

    const pCode = state.playerNation;
    const bd = MMC.Economy.getEconomyBreakdown(state, pCode);

    // Sea Zone selected directly
    if (selectedSeaId) {
      const zDef = MMC.SEA_ZONES[selectedSeaId];
      const sea = state.seas[selectedSeaId];
      const sup = MMC.Economy.getSeaSuperiority(state, selectedSeaId);
      title.innerHTML = `⚓ ${zDef.name} ${zDef.chokepoint ? `<span class="tag choke">${zDef.chokepoint}</span>` : ''}`;
      tabs.innerHTML = '';

      const fleetsHtml = Object.keys(sea.fleets).map(code => {
        const fl = sea.fleets[code];
        const total = Object.values(fl).reduce((a, b) => a + b, 0);
        if (total === 0) return '';
        const n = MMC.NATIONS[code];
        const share = sup.total > 0 ? Math.round(((sup.scores[code] || 0) / sup.total) * 100) : 0;
        const warTag = state.nations[pCode].atWarWith.includes(code) ? ' <span class="tag err">NEMICO</span>' : '';
        return `<div class="fleet-row">
          <div>${n.flag} <strong>${n.name}</strong>${warTag} <small>(${share}% sup.)</small></div>
          <div class="ship-pills">
            ${fl.frg ? `⛵${fl.frg}` : ''} ${fl.des ? `🚢${fl.des}` : ''} ${fl.sub ? `🦈${fl.sub}` : ''} ${fl.cv ? `🛩️${fl.cv}` : ''}
          </div>
        </div>`;
      }).filter(Boolean).join('') || '<div class="muted">Nessuna flotta presente in questa zona di mare.</div>';

      const myFl = sea.fleets[pCode] || {};
      const myShips = Object.values(myFl).reduce((a, b) => a + b, 0);
      const canBuildHere = Object.values(MMC.SUBS).some(s => s.seaZone === selectedSeaId && state.subs[s.id].owner === pCode);

      const moveBtn = myShips > 0
        ? `<button class="btn primary full" id="btn-move-navy">${moveMode?.type === 'naval' ? '❌ Annulla Spostamento Flotta' : '⚓ Sposta / Ingaggia Flotta'}</button>`
        : '';

      let buildHtml = '';
      if (canBuildHere) {
        buildHtml = `<div class="sec-head">Cantiere Navale <span class="tag ${bd.armsInfo.cls}">Armi ${bd.armsInfo.pct}</span></div>
        <div class="unit-grid">
          ${Object.values(MMC.NAVAL_UNITS).map(u => {
            const c = MMC.Economy.getUnitCost(state, pCode, u.id, true);
            return `<button class="unit-card" data-build-ship="${u.id}">
              <div class="u-top">${u.icon} <strong>${u.name}</strong></div>
              <div class="u-cost">${fmt(c.funds)}💰 · ${c.oil}🛢️ · ${c.mp}👥</div>
              <div class="u-upk">Mant: ${u.upkeep.funds}💰 / ${u.upkeep.oil}🛢️ · Pot ${u.power}</div>
            </button>`;
          }).join('')}
        </div>`;
      } else {
        buildHtml = '<div class="muted small">Controlla una provincia costiera su questo mare per varare navi qui.</div>';
      }

      body.innerHTML = `
        <div class="info-strip">
          <span>Leader Navale: <strong>${sup.leader ? MMC.NATIONS[sup.leader].flag + ' ' + MMC.NATIONS[sup.leader].name : 'Nessuno'}</strong></span>
          <span>Zone collegate: ${zDef.adj.length}</span>
        </div>
        <div class="sec-head">Flotte Presenti</div>
        <div class="fleet-list">${fleetsHtml}</div>
        ${moveBtn}
        ${buildHtml}
      `;

      $('btn-move-navy')?.addEventListener('click', () => {
        moveMode = moveMode?.type === 'naval' ? null : { type: 'naval', fromSea: selectedSeaId };
        if (moveMode) showToast('Tocca una zona di mare evidenziata in giallo.', 'info');
        syncMapSelection();
        renderBottomSheet();
      });
      body.querySelectorAll('[data-build-ship]').forEach(btn => {
        btn.addEventListener('click', () => buildShip(selectedSeaId, btn.dataset.buildShip));
      });
      return;
    }

    // Sub-Province selected
    if (!selectedSubId) return;
    const sDef = MMC.SUBS[selectedSubId];
    const sState = state.subs[selectedSubId];
    const mDef = MMC.MACROS[sDef.macro];
    const mState = state.macros[sDef.macro];
    const ownerDef = MMC.NATIONS[sState.owner];
    const isOwn = sState.owner === pCode;

    title.innerHTML = `${ownerDef.flag} ${sDef.name} <small class="muted">· ${mDef.name}</small>`;
    tabs.innerHTML = `
      <button class="tab-btn ${activeSheetTab === 'tactics' ? 'active' : ''}" data-tab="tactics">⚔️ Tattica</button>
      <button class="tab-btn ${activeSheetTab === 'macro' ? 'active' : ''}" data-tab="macro">🏭 Macro-Regione</button>
      ${sDef.seaZone ? `<button class="tab-btn ${activeSheetTab === 'naval' ? 'active' : ''}" data-tab="naval">⚓ Mare</button>` : ''}
    `;
    tabs.querySelectorAll('.tab-btn').forEach(b => {
      b.addEventListener('click', () => {
        activeSheetTab = b.dataset.tab;
        if (activeSheetTab === 'naval' && sDef.seaZone) {
          onSelectSea(sDef.seaZone);
          return;
        }
        renderBottomSheet();
      });
    });

    if (activeSheetTab === 'tactics') {
      const totalUnits = Object.values(sState.units).reduce((a, b) => a + b, 0);
      const fortLv = mState.buildings.fort || 0;
      const unitsBar = Object.values(MMC.LAND_UNITS).map(u => {
        const cnt = sState.units[u.id] || 0;
        return `<div class="garr-pill ${cnt > 0 ? 'has' : ''}">${u.icon} <strong>${cnt}</strong><small>${u.name.split(' ')[0]}</small></div>`;
      }).join('');

      let actionsHtml = '';
      if (isOwn) {
        actionsHtml = `
          <div class="move-bar">
            <button class="btn primary" id="btn-move-land" ${totalUnits === 0 ? 'disabled' : ''}>
              ${moveMode?.type === 'land' ? '❌ Annulla Ordine' : '⚔️ Muovi / Attacca'}
            </button>
            <div class="ratio-group">
              <button class="ratio-btn ${sendRatio === 0.5 ? 'active' : ''}" data-r="0.5">50%</button>
              <button class="ratio-btn ${sendRatio === 0.75 ? 'active' : ''}" data-r="0.75">75%</button>
              <button class="ratio-btn ${sendRatio === 1 ? 'active' : ''}" data-r="1">100%</button>
            </div>
          </div>
          <div class="sec-head">
            <span>Reclutamento</span>
            <span>
              <span class="tag ${bd.armsInfo.cls}">Armi ${bd.armsInfo.pct}</span>
              <span class="tag ${bd.pmcStats.atCap ? 'err' : 'mid'}">PMC ${bd.pmcStats.count}/${bd.pmcStats.cap}</span>
            </span>
          </div>
          <div class="unit-grid">
            ${Object.values(MMC.LAND_UNITS).map(u => {
              const c = MMC.Economy.getUnitCost(state, pCode, u.id, false);
              const disabled = u.isPmc && bd.pmcStats.atCap ? 'disabled' : '';
              return `<button class="unit-card" data-recruit="${u.id}" ${disabled}>
                <div class="u-top">${u.icon} <strong>${u.name}</strong></div>
                <div class="u-cost">${fmt(c.funds)}💰 · ${c.oil}🛢️ · ${c.mp}👥</div>
                <div class="u-upk">ATK ${u.atk} / DEF ${u.def} · Mant ${u.upkeep.funds}💰</div>
              </button>`;
            }).join('')}
          </div>
        `;
      } else {
        const atWar = state.nations[pCode].atWarWith.includes(sState.owner);
        actionsHtml = `
          <div class="enemy-box">
            <div>Controllata da <strong>${ownerDef.flag} ${ownerDef.name}</strong> ${atWar ? '<span class="tag err">IN GUERRA</span>' : '<span class="tag ok">PACE</span>'}</div>
            <div class="muted small">Seleziona una tua provincia confinante e premi <strong>Muovi / Attacca</strong> per invadere.</div>
          </div>
        `;
      }

      body.innerHTML = `
        <div class="info-strip">
          <span>Guarnigione: <strong>${totalUnits} div.</strong></span>
          <span>Fortificazioni: <strong>Lv.${fortLv} (+${fortLv * 18}% DEF)</strong></span>
          <span>Giacimento Macro: <strong>${'🛢️'.repeat(mDef.oilPotential) || 'Nessuno'}</strong></span>
        </div>
        <div class="garr-grid">${unitsBar}</div>
        ${actionsHtml}
      `;

      $('btn-move-land')?.addEventListener('click', () => {
        moveMode = moveMode?.type === 'land' ? null : { type: 'land', fromSub: selectedSubId };
        if (moveMode) showToast('Tocca una provincia adiacente evidenziata in giallo.', 'info');
        syncMapSelection();
        renderBottomSheet();
      });
      body.querySelectorAll('.ratio-btn').forEach(b => {
        b.addEventListener('click', () => {
          sendRatio = Number(b.dataset.r);
          renderBottomSheet();
        });
      });
      body.querySelectorAll('[data-recruit]').forEach(b => {
        b.addEventListener('click', () => recruitLand(selectedSubId, b.dataset.recruit));
      });
    } else if (activeSheetTab === 'macro') {
      const pot = mDef.oilPotential;
      const refLabel = pot > 0
        ? `Raffineria (+${18 * pot}🛢️/h, -18💰/h)`
        : `Impianto Sintetico CTL (+8🛢️/h, -35💰/h)`;

      const queueHtml = (mState.queue && mState.queue.length > 0)
        ? `<div class="queue-box">${mState.queue.map(q => {
            const b = MMC.BUILDINGS[q.building];
            const pct = Math.round(((q.total - q.remaining) / q.total) * 100);
            return `<div class="q-item">
              <span>${b.icon} ${b.name} — <strong>${q.remaining}h</strong> rimaste</span>
              <div class="q-bar"><div style="width:${pct}%"></div></div>
            </div>`;
          }).join('')}</div>`
        : '<div class="muted small">Nessuna costruzione in coda.</div>';

      const bGrid = Object.values(MMC.BUILDINGS).map(b => {
        const lv = mState.buildings[b.id] || 0;
        const queued = mState.queue.filter(q => q.building === b.id).length;
        const desc = b.id === 'ref' ? refLabel : b.desc;
        const canBuild = mState.owner === pCode && (lv + queued) < b.maxLv;
        return `<div class="b-card">
          <div class="b-head">
            <span>${b.icon} <strong>${b.name}</strong></span>
            <span class="tag ok">Lv.${lv}${queued ? `+${queued}` : ''}/${b.maxLv}</span>
          </div>
          <div class="b-desc">${desc}</div>
          ${mState.owner === pCode
            ? `<button class="btn small ${canBuild ? 'primary' : ''}" data-build="${b.id}" ${canBuild ? '' : 'disabled'}>
                 Costruisci (${fmt(b.cost.funds)}💰 · ${b.cost.oil}🛢️ · ${b.hours}h)
               </button>`
            : ''}
        </div>`;
      }).join('');

      body.innerHTML = `
        <div class="info-strip">
          <span>Tasse base: <strong>${mDef.baseFunds}💰/h</strong></span>
          <span>Petrolio base: <strong>${mDef.baseOil}🛢️/h</strong></span>
          <span>Potenziale: <strong>Lv.${pot}</strong></span>
        </div>
        <div class="sec-head">Coda di Costruzione</div>
        ${queueHtml}
        <div class="sec-head">Infrastrutture Macro-Regione</div>
        <div class="b-grid">${bGrid}</div>
      `;

      body.querySelectorAll('[data-build]').forEach(btn => {
        btn.addEventListener('click', () => queueBuilding(mState.id, btn.dataset.build));
      });
    }
  }

  // ---- Modals ----
  function openModal(id) {
    document.querySelectorAll('.modal').forEach(m => m.classList.remove('open'));
    $(id)?.classList.add('open');
  }
  function closeModals() {
    document.querySelectorAll('.modal').forEach(m => m.classList.remove('open'));
    liveConfirmPending = false;
  }

  function renderBalanceModal() {
    const pCode = state.playerNation;
    const nDef = MMC.NATIONS[pCode];
    const bd = MMC.Economy.getEconomyBreakdown(state, pCode);

    const rows = [
      ['Entrate Macro-Regioni (Tasse + Ind. Civile)', bd.macroFunds, bd.sanctioned ? 'Sanzioni -25%' : ''],
      ['Pedaggi Canale di Suez', bd.suezTolls, bd.suezTolls > 0 ? 'Controllo Porto Said' : ''],
      ['Mantenimento Esercito regolare', -bd.stdLandFunds, `${bd.landCounts.total - bd.pmcStats.count} div.`],
      ['Mantenimento Contractors / PMC', -bd.pmcUpkeepFunds, `PMC ${bd.pmcStats.count}/${bd.pmcStats.cap} (+15% prog.)`],
      ['Mantenimento Marina', -bd.navyUpkeepFunds, `${bd.navyCounts.total} navi`],
      ['Costi Estrazione Raffinerie', -bd.refineryMaint, '-18💰/h su giacimenti'],
      ['Impianti Sintetici (CTL)', -bd.ctlMaint, '-35💰/h senza giacimenti'],
      ['Mercato Globale Petrolio (Auto)', bd.marketFunds, bd.autoExportOil > 0 ? `Export ${bd.autoExportOil.toFixed(1)}🛢️ (55% netto)` : (bd.autoImportOil > 0 ? `Import ${bd.autoImportOil.toFixed(1)}🛢️` : 'In pari')]
    ];

    $('balance-body').innerHTML = `
      <div class="badge-row">
        <span class="tag ${bd.armsInfo.cls}">Import Armi: ${bd.armsInfo.pct} (${bd.armsInfo.mil} Fabb. Mil.)</span>
        <span class="tag ${bd.pmcStats.atCap ? 'err' : 'mid'}">PMC ${bd.pmcStats.count}/${bd.pmcStats.cap}</span>
        ${bd.sanctioned ? '<span class="tag warn">⚠️ Sanzioni (-25% Export / -25% Ind.)</span>' : ''}
        ${bd.blockaded ? '<span class="tag err">⚓ Blocco Navale (-60% eff, +35% import)</span>' : ''}
      </div>
      <table class="ledger-table">
        <tbody>
          ${rows.map(r => `
            <tr>
              <td>${r[0]} ${r[2] ? `<small class="muted">(${r[2]})</small>` : ''}</td>
              <td class="num ${r[1] > 0 ? 'pos' : (r[1] < 0 ? 'neg' : '')}">${fmtSigned(r[1], 1)}💰</td>
            </tr>
          `).join('')}
          <tr class="total-row">
            <td><strong>SALDO NETTO ORARIO</strong></td>
            <td class="num ${bd.netFundsH >= 0 ? 'pos' : 'neg'}"><strong>${fmtSigned(bd.netFundsH, 1)}💰/h</strong></td>
          </tr>
        </tbody>
      </table>
      <div class="oil-summary">
        <div><strong>Bilancio Energetico (${nDef.name})</strong></div>
        <div>Produzione: <strong class="pos">+${bd.oilProd.toFixed(1)}🛢️/h</strong> · Cons. Civile: <strong class="neg">-${bd.civOilUse.toFixed(1)}</strong> · Esercito: <strong class="neg">-${bd.landUpkeepOil.toFixed(1)}</strong> · Marina: <strong class="neg">-${bd.navyUpkeepOil.toFixed(1)}</strong></div>
        <div>Bilancio Grezzo: <strong class="${bd.rawOilBal >= 0 ? 'pos' : 'neg'}">${fmtSigned(bd.rawOilBal, 1)}🛢️/h</strong> · Dopo Mercato: <strong>${fmtSigned(bd.netOilH, 1)}🛢️/h</strong></div>
      </div>
    `;
  }

  function buildSparklineSVG(history) {
    const pts = history.length > 1 ? history : [history[0] || 2.8, history[0] || 2.8];
    const w = 320, h = 74, pad = 8;
    const min = Math.min(1.5, ...pts) - 0.1;
    const max = Math.max(4.2, ...pts) + 0.1;
    const coords = pts.map((v, i) => {
      const x = pad + (i / (pts.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / (max - min)) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    return `<svg viewBox="0 0 ${w} ${h}" class="sparkline">
      <polyline fill="none" stroke="#38bdf8" stroke-width="2.5" points="${coords}" />
      <text x="${pad}" y="13" fill="#94a3b8" font-size="10">Max ${max.toFixed(2)}💰</text>
      <text x="${pad}" y="${h - 2}" fill="#94a3b8" font-size="10">Min ${min.toFixed(2)}💰</text>
    </svg>`;
  }

  function renderMarketModal() {
    const pCode = state.playerNation;
    const nState = state.nations[pCode];
    const mkt = state.market;
    const bd = MMC.Economy.getEconomyBreakdown(state, pCode);
    const mods = MMC.Economy.getNationModifiers(pCode);
    const netSellUnit = (mkt.price * MMC.EXPORT_NET_MARGIN * mods.oilExportMult).toFixed(2);

    const allBd = Object.keys(state.nations).map(c => MMC.Economy.getEconomyBreakdown(state, c));
    const exporters = allBd.filter(b => b.rawOilBal > 0).sort((a, b) => b.rawOilBal - a.rawOilBal).slice(0, 6);
    const importers = allBd.filter(b => b.rawOilBal < 0).sort((a, b) => a.rawOilBal - b.rawOilBal).slice(0, 6);

    $('market-body').innerHTML = `
      <div class="mkt-hero">
        <div>
          <div class="muted small">PREZZO GREGGIO GLOBALE</div>
          <div class="mkt-price">${mkt.price.toFixed(2)} <small>💰/🛢️</small></div>
          <div class="small muted">Ricavo netto export (55%${mods.sanctioned ? ' × 0.75 sanz.' : ''}): <strong>${netSellUnit}💰/🛢️</strong></div>
        </div>
        <div class="mkt-stats">
          <div>Domanda MED-MENA: <strong>${mkt.regionalDemand}🛢️/h</strong></div>
          <div>Domanda Extra-Teatro: <strong>${mkt.extraTheaterDemand}🛢️/h</strong></div>
          <div>Offerta Regionale: <strong>${mkt.regionalSupply}🛢️/h</strong></div>
        </div>
      </div>
      ${mkt.chokeAlerts && mkt.chokeAlerts.length > 0 ? `<div class="alert-banner">${mkt.chokeAlerts.join(' · ')}</div>` : ''}
      ${bd.blockaded ? '<div class="alert-banner">⚓ BLOCCO NAVALE ATTIVO: efficienza scambi -60%, costo import +35%!</div>' : ''}
      <div class="spark-wrap">${buildSparklineSVG(mkt.history)}</div>

      <div class="toggle-row">
        <label><input type="checkbox" id="chk-auto-imp" ${nState.autoImport !== false ? 'checked' : ''}> Auto-Import Deficit</label>
        <label><input type="checkbox" id="chk-auto-exp" ${nState.autoExport !== false ? 'checked' : ''}> Auto-Export Surplus (≥200🛢️)</label>
      </div>

      <div class="sec-head">Compravendita Spot</div>
      <div class="spot-grid">
        <button class="btn ok" data-spot="100">+100🛢️</button>
        <button class="btn ok" data-spot="500">+500🛢️</button>
        <button class="btn ok" data-spot="1500">+1500🛢️</button>
        <button class="btn warn" data-spot="-100">-100🛢️</button>
        <button class="btn warn" data-spot="-500">-500🛢️</button>
        <button class="btn warn" data-spot="-1500">-1500🛢️</button>
      </div>

      <div class="mkt-cols">
        <div>
          <div class="sec-head">Top Esportatori</div>
          ${exporters.map(b => `<div class="rank-row"><span>${MMC.NATIONS[b.code].flag} ${MMC.NATIONS[b.code].name}${b.sanctioned ? ' ⚠️' : ''}</span><strong class="pos">+${b.rawOilBal.toFixed(0)}</strong></div>`).join('')}
        </div>
        <div>
          <div class="sec-head">Top Importatori</div>
          ${importers.map(b => `<div class="rank-row"><span>${MMC.NATIONS[b.code].flag} ${MMC.NATIONS[b.code].name}</span><strong class="neg">${b.rawOilBal.toFixed(0)}</strong></div>`).join('')}
        </div>
      </div>
    `;

    $('chk-auto-imp')?.addEventListener('change', e => { nState.autoImport = e.target.checked; updateAllUI(); });
    $('chk-auto-exp')?.addEventListener('change', e => { nState.autoExport = e.target.checked; updateAllUI(); });
    $('market-body').querySelectorAll('[data-spot]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = MMC.Economy.spotTradeOil(state, pCode, Number(btn.dataset.spot));
        showToast(res.msg, res.ok ? 'ok' : 'err');
        updateAllUI();
      });
    });
  }

  function renderDebugModal() {
    const body = $('debug-body');
    if (!body) return;
    const aiChecked = $('chk-debug-ai') ? $('chk-debug-ai').checked : true;

    let tableHtml = '<div class="muted small" style="padding:12px 0;">Premi <strong>Simula 168h (Sandbox)</strong> per eseguire 7 giorni completi su una copia clonata senza toccare la partita in corso.</div>';

    if (debugLastResult) {
      const sorted = debugLastResult.rows.slice().sort((a, b) => {
        const diff = (a[debugSortKey] || 0) - (b[debugSortKey] || 0);
        return debugSortAsc ? diff : -diff;
      });
      const sim = debugLastResult.simState;
      tableHtml = `
        <div class="info-strip" style="margin-top:8px;">
          <span>Ora Simulata: <strong>${sim.hour}h (G${Math.floor(sim.hour / 24) + 1})</strong></span>
          <span>Petrolio: <strong>${sim.market.price.toFixed(2)}💰</strong></span>
          <span>D/O: <strong>${sim.market.regionalDemand}+${sim.market.extraTheaterDemand} / ${sim.market.regionalSupply}</strong></span>
        </div>
        <div class="table-scroll">
          <table class="debug-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Nazione</th>
                <th data-sort="funds">Cassa</th>
                <th data-sort="netFundsH">Saldo/h</th>
                <th data-sort="oil">🛢️</th>
                <th data-sort="rawOilBal">Bil🛢️</th>
                <th data-sort="army">Eser.</th>
                <th data-sort="navy">Mar.</th>
                <th>Armi</th>
              </tr>
            </thead>
            <tbody>
              ${sorted.map((r, i) => `
                <tr class="${r.code === state.playerNation ? 'me' : ''}">
                  <td>${i + 1}</td>
                  <td>${r.flag} ${r.name}${r.sanctioned ? ' ⚠️' : ''}${!r.playable ? ' <small>(IA)</small>' : ''}</td>
                  <td>${fmt(r.funds)}</td>
                  <td class="${r.netFundsH >= 0 ? 'pos' : 'neg'}">${fmtSigned(r.netFundsH)}</td>
                  <td>${fmt(r.oil)}</td>
                  <td class="${r.rawOilBal >= 0 ? 'pos' : 'neg'}">${fmtSigned(r.rawOilBal, 0)}</td>
                  <td>${r.army} <small>(${r.pmc}/${r.pmcCap})</small></td>
                  <td>${r.navy}</td>
                  <td>${r.armsPct}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <button class="btn full" id="btn-copy-md" style="margin-top:8px;">📋 Copia Report Testo (Markdown)</button>
      `;
    }

    body.innerHTML = `
      <div class="toggle-row">
        <label><input type="checkbox" id="chk-debug-ai" ${aiChecked ? 'checked' : ''}> Reinvestimento IA (Edifici / Truppe / Flotta)</label>
      </div>
      <div class="debug-actions">
        <button class="btn primary" id="btn-sim-sandbox">🧪 Simula 168h (Sandbox)</button>
        <button class="btn ${liveConfirmPending ? 'err' : 'warn'}" id="btn-sim-live">
          ${liveConfirmPending ? '⚠️ Conferma Applica Live (+168h)?' : '⏩ Applica Live (+168h)'}
        </button>
      </div>
      ${tableHtml}
    `;

    $('btn-sim-sandbox')?.addEventListener('click', () => {
      liveConfirmPending = false;
      const ai = $('chk-debug-ai').checked;
      debugLastResult = MMC.Economy.simulateHours(state, 168, { aiReinvest: ai });
      renderDebugModal();
      showToast('Simulazione +168h Sandbox completata!', 'ok');
    });

    $('btn-sim-live')?.addEventListener('click', () => {
      if (!liveConfirmPending) {
        liveConfirmPending = true;
        renderDebugModal();
        return;
      }
      const ai = $('chk-debug-ai').checked;
      const res = MMC.Economy.simulateHours(state, 168, { aiReinvest: ai });
      state = res.simState;
      debugLastResult = res;
      liveConfirmPending = false;
      saveState(true);
      updateAllUI();
      renderDebugModal();
      showToast('Avanzamento Live +168h applicato!', 'ok');
    });

    body.querySelectorAll('th[data-sort]').forEach(th => {
      th.addEventListener('click', () => {
        const key = th.dataset.sort;
        if (debugSortKey === key) debugSortAsc = !debugSortAsc;
        else { debugSortKey = key; debugSortAsc = false; }
        renderDebugModal();
      });
    });

    $('btn-copy-md')?.addEventListener('click', () => {
      if (!debugLastResult) return;
      const text = debugLastResult.markdown;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(
          () => showToast('Report Markdown copiato negli appunti!', 'ok'),
          () => fallbackCopy(text)
        );
      } else {
        fallbackCopy(text);
      }
    });
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('Report Markdown copiato!', 'ok');
    } catch (e) {
      showToast('Copia manuale non riuscita.', 'err');
    }
    ta.remove();
  }

  function renderMenuModal() {
    const logs = (state?.log || []).map(l => `<div class="log-item">${l}</div>`).join('');
    $('menu-body').innerHTML = `
      <div class="menu-actions">
        <button class="btn primary full" id="btn-save-now">💾 Salva Partita Ora</button>
        <button class="btn full" id="btn-step-1h">⏭️ Avanza +1 Ora (Test Rapido)</button>
        <button class="btn warn full" id="btn-back-lobby">🌍 Cambia Nazione / Lobby</button>
        <button class="btn err full" id="btn-reset-save">🗑️ Azzera Salvataggio (${MMC.SAVE_KEY})</button>
      </div>
      <div class="sec-head">Registro Eventi</div>
      <div class="log-box">${logs || '<div class="muted small">Nessun evento.</div>'}</div>
    `;
    $('btn-save-now')?.addEventListener('click', () => saveState(false));
    $('btn-step-1h')?.addEventListener('click', () => { advanceOneHour(); renderMenuModal(); });
    $('btn-back-lobby')?.addEventListener('click', () => {
      setSpeed(0);
      closeModals();
      showLobby();
    });
    $('btn-reset-save')?.addEventListener('click', () => {
      localStorage.removeItem(MMC.SAVE_KEY);
      showToast('Salvataggio eliminato.', 'warn');
      setSpeed(0);
      closeModals();
      showLobby();
    });
  }

  // ---- Lobby ----
  function showLobby() {
    $('lobby-screen').classList.remove('hidden');
    const saved = loadSavedState();
    const contWrap = $('continue-wrap');
    if (saved && MMC.NATIONS[saved.playerNation]) {
      const n = MMC.NATIONS[saved.playerNation];
      const day = Math.floor(saved.hour / 24) + 1;
      contWrap.innerHTML = `
        <button class="btn primary full continue-btn" id="btn-continue">
          ▶ Continua Partita — ${n.flag} ${n.name} (G${day} · ${fmt(saved.nations[saved.playerNation].funds)}💰)
        </button>
      `;
      $('btn-continue').addEventListener('click', () => startGame(saved));
    } else {
      contWrap.innerHTML = '';
    }

    const previewState = createInitialState('ITA');
    const list = Object.values(MMC.NATIONS).filter(n => showAllNationsLobby || n.playable);
    const grid = $('nation-grid');
    grid.innerHTML = list.map(n => {
      const bd = MMC.Economy.getEconomyBreakdown(previewState, n.code);
      const archLabel = n.archetype === 'PETRO' ? '🛢️ Petro-Stato' : (n.archetype === 'OIL' ? '⚡ Energetica' : (n.archetype === 'MIX' ? '⚖️ Mista' : '🏭 Industriale'));
      return `<button class="nation-card" data-code="${n.code}" style="border-left:4px solid ${n.color}">
        <div class="nc-top">
          <span class="nc-name">${n.flag} <strong>${n.name}</strong>${!n.playable ? ' <small>(IA)</small>' : ''}</span>
          <span class="tag">${archLabel}</span>
        </div>
        <div class="nc-stats">
          <span>💰 ${fmtSigned(bd.netFundsH)}/h</span>
          <span>🛢️ ${fmtSigned(bd.rawOilBal, 0)}/h</span>
          <span>👥 +${bd.mpH}/h</span>
          <span>Armi ${bd.armsInfo.pct}</span>
        </div>
        ${bd.sanctioned ? '<div class="nc-warn">⚠️ Sanzioni (-25% Export / -25% Ind.)</div>' : ''}
      </button>`;
    }).join('');

    grid.querySelectorAll('.nation-card').forEach(card => {
      card.addEventListener('click', () => {
        const fresh = createInitialState(card.dataset.code);
        startGame(fresh);
      });
    });

    const toggleBtn = $('btn-toggle-ia');
    if (toggleBtn) {
      toggleBtn.textContent = showAllNationsLobby ? 'Mostra solo 15 Nazioni Giocabili' : 'Mostra tutte le 23 Nazioni (incluse IA)';
    }
  }

  function startGame(gameState) {
    state = gameState;
    selectedSubId = null;
    selectedSeaId = null;
    moveMode = null;
    debugLastResult = null;
    $('lobby-screen').classList.add('hidden');
    closeBottomSheet();
    saveState(true);
    setSpeed(0);
    updateAllUI();
    MMC.Map.focusNation(state.playerNation);
  }

  // ---- Boot ----
  function boot() {
    const statusEl = $('boot-status');
    const setStatus = (txt) => { if (statusEl) statusEl.textContent = txt; };

    // Bind static UI buttons
    document.querySelectorAll('.spd-btn').forEach(btn => {
      btn.addEventListener('click', () => setSpeed(Number(btn.dataset.speed)));
    });
    $('btn-balance')?.addEventListener('click', () => { renderBalanceModal(); openModal('modal-balance'); });
    $('btn-market')?.addEventListener('click', () => { renderMarketModal(); openModal('modal-market'); });
    $('btn-debug')?.addEventListener('click', () => { renderDebugModal(); openModal('modal-debug'); });
    $('btn-menu')?.addEventListener('click', () => { renderMenuModal(); openModal('modal-menu'); });
    $('sheet-close')?.addEventListener('click', closeBottomSheet);
    document.querySelectorAll('.modal-close').forEach(b => b.addEventListener('click', closeModals));
    document.querySelectorAll('.modal').forEach(m => {
      m.addEventListener('click', e => { if (e.target === m) closeModals(); });
    });

    $('btn-zoom-in')?.addEventListener('click', () => MMC.Map.zoomIn());
    $('btn-zoom-out')?.addEventListener('click', () => MMC.Map.zoomOut());
    $('btn-center')?.addEventListener('click', () => { if (state) MMC.Map.focusNation(state.playerNation); });
    $('btn-layer-mode')?.addEventListener('click', (e) => {
      const next = MMC.Map.getViewMode() === 'sub' ? 'macro' : 'sub';
      MMC.Map.setViewMode(next);
      e.currentTarget.textContent = next === 'sub' ? '🗺️ Sotto' : '🗺️ Macro';
      if (state) MMC.Map.refresh(state);
    });
    $('btn-toggle-seas')?.addEventListener('click', (e) => {
      const on = MMC.Map.toggleSeas();
      e.currentTarget.classList.toggle('active', on);
      if (state) MMC.Map.refresh(state);
    });
    $('btn-toggle-ia')?.addEventListener('click', () => {
      showAllNationsLobby = !showAllNationsLobby;
      showLobby();
    });

    MMC.Map.init('map', { onSelectSub, onSelectSea }, setStatus).then(() => {
      $('boot-overlay')?.classList.add('hidden');
      showLobby();
    }).catch(err => {
      setStatus('Errore inizializzazione mappa: ' + err.message);
    });
  }

  window.addEventListener('DOMContentLoaded', boot);
})(window.MMC);
