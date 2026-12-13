import { 
  state, 
  formatSFL, 
  setElemText, 
  setElemHtml,
  getActiveBoostCount, 
  getActiveVipBonus, 
  getMondayBasedWeekId, 
  isAnimalBounty, 
  hasWeeklyBountiesBonus,
  getDeliveryRecords,
  getActiveBoostsCostSfl,
  getBoostCostsConfig,
  getCoinRatio
} from './state.js';
import { renderChapterTicketIcon } from './item-icons.js';
import { calculateProjections, renderProjectionsView } from './projections.js';

/** Tab state -- persists across recalculations */
let _activeChartTab = 'progression';

/**
 * Switch between the Weekly Progression chart and the Ticket Projections view.
 * Bound to window.switchChartTab in app.js.
 * @param {'progression'|'projections'} tab
 */
export function switchChartTab(tab) {
  if (tab === 'leaderboard') {
    if (typeof window !== 'undefined' && typeof window.openLeaderboardModal === 'function') {
      window.openLeaderboardModal();
    }
    return;
  }
  _activeChartTab = tab;
  const chartEl = document.getElementById('weeklyChartContainer');
  const projEl = document.getElementById('weeklyProjectionsContainer');
  const progBtn = document.getElementById('tabWeeklyProgression');
  const projBtn = document.getElementById('tabWeeklyProjections');
  const legendEl = document.getElementById('chartHeaderRight');

  if (chartEl) chartEl.style.display = tab === 'progression' ? '' : 'none';
  if (projEl) projEl.style.display = tab === 'projections' ? '' : 'none';
  if (progBtn) progBtn.classList.toggle('active', tab === 'progression');
  if (projBtn) projBtn.classList.toggle('active', tab === 'projections');
  if (legendEl) legendEl.style.display = tab === 'progression' ? '' : 'none';
}

export function recalculateAll() {
  if (!state.globalData) return;

  const vipBonus = getActiveVipBonus();
  const boostCount = getActiveBoostCount();
  const isDoubleDeliveryActive = Boolean(state.globalData.isDoubleDeliveryActive);
  const KNOWN_DOUBLE_DELIVERY_DATES = ['2026-09-02'];
  const doubleDeliveryDates = new Set([...(state.globalData.doubleDeliveryDates || []), ...KNOWN_DOUBLE_DELIVERY_DATES]);

  const dblBanner = document.getElementById('doubleDeliveryBanner');
  if (dblBanner) {
    dblBanner.style.display = isDoubleDeliveryActive ? 'flex' : 'none';
  }

  const now = new Date();
  const todayUtcStr = now.toISOString().split('T')[0];
  const localDateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const startOfTodayUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const currentWeekMonday = getMondayBasedWeekId(now);

  let rawWeeks = (state.globalData?.cloudHistory && state.globalData?.cloudHistory?.weeks) || 
    (state.currentVaultData && state.currentVaultData?.weeks) || 
    {};
  try {
    const localWeeksStr = localStorage.getItem('sfl_cloud_weeks');
    if (localWeeksStr) {
      const localWeeks = JSON.parse(localWeeksStr);
      rawWeeks = { ...localWeeks, ...rawWeeks };
    }
  } catch (e) {}

  const weeks = {};
  Object.entries(rawWeeks).forEach(([wkKey, wkVal]) => {
    if (!wkVal || typeof wkVal !== 'object') return;
    const normalizedId = getMondayBasedWeekId(wkVal.weekId || wkKey);
    if (normalizedId < '2026-11-02') return;
    if (!weeks[normalizedId]) {
      weeks[normalizedId] = { weekId: normalizedId, bounties: [], chores: [] };
    }
    if (Array.isArray(wkVal.bounties)) {
      wkVal.bounties.forEach(b => {
        const bKey = b.id ? String(b.id) : `${(b.name || '').toLowerCase()}_${b.level || 0}`;
        const exists = weeks[normalizedId].bounties.some(existing => {
          const exKey = existing.id ? String(existing.id) : `${(existing.name || '').toLowerCase()}_${existing.level || 0}`;
          return exKey === bKey;
        });
        if (!exists) weeks[normalizedId].bounties.push(b);
      });
    }
    if (Array.isArray(wkVal.chores)) {
      wkVal.chores.forEach(c => {
        const cKey = `${(c.npc || '').toLowerCase()}_${(c.task || c.name || '').toLowerCase()}`;
        const exists = weeks[normalizedId].chores.some(existing => {
          const exKey = `${(existing.npc || '').toLowerCase()}_${(existing.task || existing.name || '').toLowerCase()}`;
          return exKey === cKey;
        });
        if (!exists) weeks[normalizedId].chores.push(c);
      });
    }
  });

  const trackTickets = parseInt(document.getElementById('trackTicketsInput')?.value, 10) || (state.globalData.cloudHistory?.trackTickets || 0);
  const trackCost = parseFloat(document.getElementById('trackCostInput')?.value) || (state.globalData.cloudHistory?.trackCost || 0);
  const totalLoginTickets = parseInt(document.getElementById('dailyLoginCount')?.value, 10) || (state.globalData.cloudHistory?.dailyLoginTickets || 0);
  const activeBoostsCost = getActiveBoostsCostSfl();

  const weeklyStats = {};
  const addWeeklyStat = (mondayKey, tix, cost, category = 'deliv') => {
    if (!mondayKey) mondayKey = currentWeekMonday;
    const normMonday = getMondayBasedWeekId(mondayKey);
    if (normMonday < '2026-11-02') return;
    if (!weeklyStats[normMonday]) {
      weeklyStats[normMonday] = { 
        tickets: 0, 
        cost: 0,
        delivTix: 0,
        bountyTix: 0,
        bountyBonusTix: 0,
        animalBountyTix: 0,
        choreTix: 0
      };
    }
    weeklyStats[normMonday].tickets += tix;
    weeklyStats[normMonday].cost += cost;

    if (category === 'deliv') {
      weeklyStats[normMonday].delivTix += tix;
    } else if (category === 'bounty') {
      weeklyStats[normMonday].bountyTix += tix;
    } else if (category === 'bountyBonus') {
      weeklyStats[normMonday].bountyTix += tix;
      weeklyStats[normMonday].bountyBonusTix = (weeklyStats[normMonday].bountyBonusTix || 0) + tix;
    } else if (category === 'animalBounty') {
      weeklyStats[normMonday].animalBountyTix += tix;
    } else if (category === 'chore') {
      weeklyStats[normMonday].choreTix += tix;
    }
  };

  let totalDelivTix = 0;
  let totalBountyTix = 0;
  let totalAnimalBountyTix = 0;
  let totalChoreTix = 0;
  let totalSflCostAll = trackCost + activeBoostsCost;

  let weekDelivTix = 0;
  let weekBountyTix = 0;
  let weekAnimalBountyTix = 0;
  let weekChoreTix = 0;
  let weekCostAll = 0;

  // Live board deliveries completed today
  let todayDelivTix = 0;
  let todayDelivCost = 0;

  const isTicked = (item) => {
    if (!item || item.isSkipped) return false;
    if (item.checked !== undefined) return Boolean(item.checked);
    return Boolean(item.completed);
  };

  const resolveDateStr = (item) => {
    if (item.completedDate) return item.completedDate;
    if (item.completedAt) {
      const ts = typeof item.completedAt === 'number' ? item.completedAt : Number(item.completedAt);
      if (!isNaN(ts) && ts > 0) {
        const ms = ts < 1e11 ? ts * 1000 : ts;
        return new Date(ms).toISOString().split('T')[0];
      }
    }
    return null;
  };

  const isDeliveryDoneToday = (item) => {
    if (!item || item.isManual) return false;
    if (item.id && item.id.endsWith('_active')) return false;
    if (!isTicked(item)) return false;

    if (item.completedAt) {
      const ts = typeof item.completedAt === 'number' ? item.completedAt : Number(item.completedAt);
      if (!isNaN(ts) && ts > 0) {
        const ms = ts < 1e11 ? ts * 1000 : ts;
        return ms >= startOfTodayUtcMs;
      }
    }

    const compDate = item.completedDate || resolveDateStr(item);
    if (compDate) {
      return compDate === todayUtcStr || compDate === localDateStr;
    }

    return false;
  };

  // 1. Deliveries Calculation
  const masterDeliveries = getDeliveryRecords();
  const npcDoubleDeliveryClaimed = new Set();

  const sortedDeliveries = [...masterDeliveries].sort((a, b) => {
    const aTime = a.completedAt || 0;
    const bTime = b.completedAt || 0;
    if (aTime !== bTime) return aTime - bTime;
    if (Boolean(a.isStacked) !== Boolean(b.isStacked)) {
      return a.isStacked ? 1 : -1;
    }
    return (a.deliveryCountAtCreation || 0) - (b.deliveryCountAtCreation || 0);
  });

  sortedDeliveries.forEach(d => {
    if (isTicked(d)) {
      const baseTix = d.baseTickets !== undefined ? d.baseTickets : (d.tickets || 2);
      const isManual = Boolean(d.isManual) || (typeof d.id === 'string' && d.id.startsWith('manual_'));
      const isStacked = Boolean(d.isStacked);
      const compDate = resolveDateStr(d) || todayUtcStr;
      const itemWeekMonday = getMondayBasedWeekId(d.weekId || compDate);
      d.weekId = itemWeekMonday;
      const isToday = !isManual && isDeliveryDoneToday(d);

      const isDoubleDay = doubleDeliveryDates.has(compDate) || (isDoubleDeliveryActive && compDate === todayUtcStr);
      const npcClean = (d.from || d.name || '').toLowerCase().trim();
      const doubleClaimKey = `${npcClean}_${compDate}`;

      let applyDouble = false;
      if (!isManual && !isStacked) {
        const wasDouble = Boolean(d.hasDoubleBonus);
        if (wasDouble && !npcDoubleDeliveryClaimed.has(doubleClaimKey)) {
          applyDouble = true;
          npcDoubleDeliveryClaimed.add(doubleClaimKey);
          d.hasDoubleBonus = true;
        } else if (isDoubleDay && !npcDoubleDeliveryClaimed.has(doubleClaimKey)) {
          applyDouble = true;
          npcDoubleDeliveryClaimed.add(doubleClaimKey);
          d.hasDoubleBonus = true;
        } else {
          d.hasDoubleBonus = false;
        }
      } else {
        d.hasDoubleBonus = false;
      }

      const calculatedYield = isManual 
        ? baseTix 
        : (applyDouble ? (baseTix + vipBonus + boostCount) * 2 : (baseTix + vipBonus + boostCount));

      const dCost = d.itemsCost || d.cost || 0;
      const isThisWeek = (itemWeekMonday === currentWeekMonday);

      if (isToday) {
        todayDelivTix += calculatedYield;
        todayDelivCost += dCost;
      }

      totalDelivTix += calculatedYield;
      totalSflCostAll += dCost;
      addWeeklyStat(itemWeekMonday, calculatedYield, dCost, 'deliv');

      if (isThisWeek) {
        weekDelivTix += calculatedYield;
        weekCostAll += dCost;
      }
    }
  });

  // 2. Bounties Calculation
  (state.globalData.bounties || []).forEach(b => {
    if (isTicked(b)) {
      const baseTix = b.baseTickets !== undefined ? b.baseTickets : (b.tickets || 0);
      const isManual = Boolean(b.isManual) || (typeof b.id === 'string' && b.id.startsWith('manual_'));
      const isFixedTix = isManual || Boolean(b.isCustomTickets) || b.userTickets !== undefined;
      const finalTix = isFixedTix ? (b.userTickets !== undefined ? b.userTickets : baseTix) : (baseTix + boostCount);
      if (finalTix <= 0) return;

      const bCost = b.cost !== undefined ? b.cost : (b.itemsCost || 0);
      const isAnimal = isAnimalBounty(b);
      const compDate = resolveDateStr(b);
      const itemWeekMonday = getMondayBasedWeekId(compDate || b.weekId || currentWeekMonday);
      b.weekId = itemWeekMonday;
      const isThisWeek = (itemWeekMonday === currentWeekMonday);

      if (isAnimal) {
        totalAnimalBountyTix += finalTix;
        if (isThisWeek) weekAnimalBountyTix += finalTix;
      } else {
        totalBountyTix += finalTix;
        if (isThisWeek) weekBountyTix += finalTix;
      }

      totalSflCostAll += bCost;
      if (isThisWeek) weekCostAll += bCost;
      addWeeklyStat(itemWeekMonday, finalTix, bCost, isAnimal ? 'animalBounty' : 'bounty');
    }
  });

  // Full Regular Bounty Board Completion Bonus (+100 flat tickets for 100% regular bounties)
  if (hasWeeklyBountiesBonus(state.globalData.bounties)) {
    totalBountyTix += 100;
    weekBountyTix += 100;
    addWeeklyStat(currentWeekMonday, 100, 0, 'bountyBonus');
  }

  // 3. Chores Calculation
  (state.globalData.chores || []).forEach(c => {
    if (isTicked(c)) {
      const baseTix = c.baseTickets !== undefined ? c.baseTickets : (c.tickets || 1);
      const isManual = Boolean(c.isManual) || (typeof c.id === 'string' && c.id.startsWith('manual_'));
      const finalTix = isManual ? baseTix : (baseTix + vipBonus + boostCount);
      if (finalTix <= 0) return;

      const cCost = c.cost !== undefined ? c.cost : (c.itemsCost || 0);
      const compDate = resolveDateStr(c);
      const itemWeekMonday = getMondayBasedWeekId(compDate || c.weekId || currentWeekMonday);
      c.weekId = itemWeekMonday;
      const isThisWeek = (itemWeekMonday === currentWeekMonday);

      totalChoreTix += finalTix;
      if (isThisWeek) weekChoreTix += finalTix;

      totalSflCostAll += cCost;
      if (isThisWeek) weekCostAll += cCost;
      addWeeklyStat(itemWeekMonday, finalTix, cCost, 'chore');
    }
  });

  // 4. Past Weeks Storage History
  Object.entries(weeks).forEach(([wkKey, wk]) => {
    const pastMonday = getMondayBasedWeekId(wk.weekId || wkKey);
    if (pastMonday === currentWeekMonday) return;

    (wk.bounties || []).forEach(b => {
      if (isTicked(b)) {
        const baseTix = b.baseTickets !== undefined ? b.baseTickets : (b.tickets || 0);
        const isManual = Boolean(b.isManual) || (typeof b.id === 'string' && b.id.startsWith('manual_'));
        const isFixedTix = isManual || Boolean(b.isCustomTickets) || b.userTickets !== undefined;
        const finalTix = isFixedTix ? (b.userTickets !== undefined ? b.userTickets : baseTix) : (baseTix + boostCount);
        if (finalTix <= 0) return;

        const bCost = b.cost !== undefined ? b.cost : (b.itemsCost || 0);
        const isAnimal = isAnimalBounty(b);

        if (isAnimal) {
          totalAnimalBountyTix += finalTix;
        } else {
          totalBountyTix += finalTix;
        }

        totalSflCostAll += bCost;
        addWeeklyStat(pastMonday, finalTix, bCost, isAnimal ? 'animalBounty' : 'bounty');
      }
    });
    // Add +100 bounty board bonus for past weeks if all regular bounties are completed
    if (hasWeeklyBountiesBonus(wk.bounties)) {
      totalBountyTix += 100;
      addWeeklyStat(pastMonday, 100, 0, 'bountyBonus');
    }
    

    (wk.chores || []).forEach(c => {
      if (isTicked(c)) {
        const baseTix = c.baseTickets !== undefined ? c.baseTickets : (c.tickets || 1);
        const isManual = Boolean(c.isManual) || (typeof c.id === 'string' && c.id.startsWith('manual_'));
        const finalTix = isManual ? baseTix : (baseTix + vipBonus + boostCount);
        if (finalTix <= 0) return;

        const cCost = c.cost !== undefined ? c.cost : (c.itemsCost || 0);
        totalChoreTix += finalTix;
        totalSflCostAll += cCost;
        addWeeklyStat(pastMonday, finalTix, cCost, 'chore');
      }
    });
  });

  // Totals calculations
  const totalTicketsAll = totalDelivTix + totalBountyTix + totalAnimalBountyTix + totalChoreTix + trackTickets + totalLoginTickets;
  const weekTicketsAll = weekDelivTix + weekBountyTix + weekAnimalBountyTix + weekChoreTix;
  
  const todayTicketsAll = todayDelivTix;
  const todayCostAll = todayDelivCost;

  const liveBoardDeliveries = state.globalData.deliveries || [];
  const activeDeliveriesCount = liveBoardDeliveries.filter(d => {
    if (!d || d.isSkipped) return false;
    const isDone = d.checked !== undefined ? Boolean(d.checked) : Boolean(d.completed);
    return !isDone;
  }).length;

  const regularBounties = (state.globalData.bounties || []).filter(b => !isAnimalBounty(b));
  const activeBountiesCount = regularBounties.filter(b => {
    if (!b) return false;
    const isDone = b.checked !== undefined ? Boolean(b.checked) : Boolean(b.completed);
    return !isDone;
  }).length;
  const isCurBoardComplete = regularBounties.length > 0 && activeBountiesCount === 0;

  const animalBounties = (state.globalData.bounties || []).filter(b => isAnimalBounty(b));
  const activeAnimalBountiesCount = animalBounties.filter(b => {
    if (!b) return false;
    const isDone = b.checked !== undefined ? Boolean(b.checked) : Boolean(b.completed);
    return !isDone;
  }).length;

  const liveChores = state.globalData.chores || [];
  const activeChoresCount = liveChores.filter(c => {
    if (!c) return false;
    const isDone = c.checked !== undefined ? Boolean(c.checked) : Boolean(c.completed);
    return !isDone;
  }).length;

  const isAnimalBoardComplete = animalBounties.length > 0 && activeAnimalBountiesCount === 0;

  setElemText('deliveriesCount', `${activeDeliveriesCount} Orders`);
  setElemText('bountiesCount', isCurBoardComplete ? '✨ ALL DONE (+100)!' : `${activeBountiesCount} Items`);
  setElemText('animalBountiesCount', isAnimalBoardComplete ? '✨ ALL SOLD!' : `${activeAnimalBountiesCount} Animals`);
  setElemText('choresCount', `${activeChoresCount} Tasks`);

  // Main Metric Counters
  setElemHtml('statTotalTickets', `<span style="display:inline-flex; align-items:center; gap:6px;">${renderChapterTicketIcon(24)} <span>${totalTicketsAll.toLocaleString()} Tickets</span></span>`);
  setElemText('statTotalCost', `${formatSFL(totalSflCostAll)} SFL`);
  setElemHtml('statTotalRatio', `<span style="display:inline-flex; align-items:center; gap:3px;">${totalTicketsAll > 0 ? formatSFL(totalSflCostAll / totalTicketsAll) : "0.000"} SFL / ${renderChapterTicketIcon(13)} Tix</span>`);

  setElemHtml('statWeekTickets', `<span style="display:inline-flex; align-items:center; gap:6px;">${renderChapterTicketIcon(24)} <span>${weekTicketsAll.toLocaleString()} Tickets</span></span>`);
  setElemText('statWeekCost', `${formatSFL(weekCostAll)} SFL`);
  setElemHtml('statWeekRatio', `<span style="display:inline-flex; align-items:center; gap:3px;">${weekTicketsAll > 0 ? formatSFL(weekCostAll / weekTicketsAll) : "0.000"} SFL / ${renderChapterTicketIcon(13)} Tix</span>`);

  setElemHtml('statEarnedTickets', `<span style="display:inline-flex; align-items:center; gap:6px;">${renderChapterTicketIcon(24)} <span>${todayTicketsAll.toLocaleString()} Tickets</span></span>`);
  setElemText('statEarnedCost', `${formatSFL(todayCostAll)} SFL`);
  const todayRatioVal = todayTicketsAll > 0 ? (todayCostAll / todayTicketsAll) : 0;
  setElemHtml('statEarnedRatio', `<span style="display:inline-flex; align-items:center; gap:3px;">${formatSFL(todayRatioVal)} SFL / ${renderChapterTicketIcon(13)} Tix</span>`);

  // Tooltips Breakdown
  setElemHtml('tipTotalDeliv', `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;"><span>📦 Deliveries:</span><span style="display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} <strong>${totalDelivTix} Tix</strong></span></div>`);
  setElemHtml('tipTotalBounty', `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;"><span>📜 Bounties:</span><span style="display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} <strong>${totalBountyTix} Tix</strong></span></div>`);
  setElemHtml('tipTotalAnimalBounty', `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;"><span>🐄 Animal Bounties:</span><span style="display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} <strong>${totalAnimalBountyTix} Tix</strong></span></div>`);
  setElemHtml('tipTotalChore', `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;"><span>🧹 Chores:</span><span style="display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} <strong>${totalChoreTix} Tix</strong></span></div>`);
  setElemHtml('tipTotalTrack', `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;"><span>🛤️ Track:</span><span style="display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} <strong>${trackTickets} Tix</strong> (${formatSFL(trackCost)} SFL)</span></div>`);
  setElemHtml('tipTotalLogin', `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;"><span>🎁 Daily Login:</span><span style="display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} <strong>${totalLoginTickets} Tix</strong></span></div>`);
  setElemText('tipTotalBoosts', `⚡ Boosts: ${formatSFL(activeBoostsCost)} SFL`);

  // Update Boost checkbox hover tooltips with cost information
  const boostCfg = getBoostCostsConfig();
  const coinRatio = getCoinRatio();
  const b1Sfl = boostCfg.boost1.currency === 'coins' ? (boostCfg.boost1.amount / coinRatio) : boostCfg.boost1.amount;
  const b2Sfl = boostCfg.boost2.currency === 'coins' ? (boostCfg.boost2.amount / coinRatio) : boostCfg.boost2.amount;
  const b3Sfl = boostCfg.boost3.currency === 'coins' ? (boostCfg.boost3.amount / coinRatio) : boostCfg.boost3.amount;

  const b1El = document.getElementById('boost1');
  if (b1El?.parentElement) b1El.parentElement.title = `Boost #1: ${boostCfg.boost1.amount.toLocaleString()} ${boostCfg.boost1.currency.toUpperCase()} (${formatSFL(b1Sfl)} SFL)`;
  const b2El = document.getElementById('boost2');
  if (b2El?.parentElement) b2El.parentElement.title = `Boost #2: ${boostCfg.boost2.amount.toLocaleString()} ${boostCfg.boost2.currency.toUpperCase()} (${formatSFL(b2Sfl)} SFL)`;
  const b3El = document.getElementById('boost3');
  if (b3El?.parentElement) b3El.parentElement.title = `Boost #3: ${boostCfg.boost3.amount.toLocaleString()} ${boostCfg.boost3.currency.toUpperCase()} (${formatSFL(b3Sfl)} SFL)`;

  setElemHtml('tipWeekDeliv', `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;"><span>📦 Deliveries:</span><span style="display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} <strong>${weekDelivTix} Tix</strong></span></div>`);
  setElemHtml('tipWeekBounty', `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;"><span>📜 Bounties:</span><span style="display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} <strong>${weekBountyTix} Tix</strong></span></div>`);
  setElemHtml('tipWeekAnimalBounty', `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;"><span>🐄 Animal Bounties:</span><span style="display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} <strong>${weekAnimalBountyTix} Tix</strong></span></div>`);
  setElemHtml('tipWeekChore', `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;"><span>🧹 Chores:</span><span style="display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} <strong>${weekChoreTix} Tix</strong></span></div>`);

  setElemHtml('tipTodayDeliv', `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px;"><span>📦 Deliveries:</span><span style="display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} <strong>${todayDelivTix} Tix</strong></span></div>`);

  const targetGoal = parseInt(document.getElementById('targetGoalInput')?.value, 10) || 1000;
  const rawTargetWeeks = parseInt(document.getElementById('targetWeeksInput')?.value, 10) || 12;
  const targetWeeks = Math.max(1, Math.min(12, rawTargetWeeks));
  const targetRatio = parseFloat(document.getElementById('targetRatioInput')?.value) || 0;
  const remainingNeeded = Math.max(0, targetGoal - totalTicketsAll);
  const targetPerWeek = targetWeeks > 0 ? Math.ceil(targetGoal / targetWeeks) : 0;

  setElemHtml('statGoalRemaining', `<span style="display:inline-flex; align-items:center; gap:4px;">${renderChapterTicketIcon(14)} <span>${remainingNeeded.toLocaleString()} Tickets</span></span>`);
  setElemHtml('statGoalPerWeek', `<span style="display:inline-flex; align-items:center; gap:4px;">${renderChapterTicketIcon(14)} <span>${targetPerWeek.toLocaleString()} Tix/Wk</span></span>`);

  // Target Ratio Matching Calculations
  let activeDelivMatching = 0;
  let activeBountiesMatching = 0;
  let activeAnimalMatching = 0;
  let activeChoresMatching = 0;

  if (targetRatio > 0) {
    liveBoardDeliveries.forEach(d => {
      if (!d || d.isSkipped) return;
      const isDone = d.checked !== undefined ? Boolean(d.checked) : Boolean(d.completed);
      if (isDone) return;
      const base = d.baseTickets !== undefined ? d.baseTickets : (d.tickets || 2);
      const isManual = Boolean(d.isManual);
      const yieldAmt = isManual ? base : (base + vipBonus + boostCount);
      const cost = d.itemsCost || d.cost || 0;
      if (yieldAmt > 0 && (cost / yieldAmt) <= targetRatio) {
        activeDelivMatching++;
      }
    });

    regularBounties.forEach(b => {
      if (!b) return;
      const isDone = b.checked !== undefined ? Boolean(b.checked) : Boolean(b.completed);
      if (isDone) return;
      const base = b.baseTickets !== undefined ? b.baseTickets : (b.tickets || 0);
      const yieldAmt = b.isManual ? base : (base + boostCount);
      const cost = b.itemsCost || b.cost || 0;
      if (yieldAmt > 0 && (cost / yieldAmt) <= targetRatio) {
        activeBountiesMatching++;
      }
    });

    animalBounties.forEach(b => {
      if (!b) return;
      const isDone = b.checked !== undefined ? Boolean(b.checked) : Boolean(b.completed);
      if (isDone) return;
      const base = b.baseTickets !== undefined ? b.baseTickets : (b.tickets || 0);
      const yieldAmt = b.isManual ? base : (base + boostCount);
      const cost = b.itemsCost || b.cost || 0;
      if (yieldAmt > 0 && (cost / yieldAmt) <= targetRatio) {
        activeAnimalMatching++;
      }
    });

    liveChores.forEach(c => {
      if (!c) return;
      const isDone = c.checked !== undefined ? Boolean(c.checked) : Boolean(c.completed);
      if (isDone) return;
      const base = c.baseTickets !== undefined ? c.baseTickets : (c.tickets || 1);
      const yieldAmt = c.isManual ? base : (base + vipBonus + boostCount);
      const cost = c.itemsCost || c.cost || 0;
      if (yieldAmt > 0 && (cost / yieldAmt) <= targetRatio) {
        activeChoresMatching++;
      }
    });
  }

  const totalActiveMatching = activeDelivMatching + activeBountiesMatching + activeAnimalMatching + activeChoresMatching;
  const targetRatioRow = document.getElementById('statTargetRatioMatchesRow');
  if (targetRatioRow) {
    if (targetRatio > 0) {
      targetRatioRow.style.display = 'flex';
      setElemText('statTargetRatioMatches', `${totalActiveMatching} Tasks`);
    } else {
      targetRatioRow.style.display = 'none';
    }
  }

  const updateBadge = (id, count) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (targetRatio > 0 && count > 0) {
      el.style.display = 'inline-flex';
      el.textContent = `🎯 ${count} ≤ ${targetRatio.toFixed(2)}`;
    } else {
      el.style.display = 'none';
    }
  };
  updateBadge('deliveriesTargetBadge', activeDelivMatching);
  updateBadge('bountiesTargetBadge', activeBountiesMatching);
  updateBadge('animalBountiesTargetBadge', activeAnimalMatching);
  updateBadge('choresTargetBadge', activeChoresMatching);

  const chartData = renderWeeklyChart(weeklyStats, currentWeekMonday, targetPerWeek);
  if (chartData) {
    const chapterPoints = state.globalData?.chapterPoints || state.currentVaultData?.chapterPoints || 0;
    const projData = calculateProjections(
      chartData.displayItems,
      chartData.currentMondayKey,
      targetGoal,
      targetWeeks,
      { trackTickets, loginTickets: totalLoginTickets, chapterPoints }
    );
    renderProjectionsView(projData);
    switchChartTab(_activeChartTab);
  }
}

function renderWeeklyChart(weeklyStats, currentMondayKey, targetPacePerWeek) {
  const chartContainer = document.getElementById('weeklyChartContainer');
  const badgeEl = document.getElementById('chartSummaryBadge');
  const headerBadgeEl = document.getElementById('chapterWeekText');
  if (!chartContainer) return;

  const isDark = document.body.classList.contains('dark-mode');

  const colors = {
    gridLine: isDark ? '#1F2C3F' : '#D7CCC8',
    gridText: isDark ? '#94A3B8' : '#3E2723',
    targetLine: isDark ? '#C084FC' : '#7B1FA2',
    targetText: isDark ? '#E9D5FF' : '#4A148C',
    currentPaceLine: isDark ? '#38BDF8' : '#00838F',
    currentPaceText: isDark ? '#BAE6FD' : '#006064',
    axisLabel: isDark ? '#E2E8F0' : '#2E1B17',
    costLabel: isDark ? '#FDE047' : '#4E342E',
    barDoneFill: isDark ? '#16A34A' : '#4CAF50',
    barDoneStroke: isDark ? '#4ADE80' : '#1B5E20',
    barDoneText: isDark ? '#FFFFFF' : '#0F3812',
    barCurFill: isDark ? '#EA580C' : '#E65100',
    barCurStroke: isDark ? '#FBBF24' : '#BF360C',
    barCurText: isDark ? '#FFFBEB' : '#BF360C',
    barEmptyFill: isDark ? '#0D1520' : '#ECEFF1',
    barEmptyStroke: isDark ? '#1F2C3F' : '#78909C',
    barEmptyText: isDark ? '#64748B' : '#455A64',
    barCurEmptyFill: isDark ? '#2D1A0E' : '#FFE0B2',
    barCurEmptyStroke: isDark ? '#EA580C' : '#E65100'
  };

  const TOTAL_CHAPTER_WEEKS = 12;
  const baseEpoch = new Date('2026-11-08T00:00:00.000Z');
  const w2Start = new Date('2026-11-16T00:00:00.000Z');
  const weekMondays = [
    '2026-11-09',
    '2026-11-16',
    '2026-11-23',
    '2026-11-30',
    '2026-12-07',
    '2026-12-14',
    '2026-12-21',
    '2026-12-28',
    '2027-01-04',
    '2027-01-11',
    '2027-01-18',
    '2027-01-25'
  ];

  // Merge any legacy Sunday Nov 08 (or 2026-11-02) entries into Week 1 without shifting chart
  ['2026-11-02', '2026-11-08'].forEach(legacyKey => {
    if (weeklyStats[legacyKey] && weekMondays[0]) {
      const w1Key = weekMondays[0];
      if (!weeklyStats[w1Key]) {
        weeklyStats[w1Key] = { tickets: 0, cost: 0, delivTix: 0, bountyTix: 0, bountyBonusTix: 0, animalBountyTix: 0, choreTix: 0 };
      }
      const pre = weeklyStats[legacyKey];
      weeklyStats[w1Key].tickets += (pre.tickets || 0);
      weeklyStats[w1Key].cost += (pre.cost || 0);
      weeklyStats[w1Key].delivTix += (pre.delivTix || 0);
      weeklyStats[w1Key].bountyTix += (pre.bountyTix || 0);
      weeklyStats[w1Key].bountyBonusTix = (weeklyStats[w1Key].bountyBonusTix || 0) + (pre.bountyBonusTix || 0);
      weeklyStats[w1Key].animalBountyTix += (pre.animalBountyTix || 0);
      weeklyStats[w1Key].choreTix += (pre.choreTix || 0);
      delete weeklyStats[legacyKey];
    }
  });

  const displayItems = [];
  weekMondays.forEach((mondayKey, idx) => {
    const isCurrent = (mondayKey === currentMondayKey);
    const data = weeklyStats[mondayKey] || {
      tickets: 0,
      cost: 0,
      delivTix: 0,
      bountyTix: 0,
      bountyBonusTix: 0,
      animalBountyTix: 0,
      choreTix: 0
    };

    displayItems.push({
      label: `Week ${idx + 1}`,
      mondayKey,
      tickets: data.tickets || 0,
      cost: data.cost || 0,
      delivTix: data.delivTix || 0,
      bountyTix: data.bountyTix || 0,
      bountyBonusTix: data.bountyBonusTix || 0,
      animalBountyTix: data.animalBountyTix || 0,
      choreTix: data.choreTix || 0,
      isCurrent,
      hasData: Boolean(data.tickets > 0)
    });
  });

  const currentIndex = displayItems.findIndex(d => d.isCurrent);
  const nowMs = Date.now();
  const isPreSeason = (currentIndex === -1) && (nowMs < baseEpoch.getTime());
  let activeWeekNum = 0;
  if (!isPreSeason) {
    if (nowMs < w2Start.getTime()) {
      activeWeekNum = 1;
    } else if (currentIndex !== -1) {
      activeWeekNum = currentIndex + 1;
    } else {
      const diffAfterW1 = (nowMs - w2Start.getTime()) / (1000 * 60 * 60 * 24);
      activeWeekNum = Math.min(TOTAL_CHAPTER_WEEKS, Math.floor(diffAfterW1 / 7) + 2);
    }
  }
  const weekLabelText = isPreSeason ? 'WEEK 0 (PRE-SEASON)' : `WEEK ${activeWeekNum} OF ${TOTAL_CHAPTER_WEEKS} WEEKS (UTC)`;
  if (badgeEl) {
    badgeEl.textContent = weekLabelText;
  }
  if (headerBadgeEl) {
    headerBadgeEl.textContent = weekLabelText;
  }

  // Calculate Current Pace (Weekly Average Pace based on time elapsed so far)
  let currentPace = 0;
  if (!isPreSeason) {
    if (currentIndex !== -1) {
      const isW1 = (currentIndex === 0);
      const daysInThisWeek = isW1 ? 8 : 7;
      const currentMonMs = new Date(currentMondayKey + 'T00:00:00.000Z').getTime();
      const weekStartMs = isW1 ? baseEpoch.getTime() : currentMonMs;
      const daysPassedInWeek = Math.max(0.2, Math.min(daysInThisWeek, (nowMs - weekStartMs) / (24 * 60 * 60 * 1000)));
      const elapsedWeeks = currentIndex + (daysPassedInWeek / daysInThisWeek);
      const totalEarnedSoFar = displayItems.slice(0, currentIndex + 1).reduce((sum, d) => sum + (d.tickets || 0), 0);
      if (elapsedWeeks > 0 && totalEarnedSoFar > 0) {
        currentPace = Math.round(totalEarnedSoFar / elapsedWeeks);
      }
    } else {
      const activeWeeks = displayItems.filter(d => d.tickets > 0);
      currentPace = activeWeeks.length > 0 ? Math.round(activeWeeks.reduce((sum, d) => sum + d.tickets, 0) / activeWeeks.length) : 0;
    }
  }

  const barWidth = 52;
  const barGap = 24;
  const leftPadding = 50;
  const rightPadding = 75;
  const topPadding = 40;
  const bottomPadding = 58;

  const chartHeight = 275;
  const plotHeight = chartHeight - topPadding - bottomPadding;
  const chartWidth = leftPadding + (displayItems.length * (barWidth + barGap)) + rightPadding;

  const maxRecordedTickets = Math.max(...displayItems.map(d => d.tickets), targetPacePerWeek, currentPace, 50);
  const yMax = Math.ceil((maxRecordedTickets * 1.25) / 20) * 20;

  const gridCount = 4;
  let gridLinesSvg = '';
  for (let i = 0; i <= gridCount; i++) {
    const val = Math.round((yMax / gridCount) * i);
    const yPos = topPadding + plotHeight - (val / yMax) * plotHeight;
    gridLinesSvg += `
      <line x1="${leftPadding}" y1="${yPos}" x2="${chartWidth - rightPadding}" y2="${yPos}" stroke="${colors.gridLine}" stroke-dasharray="3,3" stroke-width="1.5" />
      <text x="${leftPadding - 8}" y="${yPos + 4}" font-size="12" font-weight="900" fill="${colors.gridText}" text-anchor="end">${val}</text>
    `;
  }

  let targetLineSvg = '';
  let currentPaceLineSvg = '';

  if (targetPacePerWeek > 0 || currentPace > 0) {
    const targetY = targetPacePerWeek > 0 ? (topPadding + plotHeight - (targetPacePerWeek / yMax) * plotHeight) : null;
    const currentY = currentPace > 0 ? (topPadding + plotHeight - (currentPace / yMax) * plotHeight) : null;

    let targetTextY = targetY !== null ? targetY + 4 : 0;
    let currentTextY = currentY !== null ? currentY + 4 : 0;

    // Prevent text overlap if the two lines are close to each other
    if (targetY !== null && currentY !== null && Math.abs(targetY - currentY) < 16) {
      if (currentY <= targetY) {
        currentTextY = currentY - 4;
        targetTextY = targetY + 12;
      } else {
        currentTextY = currentY + 12;
        targetTextY = targetY - 4;
      }
    }

    if (targetY !== null) {
      targetLineSvg = `
        <line x1="${leftPadding}" y1="${targetY}" x2="${chartWidth - rightPadding}" y2="${targetY}" stroke="${colors.targetLine}" stroke-dasharray="5,5" stroke-width="2" />
        <text x="${chartWidth - rightPadding + 6}" y="${targetTextY}" font-size="11" font-weight="900" fill="${colors.targetText}">Target: ${targetPacePerWeek}</text>
      `;
    }

    if (currentPace > 0 && currentY !== null) {
      currentPaceLineSvg = `
        <line x1="${leftPadding}" y1="${currentY}" x2="${chartWidth - rightPadding}" y2="${currentY}" stroke="${colors.currentPaceLine}" stroke-dasharray="3,3" stroke-width="2" />
        <text x="${chartWidth - rightPadding + 6}" y="${currentTextY}" font-size="11" font-weight="900" fill="${colors.currentPaceText}">Pace: ${currentPace}</text>
      `;
    }
  }

  let barsSvg = '';
  displayItems.forEach((item, idx) => {
    const xPos = leftPadding + (idx * (barWidth + barGap)) + (barGap / 2);
    const barHeight = Math.max(4, (item.tickets / yMax) * plotHeight);
    const yPos = topPadding + plotHeight - barHeight;

    let barFill = item.hasData ? colors.barDoneFill : colors.barEmptyFill;
    let strokeColor = item.hasData ? colors.barDoneStroke : colors.barEmptyStroke;
    let tixTextColor = item.hasData ? colors.barDoneText : colors.barEmptyText;

    if (item.isCurrent) {
      barFill = item.hasData ? colors.barCurFill : colors.barCurEmptyFill;
      strokeColor = item.hasData ? colors.barCurStroke : colors.barCurEmptyStroke;
      tixTextColor = item.hasData ? colors.barCurText : colors.barEmptyText;
    }

    const tixLabel = item.tickets > 0 ? `${item.tickets}` : '0';
    const costText = item.cost > 0 ? `${formatSFL(item.cost)} SFL` : '';
    const bonusTitleText = item.bountyBonusTix > 0 ? ` (incl. +${item.bountyBonusTix} Board Bonus)` : '';

    barsSvg += `
      <g class="chart-bar-group" 
         onmouseenter="showChartTooltip(event, '${item.label}', '${item.mondayKey}', ${item.delivTix}, ${item.bountyTix}, ${item.animalBountyTix}, ${item.choreTix}, ${item.tickets}, ${item.cost}, ${item.bountyBonusTix || 0})"
         onmousemove="moveChartTooltip(event)"
         onmouseleave="hideChartTooltip()"
         onclick="showChartTooltip(event, '${item.label}', '${item.mondayKey}', ${item.delivTix}, ${item.bountyTix}, ${item.animalBountyTix}, ${item.choreTix}, ${item.tickets}, ${item.cost}, ${item.bountyBonusTix || 0})"
         style="cursor: pointer;">
        <rect x="${xPos}" y="${yPos}" width="${barWidth}" height="${barHeight}" rx="6" fill="${barFill}" stroke="${strokeColor}" stroke-width="2">
          <title>📅 ${item.label} (${item.mondayKey})\n📦 Deliveries: ${item.delivTix} Tix\n📜 Bounties: ${item.bountyTix} Tix${bonusTitleText}\n🐄 Animal Bounties: ${item.animalBountyTix} Tix\n🧹 Chores: ${item.choreTix} Tix\n🎟️ Total: ${item.tickets} Tix\n💰 Cost: ${formatSFL(item.cost)} SFL</title>
        </rect>
        <text x="${xPos + (barWidth / 2)}" y="${yPos - 8}" font-size="13" font-weight="900" fill="${tixTextColor}" text-anchor="middle">${tixLabel}</text>
        <text x="${xPos + (barWidth / 2)}" y="${topPadding + plotHeight + 18}" font-size="12" font-weight="900" fill="${colors.axisLabel}" text-anchor="middle">${item.label}</text>
        <text x="${xPos + (barWidth / 2)}" y="${topPadding + plotHeight + 31}" font-size="9.5" font-weight="700" fill="${colors.gridText}" text-anchor="middle">${new Date(item.mondayKey + 'T00:00:00.000Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}</text>
        ${costText ? `<text x="${xPos + (barWidth / 2)}" y="${topPadding + plotHeight + 44}" font-size="10" font-weight="900" fill="${colors.costLabel}" text-anchor="middle">${costText}</text>` : ''}
      </g>
    `;
  });

  chartContainer.innerHTML = `
    <svg viewBox="0 0 ${chartWidth} ${chartHeight}" style="min-width: 100%; width: ${chartWidth}px; height: ${chartHeight}px; display: block; font-family: inherit;">
      ${gridLinesSvg}
      ${targetLineSvg}
      ${currentPaceLineSvg}
      ${barsSvg}
    </svg>
  `;

  return { displayItems, currentMondayKey };
}

export function showChartTooltip(e, label, mondayKey, delivTix, bountyTix, animalBountyTix, choreTix, totalTix, totalCost, bountyBonusTix = 0) {
  let tooltip = document.getElementById('chartFloatingTooltip');
  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.id = 'chartFloatingTooltip';
    tooltip.className = 'chart-floating-tooltip';
    document.body.appendChild(tooltip);
  }

  const sflCostStr = formatSFL(totalCost || 0);
  const bonusBadgeHtml = bountyBonusTix > 0 ? ` <span style="color:#FFD54F; font-size:11px; font-weight:900;">(+${bountyBonusTix} Board Bonus)</span>` : '';

  tooltip.innerHTML = `
    <div style="color:#FFD54F; font-size:12.5px; font-weight:900; border-bottom:1px dashed #d2b48c; padding-bottom:4px; margin-bottom:6px;">
      📅 <strong>${(label || 'WEEK').toUpperCase()} BREAKDOWN:</strong>
    </div>
    <div style="display:flex; flex-direction:column; gap:4px; font-size:12px; font-weight:bold;">
      <div style="display:flex; justify-content:space-between; gap:14px; color:#FFF8DC; align-items:center;"><span>📦 Deliveries:</span><strong style="color:#FFFFFF; font-size:12.5px; display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} ${delivTix || 0} Tix</strong></div>
      <div style="display:flex; justify-content:space-between; gap:14px; color:#FFF8DC; align-items:center;"><span>📜 Bounties:</span><strong style="color:#FFFFFF; font-size:12.5px; display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} ${bountyTix || 0} Tix${bonusBadgeHtml}</strong></div>
      <div style="display:flex; justify-content:space-between; gap:14px; color:#FFF8DC; align-items:center;"><span>🐄 Animal Bounties:</span><strong style="color:#FFFFFF; font-size:12.5px; display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} ${animalBountyTix || 0} Tix</strong></div>
      <div style="display:flex; justify-content:space-between; gap:14px; color:#FFF8DC; align-items:center;"><span>🧹 Chores:</span><strong style="color:#FFFFFF; font-size:12.5px; display:inline-flex; align-items:center; gap:3px;">${renderChapterTicketIcon(13)} ${choreTix || 0} Tix</strong></div>
    </div>
    <div style="border-top:1px dashed #d2b48c; padding-top:5px; margin-top:6px; display:flex; justify-content:space-between; align-items:center; font-size:12px; font-weight:900;">
      <span style="color:#81C784; display:inline-flex; align-items:center; gap:4px;">${renderChapterTicketIcon(14)} Total: +${totalTix || 0} Tix</span>
      <span style="color:#FFD54F;">💰 ${sflCostStr} SFL</span>
    </div>
  `;

  tooltip.style.display = 'block';
  positionChartTooltip(e, tooltip);
}

export function moveChartTooltip(e) {
  const tooltip = document.getElementById('chartFloatingTooltip');
  if (tooltip && tooltip.style.display === 'block') {
    positionChartTooltip(e, tooltip);
  }
}

export function hideChartTooltip() {
  const tooltip = document.getElementById('chartFloatingTooltip');
  if (tooltip) {
    tooltip.style.display = 'none';
  }
}

function positionChartTooltip(e, tooltip) {
  const x = e.clientX || (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
  const y = e.clientY || (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
  
  const tooltipWidth = 230;
  const tooltipHeight = 150;
  
  let left = x + 15;
  let top = y - tooltipHeight - 10;
  
  if (typeof window !== 'undefined') {
    if (left + tooltipWidth > window.innerWidth - 10) {
      left = x - tooltipWidth - 15;
    }
    if (top < 10) {
      top = y + 20;
    }
  }
  
  tooltip.style.left = `${Math.max(10, left)}px`;
  tooltip.style.top = `${Math.max(10, top)}px`;
}
