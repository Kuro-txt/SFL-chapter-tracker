import { 
  state, 
  getActiveBoostCount, 
  getActiveVipBonus, 
  getMondayBasedWeekId, 
  isAnimalBounty, 
  hasWeeklyBountiesBonus, 
  getDeliveryRecords, 
  preserveCustomDeliveryEdits, 
  preserveCustomTaskEdits,
  getActiveBoostsCostSfl,
  getBoostCostsConfig,
  getCoinRatio,
  getEffectiveMarketPriceMap,
  applyCustomPricesToItems
} from './state.js';
import { BASELINE_PRICES, cloneTaskWithBaselineCosts, getBaselineCostForTask } from '../pricing.js';
import { recalculateAll } from './render.js';
import { calculateTrackTickets } from './chapter-tracks.js';

let fetchCooldownTimer = null;

export async function loadTrackerData() {
  const farmIdInput = document.getElementById('farmId');
  const apiKeyInput = document.getElementById('apiKey');
  const fetchBtn = document.querySelector('button[onclick="loadTrackerData()"]');
  const priceBadge = document.getElementById('priceBadge');

  const farmId = farmIdInput?.value.trim() || state.currentVaultData?.farmId;
  const apiKey = apiKeyInput?.value.trim() || '';
  const currentUsername = state.currentUser || '';

  if (!state.currentUser) {
    if (typeof window.showRegistrationGate === 'function') {
      window.showRegistrationGate('register', '⚠️ Please register or log into your farmer vault first.');
    } else {
      alert('Please register or log into your farmer vault first.');
    }
    return;
  }

  if (!farmId) {
    alert('Please enter your Sunflower Land Farm ID in the FARM ID box first.');
    if (farmIdInput) farmIdInput.focus();
    return;
  }

  localStorage.setItem('sfl_farmId', farmId);
  localStorage.setItem('sfl_apiKey', apiKey);

  if (fetchCooldownTimer) {
    alert('⏳ Please wait for the cooldown before fetching again.');
    return;
  }

  const LOADING_SPINNER_SVG = `<svg class="btn-spinner" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 6px;"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle><path d="M12 2a10 10 0 0 1 10 10"></path></svg>`;

  let secondsLeft = 11;
  let isRequestPending = true;

  const updateFetchBtn = () => {
    if (!fetchBtn) return;
    if (secondsLeft <= 0) {
      fetchBtn.disabled = false;
      fetchBtn.innerHTML = '🌾 FETCH DATA';
    } else if (isRequestPending) {
      fetchBtn.innerHTML = `${LOADING_SPINNER_SVG}<span>FETCHING...</span>`;
    } else {
      fetchBtn.innerHTML = `${LOADING_SPINNER_SVG}<span>WAIT ${secondsLeft}s</span>`;
    }
  };

  if (fetchBtn) {
    fetchBtn.disabled = true;
    updateFetchBtn();

    fetchCooldownTimer = setInterval(() => {
      secondsLeft--;
      if (secondsLeft > 0) {
        updateFetchBtn();
      } else {
        clearInterval(fetchCooldownTimer);
        fetchCooldownTimer = null;
        updateFetchBtn();
      }
    }, 1000);
  }

  if (priceBadge) {
    priceBadge.style.display = 'inline-block';
    priceBadge.textContent = 'FETCHING SFL DATA...';
    priceBadge.style.background = '#FFF9C4';
    priceBadge.style.borderColor = '#FBC02D';
    priceBadge.style.color = '#F57F17';
  }

  try {
    const coinRatioVal = getCoinRatio();
    const queryParams = new URLSearchParams({
      farmId,
      username: currentUsername,
      coinRatio: String(coinRatioVal)
    });
    if (apiKey) queryParams.set('apiKey', apiKey);

    const res = await fetch(`/api/chapter?${queryParams.toString()}`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Server error (${res.status})`);
    }

    const data = await res.json();
    isRequestPending = false;
    updateFetchBtn();

    // Auto-update user's rank from response if provided
    if (data.userRank && data.userRank.rank) {
      if (typeof window.updateUserRankDisplay === 'function') {
        window.updateUserRankDisplay(data.userRank.rank, data.userRank.id, data.userRank.count);
      }
      try {
        localStorage.setItem('sfl_user_rank', JSON.stringify({
          rank: data.userRank.rank,
          name: data.userRank.id || '',
          farmId: data.userRank.farmId,
          count: data.userRank.count
        }));
      } catch (e) {}
    }

    const curWkId = getMondayBasedWeekId();
    let loadedWeeks = {};
    try {
      const localWeeksStr = localStorage.getItem('sfl_cloud_weeks');
      if (localWeeksStr) {
        loadedWeeks = JSON.parse(localWeeksStr);
      }
    } catch (e) {}

    let existingArchiveDelivs = state.globalData?.archiveDeliveries || [];
    if (!existingArchiveDelivs.length) {
      try {
        const localDelivs = localStorage.getItem('sfl_archive_deliveries');
        if (localDelivs) existingArchiveDelivs = JSON.parse(localDelivs);
      } catch (e) {}
    }
    // Filter out historical deliveries from prior chapters (before Nov 8, 2026) to prevent resurrecting old records
    existingArchiveDelivs = (existingArchiveDelivs || []).filter(d => {
      if (!d) return false;
      const isDone = Boolean(d.checked !== undefined ? d.checked : d.completed) && !d.isSkipped && !d.isManual;
      if (isDone && d.completedDate && d.completedDate < '2026-11-08') return false;
      if (d.id && /_d\d+_\d+$/.test(String(d.id))) return false;
      return true;
    });

    // Preserve custom deliveries onto incoming board deliveries
    preserveCustomDeliveryEdits(data.deliveries, existingArchiveDelivs);

    const existingCurBounties = (loadedWeeks[curWkId]?.bounties?.length ? loadedWeeks[curWkId].bounties : state.globalData?.bounties) || [];
    const existingCurChores = (loadedWeeks[curWkId]?.chores?.length ? loadedWeeks[curWkId].chores : state.globalData?.chores) || [];

    preserveCustomTaskEdits(data.bounties, existingCurBounties, false);
    preserveCustomTaskEdits(data.chores, existingCurChores, true);

    state.globalData = data;
    if (data.marketPrices && typeof data.marketPrices === 'object') {
      state.priceMap = { ...BASELINE_PRICES, ...data.marketPrices };
    } else if (!state.priceMap) {
      state.priceMap = { ...BASELINE_PRICES };
    }

    // 1. Restore historical deliveries, chores, bounties & manual orders
    if (data.vaultData) {
      state.currentVaultData = data.vaultData;
      state.globalData.archiveDeliveries = data.vaultData.archiveDeliveries || [];
      state.globalData.archiveBounties = data.vaultData.archiveBounties || [];
      state.globalData.archiveChores = data.vaultData.archiveChores || [];
      state.globalData.npcSnapshots = data.vaultData.npcSnapshots || {};
      
      if (Array.isArray(data.vaultData.chapterLogs)) {
        try {
          localStorage.setItem('sfl_chapter_logs', JSON.stringify(data.vaultData.chapterLogs));
        } catch (e) {}
      } else {
        try {
          const localLogs = localStorage.getItem('sfl_chapter_logs');
          if (localLogs) state.currentVaultData.chapterLogs = JSON.parse(localLogs);
        } catch (e) {}
      }
      
      const vaultWeeks = data.vaultData.weeks || {};
      loadedWeeks = { ...loadedWeeks, ...vaultWeeks };

      if (vaultWeeks[curWkId]) {
        preserveCustomTaskEdits(vaultWeeks[curWkId].bounties, existingCurBounties, false);
        preserveCustomTaskEdits(vaultWeeks[curWkId].chores, existingCurChores, true);
        if (Array.isArray(vaultWeeks[curWkId].bounties) && vaultWeeks[curWkId].bounties.length > 0) {
          state.globalData.bounties = vaultWeeks[curWkId].bounties;
        }
        if (Array.isArray(vaultWeeks[curWkId].chores) && vaultWeeks[curWkId].chores.length > 0) {
          state.globalData.chores = vaultWeeks[curWkId].chores;
        }
      }

      state.globalData.cloudHistory = {
        logs: data.vaultData.logs || [],
        weeks: loadedWeeks,
        trackTickets: data.vaultData.trackTickets || 0,
        trackCost: data.vaultData.trackCost || 0,
        dailyLoginTickets: data.vaultData.dailyLoginTickets || 0
      };
    } else {
      // Local / Guest persistence fallback
      state.globalData.archiveDeliveries = existingArchiveDelivs;

      if (loadedWeeks[curWkId]) {
        preserveCustomTaskEdits(state.globalData.bounties, existingCurBounties, false);
        preserveCustomTaskEdits(state.globalData.chores, existingCurChores, true);
        const isMan = (x) => Boolean(x?.isManual) || (typeof x?.id === 'string' && x.id.startsWith('manual_'));
        const savedManualChores = (loadedWeeks[curWkId].chores || []).filter(isMan);
        const savedManualBounties = (loadedWeeks[curWkId].bounties || []).filter(isMan);
        state.globalData.bounties = [...(state.globalData.bounties || []), ...savedManualBounties];
        state.globalData.chores = [...(state.globalData.chores || []), ...savedManualChores];
        loadedWeeks[curWkId].bounties = state.globalData.bounties;
        loadedWeeks[curWkId].chores = state.globalData.chores;
      }

      state.globalData.cloudHistory = {
        logs: [],
        weeks: loadedWeeks,
        trackTickets: parseInt(document.getElementById('trackTicketsInput')?.value || '0', 10),
        trackCost: parseFloat(document.getElementById('trackCostInput')?.value || '0'),
        dailyLoginTickets: parseInt(localStorage.getItem('sfl_daily_login_count') || '0', 10)
      };
    }

    try {
      localStorage.setItem('sfl_cloud_weeks', JSON.stringify(loadedWeeks));
    } catch (e) {}

    // 2. Active tasks must NEVER retain or carry over custom manual costs
    (state.globalData.deliveries || []).forEach(d => {
      if (!d.completed && !d.checked) {
        delete d.isCustomCost;
        delete d.userCost;
      }
    });
    (state.globalData.chores || []).forEach(c => {
      if (!c.completed && !c.checked && !c.isManual) {
        delete c.isCustomCost;
        delete c.userCost;
      }
    });
    (state.globalData.bounties || []).forEach(b => {
      if (!b.completed && !b.checked && !b.isManual) {
        delete b.isCustomCost;
        delete b.userCost;
      }
    });

    // 3. Merge historical archive with live board deliveries without dropping past/manual orders
    state.globalData.archiveDeliveries = getDeliveryRecords();
    try {
      localStorage.setItem('sfl_archive_deliveries', JSON.stringify(state.globalData.archiveDeliveries));
    } catch (e) {}

    if (data.vaultData) {

      if (data.vaultData.dailyLoginTickets !== undefined) {
        const loginCountEl = document.getElementById('dailyLoginCount');
        const loginCheckEl = document.getElementById('dailyLoginCheck');
        const todayUtc = new Date().toISOString().split('T')[0];

        if (loginCountEl) loginCountEl.value = data.vaultData.dailyLoginTickets;
        if (loginCheckEl) loginCheckEl.checked = (data.vaultData.lastDailyLoginDate === todayUtc);
        localStorage.setItem('sfl_daily_login_count', data.vaultData.dailyLoginTickets);
        if (data.vaultData.lastDailyLoginDate) {
          localStorage.setItem('sfl_daily_login_last_date', data.vaultData.lastDailyLoginDate);
        }
      }

      if (data.vaultData.trackTickets !== undefined) {
        const trackTixEl = document.getElementById('trackTicketsInput');
        if (trackTixEl) {
          trackTixEl.value = data.vaultData.trackTickets;
        }
      }
      if (data.vaultData.trackCost !== undefined) {
        const trackCostEl = document.getElementById('trackCostInput');
        if (trackCostEl) trackCostEl.value = Number(data.vaultData.trackCost || 0).toFixed(3);
      }
      if (data.vaultData?.coinRatio !== undefined || data.coinRatio !== undefined) {
        const cr = data.vaultData?.coinRatio !== undefined ? data.vaultData.coinRatio : data.coinRatio;
        if (typeof window.syncCoinRatioUi === 'function') {
          window.syncCoinRatioUi(cr);
        } else {
          const coinRatioEl = document.getElementById('coinsPerSflInput');
          if (coinRatioEl) coinRatioEl.value = cr;
          localStorage.setItem('sfl_coin_ratio', cr);
        }
        if (state.currentVaultData) state.currentVaultData.coinRatio = cr;
        if (state.globalData) state.globalData.coinRatio = cr;
      }
      if (data.vaultData?.targetRatio !== undefined) {
        const tr = data.vaultData.targetRatio;
        const targetRatioEl = document.getElementById('targetRatioInput');
        if (targetRatioEl) targetRatioEl.value = tr > 0 ? tr : '';
        localStorage.setItem('sfl_target_ratio', tr > 0 ? tr : '');
      }
      if (data.vaultData?.boostCosts) {
        localStorage.setItem('sfl_boost_costs', JSON.stringify(data.vaultData.boostCosts));
      }

      const { checkAndAutoClaimDailyLogin } = await import('./state.js');
      await checkAndAutoClaimDailyLogin();
    }

    if (data.isVipActive !== undefined) {
      const vipToggle = document.getElementById('vipToggle');
      if (vipToggle) {
        vipToggle.checked = Boolean(data.isVipActive);
        localStorage.setItem('sfl_vip', vipToggle.checked);
      }
    }

    const isVip = Boolean(document.getElementById('vipToggle')?.checked);
    const activeChapterPoints = data.chapterPoints || (data.vaultData?.chapterPoints) || 0;
    const trackTixEl = document.getElementById('trackTicketsInput');
    const trackPointsBadge = document.getElementById('trackPointsBadge');

    if (activeChapterPoints > 0) {
      state.globalData.chapterPoints = activeChapterPoints;
      const autoTrackTickets = calculateTrackTickets(activeChapterPoints, isVip, 'Cave Dwellers');
      if (trackTixEl) {
        trackTixEl.value = autoTrackTickets;
      }
      if (state.globalData?.cloudHistory) {
        state.globalData.cloudHistory.trackTickets = autoTrackTickets;
      }
      localStorage.setItem('sfl_track_manual_tix', autoTrackTickets);

      if (trackPointsBadge) {
        trackPointsBadge.textContent = `${activeChapterPoints.toLocaleString()} pts`;
        trackPointsBadge.style.display = 'inline-block';
      }
    } else {
      const savedManualTix = localStorage.getItem('sfl_track_manual_tix');
      if (trackTixEl && savedManualTix !== null && !isNaN(parseInt(savedManualTix, 10))) {
        trackTixEl.value = savedManualTix;
        if (state.globalData?.cloudHistory) {
          state.globalData.cloudHistory.trackTickets = parseInt(savedManualTix, 10);
        }
      }
      if (trackPointsBadge) {
        trackPointsBadge.style.display = 'none';
      }
    }

    if (priceBadge) {
      const rankSuffix = (data.userRank && data.userRank.rank) ? ` • 🏆 RANK #${data.userRank.rank}` : '';
      if (data.usedBackupKey || data.apiKeyInvalid) {
        priceBadge.textContent = `✔ ${data.pricesLoadedCount || 0} PRICES SYNCED${rankSuffix} (⚠️ API key incorrect, used backup)`;
        priceBadge.style.background = '#FFF8E1';
        priceBadge.style.borderColor = '#FFA000';
        priceBadge.style.color = '#E65100';
        const apiKeyEl = document.getElementById('apiKey');
        if (apiKeyEl) {
          apiKeyEl.style.borderColor = '#FFA000';
          apiKeyEl.title = 'The API key entered was incorrect. Used backup API.';
        }
      } else {
        priceBadge.textContent = `✔ ${data.pricesLoadedCount || 0} PRICES SYNCED${rankSuffix} & SAVED`;
        priceBadge.style.background = '#E8F5E9';
        priceBadge.style.borderColor = '#4CAF50';
        priceBadge.style.color = '#2E7D32';
      }
    }

    applyCustomPricesToItems();
    recalculateAll();

    // Automatically refresh full leaderboard data & rank
    if (typeof window.loadLeaderboardData === 'function') {
      window.loadLeaderboardData(true);
    }
  } catch (err) {
    isRequestPending = false;
    updateFetchBtn();
    const errMsg = err.message || '';
    const isApiKeyError = errMsg.includes('401') || errMsg.toLowerCase().includes('api key') || errMsg.toLowerCase().includes('unauthorized') || errMsg.toLowerCase().includes('incorrect');
    const isRateLimit = errMsg.includes('429') || errMsg.includes('Rate limit') || errMsg.includes('rate limit');
    const isMaintenance = errMsg.includes('503') || errMsg.includes('502') || errMsg.includes('unavailable');
    const isTimeout = errMsg.includes('timeout') || errMsg.includes('aborted') || errMsg.includes('TimeoutError');

    if (priceBadge) {
      if (isApiKeyError) {
        priceBadge.textContent = '⚠️ The API key you entered is incorrect';
        priceBadge.style.background = '#FFF3E0';
        priceBadge.style.borderColor = '#FF9800';
        priceBadge.style.color = '#E65100';
        const apiKeyEl = document.getElementById('apiKey');
        if (apiKeyEl) {
          apiKeyEl.style.borderColor = '#FF9800';
          apiKeyEl.title = 'The API key you entered is incorrect';
        }
      } else if (isRateLimit) {
        priceBadge.textContent = '⏳ Rate limited by SFL — wait 1–2 min then try again';
        priceBadge.style.background = '#FFF9C4';
        priceBadge.style.borderColor = '#F9A825';
        priceBadge.style.color = '#E65100';
      } else if (isMaintenance) {
        priceBadge.textContent = '🔧 SFL servers under maintenance — try again shortly';
        priceBadge.style.background = '#FFF9C4';
        priceBadge.style.borderColor = '#F9A825';
        priceBadge.style.color = '#E65100';
      } else if (isTimeout) {
        priceBadge.textContent = '⏱️ SFL took too long to respond — try again in a moment';
        priceBadge.style.background = '#FFF9C4';
        priceBadge.style.borderColor = '#F9A825';
        priceBadge.style.color = '#E65100';
      } else {
        priceBadge.textContent = `❌ ${errMsg}`;
        priceBadge.style.background = '#FFEBEE';
        priceBadge.style.borderColor = '#E53935';
        priceBadge.style.color = '#B71C1C';
        alert(`Failed to fetch farm data: ${errMsg}`);
      }
    } else {
      if (!isApiKeyError) {
        alert(`Failed to fetch farm data: ${errMsg}`);
      }
    }
  }
}

export function showToast(message, type = 'success', duration = 2500) {
  if (typeof document === 'undefined') return;
  let toast = document.getElementById('appToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'appToast';
    toast.className = 'app-toast';
    document.body.appendChild(toast);
  }
  toast.className = `app-toast ${type} show`;
  toast.innerHTML = message;

  if (typeof window !== 'undefined') {
    if (window._toastTimeout) clearTimeout(window._toastTimeout);
    window._toastTimeout = setTimeout(() => {
      toast.classList.remove('show');
    }, duration);
  } else {
    setTimeout(() => {
      toast.classList.remove('show');
    }, duration);
  }
}
if (typeof window !== 'undefined') window.showToast = showToast;

function setSaveButtonsState(btnState) {
  if (typeof document === 'undefined') return;
  const buttons = document.querySelectorAll('.save-cloud-btn, #saveCloudBtn, #modalSaveCloudBtn');
  buttons.forEach(btn => {
    const textSpan = btn.querySelector('.save-cloud-text');
    if (btnState === 'saving') {
      btn.disabled = true;
      btn.classList.add('btn-saving');
      btn.classList.remove('btn-saved');
      if (textSpan) textSpan.textContent = 'SAVING...';
    } else if (btnState === 'saved') {
      btn.disabled = false;
      btn.classList.remove('btn-saving');
      btn.classList.add('btn-saved');
      if (textSpan) textSpan.textContent = 'SAVED! ✨';
    } else {
      btn.disabled = false;
      btn.classList.remove('btn-saving', 'btn-saved');
      if (textSpan) textSpan.textContent = 'SAVE IN CLOUD';
    }
  });
}

export async function saveProgressToCloudKV(silent = false) {
  if (!state.currentUser) {
    if (!silent) {
      if (typeof window.showRegistrationGate === 'function') {
        window.showRegistrationGate('register', '⚠️ Please register or log in to save your progress in Cloud Vault.');
      } else {
        showToast('⚠️ Please log in to save your progress in Cloud Vault.', 'warning');
      }
    }
    return;
  }

  const farmId = document.getElementById('farmId')?.value.trim() || state.currentVaultData?.farmId;
  if (!farmId) {
    if (!silent) showToast('⚠️ Please enter your Sunflower Land Farm ID.', 'warning');
    return;
  }

  setSaveButtonsState('saving');
  const trackTickets = parseInt(document.getElementById('trackTicketsInput')?.value, 10) || 0;
  const trackCost = parseFloat(document.getElementById('trackCostInput')?.value) || 0;
  const dailyLoginTickets = parseInt(document.getElementById('dailyLoginCount')?.value, 10) || 0;

  const vipBonus = getActiveVipBonus();
  const boostCount = getActiveBoostCount();
  const isDoubleDeliveryActive = Boolean(state.globalData?.isDoubleDeliveryActive);
  const KNOWN_DOUBLE_DELIVERY_DATES = ['2026-09-02'];
  const doubleDeliveryDates = new Set([...(state.globalData?.doubleDeliveryDates || []), ...KNOWN_DOUBLE_DELIVERY_DATES]);

  const todayDate = new Date().toISOString().split('T')[0];
  const currentWeekMonday = getMondayBasedWeekId();
  const savePriceMap = getEffectiveMarketPriceMap();

  let totalEarnedTix = 0;
  let totalEarnedCost = 0;
  const todayCompletedDeliveries = [];

  let calculatedTotalTickets = trackTickets + dailyLoginTickets;
  let calculatedTotalCost = trackCost + getActiveBoostsCostSfl();

  // 1. Deliveries Calculation (using baseline market costs so client customPrices/tax never leak to DB)
  const masterDeliveries = getDeliveryRecords();
  const npcDoubleClaimedInSave = new Set();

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
    const isDone = (d.checked !== undefined ? d.checked : Boolean(d.completed)) && !d.isSkipped;
    if (isDone) {
      const base = d.baseTickets !== undefined ? d.baseTickets : (d.tickets || 2);
      const isManual = Boolean(d.isManual) || (typeof d.id === 'string' && d.id.startsWith('manual_'));
      const isStacked = Boolean(d.isStacked);
      const compDate = d.completedDate || (d.completedAt ? new Date(d.completedAt).toISOString().split('T')[0] : todayDate);
      const itemWeekId = getMondayBasedWeekId(d.weekId || compDate);
      d.weekId = itemWeekId;
      const isToday = !isManual && (compDate === todayDate);

      const isDoubleDay = doubleDeliveryDates.has(compDate) || (isDoubleDeliveryActive && compDate === todayDate);
      const npcClean = (d.from || d.name || '').toLowerCase().trim();
      const doubleKey = `${npcClean}_${compDate}`;

      let yieldAmt = base;
      if (!isManual) {
        const withBonuses = base + vipBonus + boostCount;
        if (!isStacked) {
          const wasDouble = Boolean(d.hasDoubleBonus);
          if (wasDouble && !npcDoubleClaimedInSave.has(doubleKey)) {
            yieldAmt = withBonuses * 2;
            npcDoubleClaimedInSave.add(doubleKey);
            d.hasDoubleBonus = true;
          } else if (isDoubleDay && !npcDoubleClaimedInSave.has(doubleKey)) {
            yieldAmt = withBonuses * 2;
            npcDoubleClaimedInSave.add(doubleKey);
            d.hasDoubleBonus = true;
          } else {
            yieldAmt = withBonuses;
            d.hasDoubleBonus = false;
          }
        } else {
          yieldAmt = withBonuses;
          d.hasDoubleBonus = false;
        }
      }

      calculatedTotalTickets += yieldAmt;
      const lineCost = getBaselineCostForTask(d, savePriceMap);
      calculatedTotalCost += lineCost;

      if (isToday) {
        totalEarnedTix += yieldAmt;
        totalEarnedCost += lineCost;
        todayCompletedDeliveries.push({
          name: d.name || d.from,
          yield: yieldAmt,
          cost: lineCost,
          weekId: itemWeekId
        });
      }
    }
  });

  // 2. Current Bounties
  (state.globalData?.bounties || []).forEach(b => {
    const isTicked = b.checked !== undefined ? b.checked : Boolean(b.completed);
    if (isTicked) {
      const base = b.baseTickets !== undefined ? b.baseTickets : (b.tickets || 0);
      const isManual = Boolean(b.isManual) || (typeof b.id === 'string' && b.id.startsWith('manual_'));
      const isFixedTix = isManual || Boolean(b.isCustomTickets) || b.userTickets !== undefined;
      const yieldAmt = isFixedTix ? (b.userTickets !== undefined ? b.userTickets : base) : (base + boostCount);
      const lineCost = getBaselineCostForTask(b, savePriceMap);
      calculatedTotalTickets += yieldAmt;
      calculatedTotalCost += lineCost;
    }
  });
  if (hasWeeklyBountiesBonus(state.globalData?.bounties)) {
    calculatedTotalTickets += 100;
  }

  // 3. Current Chores
  (state.globalData?.chores || []).forEach(c => {
    const isTicked = c.checked !== undefined ? c.checked : Boolean(c.completed);
    if (isTicked) {
      const base = c.baseTickets !== undefined ? c.baseTickets : (c.tickets || 1);
      const isManual = Boolean(c.isManual) || (typeof c.id === 'string' && c.id.startsWith('manual_'));
      const yieldAmt = c.isManual ? base : (base + vipBonus + boostCount);
      const lineCost = getBaselineCostForTask(c, savePriceMap);
      calculatedTotalTickets += yieldAmt;
      calculatedTotalCost += lineCost;
    }
  });

  // 4. Past Weeks Preservation & Cumulative Totals (cloned with baseline market costs)
  const existingWeeks = state.globalData?.cloudHistory?.weeks || state.currentVaultData?.weeks || {};
  const mergedWeeks = {};
  Object.entries(existingWeeks).forEach(([wkKey, wk]) => {
    if (!wk || typeof wk !== 'object') return;
    mergedWeeks[wkKey] = {
      ...wk,
      bounties: (wk.bounties || []).map(b => cloneTaskWithBaselineCosts(b, savePriceMap)),
      chores: (wk.chores || []).map(c => cloneTaskWithBaselineCosts(c, savePriceMap))
    };
  });

  mergedWeeks[currentWeekMonday] = {
    weekId: currentWeekMonday,
    bounties: (state.globalData?.bounties || []).map(b => cloneTaskWithBaselineCosts(b, savePriceMap)),
    chores: (state.globalData?.chores || []).map(c => cloneTaskWithBaselineCosts(c, savePriceMap))
  };

  Object.entries(mergedWeeks).forEach(([wkKey, wk]) => {
    if (wkKey === currentWeekMonday) return;
    (wk.bounties || []).forEach(b => {
      if (b.completed || b.checked) {
        const isMan = Boolean(b.isManual) || (typeof b.id === 'string' && b.id.startsWith('manual_'));
        const isFixedTix = isMan || Boolean(b.isCustomTickets) || b.userTickets !== undefined;
        const bBase = b.userTickets !== undefined ? b.userTickets : (b.baseTickets || b.tickets || 0);
        calculatedTotalTickets += (isFixedTix ? bBase : (bBase + boostCount));
        calculatedTotalCost += getBaselineCostForTask(b, savePriceMap);
      }
    });
    (wk.chores || []).forEach(c => {
      if (c.completed || c.checked) {
        const isMan = Boolean(c.isManual) || (typeof c.id === 'string' && c.id.startsWith('manual_'));
        calculatedTotalTickets += (isMan ? (c.baseTickets || c.tickets || 1) : ((c.baseTickets || c.tickets || 1) + vipBonus + boostCount));
        calculatedTotalCost += getBaselineCostForTask(c, savePriceMap);
      }
    });
    // Add +100 bounty board bonus for past weeks if all regular bounties are completed
    if (hasWeeklyBountiesBonus(wk.bounties)) {
      calculatedTotalTickets += 100;
    }
  });

  if (!state.globalData.cloudHistory) state.globalData.cloudHistory = { logs: [], weeks: {} };
  
  const logEntry = {
    date: todayDate,
    weekId: currentWeekMonday,
    timestamp: new Date().toISOString(),
    ticketsSaved: totalEarnedTix,
    costSaved: totalEarnedCost,
    deliveriesDone: todayCompletedDeliveries,
    milestones: state.globalData?.milestones || {}
  };

  // Bug Fix: Merge today's log entry with existing history instead of resetting
  const pastLogs = Array.isArray(state.globalData.cloudHistory.logs) 
    ? state.globalData.cloudHistory.logs.filter(l => l.date !== todayDate) 
    : [];
  const logs = [logEntry, ...pastLogs].slice(0, 60);
  state.globalData.cloudHistory.logs = logs;

  const cleanList = (arr) => (Array.isArray(arr) ? arr.map(item => cloneTaskWithBaselineCosts(item, savePriceMap)) : []);

  const payload = {
    username: state.currentUser,
    farmId,
    chapterPoints: state.globalData?.chapterPoints || state.currentVaultData?.chapterPoints || 0,
    trackTickets,
    trackCost,
    targetRatio: parseFloat(document.getElementById('targetRatioInput')?.value) || 0,
    coinRatio: getCoinRatio(),
    boostCosts: getBoostCostsConfig(),
    dailyLoginTickets,
    cumulativeTickets: calculatedTotalTickets,
    cumulativeCost: calculatedTotalCost,
    lastDailyLoginDate: localStorage.getItem('sfl_daily_login_last_date') || todayDate,
    weeks: mergedWeeks,
    logs,
    deliveries: cleanList(state.globalData?.deliveries),
    archiveDeliveries: cleanList(masterDeliveries),
    bounties: cleanList(state.globalData?.bounties),
    archiveBounties: cleanList(state.globalData?.archiveBounties),
    chores: cleanList(state.globalData?.chores),
    archiveChores: cleanList(state.globalData?.archiveChores),
    milestones: state.globalData?.milestones || {},
    npcSnapshots: state.globalData?.npcSnapshots || state.currentVaultData?.npcSnapshots || {},
    chapterLogs: state.currentVaultData?.chapterLogs || JSON.parse(localStorage.getItem('sfl_chapter_logs') || '[]')
  };

  try {
    const res = await fetch('/api/chapter?action=saveVault', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Failed to save.');

    state.currentVaultData = data.vaultData;
    if (Array.isArray(data.vaultData.chapterLogs)) {
      try {
        localStorage.setItem('sfl_chapter_logs', JSON.stringify(data.vaultData.chapterLogs));
      } catch (e) {}
    }
    if (state.globalData) {
      state.globalData.cloudHistory = {
        logs: data.vaultData.logs || [],
        weeks: data.vaultData.weeks || {}
      };
      state.globalData.archiveDeliveries = getDeliveryRecords();
      state.globalData.archiveBounties = data.vaultData.archiveBounties || [];
      state.globalData.archiveChores = data.vaultData.archiveChores || [];
      state.globalData.npcSnapshots = data.vaultData.npcSnapshots || {};
    }

    applyCustomPricesToItems();
    recalculateAll();

    setSaveButtonsState('saved');
    if (typeof window !== 'undefined') {
      if (window._saveCloudTimeout) clearTimeout(window._saveCloudTimeout);
      window._saveCloudTimeout = setTimeout(() => {
        setSaveButtonsState('idle');
      }, 2500);
    }

    // Success toast window disabled per user request; button state visually indicates 'SAVED! ✨'
  } catch (err) {
    setSaveButtonsState('idle');
    if (!silent) showToast(`❌ Cloud Save Error: ${err.message}`, 'error');
  }
}
