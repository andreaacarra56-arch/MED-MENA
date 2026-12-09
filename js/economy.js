/* MED-MENA Command v0.8.5b — Economy, Oil Market & +7g Sandbox Engine */
window.MMC = window.MMC || {};

(function (MMC) {
  'use strict';

  function getNationModifiers(code) {
    const base = { sanctioned: false, oilExportMult: 1.0, fundsMult: 1.0, suezTolls: 0, label: '' };
    const m = MMC.NATION_MODIFIERS[code];
    return m ? Object.assign(base, m) : base;
  }

  function getOwnedMacros(state, code) {
    const res = [];
    for (const id in state.macros) {
      if (state.macros[id].owner === code) res.push(state.macros[id]);
    }
    return res;
  }

  function getOwnedSubs(state, code) {
    const res = [];
    for (const id in state.subs) {
      if (state.subs[id].owner === code) res.push(state.subs[id]);
    }
    return res;
  }

  function getTotalMilFactories(state, code) {
    let total = 0;
    for (const id in state.macros) {
      const m = state.macros[id];
      if (m.owner === code) total += (m.buildings.mil || 0);
    }
    return total;
  }

  function getArmsCostInfo(state, code) {
    const mil = getTotalMilFactories(state, code);
    if (mil <= 2) return { mil, mult: 1.30, pct: '+30%', tier: 'Dipendenza Import', cls: 'warn' };
    if (mil <= 5) return { mil, mult: 1.15, pct: '+15%', tier: 'Import Parziale', cls: 'mid' };
    if (mil <= 9) return { mil, mult: 1.00, pct: '0%', tier: 'Autosufficiente', cls: 'ok' };
    return { mil, mult: 0.90, pct: '-10%', tier: 'Polo Industriale', cls: 'good' };
  }

  function countNationLandUnits(state, code) {
    const counts = { inf: 0, mech: 0, arm: 0, art: 0, pmc: 0, total: 0 };
    for (const sid in state.subs) {
      const s = state.subs[sid];
      if (s.owner !== code) continue;
      for (const ut in s.units) {
        const c = s.units[ut] || 0;
        if (counts[ut] !== undefined) counts[ut] += c;
        counts.total += c;
      }
    }
    if (state.marches) {
      for (const m of state.marches) {
        if (m.owner !== code) continue;
        for (const ut in m.units) {
          const c = m.units[ut] || 0;
          if (counts[ut] !== undefined) counts[ut] += c;
          counts.total += c;
        }
      }
    }
    return counts;
  }

  function countNationNavyUnits(state, code) {
    const counts = { frg: 0, des: 0, sub: 0, cv: 0, total: 0 };
    for (const zid in state.seas) {
      const fl = state.seas[zid].fleets[code];
      if (!fl) continue;
      for (const st in fl) {
        const c = fl[st] || 0;
        if (counts[st] !== undefined) counts[st] += c;
        counts.total += c;
      }
    }
    return counts;
  }

  function getPmcStats(state, code) {
    const macros = getOwnedMacros(state, code);
    const cap = Math.max(1, macros.length * 2);
    const land = countNationLandUnits(state, code);
    const count = land.pmc || 0;
    const nextMult = 1 + 0.15 * count;
    let upkeepFunds = 0;
    const baseUp = MMC.LAND_UNITS.pmc.upkeep.funds;
    for (let i = 0; i < count; i++) {
      upkeepFunds += baseUp * (1 + 0.15 * i);
    }
    const upkeepOil = count * MMC.LAND_UNITS.pmc.upkeep.oil;
    return { count, cap, nextMult, upkeepFunds, upkeepOil, atCap: count >= cap };
  }

  function getUnitCost(state, code, unitId, isNaval) {
    const def = isNaval ? MMC.NAVAL_UNITS[unitId] : MMC.LAND_UNITS[unitId];
    if (!def) return { funds: 0, oil: 0, mp: 0 };
    const arms = getArmsCostInfo(state, code);
    let fundsMult = def.armsAffected ? arms.mult : 1.0;
    if (!isNaval && def.isPmc) {
      const pmc = getPmcStats(state, code);
      fundsMult *= pmc.nextMult;
    }
    return {
      funds: Math.round(def.cost.funds * fundsMult),
      oil: def.cost.oil,
      mp: def.cost.mp
    };
  }

  function getSeaSuperiority(state, seaId) {
    const sea = state.seas[seaId];
    const scores = {};
    let total = 0;
    if (!sea) return { scores, total, leader: null, contested: false };
    for (const code in sea.fleets) {
      const fl = sea.fleets[code];
      let s = 0;
      for (const st in fl) {
        const cnt = fl[st] || 0;
        if (cnt > 0 && MMC.NAVAL_UNITS[st]) {
          s += cnt * MMC.NAVAL_UNITS[st].sup;
        }
      }
      if (s > 0) {
        const nState = state.nations[code];
        if (nState && nState.fuelCrisis) s *= 0.35; // -65% naval superiority when out of fuel
        scores[code] = Math.round(s * 10) / 10;
        total += scores[code];
      }
    }
    let leader = null;
    let top = 0;
    let second = 0;
    for (const code in scores) {
      if (scores[code] > top) {
        second = top;
        top = scores[code];
        leader = code;
      } else if (scores[code] > second) {
        second = scores[code];
      }
    }
    const contested = total > 0 && second > 0 && (second / top) >= 0.35;
    return { scores, total, leader, leaderShare: total > 0 ? top / total : 0, contested };
  }

  function isNationBlockaded(state, code) {
    const nDef = MMC.NATIONS[code];
    if (!nDef || !nDef.homeSea) return false;
    const nState = state.nations[code];
    if (!nState || !nState.atWarWith || nState.atWarWith.length === 0) return false;
    const sup = getSeaSuperiority(state, nDef.homeSea);
    if (!sup.leader || sup.leader === code) return false;
    return nState.atWarWith.includes(sup.leader) && sup.leaderShare >= 0.65;
  }

  function getChokepointRisk(state) {
    const suez = getSeaSuperiority(state, 'SEA_SUEZ');
    const hormuz = getSeaSuperiority(state, 'SEA_GULF');
    let risk = 0;
    const alerts = [];
    // Check if Suez or Hormuz have active wartime hostilities
    const checkZone = (seaId, name) => {
      const sea = state.seas[seaId];
      if (!sea) return false;
      const present = Object.keys(sea.fleets).filter(c => {
        const fl = sea.fleets[c];
        return Object.values(fl).some(v => v > 0);
      });
      for (let i = 0; i < present.length; i++) {
        const a = state.nations[present[i]];
        if (!a || !a.atWarWith) continue;
        for (let j = i + 1; j < present.length; j++) {
          if (a.atWarWith.includes(present[j])) return true;
        }
      }
      return false;
    };
    if (checkZone('SEA_SUEZ', 'Suez')) {
      risk += 1.45;
      alerts.push('Crisi Canale di Suez (+1.45💰)');
    } else if (suez.contested) {
      risk += 0.25;
    }
    if (checkZone('SEA_GULF', 'Hormuz')) {
      risk += 2.10;
      alerts.push('Crisi Stretto di Hormuz (+2.10💰)');
    } else if (hormuz.contested) {
      risk += 0.30;
    }
    return { risk, alerts };
  }

  function getEconomyBreakdown(state, code) {
    const nDef = MMC.NATIONS[code];
    const nState = state.nations[code];
    const mods = getNationModifiers(code);
    const macros = getOwnedMacros(state, code);
    const armsInfo = getArmsCostInfo(state, code);
    const pmcStats = getPmcStats(state, code);
    const landCounts = countNationLandUnits(state, code);
    const navyCounts = countNationNavyUnits(state, code);
    const blockaded = isNationBlockaded(state, code);

    let rawMacroFunds = 0;
    let oilProd = 0;
    let civOilUse = 0;
    let refineryMaint = 0;
    let ctlMaint = 0;

    for (const m of macros) {
      const mDef = MMC.MACROS[m.id];
      const civ = m.buildings.civ || 0;
      const ref = m.buildings.ref || 0;
      rawMacroFunds += mDef.baseFunds + civ * MMC.CIV_IND_FUNDS;
      civOilUse += civ * MMC.CIV_IND_OIL_USE;
      if (mDef.oilPotential > 0) {
        oilProd += mDef.baseOil + ref * MMC.REFINERY_OIL_PER_POT * mDef.oilPotential;
        refineryMaint += ref * MMC.REFINERY_OIL_MAINT;
      } else {
        oilProd += mDef.baseOil + ref * MMC.REFINERY_CTL_OUTPUT;
        ctlMaint += ref * MMC.REFINERY_CTL_MAINT;
      }
    }

    const macroFunds = rawMacroFunds * mods.fundsMult;

    // Suez tolls only if Egypt still controls Port Said (EGY_PSD)
    const suezOwner = state.subs.EGY_PSD ? state.subs.EGY_PSD.owner : 'EGY';
    const suezTolls = (suezOwner === code) ? 45 : 0;

    // Land upkeep (non-PMC + progressive PMC)
    let stdLandFunds = 0;
    let stdLandOil = 0;
    ['inf', 'mech', 'arm', 'art'].forEach(ut => {
      const c = landCounts[ut] || 0;
      stdLandFunds += c * MMC.LAND_UNITS[ut].upkeep.funds;
      stdLandOil += c * MMC.LAND_UNITS[ut].upkeep.oil;
    });
    const pmcUpkeepFunds = pmcStats.upkeepFunds;
    const landUpkeepOil = stdLandOil + pmcStats.upkeepOil;

    // Navy upkeep
    let navyUpkeepFunds = 0;
    let navyUpkeepOil = 0;
    ['frg', 'des', 'sub', 'cv'].forEach(st => {
      const c = navyCounts[st] || 0;
      navyUpkeepFunds += c * MMC.NAVAL_UNITS[st].upkeep.funds;
      navyUpkeepOil += c * MMC.NAVAL_UNITS[st].upkeep.oil;
    });

    const rawOilBal = oilProd - civOilUse - landUpkeepOil - navyUpkeepOil;
    const price = state.market.price;

    let autoImportOil = 0;
    let autoExportOil = 0;
    let marketFunds = 0;

    if (rawOilBal < 0 && nState.autoImport !== false) {
      let want = Math.abs(rawOilBal);
      if (nState.oil < 150) want += 10; // Gentle buffer top-up
      if (blockaded) want *= 0.40; // -60% efficiency under naval blockade
      const unitImportPrice = price * (blockaded ? 1.35 : 1.0);
      autoImportOil = want;
      marketFunds = -(autoImportOil * unitImportPrice);
    } else if (rawOilBal > 0 && nState.autoExport !== false && nState.oil >= 200) {
      let sell = rawOilBal * 0.80;
      if (blockaded) sell *= 0.40; // -60% export efficiency under blockade
      const unitExportPrice = price * MMC.EXPORT_NET_MARGIN * mods.oilExportMult;
      autoExportOil = sell;
      marketFunds = autoExportOil * unitExportPrice;
    }

    const totalRefMaint = refineryMaint + ctlMaint;
    const netFundsH = macroFunds + suezTolls - stdLandFunds - pmcUpkeepFunds - navyUpkeepFunds - totalRefMaint + marketFunds;
    const netOilH = rawOilBal + autoImportOil - autoExportOil;

    // Manpower scaled slightly by owned macros ratio
    const origMacros = Object.values(MMC.MACROS).filter(m => m.nation === code).length || 1;
    const mpH = Math.max(1, Math.round(nDef.baseMpH * (macros.length / origMacros) * 10) / 10);

    return {
      code,
      macroFunds,
      suezTolls,
      stdLandFunds,
      pmcUpkeepFunds,
      landUpkeepFunds: stdLandFunds + pmcUpkeepFunds,
      navyUpkeepFunds,
      refineryMaint,
      ctlMaint,
      totalRefMaint,
      oilProd,
      civOilUse,
      landUpkeepOil,
      navyUpkeepOil,
      rawOilBal,
      autoImportOil,
      autoExportOil,
      marketFunds,
      netFundsH,
      netOilH,
      mpH,
      armsInfo,
      pmcStats,
      landCounts,
      navyCounts,
      blockaded,
      sanctioned: mods.sanctioned,
      fuelCrisis: !!nState.fuelCrisis,
      defaultCrisis: !!nState.defaultCrisis
    };
  }

  function spotTradeOil(state, code, amount) {
    const nState = state.nations[code];
    if (!nState || !amount) return { ok: false, msg: 'Operazione non valida.' };
    const mods = getNationModifiers(code);
    const blockaded = isNationBlockaded(state, code);
    const price = state.market.price;

    if (amount > 0) {
      // Buy oil
      const effAmount = blockaded ? Math.round(amount * 0.40) : amount;
      const unitPrice = price * (blockaded ? 1.35 : 1.0);
      const totalCost = Math.round(effAmount * unitPrice);
      if (nState.funds < totalCost) {
        return { ok: false, msg: `Fondi insufficienti (servono ${totalCost.toLocaleString('it-IT')}💰).` };
      }
      nState.funds -= totalCost;
      nState.oil += effAmount;
      if (nState.oil > 25) nState.fuelCrisis = false;
      state.market.price = Math.min(MMC.OIL_PRICE_MAX, Math.round((state.market.price + Math.min(0.12, effAmount / 12000)) * 100) / 100);
      return { ok: true, msg: `Acquistati ${effAmount}🛢️ per ${totalCost.toLocaleString('it-IT')}💰${blockaded ? ' (blocco navale!)' : ''}.` };
    } else {
      // Sell oil
      const qty = Math.abs(amount);
      if (nState.oil < qty) {
        return { ok: false, msg: `Scorte petrolio insufficienti (hai ${Math.floor(nState.oil)}🛢️).` };
      }
      const effQty = blockaded ? Math.round(qty * 0.40) : qty;
      const unitGain = price * MMC.EXPORT_NET_MARGIN * mods.oilExportMult;
      const totalGain = Math.round(effQty * unitGain);
      nState.oil -= qty;
      nState.funds += totalGain;
      if (nState.funds > 0) nState.defaultCrisis = false;
      state.market.price = Math.max(MMC.OIL_PRICE_MIN, Math.round((state.market.price - Math.min(0.10, effQty / 14000)) * 100) / 100);
      return { ok: true, msg: `Venduti ${qty}🛢️ → +${totalGain.toLocaleString('it-IT')}💰 netti (margine 55%${mods.sanctioned ? ', sanzioni -25%' : ''}).` };
    }
  }

  function processEconomyTick(state) {
    let totalRegionalImports = 0;
    let totalRegionalExports = 0;
    const events = [];

    // 1. Advance construction queues on all Macro-Regions
    for (const mid in state.macros) {
      const m = state.macros[mid];
      if (m.queue && m.queue.length > 0) {
        const job = m.queue[0];
        job.remaining -= 1;
        if (job.remaining <= 0) {
          m.buildings[job.building] = (m.buildings[job.building] || 0) + 1;
          m.queue.shift();
          if (m.owner === state.playerNation) {
            const bDef = MMC.BUILDINGS[job.building];
            events.push(`🏗️ ${bDef.name} Lv.${m.buildings[job.building]} completata in ${MMC.MACROS[mid].name}`);
          }
        }
      }
    }

    // 2. Apply hourly balance for all 23 nations
    for (const code in state.nations) {
      const nState = state.nations[code];
      const bd = getEconomyBreakdown(state, code);

      nState.funds += bd.netFundsH;
      nState.oil += bd.netOilH;
      nState.mp += bd.mpH;

      totalRegionalImports += bd.autoImportOil;
      totalRegionalExports += bd.autoExportOil;

      // Oil crisis check
      if (nState.oil <= 0) {
        nState.oil = 0;
        if (!nState.fuelCrisis && code === state.playerNation) {
          events.push('⛽ CRISI CARBURANTE! Corazzati/Mech -60%, Marina -65%');
        }
        nState.fuelCrisis = true;
      } else if (nState.oil > 15) {
        nState.fuelCrisis = false;
      }

      // Default crisis check & PMC desertions every 6h
      if (nState.funds < 0) {
        if (!nState.defaultCrisis && code === state.playerNation) {
          events.push('💸 DEFAULT FINANZIARIO! PMC -70% e rischio diserzione ogni 6h');
        }
        nState.defaultCrisis = true;
        nState.defaultHours = (nState.defaultHours || 0) + 1;
        if (nState.defaultHours % 6 === 0) {
          // Desert 1 PMC if present
          for (const sid in state.subs) {
            const s = state.subs[sid];
            if (s.owner === code && (s.units.pmc || 0) > 0) {
              s.units.pmc -= 1;
              if (code === state.playerNation) {
                events.push(`💼 1 divisione PMC ha disertato da ${MMC.SUBS[sid].name} per mancato pagamento!`);
              }
              break;
            }
          }
        }
      } else {
        nState.defaultCrisis = false;
        nState.defaultHours = 0;
      }
    }

    // 3. Dynamic Oil Price update with Extra-Theater Demand (560 +/- 30) & Chokepoint risk
    const wave = Math.round(Math.sin(state.hour * 0.27) * 22 + Math.cos(state.hour * 0.11) * 8);
    const extraTheater = MMC.EXTRA_THEATER_BASE + wave;
    const totalDemand = totalRegionalImports + extraTheater;
    const totalSupply = Math.max(100, totalRegionalExports);
    const choke = getChokepointRisk(state);

    // Equilibrium ratio D/S around 1.0 -> base price ~2.95
    const ratio = totalDemand / totalSupply;
    const targetPrice = Math.max(MMC.OIL_PRICE_MIN, Math.min(MMC.OIL_PRICE_MAX, 2.85 * Math.pow(ratio, 0.72) + choke.risk));
    const maxStep = choke.risk > 0.5 ? 0.45 : 0.18;
    const delta = Math.max(-maxStep, Math.min(maxStep, (targetPrice - state.market.price) * 0.18));

    state.market.price = Math.max(MMC.OIL_PRICE_MIN, Math.min(MMC.OIL_PRICE_MAX, Math.round((state.market.price + delta) * 100) / 100));
    state.market.extraTheaterDemand = extraTheater;
    state.market.regionalDemand = Math.round(totalRegionalImports);
    state.market.regionalSupply = Math.round(totalRegionalExports);
    state.market.chokeRisk = choke.risk;
    state.market.chokeAlerts = choke.alerts;

    state.market.history.push(state.market.price);
    if (state.market.history.length > 24) state.market.history.shift();

    return events;
  }

  // Smart AI Reinvestment used by the +7g Debug Simulator (and optional AI economy)
  function runAiReinvestmentStep(state, code) {
    const nState = state.nations[code];
    const bd = getEconomyBreakdown(state, code);
    if (nState.funds < 1400 || bd.netFundsH < 25) return;

    const macros = getOwnedMacros(state, code);
    const subs = getOwnedSubs(state, code);
    if (macros.length === 0 || subs.length === 0) return;

    // 1. Try building on an idle macro-region if cash buffer is healthy
    const idleMacros = macros.filter(m => !m.queue || m.queue.length === 0);
    if (idleMacros.length > 0 && nState.funds > 2600) {
      // Pick best building: Refinery on oilPotential >= 2 (or 1 if not sanctioned), else Civ Ind or Mil Ind
      let chosenMacro = null;
      let chosenB = null;

      // Petro / Oil states prioritize high-potential refineries up to Lv 3
      const oilMacro = idleMacros.find(m => {
        const d = MMC.MACROS[m.id];
        const minPot = bd.sanctioned ? 2 : 1;
        return d.oilPotential >= minPot && (m.buildings.ref || 0) < Math.min(3, d.oilPotential + 1);
      });

      if (oilMacro && state.market.price >= 2.65 && (nState.funds > 3200 || bd.rawOilBal < 10)) {
        chosenMacro = oilMacro;
        chosenB = 'ref';
      } else {
        // Otherwise alternate Civ Ind and Mil Ind (and Port for naval powers)
        const m = idleMacros[state.hour % idleMacros.length];
        if (bd.armsInfo.mil < 6 && (m.buildings.mil || 0) < 3 && (state.hour % 3 === 0)) {
          chosenMacro = m;
          chosenB = 'mil';
        } else if ((m.buildings.civ || 0) < 6) {
          chosenMacro = m;
          chosenB = 'civ';
        } else if ((m.buildings.port || 0) < 3 && subs.some(s => MMC.SUBS[s.id].macro === m.id && MMC.SUBS[s.id].seaZone)) {
          chosenMacro = m;
          chosenB = 'port';
        }
      }

      if (chosenMacro && chosenB) {
        const bDef = MMC.BUILDINGS[chosenB];
        if (nState.funds >= bDef.cost.funds + 800 && nState.oil >= bDef.cost.oil + 80) {
          nState.funds -= bDef.cost.funds;
          nState.oil -= bDef.cost.oil;
          chosenMacro.queue.push({ building: chosenB, remaining: bDef.hours, total: bDef.hours });
          return;
        }
      }
    }

    // 2. Recruit Land Units or PMC if affordable and sustainable
    if (nState.funds > 2400 && bd.netFundsH > 55) {
      const targetSub = subs[state.hour % subs.length];
      let unitId = 'inf';
      if (nState.mp < 220 && !bd.pmcStats.atCap && nState.funds > 4000) {
        unitId = 'pmc';
      } else if (state.hour % 5 === 0 && nState.oil > 180) {
        unitId = 'arm';
      } else if (state.hour % 3 === 0 && nState.oil > 140) {
        unitId = 'mech';
      }
      const cost = getUnitCost(state, code, unitId, false);
      if (nState.funds >= cost.funds + 900 && nState.oil >= cost.oil + 100 && nState.mp >= cost.mp) {
        nState.funds -= cost.funds;
        nState.oil -= cost.oil;
        nState.mp -= cost.mp;
        targetSub.units[unitId] = (targetSub.units[unitId] || 0) + 1;
        return;
      }
    }

    // 3. Build a ship if rich & has coastal sea zone
    const nDef = MMC.NATIONS[code];
    if (nDef.homeSea && nState.funds > 4200 && bd.netFundsH > 85 && bd.navyCounts.total < macros.length * 3 + 3) {
      const shipId = (nState.funds > 6500 && state.hour % 2 === 0) ? 'des' : 'frg';
      const cost = getUnitCost(state, code, shipId, true);
      if (nState.funds >= cost.funds + 1200 && nState.oil >= cost.oil + 140 && nState.mp >= cost.mp) {
        nState.funds -= cost.funds;
        nState.oil -= cost.oil;
        nState.mp -= cost.mp;
        const fl = state.seas[nDef.homeSea].fleets[code] = state.seas[nDef.homeSea].fleets[code] || { frg: 0, des: 0, sub: 0, cv: 0 };
        fl[shipId] = (fl[shipId] || 0) + 1;
      }
    }
  }

  function simulateHours(baseState, hours, opts) {
    const aiReinvest = opts ? !!opts.aiReinvest : true;
    const sim = JSON.parse(JSON.stringify(baseState));
    const startBuildings = {};
    for (const code in sim.nations) {
      startBuildings[code] = getOwnedMacros(sim, code).reduce((acc, m) => {
        return acc + Object.values(m.buildings).reduce((a, b) => a + b, 0);
      }, 0);
    }

    for (let h = 0; h < hours; h++) {
      sim.hour += 1;
      processEconomyTick(sim);
      if (aiReinvest && (h % 4 === 0)) {
        for (const code in sim.nations) {
          runAiReinvestmentStep(sim, code);
        }
      }
    }

    const rows = Object.keys(sim.nations).map(code => {
      const nDef = MMC.NATIONS[code];
      const nState = sim.nations[code];
      const bd = getEconomyBreakdown(sim, code);
      const endBuildings = getOwnedMacros(sim, code).reduce((acc, m) => {
        return acc + Object.values(m.buildings).reduce((a, b) => a + b, 0);
      }, 0);
      return {
        code,
        name: nDef.name,
        flag: nDef.flag,
        playable: nDef.playable,
        funds: Math.round(nState.funds),
        netFundsH: Math.round(bd.netFundsH),
        oil: Math.round(nState.oil),
        rawOilBal: Math.round(bd.rawOilBal * 10) / 10,
        army: bd.landCounts.total,
        pmc: bd.pmcStats.count,
        pmcCap: bd.pmcStats.cap,
        navy: bd.navyCounts.total,
        armsPct: bd.armsInfo.pct,
        mp: Math.round(nState.mp),
        newBuildings: endBuildings - startBuildings[code],
        sanctioned: bd.sanctioned,
        fuelCrisis: bd.fuelCrisis,
        defaultCrisis: bd.defaultCrisis
      };
    });

    rows.sort((a, b) => b.netFundsH - a.netFundsH);

    // Build Markdown Report
    const mdLines = [
      `### Report Simulazione MED-MENA Command ${MMC.VERSION} (+${hours}h → Ora ${sim.hour})`,
      `- **Reinvestimento IA:** ${aiReinvest ? 'ATTIVO' : 'DISATTIVO'}`,
      `- **Prezzo Petrolio:** ${sim.market.price.toFixed(2)} 💰/🛢️ | **Domanda:** ${sim.market.regionalDemand} reg + ${sim.market.extraTheaterDemand} extra-teatro | **Offerta:** ${sim.market.regionalSupply} 🛢️/h`,
      '',
      '| # | Nazione | Cassa 💰 | Saldo/h | Scorte 🛢️ | Bil. 🛢️/h | Esercito (PMC) | Marina | Armi | MP 👥 | +Edif |',
      '|---|---|---|---|---|---|---|---|---|---|---|'
    ];
    rows.forEach((r, idx) => {
      const tag = r.sanctioned ? ' ⚠️' : (r.playable ? '' : ' (IA)');
      mdLines.push(`| ${idx + 1} | ${r.name}${tag} | ${r.funds} | ${r.netFundsH >= 0 ? '+' : ''}${r.netFundsH} | ${r.oil} | ${r.rawOilBal >= 0 ? '+' : ''}${r.rawOilBal} | ${r.army} (${r.pmc}/${r.pmcCap}) | ${r.navy} | ${r.armsPct} | ${r.mp} | +${r.newBuildings} |`);
    });

    return { simState: sim, rows, markdown: mdLines.join('\n') };
  }

  MMC.Economy = {
    getNationModifiers,
    getOwnedMacros,
    getOwnedSubs,
    getTotalMilFactories,
    getArmsCostInfo,
    countNationLandUnits,
    countNationNavyUnits,
    getPmcStats,
    getUnitCost,
    getSeaSuperiority,
    isNationBlockaded,
    getChokepointRisk,
    getEconomyBreakdown,
    spotTradeOil,
    processEconomyTick,
    runAiReinvestmentStep,
    simulateHours
  };
})(window.MMC);
