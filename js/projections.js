/**
 * projections.js — Ticket Projections & Deterministic NPC Planner Engine
 * Provides calculateProjections(), renderProjectionsView(), setProjectionScenario(),
 * and interactive planner for Deliveries (with 2x Double Delivery), Bounties (incl. +100 Board Bonus),
 * Hank Chores (with VIP +2 buff), and Daily Logins.
 */

import { renderItemIcon, renderChapterTicketIcon, renderAnimalIcon } from './item-icons.js';
import { getNpcIconHtml } from './npc-icons.js';
import { getActiveVipBonus, getActiveBoostCount, state, isAnimalBounty } from './state.js';
import { getActiveChapterTrackConfig, getTrackProgressFromPoints } from './chapter-tracks.js';

/** Chapter Track Points conversion rates per ticket */
export const TRACK_POINTS_RATES = {
  delivery: 5,
  bounty: 5, // Includes regular, animal, and +100 board bonus (500 pts)
  chore: 3,
  login: 0,
  track: 0
};

export function calculatePointsFromTickets({ delivTix = 0, bountiesTix = 0, choresTix = 0 } = {}) {
  return Math.round(
    (Number(delivTix) || 0) * TRACK_POINTS_RATES.delivery +
    (Number(bountiesTix) || 0) * TRACK_POINTS_RATES.bounty +
    (Number(choresTix) || 0) * TRACK_POINTS_RATES.chore
  );
}

/** Chapter constants — must match render.js */
const TOTAL_CHAPTER_WEEKS = 12;
const BASE_EPOCH = new Date('2026-11-08T00:00:00.000Z');
const AUCTION_WEEK = 9;

export const CHAPTER_WEEKS = [
  { num: 1, label: 'Nov 08 – Nov 15', start: '2026-11-08', end: '2026-11-15', days: 8 },
  { num: 2, label: 'Nov 16 – Nov 22', start: '2026-11-16', end: '2026-11-22', days: 7 },
  { num: 3, label: 'Nov 23 – Nov 29', start: '2026-11-23', end: '2026-11-29', days: 7 },
  { num: 4, label: 'Nov 30 – Dec 06', start: '2026-11-30', end: '2026-12-06', days: 7 },
  { num: 5, label: 'Dec 07 – Dec 13', start: '2026-12-07', end: '2026-12-13', days: 7 },
  { num: 6, label: 'Dec 14 – Dec 20', start: '2026-12-14', end: '2026-12-20', days: 7 },
  { num: 7, label: 'Dec 21 – Dec 27', start: '2026-12-21', end: '2026-12-27', days: 7 },
  { num: 8, label: 'Dec 28 – Jan 03', start: '2026-12-28', end: '2027-01-03', days: 7 },
  { num: 9, label: 'Jan 04 – Jan 10', start: '2027-01-04', end: '2027-01-10', days: 7 },
  { num: 10, label: 'Jan 11 – Jan 17', start: '2027-01-11', end: '2027-01-17', days: 7 },
  { num: 11, label: 'Jan 18 – Jan 24', start: '2027-01-18', end: '2027-01-24', days: 7 },
  { num: 12, label: 'Jan 25 – Feb 01', start: '2027-01-25', end: '2027-02-01', days: 7 }
];

export function getWeekDateRange(weekNum) {
  const wk = CHAPTER_WEEKS.find(w => w.num === Number(weekNum));
  return wk ? wk.label : '';
}

/** Core 11 Chapter Delivery NPCs with base tickets & official avatars */
export const CORE_CHAPTER_NPCS = [
  { id: 'pumpkin_pete', name: 'Pumpkin Pete', baseTickets: 1, avatar: 'public/icons/npcs/pumpkin_pete.webp' },
  { id: 'bert',         name: 'Bert',         baseTickets: 2, avatar: 'public/icons/npcs/bert.webp' },
  { id: 'finley',       name: 'Finley',       baseTickets: 2, avatar: 'public/icons/npcs/finley.webp' },
  { id: 'miranda',      name: 'Miranda',      baseTickets: 2, avatar: 'public/icons/npcs/miranda.webp' },
  { id: 'cornwell',     name: 'Cornwell',     baseTickets: 3, avatar: 'public/icons/npcs/cornwell.webp' },
  { id: 'raven',        name: 'Raven',        baseTickets: 4, avatar: 'public/icons/npcs/raven.webp' },
  { id: 'jester',       name: 'Jester',       baseTickets: 4, avatar: 'public/icons/npcs/jester.webp' },
  { id: 'finn',         name: 'Finn',         baseTickets: 5, avatar: 'public/icons/npcs/finn.webp' },
  { id: 'timmy',        name: 'Timmy',        baseTickets: 5, avatar: 'public/icons/npcs/timmy.webp' },
  { id: 'pharaoh',      name: 'Pharaoh',      baseTickets: 6, avatar: 'public/icons/npcs/pharaoh.webp' },
  { id: 'tywin',        name: 'Tywin',        baseTickets: 10, avatar: 'public/icons/npcs/tywin.webp' }
];

/** Default Planner Routine Template */
export const DEFAULT_PLANNER_TEMPLATE = {
  doubleDeliveryDays: 1, // 1 day per week gives 2x tickets
  mondayStackedDeliveries: false, // Default off: no extra Sunday rollover deliveries
  npcs: {
    pumpkin_pete: { enabled: true,  daysPerWeek: 7, doubleDelivery: true },
    bert:         { enabled: true,  daysPerWeek: 7, doubleDelivery: true },
    finley:       { enabled: true,  daysPerWeek: 7, doubleDelivery: true },
    miranda:      { enabled: true,  daysPerWeek: 7, doubleDelivery: true },
    cornwell:     { enabled: true,  daysPerWeek: 7, doubleDelivery: true },
    raven:        { enabled: false, daysPerWeek: 3, doubleDelivery: false },
    jester:       { enabled: false, daysPerWeek: 3, doubleDelivery: false },
    finn:         { enabled: false, daysPerWeek: 1, doubleDelivery: false },
    timmy:        { enabled: false, daysPerWeek: 1, doubleDelivery: false },
    pharaoh:      { enabled: false, daysPerWeek: 1, doubleDelivery: false },
    tywin:        { enabled: false, daysPerWeek: 1, doubleDelivery: false }
  },
  bounties: {
    regularEnabled: true,
    regularTix: 462,
    boardBonusEnabled: true, // +100 Tix Board Bonus
    animalEnabled: true,
    animalTix: 91
  },
  chores: {
    enabled: true,
    choresTix: 7,
    trackEnabled: true,
    trackTix: 0
  },
    logins: {
      enabled: true,
      daysPerWeek: 7
    }
  };

  /**
   * Canonical Sunflower Land In-Game Bounty Roster with authentic sprites and default ticket yields.
   * Total: 27 Regular (5 Flowers, 5 Fishes, 3 Crustaceans, 3 Obsidian, 3 Giant Fruits, 3 Exotic Crops, 5 Dolls)
   *      + 16 Animal (8 Chicken, 4 Cow, 4 Sheep) = 43 Bounties.
   */
  export const DEFAULT_ROSTER_BOUNTIES = [
    // 1. Flowers (🌸) - 5 bounties
    { id: 'b_blue_daffodil',    name: 'Blue Daffodil',     category: 'flowers',     defaultTickets: 10, icon: 'blue_daffodil' },
    { id: 'b_purple_edelweiss', name: 'Purple Edelweiss',  category: 'flowers',     defaultTickets: 6,  icon: 'purple_edelweiss' },
    { id: 'b_purple_pansy',     name: 'Purple Pansy',      category: 'flowers',     defaultTickets: 6,  icon: 'purple_pansy' },
    { id: 'b_white_carnation',  name: 'White Carnation',   category: 'flowers',     defaultTickets: 9,  icon: 'white_carnation' },
    { id: 'b_yellow_daffodil',  name: 'Yellow Daffodil',   category: 'flowers',     defaultTickets: 10, icon: 'yellow_daffodil' },

    // 2. Fishes (🐟) - 5 bounties
    { id: 'b_weakfish',         name: 'Weakfish',          category: 'fishes',      defaultTickets: 5,  icon: 'weakfish' },
    { id: 'b_angelfish',        name: 'Angelfish',         category: 'fishes',      defaultTickets: 5,  icon: 'angelfish' },
    { id: 'b_blowfish',         name: 'Blowfish',          category: 'fishes',      defaultTickets: 8,  icon: 'blowfish' },
    { id: 'b_coelacanth',       name: 'Coelacanth',        category: 'fishes',      defaultTickets: 13, icon: 'coelacanth' },
    { id: 'b_football_fish',    name: 'Football fish',     category: 'fishes',      defaultTickets: 5,  icon: 'football_fish' },

    // 3. Crustaceans (🦀) - 3 bounties
    { id: 'b_oyster',           name: 'Oyster',            category: 'crustaceans', defaultTickets: 15, icon: 'oyster' },
    { id: 'b_octopus',          name: 'Octopus',           category: 'crustaceans', defaultTickets: 23, icon: 'octopus' },
    { id: 'b_hermit_crab',      name: 'Hermit Crab',       category: 'crustaceans', defaultTickets: 11, icon: 'hermit_crab' },

    // 4. Obsidian Bounties (🪨) - 3 bounties
    { id: 'b_obsidian_33',      name: 'Obsidian',          category: 'obsidian',    defaultTickets: 33, icon: 'obsidian' },
    { id: 'b_obsidian_43_1',    name: 'Obsidian',          category: 'obsidian',    defaultTickets: 43, icon: 'obsidian' },
    { id: 'b_obsidian_43_2',    name: 'Obsidian',          category: 'obsidian',    defaultTickets: 43, icon: 'obsidian' },

    // 5. Giant Fruits (🍎) - 3 bounties
    { id: 'b_giant_apple',      name: 'Giant Apple',       category: 'fruits',      defaultTickets: 17, icon: 'giant_apple' },
    { id: 'b_giant_banana',     name: 'Giant Banana',      category: 'fruits',      defaultTickets: 33, icon: 'giant_banana' },
    { id: 'b_giant_orange',     name: 'Giant Orange',      category: 'fruits',      defaultTickets: 10, icon: 'giant_orange' },

    // 6. Exotic Crops (🥔) - 3 bounties
    { id: 'b_adirondack_potato',    name: 'Adirondack Potato',     category: 'crops', defaultTickets: 9, icon: 'adirondack_potato' },
    { id: 'b_warty_goblin_pumpkin', name: 'Warty Goblin Pumpkin', category: 'crops', defaultTickets: 7, icon: 'warty_goblin_pumpkin' },
    { id: 'b_white_carrot',         name: 'White Carrot',         category: 'crops', defaultTickets: 6, icon: 'white_carrot' },

    // 7. Dolls (🧸) - 5 bounties
    { id: 'b_ember_doll',       name: 'Ember Doll',        category: 'dolls',       defaultTickets: 33, icon: 'ember_doll' },
    { id: 'b_lumber_doll',      name: 'Lumber Doll',       category: 'dolls',       defaultTickets: 18, icon: 'lumber_doll' },
    { id: 'b_bloom_doll',       name: 'Bloom Doll',        category: 'dolls',       defaultTickets: 33, icon: 'bloom_doll' },
    { id: 'b_lunar_doll',       name: 'Lunar Doll',        category: 'dolls',       defaultTickets: 28, icon: 'lunar_doll' },
    { id: 'b_moo_doll',         name: 'Moo Doll',          category: 'dolls',       defaultTickets: 23, icon: 'moo_doll' },

    // 8. Animal Bounties (🐔) - 16 bounties (8 Chicken, 4 Cow, 4 Sheep)
    { id: 'b_chicken_lvl3',     name: 'Chicken (Lvl 3+)',    category: 'animals', defaultTickets: 4, icon: 'chicken', level: '3+' },
    { id: 'b_chicken_lvl5',     name: 'Chicken (Lvl 5+)',    category: 'animals', defaultTickets: 4, icon: 'chicken', level: '5+' },
    { id: 'b_chicken_lvl6',     name: 'Chicken (Lvl 6+)',    category: 'animals', defaultTickets: 5, icon: 'chicken', level: '6+' },
    { id: 'b_chicken_lvl8_1',   name: 'Chicken (Lvl 8+ #1)', category: 'animals', defaultTickets: 5, icon: 'chicken', level: '8+' },
    { id: 'b_chicken_lvl8_2',   name: 'Chicken (Lvl 8+ #2)', category: 'animals', defaultTickets: 5, icon: 'chicken', level: '8+' },
    { id: 'b_chicken_lvl9_1',   name: 'Chicken (Lvl 9+ #1)', category: 'animals', defaultTickets: 5, icon: 'chicken', level: '9+' },
    { id: 'b_chicken_lvl9_2',   name: 'Chicken (Lvl 9+ #2)', category: 'animals', defaultTickets: 5, icon: 'chicken', level: '9+' },
    { id: 'b_chicken_lvl13',    name: 'Chicken (Lvl 13+)',   category: 'animals', defaultTickets: 6, icon: 'chicken', level: '13+' },

    { id: 'b_cow_lvl4',         name: 'Cow (Lvl 4+)',        category: 'animals', defaultTickets: 6, icon: 'cow',     level: '4+' },
    { id: 'b_cow_lvl6',         name: 'Cow (Lvl 6+)',        category: 'animals', defaultTickets: 7, icon: 'cow',     level: '6+' },
    { id: 'b_cow_lvl8',         name: 'Cow (Lvl 8+)',        category: 'animals', defaultTickets: 7, icon: 'cow',     level: '8+' },
    { id: 'b_cow_lvl12',        name: 'Cow (Lvl 12+)',       category: 'animals', defaultTickets: 8, icon: 'cow',     level: '12+' },

    { id: 'b_sheep_lvl5',       name: 'Sheep (Lvl 5+)',      category: 'animals', defaultTickets: 5, icon: 'sheep',   level: '5+' },
    { id: 'b_sheep_lvl6',       name: 'Sheep (Lvl 6+)',      category: 'animals', defaultTickets: 6, icon: 'sheep',   level: '6+' },
    { id: 'b_sheep_lvl8',       name: 'Sheep (Lvl 8+)',      category: 'animals', defaultTickets: 6, icon: 'sheep',   level: '8+' },
    { id: 'b_sheep_lvl12',      name: 'Sheep (Lvl 12+)',     category: 'animals', defaultTickets: 7, icon: 'sheep',   level: '12+' }
  ];

  export const BOUNTY_CATEGORIES = [
    { key: 'flowers',     title: 'Flower Bounties' },
    { key: 'fishes',      title: 'Fish Bounties' },
    { key: 'crustaceans', title: 'Crustacean Bounties' },
    { key: 'obsidian',    title: 'Obsidian Bounties' },
    { key: 'fruits',      title: 'Giant Fruit Bounties' },
    { key: 'crops',       title: 'Exotic Crop Bounties' },
    { key: 'dolls',       title: 'Doll Bounties' },
    { key: 'animals',     title: 'Animal Bounties' }
  ];

  /**
   * Classifies any bounty into one of the 7 official Sunflower Land bounty categories.
   */
  export function categorizeBounty(bounty) {
    if (isAnimalBounty(bounty)) return 'animals';

    const raw = typeof bounty === 'string' ? bounty : (bounty?.name || bounty?.item || '');
    const s = raw.toLowerCase().replace(/[^a-z0-9]/g, '');

    if (s.includes('doll') || s.includes('plushie')) return 'dolls';
    if (s.includes('obsidian') || s.includes('celestine') || s.includes('lunara') || s.includes('sunstone') || s.includes('crimstone') || s.includes('gem')) return 'obsidian';
    if (s.includes('crab') || s.includes('shell') || s.includes('cockle') || s.includes('octopus') || s.includes('lobster') || s.includes('shrimp') || s.includes('clam') || s.includes('oyster') || s.includes('nautilus') || s.includes('isopod')) return 'crustaceans';

    const fishKeywords = [
      'snapper', 'knifejaw', 'butterflyfish', 'blowfish', 'anchovy', 'marlin', 'tuna', 'carp', 'ray',
      'bass', 'shark', 'tilapia', 'halibut', 'clownfish', 'mackerel', 'moray', 'eel', 'squid',
      'jellyfish', 'angler', 'seahorse', 'sunfish', 'weakfish', 'walleye', 'coelacanth', 'copia',
      'footballfish', 'mahimahi', 'muskellunge', 'napoleonfish', 'porcupinefish', 'rockblackfish',
      'sawshark', 'surgeonfish', 'trout', 'zebraturkeyfish', 'fish'
    ];
    if (fishKeywords.some(k => s.includes(k))) return 'fishes';

    if (s.includes('giant') || s.includes('dewberry') || s.includes('duskberry') || s.includes('apple') || s.includes('banana') || s.includes('orange') || s.includes('blueberry') || s.includes('lemon') || s.includes('fruit')) return 'fruits';
    if (s.includes('potato') || s.includes('pumpkin') || s.includes('carrot') || s.includes('crop') || s.includes('corn') || s.includes('radish') || s.includes('wheat') || s.includes('cabbage') || s.includes('beetroot') || s.includes('cauliflower') || s.includes('parsnip') || s.includes('eggplant') || s.includes('soybean') || s.includes('sunflower')) return 'crops';

    return 'flowers';
  }

  /**
   * Returns complete list of cards with live ticket amounts derived from state.globalData.bounties
   * and active/checked state from tilesState.
   */
  export function getActiveBountyCards(tilesState = null) {
    const cards = [];
    const liveBounties = (typeof state !== 'undefined' && Array.isArray(state?.globalData?.bounties) && state.globalData.bounties.length > 0)
      ? state.globalData.bounties
      : [];

    const matchedLiveIndices = new Set();

    function norm(str) {
      return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    // 1. Process Canonical 46-Card Roster
    DEFAULT_ROSTER_BOUNTIES.forEach(item => {
      const card = { ...item };
      const cKey = norm(card.name);

      let liveMatch = null;
      if (liveBounties.length > 0) {
        const liveIdx = liveBounties.findIndex((b, idx) => {
          if (!b || matchedLiveIndices.has(idx)) return false;
          const bKey = norm(b.name || b.item || '');
          if (card.category === 'animals') {
            const kindMatch = (cKey.includes('chicken') && bKey.includes('chicken')) ||
                              (cKey.includes('cow') && (bKey.includes('cow') || bKey.includes('bull'))) ||
                              (cKey.includes('sheep') && bKey.includes('sheep'));
            if (kindMatch && card.level !== undefined) {
              let bLevel = b.level;
              if (!bLevel) {
                const m = bKey.match(/(?:lvl|level|#|\()\s*(\d+)/i);
                if (m) bLevel = parseInt(m[1], 10);
              }
              const cardNum = parseInt(String(card.level).replace(/[^0-9]/g, ''), 10);
              if (bLevel && Number(bLevel) === cardNum) return true;
            }
            return false;
          }
          if (card.category === 'obsidian') {
            if (bKey.includes('obsidian')) {
              const bTix = b.baseTickets !== undefined ? b.baseTickets : b.tickets;
              if (bTix !== undefined && Number(bTix) === Number(card.defaultTickets)) {
                return true;
              }
              return true;
            }
            return false;
          }
          return bKey === cKey || bKey.includes(cKey) || cKey.includes(bKey);
        });

        if (liveIdx !== -1) {
          liveMatch = liveBounties[liveIdx];
          matchedLiveIndices.add(liveIdx);
        }
      }

      if (liveMatch) {
        const liveBase = liveMatch.baseTickets !== undefined
          ? liveMatch.baseTickets
          : (liveMatch.tickets !== undefined ? liveMatch.tickets : card.defaultTickets);
        card.tickets = Math.max(card.defaultTickets, liveBase);
      } else {
        card.tickets = card.defaultTickets;
      }

      if (tilesState && typeof tilesState === 'object' && Object.keys(tilesState).length > 0) {
        card.isActive = Boolean(tilesState[card.id]);
      } else {
        card.isActive = true;
      }

      cards.push(card);
    });

    // Aggregation
    let regularTix = 0;
    let animalTix = 0;
    let regularCount = 0;
    let activeRegularCount = 0;
    let animalCount = 0;
    let activeAnimalCount = 0;

    cards.forEach(c => {
      if (c.category === 'animals') {
        animalCount++;
        if (c.isActive) {
          animalTix += c.tickets;
          activeAnimalCount++;
        }
      } else {
        regularCount++;
        if (c.isActive) {
          regularTix += c.tickets;
          activeRegularCount++;
        }
      }
    });

    const allRegularDone = regularCount > 0 && activeRegularCount === regularCount;

    return {
      cards,
      regularTix,
      animalTix,
      regularCount,
      activeRegularCount,
      animalCount,
      activeAnimalCount,
      allRegularDone
    };
  }

/** Module state */
let _activeScenario = 'planned'; // 'planned' | 'current' | 'target' | 'custom'
let _customPace = 0;
let _plannerSelectedWeek = 'template'; // 'template' | number (e.g. 8, 12)
let _plannerSectionTab = 'deliveries'; // 'deliveries' | 'bounties' | 'chores'
let _plannerExpanded = true;
let _currentPaceWeek = null; // null = latest completed week, or 1..12
let _lastProjectionInput = null;

// ---------------------------------------------------------------------------
// LocalStorage Persistence Helpers
// ---------------------------------------------------------------------------

export function getPlannerTemplate() {
  if (typeof localStorage === 'undefined') return JSON.parse(JSON.stringify(DEFAULT_PLANNER_TEMPLATE));
  try {
    const raw = localStorage.getItem('sfl_npc_planner_template');
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_PLANNER_TEMPLATE));
    const parsed = JSON.parse(raw);
    const bounties = { ...DEFAULT_PLANNER_TEMPLATE.bounties, ...(parsed.bounties || {}) };
    if (bounties.regularTix === undefined) {
      bounties.regularTix = (bounties.regularCount && bounties.regularAvgTix)
        ? (bounties.regularCount * bounties.regularAvgTix)
        : DEFAULT_PLANNER_TEMPLATE.bounties.regularTix;
    }
    if (bounties.animalTix === undefined) {
      bounties.animalTix = (bounties.animalCount && bounties.animalAvgTix)
        ? (bounties.animalCount * bounties.animalAvgTix)
        : DEFAULT_PLANNER_TEMPLATE.bounties.animalTix;
    }
    if (parsed.bounties && parsed.bounties.tiles) {
      bounties.tiles = { ...parsed.bounties.tiles };
    }
    const chores = { ...DEFAULT_PLANNER_TEMPLATE.chores, ...(parsed.chores || {}) };
    if (chores.choresTix === undefined) {
      chores.choresTix = chores.customTix !== undefined
        ? chores.customTix
        : DEFAULT_PLANNER_TEMPLATE.chores.choresTix;
    }
    if (chores.trackEnabled === undefined) {
      chores.trackEnabled = DEFAULT_PLANNER_TEMPLATE.chores.trackEnabled !== false;
    }
    if (chores.trackTix === undefined) {
      let initialTrack = 0;
      if (typeof document !== 'undefined') {
        const docTrack = parseInt(document.getElementById('trackTicketsInput')?.value, 10);
        if (!isNaN(docTrack) && docTrack > 0) initialTrack = docTrack;
      }
      chores.trackTix = initialTrack;
    }
    const mondayStackedDeliveries = parsed.mondayStackedDeliveries === true;
    return {
      ...DEFAULT_PLANNER_TEMPLATE,
      ...parsed,
      mondayStackedDeliveries,
      npcs: { ...DEFAULT_PLANNER_TEMPLATE.npcs, ...(parsed.npcs || {}) },
      bounties,
      chores,
      logins: { ...DEFAULT_PLANNER_TEMPLATE.logins, ...(parsed.logins || {}) }
    };
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULT_PLANNER_TEMPLATE));
  }
}

export function savePlannerTemplate(template) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem('sfl_npc_planner_template', JSON.stringify(template));
  } catch (e) {}
}

export function getPlannerOverrides() {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem('sfl_npc_planner_overrides');
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

export function savePlannerOverrides(overrides) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem('sfl_npc_planner_overrides', JSON.stringify(overrides));
  } catch (e) {}
}

// ---------------------------------------------------------------------------
// Deterministic NPC, Bounty & Chore Math
// ---------------------------------------------------------------------------

/**
 * Calculate planned tickets for a specific week or template.
 * Includes Deliveries (per-NPC 2x), Bounties (+100 Board Bonus), Chores (VIP +2), and Logins.
 */
export function calculateWeekNpcPlan(weekNum, template, overrides, vipBonus = 0, boostCount = 0) {
  const isWeekOverride = weekNum !== 'template' && overrides && Boolean(overrides[weekNum]);
  const overrideConfig = isWeekOverride ? overrides[weekNum] : null;

  const config = overrideConfig ? {
    ...template,
    ...overrideConfig,
    npcs: { ...template.npcs, ...(overrideConfig.npcs || {}) },
    bounties: { ...template.bounties, ...(overrideConfig.bounties || {}) },
    chores: { ...template.chores, ...(overrideConfig.chores || {}) },
    logins: { ...template.logins, ...(overrideConfig.logins || {}) }
  } : template;

  const perOrderBonus = vipBonus + boostCount;
  let delivTix = 0;
  let doubleBonusTix = 0;
  const npcBreakdown = {};

  const isWeek1 = (weekNum === 1 || weekNum === '1');
  const isAuctionWeek = (Number(weekNum) === AUCTION_WEEK);
  const weekDays = isWeek1 ? 8 : 7;

  CORE_CHAPTER_NPCS.forEach(npc => {
    const npcConf = config.npcs[npc.id] || { enabled: false, daysPerWeek: 7, doubleDelivery: false };
    const enabled = Boolean(npcConf.enabled);
    const rawDays = parseInt(npcConf.daysPerWeek, 10);
    const isDaily = isNaN(rawDays) || rawDays >= 7;
    const days = enabled ? (isWeek1 && isDaily ? 8 : Math.max(1, Math.min(weekDays, rawDays || 7))) : 0;
    const yieldPerOrder = npc.baseTickets + perOrderBonus;

    const isDoubleTicked = (npcConf.doubleDelivery !== undefined)
      ? Boolean(npcConf.doubleDelivery)
      : (Boolean(config.doubleDeliveryDays > 0) && enabled);

    const doubleDays = (config.doubleDeliveryDays > 0 && isDoubleTicked)
      ? Math.min(days, config.doubleDeliveryDays)
      : 0;

    const totalNpcTix = enabled ? (days + doubleDays) * yieldPerOrder : 0;
    const npcDoubleBonus = enabled ? doubleDays * yieldPerOrder : 0;

    if (enabled) {
      delivTix += totalNpcTix;
      doubleBonusTix += npcDoubleBonus;
    }

    npcBreakdown[npc.id] = {
      name: npc.name,
      baseTickets: npc.baseTickets,
      avatar: npc.avatar,
      enabled,
      days,
      yieldPerOrder,
      isDoubleTicked,
      doubleDays,
      totalTix: totalNpcTix,
      doubleBonusTix: npcDoubleBonus
    };
  });

  // Week 1 Monday Stacked Deliveries from Sunday Rollover (only if explicitly enabled in config)
  const hasStackedRollover = config.mondayStackedDeliveries === true;
  let stackedTix = 0;

  if (hasStackedRollover) {
    CORE_CHAPTER_NPCS.forEach(npc => {
      const npcConf = config.npcs[npc.id] || { enabled: false };
      if (npcConf.enabled) {
        const yieldPerOrder = npc.baseTickets + perOrderBonus;
        stackedTix += yieldPerOrder; // 1x yield, excluded from 2x double delivery bonus
      }
    });
  }

  // Week 1 specifically receives the stacked delivery windfall added to delivTix
  if (isWeek1 && hasStackedRollover) {
    delivTix += stackedTix;
  }

  // Bounties calculations (Interactive Tiles or User direct input: Regular Bounties + Board Bonus + Animal Bounties)
  const bConf = config.bounties || DEFAULT_PLANNER_TEMPLATE.bounties;
  const hasTiles = bConf.tiles && typeof bConf.tiles === 'object' && Object.keys(bConf.tiles).length > 0;

  let regularTixVal = 0;
  let animalTixVal = 0;
  let boardBonusTix = 0;

  if (hasTiles) {
    const tilesData = getActiveBountyCards(bConf.tiles);
    regularTixVal = tilesData.regularTix;
    animalTixVal = tilesData.animalTix;
    const isAllRegular = tilesData.allRegularDone;
    boardBonusTix = (bConf.boardBonusEnabled !== undefined ? Boolean(bConf.boardBonusEnabled) : isAllRegular) ? 100 : 0;
  } else {
    const defaultData = getActiveBountyCards();
    regularTixVal = (bConf.regularTix !== undefined && bConf.regularTix !== null && bConf.regularTix !== '')
      ? Math.max(0, parseInt(bConf.regularTix, 10) || 0)
      : defaultData.regularTix;

    animalTixVal = (bConf.animalTix !== undefined && bConf.animalTix !== null && bConf.animalTix !== '')
      ? Math.max(0, parseInt(bConf.animalTix, 10) || 0)
      : defaultData.animalTix;

    boardBonusTix = (bConf.boardBonusEnabled !== undefined ? Boolean(bConf.boardBonusEnabled) : defaultData.allRegularDone) ? 100 : 0;
  }

  // Week 9 (Auction Week) in SFL does not award Chapter Tickets for Bounties or Chores
  const regularBountiesTix = isAuctionWeek ? 0 : (bConf.regularEnabled !== false ? regularTixVal : 0);
  const animalBountiesTix = isAuctionWeek ? 0 : (bConf.animalEnabled !== false ? animalTixVal : 0);
  if (isAuctionWeek) boardBonusTix = 0;
  const bountiesTix = isAuctionWeek ? 0 : (regularBountiesTix + boardBonusTix + animalBountiesTix);

  // Chores calculations (User direct input for weekly chores; 0 Chapter Tickets during Week 9 Auction Week)
  const cConf = config.chores || DEFAULT_PLANNER_TEMPLATE.chores;
  const choreTixVal = (cConf.choresTix !== undefined && cConf.choresTix !== null && cConf.choresTix !== '')
    ? Math.max(0, parseInt(cConf.choresTix, 10) || 0)
    : (cConf.customTix !== undefined ? Math.max(0, parseInt(cConf.customTix, 10) || 0) : 7);
  const choresTix = (!isAuctionWeek && cConf.enabled !== false) ? choreTixVal : 0;

  // Chapter Track Tickets calculations (One-Time Milestone, does NOT repeat weekly)
  const trackEnabled = cConf.trackEnabled !== false;
  const trackTixVal = (cConf.trackTix !== undefined && cConf.trackTix !== null && cConf.trackTix !== '')
    ? Math.max(0, parseInt(cConf.trackTix, 10) || 0)
    : 0;
  const trackTix = trackEnabled ? trackTixVal : 0;

  // Logins calculations (Week 1 has 8 days for daily logins)
  const lConf = config.logins || DEFAULT_PLANNER_TEMPLATE.logins;
  const rawLoginDays = parseInt(lConf.daysPerWeek, 10);
  const isDailyLogin = isNaN(rawLoginDays) || rawLoginDays >= 7;
  const loginsDays = isWeek1 && isDailyLogin ? 8 : Math.max(0, Math.min(weekDays, rawLoginDays || 7));
  const loginsTix = lConf.enabled !== false ? loginsDays : 0;

  // Total weekly routine strictly excludes one-time track tickets because track tickets do NOT repeat weekly
  const totalWeeklyTix = delivTix + bountiesTix + choresTix + loginsTix;

  const delivPts = delivTix * TRACK_POINTS_RATES.delivery;
  const bountiesPts = bountiesTix * TRACK_POINTS_RATES.bounty;
  const choresPts = choresTix * TRACK_POINTS_RATES.chore;
  const totalWeeklyPts = delivPts + bountiesPts + choresPts;

  return {
    weekNum,
    isOverride: isWeekOverride,
    isAuctionWeek,
    delivTix,
    doubleBonusTix,
    delivPts,
    bountiesPts,
    choresPts,
    totalWeeklyPts,
    bountiesBreakdown: {
      regularEnabled: !isAuctionWeek && bConf.regularEnabled !== false,
      regularTix: regularBountiesTix,
      regularInputVal: isAuctionWeek ? 0 : regularTixVal,
      boardBonusEnabled: !isAuctionWeek && Boolean(boardBonusTix > 0),
      boardBonusTix,
      animalEnabled: !isAuctionWeek && bConf.animalEnabled !== false,
      animalTix: animalBountiesTix,
      animalInputVal: isAuctionWeek ? 0 : animalTixVal,
      totalBountiesTix: bountiesTix,
      tiles: bConf.tiles || {}
    },
    choresBreakdown: {
      enabled: !isAuctionWeek && cConf.enabled !== false,
      choresTix,
      choreInputVal: isAuctionWeek ? 0 : choreTixVal,
      trackEnabled,
      trackTix,
      trackInputVal: trackTixVal
    },
    trackTix,
    loginsBreakdown: {
      enabled: lConf.enabled !== false,
      daysPerWeek: parseInt(lConf.daysPerWeek, 10) || 7,
      loginsTix
    },
    bountiesTix,
    choresTix,
    loginsTix,
    stackedTix,
    mondayStackedDeliveries: hasStackedRollover,
    totalWeeklyTix,
    npcBreakdown,
    config
  };
}

// ---------------------------------------------------------------------------
// Projection Calculation Engine
// ---------------------------------------------------------------------------

export function calculateProjections(displayItems, currentMondayKey, targetGoal, targetWeeks, externalActuals = {}) {
  _lastProjectionInput = { displayItems, currentMondayKey, targetGoal, targetWeeks, externalActuals };

  let actualTrackTix = externalActuals ? externalActuals.trackTickets : undefined;
  let actualLoginTix = externalActuals ? externalActuals.loginTickets : undefined;
  let actualChapterPoints = externalActuals ? externalActuals.chapterPoints : undefined;

  if (actualTrackTix === undefined && typeof document !== 'undefined') {
    const el = document.getElementById('trackTicketsInput');
    actualTrackTix = parseInt(el?.value, 10) || 0;
  }
  if (actualLoginTix === undefined && typeof document !== 'undefined') {
    const el = document.getElementById('dailyLoginCount');
    actualLoginTix = parseInt(el?.value, 10) || 0;
  }
  if (actualChapterPoints === undefined) {
    actualChapterPoints = state.globalData?.chapterPoints ?? state.currentVaultData?.chapterPoints ?? 0;
  }
  actualTrackTix = Math.max(0, parseInt(actualTrackTix, 10) || 0);
  actualLoginTix = Math.max(0, parseInt(actualLoginTix, 10) || 0);
  actualChapterPoints = Math.max(0, Math.round(Number(actualChapterPoints) || 0));

  function getItemTrackedPoints(item) {
    if (!item) return 0;
    return calculatePointsFromTickets({
      delivTix: item.delivTix || 0,
      bountiesTix: (item.bountyTix || 0) + (item.animalBountyTix || 0),
      choresTix: item.choreTix || 0
    });
  }

  const currentIndex = displayItems.findIndex(d => d.isCurrent);
  const nowMs = Date.now();
  const isPreSeason = (currentIndex === -1) && (nowMs < BASE_EPOCH.getTime());

  let elapsedWeeks = 0;
  let taskEarned = 0;
  let trackedPointsEarned = 0;
  let daysPassedInWeek = 0;

  const W2_START_MS = new Date('2026-11-16T00:00:00.000Z').getTime();
  const SEASON_END_MS = new Date('2027-02-01T00:00:00.000Z').getTime();
  const AUCTION_END_MS = new Date('2027-01-11T00:00:00.000Z').getTime();

  if (isPreSeason) {
    elapsedWeeks = 0;
    daysPassedInWeek = 0;
    taskEarned = displayItems.reduce((s, d) => s + (d.tickets || 0), 0);
    trackedPointsEarned = displayItems.reduce((s, d) => s + getItemTrackedPoints(d), 0);
  } else if (currentIndex !== -1) {
    const isW1 = (currentIndex === 0);
    const daysInThisWeek = isW1 ? 8 : 7;
    const currentMonMs = new Date(currentMondayKey + 'T00:00:00.000Z').getTime();
    const weekStartMs = isW1 ? BASE_EPOCH.getTime() : currentMonMs;
    daysPassedInWeek = Math.max(0.2, Math.min(daysInThisWeek, (nowMs - weekStartMs) / (24 * 60 * 60 * 1000)));
    elapsedWeeks = currentIndex + (daysPassedInWeek / daysInThisWeek);
    taskEarned = displayItems.slice(0, currentIndex + 1).reduce((s, d) => s + (d.tickets || 0), 0);
    trackedPointsEarned = displayItems.slice(0, currentIndex + 1).reduce((s, d) => s + getItemTrackedPoints(d), 0);
  } else {
    const diffAfterW1 = Math.max(0, (nowMs - W2_START_MS) / (24 * 60 * 60 * 1000));
    elapsedWeeks = Math.min(TOTAL_CHAPTER_WEEKS, 1 + (diffAfterW1 / 7));
    taskEarned = displayItems.reduce((s, d) => s + (d.tickets || 0), 0);
    trackedPointsEarned = displayItems.reduce((s, d) => s + getItemTrackedPoints(d), 0);
  }

  // Total tickets earned so far strictly includes task tickets + actual login tickets + actual track tickets
  const totalEarned = taskEarned + actualLoginTix + actualTrackTix;
  // Recurring weekly tickets exclude one-time Chapter Track milestone rewards
  const recurringEarned = taskEarned + actualLoginTix;
  // Baseline points start from live synced chapterPoints when available, else derived tracked points
  const totalPointsEarned = actualChapterPoints > 0 ? actualChapterPoints : trackedPointsEarned;
  const activeTrackConfig = getActiveChapterTrackConfig();
  const currentTrackProgress = getTrackProgressFromPoints(totalPointsEarned);

  const activeWeekNum = isPreSeason ? 0 : (currentIndex !== -1 ? (currentIndex + 1) : Math.min(TOTAL_CHAPTER_WEEKS, Math.floor(elapsedWeeks) + 1));
  const weeksRemaining12 = Math.max(0, TOTAL_CHAPTER_WEEKS - elapsedWeeks);
  const weeksRemainingAuction = Math.max(0, AUCTION_WEEK - elapsedWeeks);
  const daysRemaining12 = Math.max(0, (SEASON_END_MS - nowMs) / (24 * 60 * 60 * 1000));
  const daysRemainingAuction = Math.max(0, (AUCTION_END_MS - nowMs) / (24 * 60 * 60 * 1000));

  const vipBonus = (typeof document !== 'undefined' && typeof getActiveVipBonus === 'function') ? getActiveVipBonus() : 0;
  const boostCount = (typeof document !== 'undefined' && typeof getActiveBoostCount === 'function') ? getActiveBoostCount() : 0;
  const template = getPlannerTemplate();
  const overrides = getPlannerOverrides();

  const templatePlan = calculateWeekNpcPlan('template', template, overrides, vipBonus, boostCount);
  const pPlanned = templatePlan.totalWeeklyTix;
  const pPlannedPts = templatePlan.totalWeeklyPts;

  // Track tickets planned in Chores section (one-time chapter milestone)
  const isTrackEnabled = templatePlan.choresBreakdown.trackEnabled !== false;
  const plannedTrackTix = isTrackEnabled ? templatePlan.trackTix : 0;
  const effectiveTotalTrack = isTrackEnabled ? Math.max(actualTrackTix, plannedTrackTix) : actualTrackTix;
  const pendingTrackTix = Math.max(0, effectiveTotalTrack - actualTrackTix);

  // Completed weeks available for Current Pace (read-only from displayItems)
  const currentPaceAvailableWeeks = [];
  const searchEndIdx = currentIndex > 0 ? currentIndex - 1 : (currentIndex === -1 ? displayItems.length - 1 : -1);
  for (let i = 0; i <= searchEndIdx; i++) {
    const candidate = displayItems[i];
    if (!candidate || (!candidate.hasData && !(candidate.tickets > 0))) continue;
    const prevDeliv = Math.max(0, Number(candidate.delivTix) || 0);
    const prevBounties = Math.max(0, (Number(candidate.bountyTix) || 0) + (Number(candidate.animalBountyTix) || 0));
    const prevChores = Math.max(0, Number(candidate.choreTix) || 0);
    if (prevDeliv + prevBounties + prevChores > 0) {
      const prevLogin = 7;
      currentPaceAvailableWeeks.push({
        weekNum: i + 1,
        label: candidate.label || `W${i + 1}`,
        delivTix: prevDeliv,
        bountiesTix: prevBounties,
        choresTix: prevChores,
        loginsTix: prevLogin,
        totalWeeklyTix: prevDeliv + prevBounties + prevChores + prevLogin,
        totalWeeklyPts: calculatePointsFromTickets({
          delivTix: prevDeliv,
          bountiesTix: prevBounties,
          choresTix: prevChores
        })
      });
    }
  }

  let currentPaceSource = null;
  if (currentPaceAvailableWeeks.length > 0) {
    const matchedWeek = _currentPaceWeek !== null
      ? currentPaceAvailableWeeks.find(w => w.weekNum === _currentPaceWeek)
      : null;
    currentPaceSource = matchedWeek || currentPaceAvailableWeeks[currentPaceAvailableWeeks.length - 1];
  }

  function getCurrentPaceForWeek(weekNum) {
    if (!currentPaceSource) return null;
    const isAuctionWeek = Number(weekNum) === AUCTION_WEEK;
    const delivTix = currentPaceSource.delivTix;
    const bountiesTix = isAuctionWeek ? 0 : currentPaceSource.bountiesTix;
    const choresTix = isAuctionWeek ? 0 : currentPaceSource.choresTix;
    const loginsTix = currentPaceSource.loginsTix;
    return {
      totalWeeklyTix: delivTix + bountiesTix + choresTix + loginsTix,
      loginsTix,
      totalWeeklyPts: calculatePointsFromTickets({ delivTix, bountiesTix, choresTix })
    };
  }

  const pCurrent = currentPaceSource
    ? currentPaceSource.totalWeeklyTix
    : (elapsedWeeks > 0 && recurringEarned > 0 ? recurringEarned / elapsedWeeks : 0);
  const pCurrentPts = currentPaceSource
    ? currentPaceSource.totalWeeklyPts
    : (elapsedWeeks > 0 && totalPointsEarned > 0 ? totalPointsEarned / elapsedWeeks : 0);
  const safeTargetWeeks = Math.max(1, Math.min(12, parseInt(targetWeeks, 10) || 12));
  const pTarget = targetGoal > 0 && safeTargetWeeks > 0 ? targetGoal / safeTargetWeeks : 0;
  const pCustom = _customPace > 0 ? _customPace : (pPlanned > 0 ? pPlanned : pCurrent);

  const plannedPtsPerTix = pPlanned > 0
    ? (pPlannedPts / pPlanned)
    : (totalEarned > 0 ? (totalPointsEarned / totalEarned) : 0);
  const pTargetPts = pTarget * plannedPtsPerTix;
  const pCustomPts = pCustom * plannedPtsPerTix;

  if (_customPace === 0 && pPlanned > 0) {
    _customPace = Math.round(pPlanned);
  }

  const goalAtAuctionWeek = targetGoal > 0 ? Math.round((targetGoal * AUCTION_WEEK) / TOTAL_CHAPTER_WEEKS) : 0;

  function buildMilestone(pace, pacePts, milestoneWeek, milestoneDaysRemaining, milestoneGoal) {
    const remainingWeeks = Math.max(0, milestoneWeek - elapsedWeeks);
    const projected = Math.round(totalEarned + pace * remainingWeeks + pendingTrackTix);
    const gapVsGoal = projected - milestoneGoal;
    const dailyRequired = milestoneDaysRemaining > 0.1
      ? Math.max(0, Math.ceil((milestoneGoal - totalEarned - pendingTrackTix) / milestoneDaysRemaining))
      : 0;
    const projectedPoints = Math.round(totalPointsEarned + pacePts * remainingWeeks);
    const trackProgress = getTrackProgressFromPoints(projectedPoints);
    return { projected, gapVsGoal, dailyRequired, projectedPoints, trackProgress };
  }

  function buildMilestoneFromWeekFn(milestoneWeek, milestoneGoal, getWeekFn) {
    let projected = totalEarned + pendingTrackTix;
    let projectedPoints = totalPointsEarned;

    if (activeWeekNum <= milestoneWeek) {
      const curPlan = getWeekFn(activeWeekNum);
      const totalDaysInCurWeek = activeWeekNum === 1 ? 8 : 7;
      const remainingDaysInWeek = Math.max(0, totalDaysInCurWeek - daysPassedInWeek);
      const remainingCurWeekTix = Math.round((curPlan.totalWeeklyTix / totalDaysInCurWeek) * remainingDaysInWeek);
      const remainingCurWeekPts = Math.round((curPlan.totalWeeklyPts / totalDaysInCurWeek) * remainingDaysInWeek);
      projected += remainingCurWeekTix;
      projectedPoints += remainingCurWeekPts;
    }

    for (let w = activeWeekNum + 1; w <= milestoneWeek; w++) {
      const wkPlan = getWeekFn(w);
      projected += wkPlan.totalWeeklyTix;
      projectedPoints += wkPlan.totalWeeklyPts;
    }

    const milestoneEndMs = milestoneWeek === AUCTION_WEEK ? AUCTION_END_MS : SEASON_END_MS;
    const daysRemaining = Math.max(0, (milestoneEndMs - nowMs) / (24 * 60 * 60 * 1000));
    const gapVsGoal = projected - milestoneGoal;
    const dailyRequired = daysRemaining > 0.1
      ? Math.max(0, Math.ceil((milestoneGoal - totalEarned - pendingTrackTix) / daysRemaining))
      : 0;
    const trackProgress = getTrackProgressFromPoints(projectedPoints);

    return { projected, gapVsGoal, dailyRequired, projectedPoints, trackProgress };
  }

  function buildPlannedMilestone(milestoneWeek, milestoneGoal) {
    return buildMilestoneFromWeekFn(
      milestoneWeek,
      milestoneGoal,
      (w) => calculateWeekNpcPlan(w, template, overrides, vipBonus, boostCount)
    );
  }

  const plannedAuctionMilestone = buildPlannedMilestone(AUCTION_WEEK, goalAtAuctionWeek);
  const currentAuctionMilestone = currentPaceSource
    ? buildMilestoneFromWeekFn(AUCTION_WEEK, goalAtAuctionWeek, getCurrentPaceForWeek)
    : buildMilestone(pCurrent, pCurrentPts, AUCTION_WEEK, daysRemainingAuction, goalAtAuctionWeek);
  const currentWeek12Milestone = currentPaceSource
    ? buildMilestoneFromWeekFn(TOTAL_CHAPTER_WEEKS, targetGoal, getCurrentPaceForWeek)
    : buildMilestone(pCurrent, pCurrentPts, TOTAL_CHAPTER_WEEKS, daysRemaining12, targetGoal);
  const targetAuctionMilestone = buildMilestone(pTarget, pTargetPts, AUCTION_WEEK, daysRemainingAuction, goalAtAuctionWeek);
  const customAuctionMilestone = buildMilestone(pCustom, pCustomPts, AUCTION_WEEK, daysRemainingAuction, goalAtAuctionWeek);

  const scenarios = {
    planned: {
      pace: pPlanned,
      pacePts: pPlannedPts,
      auctionWeek: plannedAuctionMilestone,
      week9: plannedAuctionMilestone,
      week8: plannedAuctionMilestone,
      week12: buildPlannedMilestone(TOTAL_CHAPTER_WEEKS, targetGoal)
    },
    current: {
      pace: pCurrent,
      pacePts: pCurrentPts,
      auctionWeek: currentAuctionMilestone,
      week9: currentAuctionMilestone,
      week8: currentAuctionMilestone,
      week12: currentWeek12Milestone
    },
    target: {
      pace: pTarget,
      pacePts: pTargetPts,
      auctionWeek: targetAuctionMilestone,
      week9: targetAuctionMilestone,
      week8: targetAuctionMilestone,
      week12: buildMilestone(pTarget, pTargetPts, TOTAL_CHAPTER_WEEKS, daysRemaining12, targetGoal)
    },
    custom: {
      pace: pCustom,
      pacePts: pCustomPts,
      auctionWeek: customAuctionMilestone,
      week9: customAuctionMilestone,
      week8: customAuctionMilestone,
      week12: buildMilestone(pCustom, pCustomPts, TOTAL_CHAPTER_WEEKS, daysRemaining12, targetGoal)
    }
  };

  const activePace = scenarios[_activeScenario]?.pace ?? pPlanned;
  const activePacePts = scenarios[_activeScenario]?.pacePts ?? pPlannedPts;

  function estimateGoalDate(pace) {
    const effectiveEarned = totalEarned + pendingTrackTix;
    if (pace <= 0 || effectiveEarned >= targetGoal) return null;
    const weeksToGoal = elapsedWeeks + (targetGoal - effectiveEarned) / pace;
    const msToGoal = weeksToGoal * 7 * 24 * 60 * 60 * 1000;
    const goalDate = new Date(BASE_EPOCH.getTime() + msToGoal);
    const weekNum = Math.ceil(weeksToGoal);
    const isAfterWeek12 = weeksToGoal > TOTAL_CHAPTER_WEEKS;
    return {
      date: goalDate,
      weekNum,
      isAfterWeek12,
      label: goalDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    };
  }

  function distributeActualLogins(totalLogins, curIdx, totalWeeks) {
    const result = Array(totalWeeks).fill(0);
    let remaining = totalLogins;
    const maxIdx = curIdx >= 0 ? curIdx : 0;
    for (let i = 0; i <= maxIdx; i++) {
      if (i < maxIdx) {
        const take = Math.min(7, remaining);
        result[i] = take;
        remaining -= take;
      } else {
        result[i] = Math.max(0, remaining);
        remaining = 0;
      }
    }
    return result;
  }

  function buildRoadmap(pace, pacePts, isPlannedMode) {
    const loginDist = distributeActualLogins(actualLoginTix, currentIndex, TOTAL_CHAPTER_WEEKS);
    let cumulative = 0;
    let cumulativePts = 0;

    return Array.from({ length: TOTAL_CHAPTER_WEEKS }, (_, i) => {
      const weekNum = i + 1;
      const item = displayItems[i];
      const isPast = item
        ? (!item.isCurrent && (item.hasData || (currentIndex !== -1 && i < currentIndex)))
        : false;
      const isCurrent = item ? item.isCurrent : false;
      const actualTasks = item ? (item.tickets || 0) : 0;

      if (isPast) {
        const weekLogins = loginDist[i] || 0;
        const weekVal = actualTasks + weekLogins;
        cumulative += weekVal;
        const pts = getItemTrackedPoints(item);
        cumulativePts += pts;
        const trackLvl = getTrackProgressFromPoints(cumulativePts).level;
        return {
          weekNum,
          value: weekVal,
          cumulative,
          pts,
          cumulativePts,
          trackLvl,
          type: 'actual',
          taskTix: actualTasks,
          loginTix: weekLogins,
          trackBonus: 0,
          stackedBonus: 0
        };
      } else if (isCurrent) {
        const weekLogins = loginDist[i] || 0;
        // The active week incorporates current task actuals, login actuals, AND track tickets
        const trackBonus = effectiveTotalTrack;
        const weekVal = actualTasks + weekLogins + trackBonus;
        cumulative += weekVal;
        const pts = getItemTrackedPoints(item);
        const trackedCumulPts = cumulativePts + pts;
        cumulativePts = actualChapterPoints > 0 ? actualChapterPoints : trackedCumulPts;
        const trackLvl = getTrackProgressFromPoints(cumulativePts).level;

        // Remaining projection for the live week (matches top milestone cards)
        const isCurrentWeekSource = !isPlannedMode && _activeScenario === 'current' && Boolean(currentPaceSource);
        const curPlan = isPlannedMode
          ? calculateWeekNpcPlan(weekNum, template, overrides, vipBonus, boostCount)
          : (isCurrentWeekSource ? getCurrentPaceForWeek(weekNum) : null);
        const totalDaysInCurWeek = weekNum === 1 ? 8 : 7;
        const remainingDaysInWeek = Math.max(0, totalDaysInCurWeek - daysPassedInWeek);
        const projectedRemainingTix = curPlan
          ? Math.round((curPlan.totalWeeklyTix / totalDaysInCurWeek) * remainingDaysInWeek)
          : Math.round((pace / totalDaysInCurWeek) * remainingDaysInWeek);
        const projectedRemainingPts = curPlan
          ? Math.round((curPlan.totalWeeklyPts / totalDaysInCurWeek) * remainingDaysInWeek)
          : Math.round((pacePts / totalDaysInCurWeek) * remainingDaysInWeek);

        const liveRow = {
          weekNum,
          value: weekVal,
          cumulative,
          pts,
          cumulativePts,
          trackLvl,
          inGameSyncPts: actualChapterPoints > 0 ? actualChapterPoints : null,
          type: 'current',
          taskTix: actualTasks,
          loginTix: weekLogins,
          trackBonus,
          stackedBonus: 0,
          projectedRemainingTix,
          projectedRemainingPts,
          projectedWeekTotal: weekVal + projectedRemainingTix
        };

        // Carry the live week's remaining projection forward into future rows so
        // Roadmap W9 / W12 match the top milestone cards exactly.
        cumulative += projectedRemainingTix;
        cumulativePts += projectedRemainingPts;

        return liveRow;
      } else {
        const isCurrentWeekSource = !isPlannedMode && _activeScenario === 'current' && Boolean(currentPaceSource);
        const weekPlan = isPlannedMode
          ? calculateWeekNpcPlan(weekNum, template, overrides, vipBonus, boostCount)
          : (isCurrentWeekSource ? getCurrentPaceForWeek(weekNum) : null);
        const weekTix = weekPlan
          ? weekPlan.totalWeeklyTix
          : Math.round(pace);
        const loginTix = weekPlan
          ? weekPlan.loginsTix
          : Math.min(7, Math.round(templatePlan.loginsTix || 7));
        const trackBonus = (weekNum === 1 && (currentIndex === -1 || isPreSeason)) ? effectiveTotalTrack : 0;
        const stackedBonus = (weekNum === 1 && isPlannedMode) ? (weekPlan?.stackedTix || 0) : 0;
        const weekVal = weekTix + trackBonus;
        cumulative += weekVal;
        const pts = weekPlan ? weekPlan.totalWeeklyPts : Math.round(pacePts);
        cumulativePts += pts;
        const trackLvl = getTrackProgressFromPoints(cumulativePts).level;
        return {
          weekNum,
          value: weekVal,
          cumulative,
          pts,
          cumulativePts,
          trackLvl,
          type: 'projected',
          taskTix: weekTix - loginTix,
          loginTix,
          trackBonus,
          stackedBonus
        };
      }
    });
  }

  const isPlannedMode = _activeScenario === 'planned';

  return {
    totalEarned,
    taskEarned,
    actualLoginTix,
    actualTrackTix,
    actualChapterPoints,
    trackedPointsEarned,
    totalPointsEarned,
    currentTrackProgress,
    activeTrackConfig,
    effectiveTotalTrack,
    pendingTrackTix,
    elapsedWeeks,
    activeWeekNum,
    goalAtAuctionWeek,
    goalAtWeek9: goalAtAuctionWeek,
    goalAtWeek8: goalAtAuctionWeek,
    targetGoal,
    scenarios,
    activeScenario: _activeScenario,
    activePace,
    activePacePts,
    currentPaceSource,
    currentPaceAvailableWeeks,
    customPace: _customPace,
    goalDate: estimateGoalDate(activePace),
    roadmap: buildRoadmap(activePace, activePacePts, isPlannedMode),
    planner: {
      template,
      overrides,
      selectedWeek: _plannerSelectedWeek,
      sectionTab: _plannerSectionTab,
      activePlan: calculateWeekNpcPlan(_plannerSelectedWeek, template, overrides, vipBonus, boostCount),
      vipBonus,
      boostCount
    }
  };
}

// ---------------------------------------------------------------------------
// Interactive Controller Actions
// ---------------------------------------------------------------------------

export function setProjectionScenario(mode, customValue) {
  _activeScenario = mode;
  if (mode === 'custom' && customValue !== undefined && customValue !== null) {
    const parsed = parseFloat(customValue);
    if (!isNaN(parsed) && parsed >= 0) {
      _customPace = parsed;
    }
  }
  reRenderProjections();
}

export function setCurrentPaceWeek(weekVal) {
  const parsed = parseInt(weekVal, 10);
  _currentPaceWeek = (!isNaN(parsed) && parsed >= 1 && parsed <= TOTAL_CHAPTER_WEEKS) ? parsed : null;
  reRenderProjections();
}

export function setPlannerOverrideWeek(weekVal) {
  _plannerSelectedWeek = weekVal === 'template' ? 'template' : parseInt(weekVal, 10);
  reRenderProjections();
}

export function setPlannerSectionTab(tab) {
  _plannerSectionTab = tab;
  reRenderProjections();
}

export function setPlannerExpanded(isOpen) {
  _plannerExpanded = Boolean(isOpen);
}

export function togglePlannerNpc(npcId, weekVal) {
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    if (!t.npcs[npcId]) t.npcs[npcId] = { enabled: false, daysPerWeek: 7, doubleDelivery: true };
    t.npcs[npcId].enabled = !t.npcs[npcId].enabled;
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    if (!ov[w].npcs[npcId]) ov[w].npcs[npcId] = { enabled: false, daysPerWeek: 7, doubleDelivery: true };
    ov[w].npcs[npcId].enabled = !ov[w].npcs[npcId].enabled;
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function togglePlannerNpcDouble(npcId, weekVal) {
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    if (!t.npcs[npcId]) t.npcs[npcId] = { enabled: true, daysPerWeek: 7, doubleDelivery: false };
    const cur = t.npcs[npcId].doubleDelivery !== undefined ? t.npcs[npcId].doubleDelivery : true;
    t.npcs[npcId].doubleDelivery = !cur;
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    if (!ov[w].npcs[npcId]) ov[w].npcs[npcId] = { enabled: true, daysPerWeek: 7, doubleDelivery: false };
    const cur = ov[w].npcs[npcId].doubleDelivery !== undefined ? ov[w].npcs[npcId].doubleDelivery : true;
    ov[w].npcs[npcId].doubleDelivery = !cur;
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function toggleAllNpcDouble(enableAll, weekVal) {
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    CORE_CHAPTER_NPCS.forEach(npc => {
      if (!t.npcs[npc.id]) t.npcs[npc.id] = { enabled: false, daysPerWeek: 7, doubleDelivery: false };
      t.npcs[npc.id].doubleDelivery = Boolean(enableAll);
    });
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    CORE_CHAPTER_NPCS.forEach(npc => {
      if (!ov[w].npcs[npc.id]) ov[w].npcs[npc.id] = { enabled: false, daysPerWeek: 7, doubleDelivery: false };
      ov[w].npcs[npc.id].doubleDelivery = Boolean(enableAll);
    });
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function setPlannerNpcDays(npcId, daysVal, weekVal) {
  const days = Math.max(1, Math.min(7, parseInt(daysVal, 10) || 7));
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    if (!t.npcs[npcId]) t.npcs[npcId] = { enabled: true, daysPerWeek: 7, doubleDelivery: true };
    t.npcs[npcId].daysPerWeek = days;
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    if (!ov[w].npcs[npcId]) ov[w].npcs[npcId] = { enabled: true, daysPerWeek: 7, doubleDelivery: true };
    ov[w].npcs[npcId].daysPerWeek = days;
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function togglePlannerDoubleDelivery(weekVal) {
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    t.doubleDeliveryDays = t.doubleDeliveryDays > 0 ? 0 : 1;
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    ov[w].doubleDeliveryDays = ov[w].doubleDeliveryDays > 0 ? 0 : 1;
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function togglePlannerStackedDeliveries(checked, weekVal) {
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    t.mondayStackedDeliveries = Boolean(checked);
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    ov[w].mondayStackedDeliveries = Boolean(checked);
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function togglePlannerBounty(field, weekVal) {
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    if (!t.bounties) t.bounties = { ...DEFAULT_PLANNER_TEMPLATE.bounties };
    t.bounties[field] = !t.bounties[field];
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    if (!ov[w].bounties) ov[w].bounties = { ...DEFAULT_PLANNER_TEMPLATE.bounties };
    ov[w].bounties[field] = !ov[w].bounties[field];
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function togglePlannerBountyTile(tileId, weekVal) {
  const isTemplate = weekVal === 'template' || !weekVal;
  const t = isTemplate ? getPlannerTemplate() : getPlannerOverrides();
  const target = isTemplate ? t : (t[parseInt(weekVal, 10)] || JSON.parse(JSON.stringify(getPlannerTemplate())));

  if (!target.bounties) target.bounties = { ...DEFAULT_PLANNER_TEMPLATE.bounties };

  if (!target.bounties.tiles || Object.keys(target.bounties.tiles).length === 0) {
    const allCards = getActiveBountyCards().cards;
    target.bounties.tiles = {};
    allCards.forEach(c => {
      target.bounties.tiles[c.id] = (c.id === tileId) ? false : true;
    });
  } else {
    const curVal = target.bounties.tiles[tileId] !== undefined ? Boolean(target.bounties.tiles[tileId]) : true;
    target.bounties.tiles[tileId] = !curVal;
  }

  const recalculated = getActiveBountyCards(target.bounties.tiles);
  target.bounties.regularTix = recalculated.regularTix;
  target.bounties.animalTix = recalculated.animalTix;
  target.bounties.boardBonusEnabled = recalculated.allRegularDone;

  if (isTemplate) {
    savePlannerTemplate(target);
  } else {
    const w = parseInt(weekVal, 10);
    t[w] = target;
    savePlannerOverrides(t);
  }
  reRenderProjections();
}

export function toggleAllPlannerBountyTiles(enableAll, weekVal) {
  const isTemplate = weekVal === 'template' || !weekVal;
  const t = isTemplate ? getPlannerTemplate() : getPlannerOverrides();
  const target = isTemplate ? t : (t[parseInt(weekVal, 10)] || JSON.parse(JSON.stringify(getPlannerTemplate())));

  if (!target.bounties) target.bounties = { ...DEFAULT_PLANNER_TEMPLATE.bounties };

  const allCards = getActiveBountyCards().cards;
  target.bounties.tiles = {};
  allCards.forEach(c => {
    target.bounties.tiles[c.id] = Boolean(enableAll);
  });

  const recalculated = getActiveBountyCards(target.bounties.tiles);
  target.bounties.regularTix = recalculated.regularTix;
  target.bounties.animalTix = recalculated.animalTix;
  target.bounties.boardBonusEnabled = recalculated.allRegularDone;

  if (isTemplate) {
    savePlannerTemplate(target);
  } else {
    const w = parseInt(weekVal, 10);
    t[w] = target;
    savePlannerOverrides(t);
  }
  reRenderProjections();
}

export function setPlannerRegularBountyTix(val, weekVal) {
  const parsed = Math.max(0, parseInt(val, 10) || 0);
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    if (!t.bounties) t.bounties = { ...DEFAULT_PLANNER_TEMPLATE.bounties };
    t.bounties.regularTix = parsed;
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    if (!ov[w].bounties) ov[w].bounties = { ...DEFAULT_PLANNER_TEMPLATE.bounties };
    ov[w].bounties.regularTix = parsed;
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function setPlannerAnimalBountyTix(val, weekVal) {
  const parsed = Math.max(0, parseInt(val, 10) || 0);
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    if (!t.bounties) t.bounties = { ...DEFAULT_PLANNER_TEMPLATE.bounties };
    t.bounties.animalTix = parsed;
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    if (!ov[w].bounties) ov[w].bounties = { ...DEFAULT_PLANNER_TEMPLATE.bounties };
    ov[w].bounties.animalTix = parsed;
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function setPlannerBountyCount(field, val, weekVal) {
  if (field === 'animalCount') return setPlannerAnimalBountyTix(val, weekVal);
  return setPlannerRegularBountyTix(val, weekVal);
}

export function setPlannerBountyCustomTix(val, weekVal) {
  return setPlannerRegularBountyTix(val, weekVal);
}

export function togglePlannerBountyCustom(weekVal) {
  reRenderProjections();
}

export function togglePlannerChore(weekVal) {
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    if (!t.chores) t.chores = { ...DEFAULT_PLANNER_TEMPLATE.chores };
    t.chores.enabled = !t.chores.enabled;
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    if (!ov[w].chores) ov[w].chores = { ...DEFAULT_PLANNER_TEMPLATE.chores };
    ov[w].chores.enabled = !ov[w].chores.enabled;
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function setPlannerChoreTix(val, weekVal) {
  const parsed = Math.max(0, parseInt(val, 10) || 0);
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    if (!t.chores) t.chores = { ...DEFAULT_PLANNER_TEMPLATE.chores };
    t.chores.choresTix = parsed;
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    if (!ov[w].chores) ov[w].chores = { ...DEFAULT_PLANNER_TEMPLATE.chores };
    ov[w].chores.choresTix = parsed;
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function togglePlannerTrack(weekVal) {
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    if (!t.chores) t.chores = { ...DEFAULT_PLANNER_TEMPLATE.chores };
    t.chores.trackEnabled = t.chores.trackEnabled !== false ? false : true;
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    if (!ov[w].chores) ov[w].chores = { ...DEFAULT_PLANNER_TEMPLATE.chores };
    ov[w].chores.trackEnabled = ov[w].chores.trackEnabled !== false ? false : true;
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function setPlannerTrackTix(val, weekVal) {
  const parsed = Math.max(0, parseInt(val, 10) || 0);
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    if (!t.chores) t.chores = { ...DEFAULT_PLANNER_TEMPLATE.chores };
    t.chores.trackTix = parsed;
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    if (!ov[w].chores) ov[w].chores = { ...DEFAULT_PLANNER_TEMPLATE.chores };
    ov[w].chores.trackTix = parsed;
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function setPlannerChoreCount(val, weekVal) {
  return setPlannerChoreTix(val, weekVal);
}

export function setPlannerChoreCustomTix(val, weekVal) {
  return setPlannerChoreTix(val, weekVal);
}

export function togglePlannerChoreCustom(weekVal) {
  reRenderProjections();
}

export function togglePlannerLogin(weekVal) {
  const isTemplate = weekVal === 'template' || !weekVal;
  if (isTemplate) {
    const t = getPlannerTemplate();
    if (!t.logins) t.logins = { ...DEFAULT_PLANNER_TEMPLATE.logins };
    t.logins.enabled = !t.logins.enabled;
    savePlannerTemplate(t);
  } else {
    const w = parseInt(weekVal, 10);
    const ov = getPlannerOverrides();
    if (!ov[w]) ov[w] = JSON.parse(JSON.stringify(getPlannerTemplate()));
    if (!ov[w].logins) ov[w].logins = { ...DEFAULT_PLANNER_TEMPLATE.logins };
    ov[w].logins.enabled = !ov[w].logins.enabled;
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

export function resetPlannerOverride(weekVal) {
  const w = parseInt(weekVal, 10);
  const ov = getPlannerOverrides();
  if (ov[w]) {
    delete ov[w];
    savePlannerOverrides(ov);
  }
  reRenderProjections();
}

function reRenderProjections() {
  if (_lastProjectionInput) {
    const { displayItems, currentMondayKey, targetGoal, targetWeeks, externalActuals } = _lastProjectionInput;
    renderProjectionsView(
      calculateProjections(displayItems, currentMondayKey, targetGoal, targetWeeks, externalActuals)
    );
  }
}

// ---------------------------------------------------------------------------
// HTML Renderer
// ---------------------------------------------------------------------------

export function renderProjectionsView(proj) {
  if (typeof document === 'undefined') return;
  const container = document.getElementById('weeklyProjectionsContainer');
  if (!container) return;

  const isDark = document.body ? document.body.classList.contains('dark-mode') : false;
  const ticketIconHtml = renderChapterTicketIcon(14);

  function gapBadge(gap, dark) {
    if (gap > 0) {
      return `<span class="proj-gap-badge proj-gap-ahead${dark ? ' dark' : ''}">+${gap.toLocaleString()} Ahead 🎯</span>`;
    } else if (gap < 0) {
      return `<span class="proj-gap-badge proj-gap-behind${dark ? ' dark' : ''}">${gap.toLocaleString()} Behind ⚠️</span>`;
    }
    return `<span class="proj-gap-badge proj-gap-even${dark ? ' dark' : ''}">On Target ✓</span>`;
  }

  const activeMode = proj.activeScenario === 'current' ? 'current' : 'planned';
  const active = proj.scenarios[activeMode] || proj.scenarios.planned;
  const wAuction = active.auctionWeek || active.week9 || active.week8;
  const w12 = active.week12;
  const pace = active.pace;
  const pacePts = active.pacePts || 0;
  const dailyPace = pace > 0 ? Math.round(pace / 7) : 0;
  const trackName = escapeAttr(proj.activeTrackConfig?.name || 'Chapter');

  function renderTrackPtsPreview(milestone, dark) {
    const pts = Math.round(milestone?.projectedPoints || 0);
    const prog = milestone?.trackProgress;
    const lvlStr = prog
      ? `Lvl ${prog.level}/${prog.maxLevel}`
      : '';
    const titleStr = prog
      ? `${prog.chapterName} Track: ${pts.toLocaleString()} / ${prog.maxPoints.toLocaleString()} max pts${prog.nextLevelPoints ? ` (Next Lvl at ${prog.nextLevelPoints.toLocaleString()} pts)` : ' (Max Level Reached)'}`
      : 'Projected Chapter Track Points';
    return `<div class="proj-card-pts${dark ? ' dark' : ''}" title="${titleStr}">
      <span class="proj-card-pts-val">⭐ <strong>${pts.toLocaleString()}</strong> Track Pts</span>
      ${lvlStr ? `<span class="proj-track-lvl-badge${dark ? ' dark' : ''}">${lvlStr}</span>` : ''}
    </div>`;
  }

  function scenarioBtn(mode, label, paceVal) {
    const isActive = proj.activeScenario === mode;
    const paceStr = paceVal > 0 ? ` (${Math.round(paceVal)}/wk)` : '';
    return `<button
      class="scenario-pill${isActive ? ' active' : ''}${isDark ? ' dark' : ''}"
      onclick="setProjectionScenario('${mode}')"
    >${label}${paceStr}</button>`;
  }

  // Goal date banner
  let goalDateHtml = '';
  if (proj.totalEarned >= proj.targetGoal && proj.targetGoal > 0) {
    goalDateHtml = `<div class="proj-goal-date${isDark ? ' dark' : ''}">
      🎉 Chapter Goal Already Reached! (${proj.totalEarned.toLocaleString()} / ${proj.targetGoal.toLocaleString()} ${ticketIconHtml})
    </div>`;
  } else if (proj.goalDate && proj.goalDate.isAfterWeek12) {
    goalDateHtml = `<div class="proj-goal-date proj-goal-miss${isDark ? ' dark' : ''}">
      ⚠️ Can't reach goal (Predicted at Week ${proj.goalDate.weekNum} — after Week 12)
    </div>`;
  } else if (proj.goalDate) {
    goalDateHtml = `<div class="proj-goal-date${isDark ? ' dark' : ''}">
      📅 Predicted Goal Hit: <strong>${proj.goalDate.label}</strong>
      <span class="proj-goal-week-badge">Week ${proj.goalDate.weekNum}</span>
    </div>`;
  } else if (proj.targetGoal > 0) {
    goalDateHtml = `<div class="proj-goal-date proj-goal-miss${isDark ? ' dark' : ''}">
      ⚠️ Can't reach goal
    </div>`;
  }

  // Roadmap table rows
  const roadmapRows = proj.roadmap.map(row => {
    const isAuction = row.weekNum === AUCTION_WEEK;
    const isFinale = row.weekNum === TOTAL_CHAPTER_WEEKS;
    const typeLabel = row.type === 'actual' ? 'Actual' : row.type === 'current' ? 'Live' : 'Proj.';
    const typeClass = row.type === 'actual' ? 'roadmap-actual' : row.type === 'current' ? 'roadmap-current' : 'roadmap-proj';
    const milestoneHtml = isAuction
      ? `<span class="roadmap-milestone">🏁 Auction</span>`
      : isFinale
      ? `<span class="roadmap-milestone">🏆 Finale</span>`
      : '';
    const loginBadgeHtml = row.loginTix > 0
      ? `<span class="roadmap-login-badge" title="${row.loginTix} Daily Login Tickets">+${row.loginTix}🎁</span>`
      : '';
    const trackBadgeHtml = row.trackBonus > 0
      ? `<span class="roadmap-track-badge" title="Includes +${row.trackBonus} One-Time Chapter Track Tickets">+${row.trackBonus}🎟️</span>`
      : '';
    const stackedBadgeHtml = row.stackedBonus > 0
      ? `<span class="roadmap-stacked-badge" title="Includes +${row.stackedBonus} tickets from Monday Stacked Deliveries (Sunday Rollover)">+${row.stackedBonus}📦</span>`
      : '';
    const liveProjBadgeHtml = (row.type === 'current' && row.projectedRemainingTix > 0)
      ? `<span class="roadmap-live-proj-badge" title="Projected remaining for Live Week ${row.weekNum}: +${row.projectedRemainingTix.toLocaleString()} tix → ~${(row.projectedWeekTotal || row.value + row.projectedRemainingTix).toLocaleString()} week total">+${row.projectedRemainingTix.toLocaleString()} proj.</span>`
      : '';
    const liveCumulHtml = (row.type === 'current' && row.projectedRemainingTix > 0)
      ? `<div class="roadmap-live-proj-sub" title="Projected cumulative total at end of Week ${row.weekNum}">→ ~${(row.cumulative + row.projectedRemainingTix).toLocaleString()} proj.</div>`
      : '';
    const livePtsProjHtml = (row.type === 'current' && row.projectedRemainingPts > 0)
      ? `<span class="roadmap-live-proj-pts" title="Projected remaining Track Points for Week ${row.weekNum}"> (+${row.projectedRemainingPts.toLocaleString()} proj.)</span>`
      : '';
    const rowTitle = `Week ${row.weekNum}: Tasks: ${row.taskTix} | Logins: ${row.loginTix}${row.trackBonus > 0 ? ` | Track: ${row.trackBonus}` : ''}${row.stackedBonus > 0 ? ` | Stacked: ${row.stackedBonus}` : ''}${row.projectedRemainingTix > 0 ? ` | Live Proj: +${row.projectedRemainingTix}` : ''} | Track Pts: +${(row.pts || 0).toLocaleString()}`;
    const maxLvl = proj.activeTrackConfig?.milestones?.length || 60;
    const ptsTitle = `Weekly Track Points: +${(row.pts || 0).toLocaleString()}${row.projectedRemainingPts > 0 ? ` (+${row.projectedRemainingPts.toLocaleString()} proj.)` : ''} | Total: ${(row.cumulativePts || 0).toLocaleString()} pts (Lvl ${row.trackLvl || 0}/${maxLvl})${row.inGameSyncPts ? ` | Synced from SFL: ${row.inGameSyncPts.toLocaleString()} pts` : ''}`;
    const dateRangeStr = getWeekDateRange(row.weekNum);
    const dateRangeHtml = dateRangeStr ? `<span class="roadmap-date-sub" style="font-size:10px; font-weight:700; opacity:0.75; margin-left:auto;">${dateRangeStr}</span>` : '';
    return `<tr class="${isAuction || isFinale ? 'roadmap-highlight-row' : ''}${isDark ? ' dark' : ''}">
      <td class="roadmap-cell roadmap-week-cell">W${row.weekNum}${milestoneHtml}${dateRangeHtml}</td>
      <td class="roadmap-cell"><span class="roadmap-type-badge ${typeClass}">${typeLabel}</span></td>
      <td class="roadmap-cell roadmap-tix-cell" title="${rowTitle}">
        ${ticketIconHtml} ${row.value.toLocaleString()}
        ${loginBadgeHtml}
        ${trackBadgeHtml}
        ${stackedBadgeHtml}
        ${liveProjBadgeHtml}
      </td>
      <td class="roadmap-cell roadmap-cumul-cell">${row.cumulative.toLocaleString()} total${liveCumulHtml}</td>
      <td class="roadmap-cell roadmap-pts-cell" title="${ptsTitle}">
        <span class="roadmap-pts-add">+${(row.pts || 0).toLocaleString()}${livePtsProjHtml}</span>
        <span class="roadmap-pts-cumul">${(row.cumulativePts || 0).toLocaleString()} • Lvl ${row.trackLvl || 0}</span>
      </td>
    </tr>`;
  }).join('');

  // Planner Config Section
  const planner = proj.planner;
  const activePlan = planner.activePlan;
  const isOverride = activePlan.isOverride;
  const currentWeekVal = planner.selectedWeek;
  const activeSection = planner.sectionTab || 'deliveries';
  const doubleActive = Boolean(activePlan.config.doubleDeliveryDays > 0);
  const vipBonus = planner.vipBonus || 0;

  // Week Options for selector
  const weekOptions = [
    `<option value="template" ${currentWeekVal === 'template' ? 'selected' : ''}>Routine Template (All Remaining Weeks)</option>`
  ];
  for (let w = Math.max(1, proj.activeWeekNum); w <= TOTAL_CHAPTER_WEEKS; w++) {
    const hasOv = planner.overrides && planner.overrides[w];
    const dateRangeStr = getWeekDateRange(w);
    const dateSuffix = dateRangeStr ? ` (${dateRangeStr})` : '';
    const label = w === AUCTION_WEEK ? `Week ${w}${dateSuffix} — 🏁 Mega Auction Week` : w === TOTAL_CHAPTER_WEEKS ? `Week ${w}${dateSuffix} — 🏆 Finale Week` : `Week ${w}${dateSuffix}`;
    const badge = hasOv ? ' ⚙️ [Customized]' : '';
    weekOptions.push(`<option value="${w}" ${currentWeekVal === w ? 'selected' : ''}>${label}${badge}</option>`);
  }

  // 1. Deliveries HTML
  const npcRowsHtml = CORE_CHAPTER_NPCS.map(npc => {
    const item = activePlan.npcBreakdown[npc.id];
    const isChecked = item.enabled;
    const days = item.days;
    const yieldPerOrder = item.yieldPerOrder;
    const isDoubleTicked = item.isDoubleTicked;
    const totalTix = item.totalTix;
    const doubleBonus = item.doubleBonusTix;

    const isWk1 = currentWeekVal === 1 || currentWeekVal === '1';
    const daysList = isWk1 ? [8, 7, 6, 5, 4, 3, 2, 1] : [7, 6, 5, 4, 3, 2, 1];
    const daysOptions = daysList.map(d =>
      `<option value="${d}" ${days === d ? 'selected' : ''}>${isWk1 && d === 8 ? 'Daily (8x in Wk 1)' : (d === 7 ? 'Daily (7x/wk)' : `${d}x / week`)}</option>`
    ).join('');

    return `
      <div class="npc-planner-row ${isChecked ? 'active' : 'inactive'}${isDark ? ' dark' : ''}">
        <div class="npc-col-check">
          <input
            type="checkbox"
            id="planner_chk_${npc.id}"
            class="npc-planner-checkbox"
            ${isChecked ? 'checked' : ''}
            onchange="togglePlannerNpc('${npc.id}', '${currentWeekVal}')"
            title="Include ${npc.name} in weekly deliveries"
          />
        </div>
        <div class="npc-col-info">
          ${getNpcIconHtml(npc.name, { size: 28, className: 'npc-planner-avatar' })}
          <div class="npc-planner-name-wrap">
            <span class="npc-planner-name">${npc.name}</span>
            <span class="npc-planner-rate">${npc.baseTickets} base ${yieldPerOrder > npc.baseTickets ? `(+${yieldPerOrder - npc.baseTickets} buff)` : ''} = <strong>${yieldPerOrder}</strong> ${ticketIconHtml}/deliv</span>
          </div>
        </div>
        <div class="npc-col-freq">
          <select
            class="npc-freq-select${isDark ? ' dark' : ''}"
            ${!isChecked ? 'disabled' : ''}
            onchange="setPlannerNpcDays('${npc.id}', this.value, '${currentWeekVal}')"
            title="Weekly delivery frequency"
          >
            ${daysOptions}
          </select>
        </div>
        <div class="npc-col-double">
          <label class="npc-double-toggle-label ${!isChecked ? 'disabled' : ''}" title="Enable 2x Double Delivery bonus for ${npc.name}">
            <input
              type="checkbox"
              class="npc-double-chk"
              ${isDoubleTicked ? 'checked' : ''}
              ${!isChecked || !doubleActive ? 'disabled' : ''}
              onchange="togglePlannerNpcDouble('${npc.id}', '${currentWeekVal}')"
            />
            <span class="npc-double-pill ${isDoubleTicked && isChecked && doubleActive ? 'active' : ''}">⚡ 2x</span>
          </label>
        </div>
        <div class="npc-col-subtotal">
          <span class="npc-subtotal-val">${ticketIconHtml} <strong>${totalTix}</strong></span>
          ${doubleBonus > 0 && doubleActive ? `<span class="npc-double-sub-tag" title="Includes +${doubleBonus} Double Delivery bonus">+${doubleBonus}⚡</span>` : ''}
        </div>
      </div>
    `;
  }).join('');

  const deliveriesSectionHtml = `
    <div class="planner-double-bar${isDark ? ' dark' : ''}">
      <div class="planner-double-left">
        <label class="planner-double-label">
          <input
            type="checkbox"
            ${doubleActive ? 'checked' : ''}
            onchange="togglePlannerDoubleDelivery('${currentWeekVal}')"
          />
          <span class="planner-double-text">⚡ Weekly 2x Double Delivery Day (+${activePlan.doubleBonusTix} Tix Bonus/Week)</span>
        </label>
        <span class="planner-double-hint">Tick ⚡ 2x on each NPC below that you complete on the weekly 2x event day.</span>
      </div>
      <div class="planner-double-actions">
        <button class="btn-wood-sm" onclick="toggleAllNpcDouble(true, '${currentWeekVal}')" title="Enable 2x on all active NPCs">All 2x</button>
        <button class="btn-wood-sm" onclick="toggleAllNpcDouble(false, '${currentWeekVal}')" title="Disable 2x on all NPCs">Clear 2x</button>
      </div>
    </div>

    <div class="npc-planner-grid">
      ${npcRowsHtml}
    </div>
  `;

  // 2. Bounties HTML (Sunflower Land Authentic Game-Like Bounty Board)
  function escapeAttr(str) {
    return String(str || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const isAuctionPlannerWeek = Boolean(activePlan.isAuctionWeek);
  const bData = activePlan.bountiesBreakdown;
  const tilesData = getActiveBountyCards(bData.tiles);
  const isBonusActive = bData.boardBonusTix > 0;
  const displayActiveRegular = isAuctionPlannerWeek ? 0 : tilesData.activeRegularCount;
  const displayActiveAnimal = isAuctionPlannerWeek ? 0 : tilesData.activeAnimalCount;

  const categoryGroupsHtml = BOUNTY_CATEGORIES.map(cat => {
    const catCards = tilesData.cards.filter(c => c.category === cat.key);
    if (catCards.length === 0) return '';

    const cardsHtml = catCards.map(card => {
      const iconHtml = card.category === 'animals'
        ? renderAnimalIcon(card.icon || card.name, 32)
        : renderItemIcon(card.icon || card.name, '📦', 32);
      const isCardActive = !isAuctionPlannerWeek && card.isActive;
      const cardOnClick = isAuctionPlannerWeek ? '' : `onclick="togglePlannerBountyTile('${card.id}', '${currentWeekVal}')"`;

      return `
        <div
          class="bounty-tile ${isCardActive ? 'active' : 'inactive'}"
          title="${escapeAttr(card.name)}: ${isAuctionPlannerWeek ? '0 Tickets (Auction Week)' : `${card.tickets} Tickets (Click to toggle)`}"
          ${cardOnClick}
        >
          <div class="bounty-tile-checkmark ${card.category === 'animals' ? 'sold-badge' : ''}">
            ${card.category === 'animals' ? 'Sold' : '✔'}
          </div>
          ${card.level ? `<div class="bounty-tile-level">Lvl ${card.level.toString().replace(/^lvl\s*/i, '')}</div>` : ''}
          <div class="bounty-tile-icon-wrap">
            ${iconHtml}
          </div>
          <div class="bounty-tile-ribbon">
            ${ticketIconHtml}
            <span class="bounty-tile-ribbon-tix">${card.tickets}</span>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="bounty-category-group">
        <div class="bounty-category-plaque">${cat.title}</div>
        <div class="bounty-tiles-grid">
          ${cardsHtml}
        </div>
      </div>
    `;
  }).join('');

  const auctionNoticeColor = isDark ? '#FDE68A' : '#92400E';
  const auctionBountyNoticeHtml = isAuctionPlannerWeek ? `
      <div class="auction-week-notice" style="margin-bottom: 10px; padding: 9px 12px; border-radius: 8px; background: rgba(245, 158, 11, 0.16); border: 1px solid rgba(245, 158, 11, 0.45); color: ${auctionNoticeColor}; font-size: 12px; font-weight: 700;">
        🏁 Week 9 (Auction Week): Bounties do not reward Chapter Tickets this week (0 Tix).
      </div>` : '';

  const bountiesSectionHtml = `
    <div class="bounty-game-board">
      ${auctionBountyNoticeHtml}
      <!-- Board Top Summary & Actions -->
      <div class="bounty-board-top-bar">
        <div class="bounty-board-stats">
          <span class="bounty-stat-pill">
            🌸 Regular: <strong>${bData.regularTix}</strong> Tix (${displayActiveRegular}/${tilesData.regularCount})
          </span>
          <span class="bounty-stat-pill">
            🐔 Animals: <strong>${bData.animalTix}</strong> Tix (${displayActiveAnimal}/${tilesData.animalCount})
          </span>
          <span class="bounty-stat-pill bonus-pill ${isBonusActive ? 'active' : ''}">
            🏆 Full Board: <strong>+${bData.boardBonusTix}</strong> Tix
          </span>
          <span class="bounty-stat-pill" style="background:#FEF3C7; color:#92400E; border-color:#F59E0B;">
            ${ticketIconHtml} <strong>${bData.totalBountiesTix}</strong> Tix / Week
          </span>
        </div>
        <div class="bounty-board-actions">
          <button class="btn-wood-sm" ${isAuctionPlannerWeek ? 'disabled' : `onclick="toggleAllPlannerBountyTiles(true, '${currentWeekVal}')"`} title="Select all bounties on the board">
            ✔ All Bounties
          </button>
          <button class="btn-wood-sm" ${isAuctionPlannerWeek ? 'disabled' : `onclick="toggleAllPlannerBountyTiles(false, '${currentWeekVal}')"`} title="Clear all bounties">
            ✖ Clear All
          </button>
        </div>
      </div>

      <!-- Categories with Plaques and Cards -->
      <div class="bounty-categories-container" ${isAuctionPlannerWeek ? 'style="opacity: 0.55; pointer-events: none;"' : ''}>
        ${categoryGroupsHtml}
      </div>

      <!-- Full Board Completion Bonus (+100 Tix) Banner -->
      <div
        class="bounty-bonus-banner ${isBonusActive ? 'active' : ''}"
        ${isAuctionPlannerWeek ? 'style="opacity: 0.55; cursor: not-allowed;"' : `onclick="togglePlannerBounty('boardBonusEnabled', '${currentWeekVal}')" style="cursor: pointer;"`}
        title="${isAuctionPlannerWeek ? 'Disabled during Week 9 Auction Week (0 Tix)' : 'Click to toggle Full Board Completion Bonus (+100 Tix)'}"
      >
        <div class="bounty-bonus-info">
          <span class="bounty-bonus-tag">${isBonusActive ? 'AWARDED (+100)' : 'BOARD BONUS'}</span>
          <span class="bounty-bonus-desc">
            ${isBonusActive
              ? '🎉 Full Board Bonus Active! +100 Tickets awarded for completing all regular Plaza bounties.'
              : 'Complete all regular Plaza bounties (Flowers, Fish, Crustaceans, Obsidian, Giant Fruits, Crops & Dolls) to unlock +100 Bonus Tickets! Click to manually toggle.'}
          </span>
        </div>
        <div class="bounty-bonus-reward">
          ${ticketIconHtml} <strong>+${bData.boardBonusTix > 0 ? bData.boardBonusTix : 100}</strong> Tix
        </div>
      </div>
    </div>
  `;

  // 3. Chores & Logins HTML
  const cData = activePlan.choresBreakdown;
  const lData = activePlan.loginsBreakdown;

  const choresSectionHtml = `
    <div class="planner-sub-cards">
      <!-- Weekly Chores Card -->
      <div class="planner-sub-card ${cData.enabled ? 'active' : ''}${isDark ? ' dark' : ''}" ${isAuctionPlannerWeek ? 'style="opacity: 0.7;"' : ''}>
        <div class="planner-sub-card-header">
          <label class="planner-sub-label">
            <input
              type="checkbox"
              ${cData.enabled ? 'checked' : ''}
              ${isAuctionPlannerWeek ? 'disabled' : `onchange="togglePlannerChore('${currentWeekVal}')"`}
            />
            <span class="planner-sub-title">🧹 Weekly Chores</span>
          </label>
          <span class="planner-sub-tix">${ticketIconHtml} <strong>${cData.choresTix}</strong> Tix</span>
        </div>
        <div class="planner-sub-body">
          <span class="planner-sub-desc">${isAuctionPlannerWeek ? '🏁 Week 9 (Auction Week): Chores do not reward Chapter Tickets this week (0 Tix).' : 'Estimated weekly tickets from completing chores:'}</span>
          <div class="planner-direct-input-wrap${isDark ? ' dark' : ''}">
            <input
              id="choreTixInput"
              type="number"
              min="0"
              max="999"
              step="1"
              value="${cData.choreInputVal}"
              class="planner-direct-num-input${isDark ? ' dark' : ''}"
              ${(!cData.enabled || isAuctionPlannerWeek) ? 'disabled' : ''}
              onfocus="this.select()"
              onkeydown="if(event.key === 'Enter') this.blur()"
              onchange="setPlannerChoreTix(this.value, '${currentWeekVal}')"
              placeholder="0"
            />
            <span class="planner-direct-unit">Tix / Week</span>
          </div>
        </div>
      </div>

      <!-- Daily Login Reward Card -->
      <div class="planner-sub-card ${lData.enabled ? 'active' : ''}${isDark ? ' dark' : ''}">
        <div class="planner-sub-card-header">
          <label class="planner-sub-label">
            <input
              type="checkbox"
              ${lData.enabled ? 'checked' : ''}
              onchange="togglePlannerLogin('${currentWeekVal}')"
            />
            <span class="planner-sub-title">🎁 Daily Free Login Reward</span>
          </label>
          <span class="planner-sub-tix">${ticketIconHtml} <strong>${lData.loginsTix}</strong> Tix</span>
        </div>
        <div class="planner-sub-body">
          <span class="planner-sub-desc">Free +1 ticket credited on your first visit each calendar day (+7 tix/week).</span>
        </div>
      </div>

      <!-- Chapter Track Tickets Card (One-Time Milestone) -->
      <div class="planner-sub-card track-tix-card ${cData.trackEnabled ? 'active' : ''}${isDark ? ' dark' : ''}">
        <div class="planner-sub-card-header">
          <label class="planner-sub-label">
            <input
              type="checkbox"
              ${cData.trackEnabled ? 'checked' : ''}
              onchange="togglePlannerTrack('${currentWeekVal}')"
            />
            <span class="planner-sub-title">🎟️ Chapter Track Tickets</span>
          </label>
          <span class="planner-sub-tix bonus-glow">${ticketIconHtml} <strong>+${cData.trackTix}</strong> Tix</span>
        </div>
        <div class="planner-sub-body">
          <span class="planner-sub-desc">Total tickets earned from ${trackName} milestone track. <strong>Awarded once across the season (does not repeat weekly):</strong></span>
          <div class="planner-direct-input-wrap${isDark ? ' dark' : ''}">
            <input
              id="trackTixInput"
              type="number"
              min="0"
              max="9999"
              step="1"
              value="${cData.trackInputVal}"
              class="planner-direct-num-input${isDark ? ' dark' : ''}"
              ${!cData.trackEnabled ? 'disabled' : ''}
              onfocus="this.select()"
              onkeydown="if(event.key === 'Enter') this.blur()"
              onchange="setPlannerTrackTix(this.value, '${currentWeekVal}')"
              placeholder="0"
            />
            <span class="planner-direct-unit">One-Time Tix</span>
          </div>
        </div>
      </div>
    </div>
  `;

  // Active section display
  const sectionContentHtml = activeSection === 'bounties'
    ? bountiesSectionHtml
    : activeSection === 'chores'
    ? choresSectionHtml
    : deliveriesSectionHtml;

  container.innerHTML = `
    <div class="projection-cards-grid">
      <div class="projection-metric-card${isDark ? ' dark' : ''}">
        <div class="proj-card-header">
          <span class="proj-milestone-icon">🏁</span>
          <span class="proj-milestone-title">WEEK 9 (JAN 04 – JAN 10) — AUCTION WEEK</span>
        </div>
        <div class="proj-card-tix">${ticketIconHtml} <strong>${wAuction.projected.toLocaleString()}</strong> Tickets</div>
        ${renderTrackPtsPreview(wAuction, isDark)}
        <div class="proj-card-gap">${gapBadge(wAuction.gapVsGoal, isDark)}</div>
        <div class="proj-card-meta">
          Pace: ${Math.round(pace).toLocaleString()} Tix/Wk (~${dailyPace}/day • ${Math.round(pacePts).toLocaleString()} Pts/Wk)
        </div>
        ${wAuction.dailyRequired > 0 ? `<div class="proj-card-daily">Need <strong>${wAuction.dailyRequired}</strong> ${ticketIconHtml}/day to hit goal</div>` : ''}
      </div>

      <div class="projection-metric-card${isDark ? ' dark' : ''}">
        <div class="proj-card-header">
          <span class="proj-milestone-icon">🏆</span>
          <span class="proj-milestone-title">WEEK 12 (JAN 25 – FEB 01) — SEASON FINALE</span>
        </div>
        <div class="proj-card-tix">${ticketIconHtml} <strong>${w12.projected.toLocaleString()}</strong> Tickets</div>
        ${renderTrackPtsPreview(w12, isDark)}
        <div class="proj-card-gap">${gapBadge(w12.gapVsGoal, isDark)}</div>
        <div class="proj-card-meta">
          Goal: ${proj.targetGoal.toLocaleString()} ${ticketIconHtml} | Earned: ${proj.totalEarned.toLocaleString()} ${ticketIconHtml} (${proj.totalPointsEarned.toLocaleString()} Pts • Lvl ${proj.currentTrackProgress?.level || 0})
        </div>
        ${w12.dailyRequired > 0 ? `<div class="proj-card-daily">Need <strong>${w12.dailyRequired}</strong> ${ticketIconHtml}/day to finish goal</div>` : ''}
      </div>
    </div>

    <div class="scenario-selector${isDark ? ' dark' : ''}">
      <span class="scenario-label">Forecast:</span>
      ${scenarioBtn('planned', '📋 Planned Routine', proj.scenarios.planned.pace)}
      ${scenarioBtn('current', '🚀 Current Pace', proj.scenarios.current.pace)}
      ${activeMode === 'current' && proj.currentPaceAvailableWeeks?.length > 0 ? `
        <select
          id="currentPaceWeekSelect"
          class="planner-week-select${isDark ? ' dark' : ''}"
          onchange="setCurrentPaceWeek(this.value)"
          title="Choose which completed week to use as your Current Pace baseline"
          style="padding: 4px 8px; font-size: 11px;"
        >
          ${proj.currentPaceAvailableWeeks.slice().reverse().map(wk => {
            const isSel = proj.currentPaceSource && wk.weekNum === proj.currentPaceSource.weekNum;
            const dateRange = getWeekDateRange(wk.weekNum);
            return `<option value="${wk.weekNum}" ${isSel ? 'selected' : ''}>${wk.label}${dateRange ? ` (${dateRange})` : ''} — ${wk.totalWeeklyTix} tix</option>`;
          }).join('')}
        </select>
        ${proj.currentPaceSource
          ? `<span class="scenario-source-note" style="font-size: 11px; font-weight: 700; opacity: 0.85;">${proj.currentPaceSource.delivTix} Deliv + ${proj.currentPaceSource.bountiesTix} Bounties + ${proj.currentPaceSource.choresTix} Chores + ${proj.currentPaceSource.loginsTix} Login</span>`
          : ''}
      ` : ''}
    </div>

    ${goalDateHtml}

    <!-- Deterministic Weekly Routine Planner (Collapsible, expanded by default) -->
    <details class="planner-details${isDark ? ' dark' : ''}" ${_plannerExpanded ? 'open' : ''} ontoggle="setPlannerExpanded(this.open)">
      <summary class="planner-summary">
        <span class="planner-summary-title"><span class="planner-chevron" aria-hidden="true">▾</span>📋 Weekly Routine Planner</span>
        <span class="planner-summary-meta">${activePlan.totalWeeklyTix.toLocaleString()} Tix/Wk • ${activePlan.totalWeeklyPts.toLocaleString()} Pts/Wk</span>
      </summary>
    <div class="planner-card${isDark ? ' dark' : ''}" style="margin-top: 8px;">
      <div class="planner-header">
        <div class="planner-title-wrap">
          <span class="planner-title">📋 WEEKLY ROUTINE PLANNER</span>
          <span class="planner-subtitle">Customize your weekly Deliveries, Bounties (+100 Board Bonus), and Chores</span>
        </div>
        <div class="planner-week-switcher">
          <select class="planner-week-select${isDark ? ' dark' : ''}" onchange="setPlannerOverrideWeek(this.value)">
            ${weekOptions.join('')}
          </select>
          ${isOverride ? `<button class="btn-wood btn-reset-override" onclick="resetPlannerOverride('${currentWeekVal}')">↺ Reset Week</button>` : ''}
        </div>
      </div>

      <!-- Planner Section Navigation Tabs -->
      <div class="planner-nav-tabs">
        <button
          class="planner-nav-btn ${activeSection === 'deliveries' ? 'active' : ''}${isDark ? ' dark' : ''}"
          onclick="setPlannerSectionTab('deliveries')"
        >🚚 Deliveries (${activePlan.delivTix} Tix • ${activePlan.delivPts.toLocaleString()} Pts)</button>
        <button
          class="planner-nav-btn ${activeSection === 'bounties' ? 'active' : ''}${isDark ? ' dark' : ''}"
          onclick="setPlannerSectionTab('bounties')"
        >🎯 Bounties (${activePlan.bountiesTix} Tix • ${activePlan.bountiesPts.toLocaleString()} Pts)</button>
        <button
          class="planner-nav-btn ${activeSection === 'chores' ? 'active' : ''}${isDark ? ' dark' : ''}"
          onclick="setPlannerSectionTab('chores')"
        >🧹 Chores, Logins & Track (${activePlan.choresTix + activePlan.loginsTix} Tix/Wk • ${activePlan.choresPts.toLocaleString()} Pts${activePlan.trackTix > 0 ? ` +${activePlan.trackTix} 🎟️` : ''})</button>
      </div>

      <div class="planner-tab-content">
        ${sectionContentHtml}
      </div>

      <div class="planner-summary-bar${isDark ? ' dark' : ''}">
        <div class="planner-summary-item" title="NPC Deliveries">
          🚚 Deliveries: <strong>${activePlan.delivTix}</strong> ${ticketIconHtml}
        </div>
        <div class="planner-summary-sep">+</div>
        <div class="planner-summary-item" title="Bounties">
          🎯 Bounties: <strong>${activePlan.bountiesTix}</strong> ${ticketIconHtml}
        </div>
        <div class="planner-summary-sep">+</div>
        <div class="planner-summary-item" title="Weekly Chores & Daily Logins">
          🧹 Chores/Logins: <strong>${activePlan.choresTix + activePlan.loginsTix}</strong> ${ticketIconHtml}
        </div>
        <div class="planner-summary-sep">=</div>
        <div class="planner-summary-total">
          Planned Routine: <strong>${activePlan.totalWeeklyTix}</strong> ${ticketIconHtml} / Week
        </div>
        <div class="planner-summary-pts${isDark ? ' dark' : ''}" title="Deliveries & Bounties = 5 pts/tix | Chores = 3 pts/tix | Logins & Track = 0 pts">
          ⭐ <strong>${activePlan.totalWeeklyPts.toLocaleString()}</strong> Pts/Wk
        </div>
        ${activePlan.trackTix > 0 ? `
          <div class="planner-summary-track-bonus" title="One-time Chapter Track milestone reward added once to season totals">
            (+<strong>${activePlan.trackTix}</strong> 🎟️ One-Time Track)
          </div>
        ` : ''}
      </div>
    </div>
    </details>

    <details class="roadmap-details${isDark ? ' dark' : ''}">
      <summary class="roadmap-summary">📊 Week-by-Week Forecast Roadmap (Nov 08, 2026 – Feb 01, 2027)</summary>
      <div class="roadmap-table-wrap">
        <table class="roadmap-table${isDark ? ' dark' : ''}">
          <thead>
            <tr>
              <th class="roadmap-th">Week</th>
              <th class="roadmap-th">Type</th>
              <th class="roadmap-th">Tickets</th>
              <th class="roadmap-th">Cumulative</th>
              <th class="roadmap-th">Track Pts</th>
            </tr>
          </thead>
          <tbody>${roadmapRows}</tbody>
        </table>
      </div>
    </details>
  `;
}

export function openProjectionsModal() {
  if (typeof document === 'undefined') return;
  const modal = document.getElementById('projectionsModal');
  if (!modal) return;
  if (typeof modal.addEventListener === 'function' && !modal.dataset?.backdropBound) {
    if (modal.dataset) modal.dataset.backdropBound = '1';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeProjectionsModal();
    });
  }
  if (_lastProjectionInput) {
    reRenderProjections();
  } else {
    const targetGoal = Math.max(0, parseInt(document.getElementById('targetGoalInput')?.value, 10) || 1000);
    const targetWeeks = Math.max(1, Math.min(12, parseInt(document.getElementById('targetWeeksInput')?.value, 10) || 12));
    renderProjectionsView(calculateProjections([], '', targetGoal, targetWeeks));
  }
  modal.classList.add('show');
}

export function closeProjectionsModal() {
  if (typeof document === 'undefined') return;
  const modal = document.getElementById('projectionsModal');
  if (modal) modal.classList.remove('show');
}

export function toggleProjectionsModal() {
  if (typeof document === 'undefined') return;
  const modal = document.getElementById('projectionsModal');
  if (!modal) return;
  if (modal.classList.contains('show')) {
    closeProjectionsModal();
  } else {
    openProjectionsModal();
  }
}
