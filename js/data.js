/* MED-MENA Command v0.8.5b — Static Data & Cartographic Definitions
 * 23 Nations (15 Playable + 8 IA), 64 Macro-Regions, 114 Sub-Provinces, 12 Sea Zones
 */
window.MMC = window.MMC || {};

(function (MMC) {
  'use strict';

  MMC.VERSION = 'v0.8.5b';
  MMC.SAVE_KEY = 'med_mena_v085';

  // Special economic/political nation modifiers
  MMC.NATION_MODIFIERS = {
    IRN: {
      sanctioned: true,
      oilExportMult: 0.75, // -25% export petrolio (patch v0.8.5b)
      fundsMult: 0.75,     // -25% fondi/industria macro-regioni
      label: 'Sanzioni (-25% Export / -25% Ind.)'
    },
    EGY: {
      suezTolls: 45,       // +45 fondi/h dal Canale di Suez
      label: 'Pedaggi Canale di Suez (+45/h)'
    }
  };

  MMC.EXPORT_NET_MARGIN = 0.55;      // 55% margine netto export petrolio
  MMC.REFINERY_OIL_MAINT = 18;       // -18 fondi/h manutenzione raffineria su giacimento
  MMC.REFINERY_CTL_MAINT = 35;       // -35 fondi/h impianto sintetico (CTL)
  MMC.REFINERY_OIL_PER_POT = 18;     // +18 * oilPotential petrolio/h
  MMC.REFINERY_CTL_OUTPUT = 8;       // +8 petrolio/h impianto CTL
  MMC.CIV_IND_FUNDS = 20;            // +20 fondi/h per livello Industria Civile
  MMC.CIV_IND_OIL_USE = 2.6;         // 2.6 petrolio/h consumo civile/industriale per livello
  MMC.EXTRA_THEATER_BASE = 560;      // Domanda extra-teatro Asia/USA/UE (560 +/- 30)
  MMC.OIL_PRICE_MIN = 1.50;
  MMC.OIL_PRICE_MAX = 9.50;
  MMC.OIL_PRICE_INIT = 2.80;

  // Land Units — Explicit sustainable upkeep (never scaled blindly)
  MMC.LAND_UNITS = {
    inf: {
      id: 'inf', name: 'Fanteria', icon: '🪖',
      cost: { funds: 520, oil: 10, mp: 140 },
      upkeep: { funds: 4, oil: 0.2 },
      atk: 12, def: 16, speed: 1.0, armsAffected: false, fuelSensitive: false
    },
    mech: {
      id: 'mech', name: 'Meccanizzata', icon: '🚛',
      cost: { funds: 980, oil: 55, mp: 110 },
      upkeep: { funds: 8, oil: 0.8 },
      atk: 24, def: 22, speed: 1.4, armsAffected: true, fuelSensitive: true
    },
    arm: {
      id: 'arm', name: 'Corazzata', icon: '🛡️',
      cost: { funds: 1550, oil: 110, mp: 80 },
      upkeep: { funds: 13, oil: 1.5 },
      atk: 38, def: 28, speed: 1.3, armsAffected: true, fuelSensitive: true
    },
    art: {
      id: 'art', name: 'Artiglieria', icon: '💥',
      cost: { funds: 1100, oil: 40, mp: 90 },
      upkeep: { funds: 7, oil: 0.5 },
      atk: 30, def: 14, speed: 0.9, armsAffected: true, fuelSensitive: false
    },
    pmc: {
      id: 'pmc', name: 'Contractors / PMC', icon: '💼',
      cost: { funds: 1950, oil: 45, mp: 15 },
      upkeep: { funds: 20, oil: 0.8 },
      atk: 32, def: 30, speed: 1.3, armsAffected: true, fuelSensitive: false, isPmc: true
    }
  };

  // Naval Units
  MMC.NAVAL_UNITS = {
    frg: {
      id: 'frg', name: 'Fregata', icon: '⛵',
      cost: { funds: 1150, oil: 80, mp: 60 },
      upkeep: { funds: 9, oil: 1.2 },
      power: 18, sup: 12, armsAffected: true
    },
    des: {
      id: 'des', name: 'Cacciatorpediniere', icon: '🚢',
      cost: { funds: 1950, oil: 140, mp: 90 },
      upkeep: { funds: 15, oil: 2.0 },
      power: 34, sup: 22, armsAffected: true
    },
    sub: {
      id: 'sub', name: 'Sottomarino', icon: '🦈',
      cost: { funds: 1700, oil: 100, mp: 50 },
      upkeep: { funds: 13, oil: 1.4 },
      power: 30, sup: 18, armsAffected: true
    },
    cv: {
      id: 'cv', name: 'Portaerei', icon: '🛩️',
      cost: { funds: 4400, oil: 320, mp: 200 },
      upkeep: { funds: 30, oil: 4.5 },
      power: 72, sup: 52, armsAffected: true
    }
  };

  // Buildings (4-8h construction queue per Macro-Region)
  MMC.BUILDINGS = {
    civ: {
      id: 'civ', name: 'Industria Civile', icon: '🏭',
      cost: { funds: 1650, oil: 35 }, hours: 6, maxLv: 8,
      desc: '+20💰/h base (-2.6🛢️/h consumo)'
    },
    mil: {
      id: 'mil', name: 'Fabbrica Militare', icon: '⚙️',
      cost: { funds: 1950, oil: 50 }, hours: 7, maxLv: 6,
      desc: 'Riduce sovrapprezzo Import Armi'
    },
    ref: {
      id: 'ref', name: 'Raffineria / CTL', icon: '🛢️',
      cost: { funds: 1800, oil: 25 }, hours: 6, maxLv: 5,
      desc: 'Su giacimento: +18×pot 🛢️/h (-18💰/h). Senza: CTL +8🛢️/h (-35💰/h)'
    },
    port: {
      id: 'port', name: 'Porto Navale', icon: '⚓',
      cost: { funds: 1500, oil: 40 }, hours: 5, maxLv: 4,
      desc: 'Abilita e accelera cantieri navali'
    },
    fort: {
      id: 'fort', name: 'Fortificazioni', icon: '🏰',
      cost: { funds: 1350, oil: 20 }, hours: 4, maxLv: 5,
      desc: '+18% difesa terrestre per livello nelle sotto-province'
    }
  };

  // 23 Nations — Compact tuples:
  // [code, name, flag, isoNum, color, playable, archetype, startFunds, startOil, startMp, baseMpH, homeSea, startArmy, startNavy]
  const NATION_TUPLES = [
    ['FRA', 'Francia', '🇫🇷', '250', '#2563eb', true, 'IND', 9500, 320, 1200, 36, 'SEA_WMED', { inf: 6, mech: 4, arm: 3, art: 2 }, { frg: 4, des: 3, sub: 2, cv: 1 }],
    ['ITA', 'Italia', '🇮🇹', '380', '#16a34a', true, 'IND', 8200, 290, 980, 30, 'SEA_TYR', { inf: 6, mech: 3, arm: 2, art: 2 }, { frg: 4, des: 2, sub: 2, cv: 1 }],
    ['ESP', 'Spagna', '🇪🇸', '724', '#eab308', true, 'IND', 7800, 280, 860, 26, 'SEA_WMED', { inf: 5, mech: 3, arm: 2, art: 1 }, { frg: 3, des: 2, sub: 2, cv: 1 }],
    ['TUR', 'Turchia', '🇹🇷', '792', '#dc2626', true, 'IND', 7800, 280, 1450, 42, 'SEA_EMED', { inf: 8, mech: 4, arm: 3, art: 2 }, { frg: 4, des: 2, sub: 3 }],
    ['EGY', 'Egitto', '🇪🇬', '818', '#d97706', true, 'MIX', 7400, 350, 1550, 44, 'SEA_SUEZ', { inf: 8, mech: 3, arm: 3, art: 2 }, { frg: 4, des: 2, sub: 2 }],
    ['SAU', 'Arabia Saudita', '🇸🇦', '682', '#15803d', true, 'OIL', 9200, 1400, 620, 18, 'SEA_GULF', { inf: 5, mech: 3, arm: 3, art: 1, pmc: 2 }, { frg: 4, des: 2, sub: 1 }],
    ['IRN', 'Iran', '🇮🇷', '364', '#9333ea', true, 'MIX', 6800, 1200, 1400, 40, 'SEA_GULF', { inf: 8, mech: 3, arm: 2, art: 2 }, { frg: 3, des: 2, sub: 3 }],
    ['DZA', 'Algeria', '🇩🇿', '012', '#10b981', true, 'OIL', 6800, 980, 880, 26, 'SEA_WMED', { inf: 6, mech: 3, arm: 2, art: 1 }, { frg: 3, des: 2, sub: 2 }],
    ['IRQ', 'Iraq', '🇮🇶', '368', '#b45309', false, 'OIL', 6400, 1100, 920, 28, 'SEA_GULF', { inf: 6, mech: 3, arm: 2, art: 1 }, { frg: 2 }],
    ['ARE', 'Emirati Arabi', '🇦🇪', '784', '#06b6d4', true, 'PETRO', 7200, 1050, 240, 6, 'SEA_GULF', { inf: 2, mech: 1, arm: 1, pmc: 2 }, { frg: 3, des: 2 }],
    ['OMN', 'Oman', '🇴🇲', '512', '#e11d48', true, 'PETRO', 6800, 920, 260, 7, 'SEA_ARAB', { inf: 2, mech: 1, arm: 1, pmc: 2 }, { frg: 3, des: 2 }],
    ['ISR', 'Israele', '🇮🇱', '376', '#38bdf8', true, 'IND', 6800, 250, 440, 13, 'SEA_EMED', { inf: 4, mech: 2, arm: 2, art: 1 }, { frg: 2, des: 1, sub: 2 }],
    ['LBY', 'Libia', '🇱🇾', '434', '#65a30d', false, 'OIL', 5800, 960, 360, 10, 'SEA_CMED', { inf: 3, mech: 2, arm: 1, pmc: 1 }, { frg: 2 }],
    ['GRC', 'Grecia', '🇬🇷', '300', '#0284c7', true, 'IND', 5800, 240, 480, 14, 'SEA_AEG', { inf: 4, mech: 2, arm: 1, art: 1 }, { frg: 3, des: 2, sub: 2 }],
    ['MAR', 'Marocco', '🇲🇦', '504', '#be123c', true, 'IND', 5400, 240, 820, 24, 'SEA_ATL', { inf: 5, mech: 2, arm: 1, art: 1 }, { frg: 3, des: 1 }],
    ['KWT', 'Kuwait', '🇰🇼', '414', '#14b8a6', false, 'PETRO', 5600, 880, 150, 4, 'SEA_GULF', { inf: 1, mech: 1, pmc: 1 }, { frg: 2 }],
    ['PRT', 'Portogallo', '🇵🇹', '620', '#047857', true, 'IND', 5000, 220, 420, 12, 'SEA_ATL', { inf: 3, mech: 1, arm: 1 }, { frg: 3, des: 1, sub: 1 }],
    ['SYR', 'Siria', '🇸🇾', '760', '#9f1239', false, 'MIX', 4600, 340, 680, 20, 'SEA_EMED', { inf: 5, mech: 2, arm: 1 }, { frg: 2 }],
    ['TUN', 'Tunisia', '🇹🇳', '788', '#f97316', true, 'IND', 4500, 220, 440, 12, 'SEA_CMED', { inf: 3, mech: 1, arm: 1 }, { frg: 2 }],
    ['JOR', 'Giordania', '🇯🇴', '400', '#a16207', false, 'IND', 4200, 210, 420, 12, 'SEA_RED', { inf: 3, mech: 1, arm: 1 }, { frg: 1 }],
    ['LBN', 'Libano', '🇱🇧', '422', '#ec4899', false, 'IND', 3200, 190, 260, 8, 'SEA_EMED', { inf: 2, mech: 1 }, { frg: 1 }],
    ['CYP', 'Cipro', '🇨🇾', '196', '#f59e0b', false, 'IND', 3100, 185, 180, 5, 'SEA_EMED', { inf: 2 }, { frg: 2 }],
    ['MLT', 'Malta', '🇲🇹', '470', '#fb7185', false, 'IND', 2800, 180, 110, 3, 'SEA_CMED', { inf: 1 }, { frg: 2 }]
  ];

  MMC.NATIONS = {};
  MMC.ISO_TO_NATION = {};
  NATION_TUPLES.forEach(t => {
    const obj = {
      code: t[0], name: t[1], flag: t[2], isoNum: t[3], color: t[4],
      playable: t[5], archetype: t[6],
      startFunds: t[7], startOil: t[8], startMp: t[9], baseMpH: t[10],
      homeSea: t[11], startArmy: t[12], startNavy: t[13]
    };
    MMC.NATIONS[obj.code] = obj;
    MMC.ISO_TO_NATION[obj.isoNum] = obj.code;
  });

  // 64 Macro-Regions — Compact tuples:
  // [id, nationCode, name, baseFunds, baseOil, oilPotential, civ, mil, ref, port, fort]
  const MACRO_TUPLES = [
    // FRA (5)
    ['FRA_N', 'FRA', 'Île-de-France & Nord', 108, 1, 0, 3, 2, 0, 1, 0],
    ['FRA_W', 'FRA', 'Ovest & Aquitania', 98, 1, 0, 2, 2, 0, 2, 0],
    ['FRA_E', 'FRA', 'Rodano & Est', 100, 1, 0, 2, 1, 0, 0, 0],
    ['FRA_S', 'FRA', 'Provenza & Costa Azzurra', 96, 1, 0, 2, 1, 0, 2, 0],
    ['FRA_O', 'FRA', 'Occitania & Corsica', 88, 1, 0, 2, 1, 0, 1, 0],
    // ITA (5)
    ['ITA_NW', 'ITA', 'Nord-Ovest', 94, 2, 0, 3, 2, 0, 1, 0],
    ['ITA_NE', 'ITA', 'Nord-Est', 88, 1, 0, 2, 1, 0, 1, 0],
    ['ITA_C', 'ITA', 'Italia Centrale', 84, 1, 0, 2, 1, 0, 1, 0],
    ['ITA_S', 'ITA', 'Mezzogiorno', 74, 2, 1, 2, 1, 0, 2, 0],
    ['ITA_I', 'ITA', 'Sicilia & Sardegna', 68, 1, 0, 1, 1, 0, 2, 0],
    // ESP (4)
    ['ESP_CN', 'ESP', 'Castiglia & Nord', 92, 1, 0, 3, 2, 0, 1, 0],
    ['ESP_NE', 'ESP', 'Catalogna & Aragona', 94, 1, 0, 2, 2, 0, 2, 0],
    ['ESP_S', 'ESP', 'Andalusia', 82, 1, 0, 2, 1, 0, 2, 0],
    ['ESP_E', 'ESP', 'Levante & Baleari', 84, 1, 0, 2, 1, 0, 1, 0],
    // TUR (4)
    ['TUR_W', 'TUR', 'Marmara & Egeo', 118, 2, 0, 3, 2, 0, 2, 0],
    ['TUR_C', 'TUR', 'Anatolia Centrale', 98, 1, 0, 2, 2, 0, 1, 0],
    ['TUR_N', 'TUR', 'Mar Nero', 86, 1, 0, 2, 1, 0, 1, 0],
    ['TUR_E', 'TUR', 'Anatolia Orientale', 82, 2, 1, 2, 1, 0, 0, 1],
    // EGY (4)
    ['EGY_D', 'EGY', 'Delta & Cairo', 84, 8, 1, 2, 2, 1, 2, 0],
    ['EGY_S', 'EGY', 'Suez & Sinai', 74, 10, 1, 2, 1, 1, 2, 1],
    ['EGY_U', 'EGY', 'Alto Egitto', 66, 6, 1, 1, 1, 0, 0, 0],
    ['EGY_W', 'EGY', 'Deserto Occidentale', 58, 8, 1, 1, 0, 0, 1, 0],
    // SAU (5)
    ['SAU_C', 'SAU', 'Najd & Riad', 72, 12, 1, 2, 1, 0, 0, 1],
    ['SAU_E', 'SAU', 'Provincia Orientale', 78, 42, 3, 2, 1, 1, 2, 1],
    ['SAU_W', 'SAU', 'Hejaz & Mar Rosso', 62, 8, 1, 1, 1, 0, 2, 0],
    ['SAU_S', 'SAU', 'Asir & Sud', 56, 8, 1, 1, 0, 0, 1, 1],
    ['SAU_N', 'SAU', 'Tabuk & Nord', 52, 14, 2, 1, 0, 1, 0, 0],
    // IRN (5)
    ['IRN_N', 'IRN', 'Teheran & Alborz', 82, 10, 1, 2, 2, 0, 0, 1],
    ['IRN_SW', 'IRN', 'Khuzestan', 74, 36, 3, 2, 1, 1, 1, 1],
    ['IRN_S', 'IRN', 'Fars & Hormuz', 68, 20, 2, 1, 1, 1, 2, 1],
    ['IRN_C', 'IRN', 'Isfahan & Centro', 64, 8, 1, 2, 1, 0, 0, 0],
    ['IRN_E', 'IRN', 'Khorasan', 58, 8, 1, 1, 1, 0, 0, 0],
    // DZA (4)
    ['DZA_N', 'DZA', 'Algeri & Cabilia', 62, 8, 1, 2, 1, 0, 2, 0],
    ['DZA_W', 'DZA', 'Orania', 56, 6, 1, 1, 1, 0, 1, 0],
    ['DZA_E', 'DZA', 'Hassi Messaoud', 56, 30, 3, 1, 1, 1, 0, 0],
    ['DZA_S', 'DZA', 'Grande Sud', 46, 12, 2, 1, 0, 0, 0, 0],
    // IRQ (3)
    ['IRQ_C', 'IRQ', 'Baghdad & Tigri', 62, 14, 2, 2, 1, 0, 0, 0],
    ['IRQ_S', 'IRQ', 'Bassora & Shatt', 60, 34, 3, 1, 1, 1, 1, 0],
    ['IRQ_N', 'IRQ', 'Mosul & Kurdistan', 54, 18, 2, 1, 1, 1, 0, 1],
    // ARE (2)
    ['ARE_W', 'ARE', 'Abu Dhabi', 64, 26, 3, 2, 1, 1, 2, 2],
    ['ARE_E', 'ARE', 'Dubai & Emirati Nord', 60, 22, 2, 2, 0, 1, 2, 1],
    // OMN (2)
    ['OMN_N', 'OMN', 'Mascate & Hajar', 64, 24, 2, 2, 1, 1, 2, 2],
    ['OMN_S', 'OMN', 'Dhofar & Salalah', 58, 22, 2, 1, 0, 1, 1, 1],
    // ISR (2)
    ['ISR_C', 'ISR', 'Tel Aviv & Costa', 124, 1, 0, 3, 3, 0, 2, 1],
    ['ISR_S', 'ISR', 'Gerusalemme & Negev', 112, 1, 0, 2, 3, 0, 1, 2],
    // LBY (2)
    ['LBY_W', 'LBY', 'Tripolitania', 52, 24, 2, 1, 1, 0, 1, 0],
    ['LBY_E', 'LBY', 'Cirenaica & Sirte', 50, 30, 3, 1, 0, 1, 1, 0],
    // GRC (3)
    ['GRC_S', 'GRC', 'Attica & Peloponneso', 82, 1, 0, 2, 1, 0, 2, 0],
    ['GRC_N', 'GRC', 'Macedonia & Tracia', 72, 1, 0, 1, 1, 0, 1, 0],
    ['GRC_I', 'GRC', 'Egeo & Creta', 66, 1, 0, 1, 1, 0, 2, 1],
    // MAR (3)
    ['MAR_N', 'MAR', 'Rif & Tangeri', 62, 1, 0, 2, 1, 0, 2, 0],
    ['MAR_C', 'MAR', 'Casablanca & Rabat', 68, 1, 0, 2, 1, 0, 2, 0],
    ['MAR_S', 'MAR', 'Atlante & Marrakech', 54, 1, 0, 1, 1, 0, 0, 0],
    // KWT (1)
    ['KWT_M', 'KWT', 'Kuwait & Burgan', 66, 34, 3, 2, 1, 1, 1, 2],
    // PRT (2)
    ['PRT_N', 'PRT', 'Porto & Nord', 74, 1, 0, 2, 2, 0, 1, 0],
    ['PRT_S', 'PRT', 'Lisbona & Algarve', 78, 1, 0, 2, 1, 0, 2, 0],
    // SYR (2)
    ['SYR_W', 'SYR', 'Damasco & Levante', 58, 10, 1, 1, 2, 0, 1, 0],
    ['SYR_E', 'SYR', 'Aleppo & Eufrate', 52, 8, 1, 1, 1, 0, 0, 0],
    // TUN (2)
    ['TUN_N', 'TUN', 'Tunisi & Biserta', 64, 5, 1, 2, 1, 0, 2, 0],
    ['TUN_S', 'TUN', 'Sfax & Sud', 54, 5, 1, 1, 0, 0, 1, 0],
    // JOR (1)
    ['JOR_M', 'JOR', 'Giordania & Aqaba', 86, 1, 0, 2, 1, 0, 1, 1],
    // LBN (1)
    ['LBN_M', 'LBN', 'Libano & Beirut', 74, 1, 0, 2, 1, 0, 1, 1],
    // CYP (1)
    ['CYP_M', 'CYP', 'Cipro', 72, 1, 0, 2, 1, 0, 2, 1],
    // MLT (1)
    ['MLT_M', 'MLT', 'Malta', 64, 1, 0, 2, 1, 0, 2, 1]
  ];

  MMC.MACROS = {};
  MACRO_TUPLES.forEach(t => {
    MMC.MACROS[t[0]] = {
      id: t[0], nation: t[1], name: t[2],
      baseFunds: t[3], baseOil: t[4], oilPotential: t[5],
      initBuildings: { civ: t[6], mil: t[7], ref: t[8], port: t[9], fort: t[10] }
    };
  });

  // 114 Sub-Provinces — Compact tuples:
  // [id, macroId, nation, name, lat, lng, seaZoneOrNull]
  const SUB_TUPLES = [
    // FRA (10)
    ['FRA_PAR', 'FRA_N', 'FRA', 'Parigi', 48.85, 2.35, null],
    ['FRA_LIL', 'FRA_N', 'FRA', 'Lilla', 50.35, 2.90, 'SEA_ATL'],
    ['FRA_NAN', 'FRA_W', 'FRA', 'Nantes', 47.22, -1.55, 'SEA_ATL'],
    ['FRA_BDX', 'FRA_W', 'FRA', 'Bordeaux', 44.84, -0.58, 'SEA_ATL'],
    ['FRA_LYO', 'FRA_E', 'FRA', 'Lione', 45.76, 4.83, null],
    ['FRA_STR', 'FRA_E', 'FRA', 'Strasburgo', 48.57, 7.20, null],
    ['FRA_MRS', 'FRA_S', 'FRA', 'Marsiglia', 43.45, 5.40, 'SEA_WMED'],
    ['FRA_NIC', 'FRA_S', 'FRA', 'Nizza', 43.80, 6.80, 'SEA_WMED'],
    ['FRA_TLS', 'FRA_O', 'FRA', 'Tolosa', 43.60, 1.44, 'SEA_WMED'],
    ['FRA_AJA', 'FRA_O', 'FRA', 'Ajaccio', 42.15, 9.05, 'SEA_TYR'],
    // ITA (10)
    ['ITA_MIL', 'ITA_NW', 'ITA', 'Milano', 45.55, 9.25, null],
    ['ITA_TOR', 'ITA_NW', 'ITA', 'Torino', 45.05, 7.70, 'SEA_WMED'],
    ['ITA_VEN', 'ITA_NE', 'ITA', 'Venezia', 45.60, 12.20, 'SEA_ADR'],
    ['ITA_BOL', 'ITA_NE', 'ITA', 'Bologna', 44.50, 11.35, 'SEA_ADR'],
    ['ITA_ROM', 'ITA_C', 'ITA', 'Roma', 41.90, 12.50, 'SEA_TYR'],
    ['ITA_FIR', 'ITA_C', 'ITA', 'Firenze', 43.65, 11.25, 'SEA_TYR'],
    ['ITA_NAP', 'ITA_S', 'ITA', 'Napoli', 40.85, 14.30, 'SEA_TYR'],
    ['ITA_BAR', 'ITA_S', 'ITA', 'Bari', 40.90, 16.85, 'SEA_ADR'],
    ['ITA_PAL', 'ITA_I', 'ITA', 'Palermo', 37.60, 14.10, 'SEA_CMED'],
    ['ITA_CAG', 'ITA_I', 'ITA', 'Cagliari', 39.95, 9.10, 'SEA_TYR'],
    // ESP (8)
    ['ESP_MAD', 'ESP_CN', 'ESP', 'Madrid', 40.42, -3.70, null],
    ['ESP_BIL', 'ESP_CN', 'ESP', 'Bilbao', 42.85, -4.20, 'SEA_ATL'],
    ['ESP_BCN', 'ESP_NE', 'ESP', 'Barcellona', 41.55, 1.85, 'SEA_WMED'],
    ['ESP_ZGZ', 'ESP_NE', 'ESP', 'Saragozza', 41.65, -0.88, null],
    ['ESP_SVQ', 'ESP_S', 'ESP', 'Siviglia', 37.50, -5.95, 'SEA_ATL'],
    ['ESP_AGP', 'ESP_S', 'ESP', 'Malaga', 37.15, -3.80, 'SEA_WMED'],
    ['ESP_VLC', 'ESP_E', 'ESP', 'Valencia', 39.47, -0.55, 'SEA_WMED'],
    ['ESP_PMI', 'ESP_E', 'ESP', 'Palma', 39.65, 2.95, 'SEA_WMED'],
    // TUR (9)
    ['TUR_IST', 'TUR_W', 'TUR', 'Istanbul', 41.10, 28.95, 'SEA_BLK'],
    ['TUR_IZM', 'TUR_W', 'TUR', 'Smirne', 38.42, 27.40, 'SEA_AEG'],
    ['TUR_BUR', 'TUR_W', 'TUR', 'Bursa', 39.95, 29.30, 'SEA_AEG'],
    ['TUR_ANK', 'TUR_C', 'TUR', 'Ankara', 39.90, 32.85, null],
    ['TUR_AYT', 'TUR_C', 'TUR', 'Adalia', 37.25, 31.30, 'SEA_EMED'],
    ['TUR_SAM', 'TUR_N', 'TUR', 'Samsun', 41.15, 36.20, 'SEA_BLK'],
    ['TUR_TZX', 'TUR_N', 'TUR', 'Trebisonda', 40.80, 39.85, 'SEA_BLK'],
    ['TUR_GZT', 'TUR_E', 'TUR', 'Gaziantep', 37.30, 37.80, 'SEA_EMED'],
    ['TUR_ERZ', 'TUR_E', 'TUR', 'Erzurum', 39.50, 41.80, null],
    // EGY (8)
    ['EGY_CAI', 'EGY_D', 'EGY', 'Il Cairo', 30.04, 31.24, null],
    ['EGY_ALX', 'EGY_D', 'EGY', 'Alessandria', 31.10, 29.85, 'SEA_EMED'],
    ['EGY_PSD', 'EGY_S', 'EGY', 'Porto Said', 30.80, 32.55, 'SEA_SUEZ'],
    ['EGY_SSH', 'EGY_S', 'EGY', 'Sharm el-Sheikh', 28.55, 33.90, 'SEA_RED'],
    ['EGY_LUX', 'EGY_U', 'EGY', 'Luxor', 26.20, 32.50, 'SEA_RED'],
    ['EGY_ASW', 'EGY_U', 'EGY', 'Assuan', 23.60, 32.90, 'SEA_RED'],
    ['EGY_MTM', 'EGY_W', 'EGY', 'Marsa Matruh', 30.50, 27.00, 'SEA_EMED'],
    ['EGY_SIW', 'EGY_W', 'EGY', 'Siwa', 26.80, 27.50, null],
    // SAU (9)
    ['SAU_RUH', 'SAU_C', 'SAU', 'Riad', 24.71, 46.67, null],
    ['SAU_BUR', 'SAU_C', 'SAU', 'Buraydah', 26.60, 43.80, null],
    ['SAU_DMM', 'SAU_E', 'SAU', 'Dammam', 26.40, 49.85, 'SEA_GULF'],
    ['SAU_HOF', 'SAU_E', 'SAU', 'Al-Hofuf', 23.20, 50.60, 'SEA_GULF'],
    ['SAU_JED', 'SAU_W', 'SAU', 'Gedda', 21.60, 39.50, 'SEA_RED'],
    ['SAU_MED', 'SAU_W', 'SAU', 'Medina', 24.50, 39.60, 'SEA_RED'],
    ['SAU_ABH', 'SAU_S', 'SAU', 'Abha', 18.80, 42.90, 'SEA_RED'],
    ['SAU_NAJ', 'SAU_S', 'SAU', 'Najran', 18.60, 46.20, null],
    ['SAU_TUU', 'SAU_N', 'SAU', 'Tabuk', 28.40, 37.80, 'SEA_RED'],
    // IRN (9)
    ['IRN_THR', 'IRN_N', 'IRN', 'Teheran', 35.70, 51.40, null],
    ['IRN_TBZ', 'IRN_N', 'IRN', 'Tabriz', 37.80, 46.60, null],
    ['IRN_AHV', 'IRN_SW', 'IRN', 'Ahvaz', 31.80, 48.90, 'SEA_GULF'],
    ['IRN_ABD', 'IRN_SW', 'IRN', 'Abadan', 30.30, 49.40, 'SEA_GULF'],
    ['IRN_SYZ', 'IRN_S', 'IRN', 'Shiraz', 29.60, 52.60, 'SEA_GULF'],
    ['IRN_BND', 'IRN_S', 'IRN', 'Bandar Abbas', 27.40, 56.50, 'SEA_GULF'],
    ['IRN_IFN', 'IRN_C', 'IRN', 'Isfahan', 32.80, 52.00, null],
    ['IRN_AZD', 'IRN_C', 'IRN', 'Yazd', 31.40, 55.60, null],
    ['IRN_MHD', 'IRN_E', 'IRN', 'Mashhad', 35.60, 59.00, null],
    // DZA (7)
    ['DZA_ALG', 'DZA_N', 'DZA', 'Algeri', 36.45, 3.05, 'SEA_WMED'],
    ['DZA_CZL', 'DZA_N', 'DZA', 'Costantina', 36.10, 6.60, 'SEA_WMED'],
    ['DZA_ORN', 'DZA_W', 'DZA', 'Orano', 35.50, -0.60, 'SEA_WMED'],
    ['DZA_TLM', 'DZA_W', 'DZA', 'Bechar', 31.80, -2.00, null],
    ['DZA_OGX', 'DZA_E', 'DZA', 'Ouargla', 32.00, 5.40, null],
    ['DZA_HMD', 'DZA_E', 'DZA', 'Hassi Messaoud', 29.80, 7.60, null],
    ['DZA_TMR', 'DZA_S', 'DZA', 'Tamanrasset', 24.50, 4.80, null],
    // IRQ (5)
    ['IRQ_BGW', 'IRQ_C', 'IRQ', 'Baghdad', 33.30, 44.35, null],
    ['IRQ_TIK', 'IRQ_C', 'IRQ', 'Tikrit', 34.40, 42.60, null],
    ['IRQ_BSR', 'IRQ_S', 'IRQ', 'Bassora', 30.60, 47.40, 'SEA_GULF'],
    ['IRQ_NJF', 'IRQ_S', 'IRQ', 'Najaf', 31.80, 44.50, null],
    ['IRQ_OSM', 'IRQ_N', 'IRQ', 'Mosul', 36.20, 43.40, null],
    // ARE (3)
    ['ARE_AUH', 'ARE_W', 'ARE', 'Abu Dhabi', 24.20, 53.90, 'SEA_GULF'],
    ['ARE_AAN', 'ARE_W', 'ARE', 'Al Ain', 23.90, 55.40, null],
    ['ARE_DXB', 'ARE_E', 'ARE', 'Dubai', 25.25, 55.55, 'SEA_GULF'],
    // OMN (3)
    ['OMN_MCT', 'OMN_N', 'OMN', 'Mascate', 23.20, 58.30, 'SEA_ARAB'],
    ['OMN_OHS', 'OMN_N', 'OMN', 'Sohar', 23.90, 56.60, 'SEA_GULF'],
    ['OMN_SLL', 'OMN_S', 'OMN', 'Salalah', 18.20, 54.60, 'SEA_ARAB'],
    // ISR (3)
    ['ISR_TLV', 'ISR_C', 'ISR', 'Tel Aviv', 32.10, 34.82, 'SEA_EMED'],
    ['ISR_HFA', 'ISR_C', 'ISR', 'Haifa', 32.82, 35.15, 'SEA_EMED'],
    ['ISR_JRS', 'ISR_S', 'ISR', 'Gerusalemme', 30.80, 34.95, 'SEA_RED'],
    // LBY (4)
    ['LBY_TIP', 'LBY_W', 'LBY', 'Tripoli', 32.40, 13.00, 'SEA_CMED'],
    ['LBY_MRA', 'LBY_W', 'LBY', 'Misurata', 30.80, 15.20, 'SEA_CMED'],
    ['LBY_BEN', 'LBY_E', 'LBY', 'Bengasi', 31.50, 20.60, 'SEA_CMED'],
    ['LBY_TOB', 'LBY_E', 'LBY', 'Tobruk', 29.60, 23.60, 'SEA_EMED'],
    // GRC (5)
    ['GRC_ATH', 'GRC_S', 'GRC', 'Atene', 38.10, 23.60, 'SEA_AEG'],
    ['GRC_GPA', 'GRC_S', 'GRC', 'Patrasso', 37.80, 21.80, 'SEA_CMED'],
    ['GRC_SKG', 'GRC_N', 'GRC', 'Salonicco', 40.60, 22.80, 'SEA_AEG'],
    ['GRC_AXD', 'GRC_N', 'GRC', 'Alessandropoli', 41.10, 25.50, 'SEA_AEG'],
    ['GRC_HER', 'GRC_I', 'GRC', 'Creta', 35.25, 24.90, 'SEA_AEG'],
    // MAR (5)
    ['MAR_TNG', 'MAR_N', 'MAR', 'Tangeri', 35.40, -5.50, 'SEA_ATL'],
    ['MAR_FEZ', 'MAR_N', 'MAR', 'Fès', 34.10, -4.20, 'SEA_WMED'],
    ['MAR_CAS', 'MAR_C', 'MAR', 'Casablanca', 33.40, -7.60, 'SEA_ATL'],
    ['MAR_RBA', 'MAR_C', 'MAR', 'Rabat', 33.90, -6.60, 'SEA_ATL'],
    ['MAR_RAK', 'MAR_S', 'MAR', 'Marrakech', 31.20, -7.80, 'SEA_ATL'],
    // KWT (2)
    ['KWT_KWI', 'KWT_M', 'KWT', 'Kuwait City', 29.42, 47.65, 'SEA_GULF'],
    ['KWT_AHM', 'KWT_M', 'KWT', 'Al Ahmadi', 29.02, 47.95, 'SEA_GULF'],
    // PRT (3)
    ['PRT_OPO', 'PRT_N', 'PRT', 'Porto', 41.25, -8.15, 'SEA_ATL'],
    ['PRT_CBP', 'PRT_N', 'PRT', 'Coimbra', 40.15, -8.10, 'SEA_ATL'],
    ['PRT_LIS', 'PRT_S', 'PRT', 'Lisbona', 38.45, -8.50, 'SEA_ATL'],
    // SYR (3)
    ['SYR_DAM', 'SYR_W', 'SYR', 'Damasco', 33.60, 36.60, null],
    ['SYR_LTK', 'SYR_W', 'SYR', 'Latakia', 35.40, 36.10, 'SEA_EMED'],
    ['SYR_ALP', 'SYR_E', 'SYR', 'Aleppo', 35.80, 38.90, null],
    // TUN (3)
    ['TUN_TUN', 'TUN_N', 'TUN', 'Tunisi', 36.75, 10.10, 'SEA_CMED'],
    ['TUN_BIZ', 'TUN_N', 'TUN', 'Biserta', 36.95, 9.20, 'SEA_WMED'],
    ['TUN_SFA', 'TUN_S', 'TUN', 'Sfax', 34.30, 9.90, 'SEA_CMED'],
    // JOR (2)
    ['JOR_AMM', 'JOR_M', 'JOR', 'Amman', 32.00, 36.30, null],
    ['JOR_AQJ', 'JOR_M', 'JOR', 'Aqaba', 30.10, 35.80, 'SEA_RED'],
    // LBN (1)
    ['LBN_BEY', 'LBN_M', 'LBN', 'Beirut', 33.89, 35.85, 'SEA_EMED'],
    // CYP (1)
    ['CYP_NIC', 'CYP_M', 'CYP', 'Nicosia', 35.05, 33.30, 'SEA_EMED'],
    // MLT (1)
    ['MLT_MLA', 'MLT_M', 'MLT', 'La Valletta', 35.89, 14.45, 'SEA_CMED']
  ];

  MMC.SUBS = {};
  SUB_TUPLES.forEach(t => {
    MMC.SUBS[t[0]] = {
      id: t[0], macro: t[1], nation: t[2], name: t[3],
      lat: t[4], lng: t[5], seaZone: t[6], neighbors: []
    };
  });

  // Build realistic land & strait adjacency automatically + explicit cross-border/strait links
  (function buildAdjacency() {
    const ids = Object.keys(MMC.SUBS);
    const link = (a, b) => {
      if (!MMC.SUBS[a] || !MMC.SUBS[b] || a === b) return;
      if (!MMC.SUBS[a].neighbors.includes(b)) MMC.SUBS[a].neighbors.push(b);
      if (!MMC.SUBS[b].neighbors.includes(a)) MMC.SUBS[b].neighbors.push(a);
    };
    const dist = (a, b) => {
      const dLat = a.lat - b.lat;
      const dLng = (a.lng - b.lng) * Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180);
      return Math.hypot(dLat, dLng);
    };

    // Connect nearest neighbors inside same nation
    const byNation = {};
    ids.forEach(id => {
      const n = MMC.SUBS[id].nation;
      (byNation[n] = byNation[n] || []).push(id);
    });
    Object.values(byNation).forEach(list => {
      list.forEach(id => {
        const sorted = list.filter(o => o !== id)
          .sort((x, y) => dist(MMC.SUBS[id], MMC.SUBS[x]) - dist(MMC.SUBS[id], MMC.SUBS[y]));
        sorted.slice(0, Math.min(3, sorted.length)).forEach(o => {
          if (dist(MMC.SUBS[id], MMC.SUBS[o]) < 9.5) link(id, o);
        });
      });
    });

    // Explicit cross-border land corridors & strategic straits
    const CROSS_LINKS = [
      // Iberia - France - Italy
      ['PRT_OPO', 'ESP_BIL'], ['PRT_CBP', 'ESP_MAD'], ['PRT_LIS', 'ESP_SVQ'],
      ['ESP_BIL', 'FRA_BDX'], ['ESP_ZGZ', 'FRA_TLS'], ['ESP_BCN', 'FRA_TLS'],
      ['FRA_NIC', 'ITA_TOR'], ['FRA_LYO', 'ITA_TOR'], ['FRA_AJA', 'ITA_CAG'],
      // Gibraltar & Sicily & Malta
      ['ESP_SVQ', 'MAR_TNG'], ['ESP_AGP', 'MAR_TNG'],
      ['ITA_PAL', 'TUN_TUN'], ['ITA_PAL', 'MLT_MLA'], ['MLT_MLA', 'LBY_TIP'],
      // Italy - Greece - Turkey
      ['ITA_BAR', 'GRC_GPA'], ['GRC_AXD', 'TUR_IST'], ['GRC_ATH', 'TUR_IZM'],
      ['GRC_HER', 'CYP_NIC'], ['TUR_AYT', 'CYP_NIC'],
      // North Africa
      ['MAR_FEZ', 'DZA_ORN'], ['MAR_RAK', 'DZA_TLM'],
      ['DZA_CZL', 'TUN_BIZ'], ['DZA_CZL', 'TUN_TUN'], ['DZA_OGX', 'TUN_SFA'],
      ['DZA_HMD', 'LBY_TIP'], ['TUN_SFA', 'LBY_TIP'],
      ['LBY_TOB', 'EGY_MTM'], ['LBY_BEN', 'EGY_SIW'],
      // Levant & Sinai
      ['EGY_PSD', 'ISR_TLV'], ['EGY_SSH', 'ISR_JRS'], ['EGY_SSH', 'JOR_AQJ'], ['EGY_SSH', 'SAU_TUU'],
      ['ISR_HFA', 'LBN_BEY'], ['ISR_HFA', 'SYR_DAM'], ['ISR_JRS', 'JOR_AMM'], ['ISR_JRS', 'JOR_AQJ'],
      ['LBN_BEY', 'SYR_DAM'], ['LBN_BEY', 'SYR_LTK'], ['LBN_BEY', 'CYP_NIC'],
      ['SYR_LTK', 'TUR_GZT'], ['SYR_ALP', 'TUR_GZT'],
      ['SYR_DAM', 'JOR_AMM'], ['SYR_ALP', 'IRQ_OSM'], ['SYR_DAM', 'IRQ_TIK'],
      // Mesopotamia, Iran, Gulf
      ['TUR_ERZ', 'IRQ_OSM'], ['TUR_ERZ', 'IRN_TBZ'],
      ['JOR_AMM', 'IRQ_TIK'], ['JOR_AMM', 'SAU_TUU'], ['JOR_AQJ', 'SAU_TUU'],
      ['IRQ_OSM', 'IRN_TBZ'], ['IRQ_BGW', 'IRN_AHV'], ['IRQ_BSR', 'IRN_ABD'],
      ['IRQ_BSR', 'KWT_KWI'], ['IRQ_NJF', 'SAU_BUR'],
      ['KWT_AHM', 'SAU_DMM'],
      ['SAU_HOF', 'ARE_AUH'], ['SAU_HOF', 'ARE_AAN'], ['SAU_HOF', 'OMN_SLL'],
      ['ARE_AAN', 'OMN_OHS'], ['ARE_DXB', 'OMN_OHS'], ['ARE_DXB', 'IRN_BND'],
      ['OMN_OHS', 'OMN_MCT'], ['OMN_MCT', 'OMN_SLL'], ['OMN_OHS', 'IRN_BND']
    ];
    CROSS_LINKS.forEach(([a, b]) => link(a, b));
  })();

  // 12 Sea Zones
  MMC.SEA_ZONES = {
    SEA_ATL:  { id: 'SEA_ATL',  name: 'Atlantico & Gibilterra', lat: 36.6, lng: -9.8,  chokepoint: null,     adj: ['SEA_WMED'] },
    SEA_WMED: { id: 'SEA_WMED', name: 'Mediterraneo Occidentale', lat: 39.2, lng: 3.4, chokepoint: null,     adj: ['SEA_ATL', 'SEA_TYR', 'SEA_CMED'] },
    SEA_TYR:  { id: 'SEA_TYR',  name: 'Mar Tirreno', lat: 40.5, lng: 11.9,            chokepoint: null,     adj: ['SEA_WMED', 'SEA_CMED'] },
    SEA_ADR:  { id: 'SEA_ADR',  name: 'Mare Adriatico', lat: 42.6, lng: 15.6,         chokepoint: null,     adj: ['SEA_CMED'] },
    SEA_CMED: { id: 'SEA_CMED', name: 'Mediterraneo Centrale', lat: 35.6, lng: 17.6,  chokepoint: null,     adj: ['SEA_WMED', 'SEA_TYR', 'SEA_ADR', 'SEA_AEG', 'SEA_EMED'] },
    SEA_AEG:  { id: 'SEA_AEG',  name: 'Mare Egeo', lat: 38.2, lng: 25.3,              chokepoint: null,     adj: ['SEA_CMED', 'SEA_EMED', 'SEA_BLK'] },
    SEA_EMED: { id: 'SEA_EMED', name: 'Mediterraneo Orientale', lat: 33.8, lng: 30.8, chokepoint: null,     adj: ['SEA_CMED', 'SEA_AEG', 'SEA_SUEZ'] },
    SEA_BLK:  { id: 'SEA_BLK',  name: 'Mar Nero & Bosforo', lat: 42.6, lng: 34.0,     chokepoint: null,     adj: ['SEA_AEG'] },
    SEA_SUEZ: { id: 'SEA_SUEZ', name: 'Canale di Suez', lat: 30.5, lng: 32.4,         chokepoint: 'SUEZ',   adj: ['SEA_EMED', 'SEA_RED'] },
    SEA_RED:  { id: 'SEA_RED',  name: 'Mar Rosso', lat: 21.5, lng: 38.0,              chokepoint: null,     adj: ['SEA_SUEZ', 'SEA_ARAB'] },
    SEA_GULF: { id: 'SEA_GULF', name: 'Golfo Persico & Hormuz', lat: 26.8, lng: 52.3, chokepoint: 'HORMUZ', adj: ['SEA_ARAB'] },
    SEA_ARAB: { id: 'SEA_ARAB', name: 'Mar Arabico & Aden', lat: 18.8, lng: 59.5,     chokepoint: null,     adj: ['SEA_RED', 'SEA_GULF'] }
  };

  // Fallback polygons for micro-states in case TopoJSON omits small islands
  MMC.MICRO_FALLBACK_POLY = {
    MLT: [[[14.18, 36.08], [14.58, 35.80], [14.42, 35.78], [14.15, 35.95], [14.18, 36.08]]],
    CYP: [[[32.27, 35.05], [32.95, 35.38], [34.58, 35.70], [34.08, 34.95], [32.95, 34.63], [32.27, 35.05]]],
    LBN: [[[35.10, 33.09], [35.82, 33.30], [36.60, 34.20], [36.00, 34.68], [35.48, 33.90], [35.10, 33.09]]],
    KWT: [[[46.55, 29.10], [47.70, 30.08], [48.42, 29.40], [48.40, 28.53], [47.30, 28.55], [46.55, 29.10]]]
  };

})(window.MMC);
