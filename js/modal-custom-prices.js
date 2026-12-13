// Sunflower Land Custom Resource Prices Modal
// Allows client-side (localStorage) SFL overrides for resources, crops, fruits, animals, and recipes.

import {
  state,
  formatSFL,
  isAnimalBounty,
  getCustomPrices,
  saveCustomPricesConfig,
  getTaxPercent,
  saveTaxPercentConfig,
  applyCustomPricesToItems,
  getMarketUnitPrice
} from './state.js';
import { renderItemIcon } from './item-icons.js';
import { BASELINE_PRICES, SFL_RECIPES } from '../pricing.js';

export const CORE_CUSTOM_PRICE_CATALOG = [
  // Core Resources
  { key: 'wood', label: 'Wood', category: 'Resources' },
  { key: 'stone', label: 'Stone', category: 'Resources' },
  { key: 'iron', label: 'Iron', category: 'Resources' },
  { key: 'gold', label: 'Gold', category: 'Resources' },
  { key: 'crimstone', label: 'Crimstone', category: 'Resources' },
  { key: 'obsidian', label: 'Obsidian', category: 'Resources' },
  { key: 'sunstone', label: 'Sunstone', category: 'Resources' },
  { key: 'oil', label: 'Oil', category: 'Resources' },
  { key: 'sand', label: 'Sand', category: 'Resources' },
  { key: 'salt', label: 'Salt', category: 'Resources' },

  // Animal Products
  { key: 'egg', label: 'Egg', category: 'Animals' },
  { key: 'milk', label: 'Milk', category: 'Animals' },
  { key: 'wool', label: 'Wool', category: 'Animals' },
  { key: 'merino wool', label: 'Merino Wool', category: 'Animals' },
  { key: 'leather', label: 'Leather', category: 'Animals' },
  { key: 'feather', label: 'Feather', category: 'Animals' },
  { key: 'honey', label: 'Honey', category: 'Animals' },

  // Crops
  { key: 'sunflower', label: 'Sunflower', category: 'Crops' },
  { key: 'potato', label: 'Potato', category: 'Crops' },
  { key: 'pumpkin', label: 'Pumpkin', category: 'Crops' },
  { key: 'carrot', label: 'Carrot', category: 'Crops' },
  { key: 'cabbage', label: 'Cabbage', category: 'Crops' },
  { key: 'beetroot', label: 'Beetroot', category: 'Crops' },
  { key: 'cauliflower', label: 'Cauliflower', category: 'Crops' },
  { key: 'parsnip', label: 'Parsnip', category: 'Crops' },
  { key: 'eggplant', label: 'Eggplant', category: 'Crops' },
  { key: 'corn', label: 'Corn', category: 'Crops' },
  { key: 'radish', label: 'Radish', category: 'Crops' },
  { key: 'wheat', label: 'Wheat', category: 'Crops' },
  { key: 'kale', label: 'Kale', category: 'Crops' },
  { key: 'barley', label: 'Barley', category: 'Crops' },
  { key: 'soybean', label: 'Soybean', category: 'Crops' },
  { key: 'rice', label: 'Rice', category: 'Crops' },
  { key: 'olive', label: 'Olive', category: 'Crops' },
  { key: 'rhubarb', label: 'Rhubarb', category: 'Crops' },
  { key: 'zucchini', label: 'Zucchini', category: 'Crops' },
  { key: 'yam', label: 'Yam', category: 'Crops' },
  { key: 'broccoli', label: 'Broccoli', category: 'Crops' },
  { key: 'pepper', label: 'Pepper', category: 'Crops' },
  { key: 'onion', label: 'Onion', category: 'Crops' },
  { key: 'turnip', label: 'Turnip', category: 'Crops' },
  { key: 'artichoke', label: 'Artichoke', category: 'Crops' },

  // Fruits
  { key: 'apple', label: 'Apple', category: 'Fruits' },
  { key: 'banana', label: 'Banana', category: 'Fruits' },
  { key: 'orange', label: 'Orange', category: 'Fruits' },
  { key: 'blueberry', label: 'Blueberry', category: 'Fruits' },
  { key: 'tomato', label: 'Tomato', category: 'Fruits' },
  { key: 'lemon', label: 'Lemon', category: 'Fruits' },
  { key: 'grape', label: 'Grape', category: 'Fruits' },

  // Exotics & Baits
  { key: 'duskberry', label: 'Duskberry', category: 'Exotics' },
  { key: 'lunara', label: 'Lunara', category: 'Exotics' },
  { key: 'celestine', label: 'Celestine', category: 'Exotics' },
  { key: 'ruffroot', label: 'Ruffroot', category: 'Exotics' },
  { key: 'chewed bone', label: 'Chewed Bone', category: 'Exotics' },
  { key: 'heart leaf', label: 'Heart Leaf', category: 'Exotics' },
  { key: 'moonfur', label: 'Moonfur', category: 'Exotics' },
  { key: 'ribbon', label: 'Ribbon', category: 'Exotics' },
  { key: 'dewberry', label: 'Dewberry', category: 'Exotics' },
  { key: 'wild grass', label: 'Wild Grass', category: 'Exotics' },
  { key: 'frost pebble', label: 'Frost Pebble', category: 'Exotics' },
  { key: 'saltwort', label: 'Saltwort', category: 'Exotics' },
  { key: 'capsule bait', label: 'Capsule Bait', category: 'Baits' },
  { key: 'umbrella bait', label: 'Umbrella Bait', category: 'Baits' },
  { key: 'crimson baitfish', label: 'Crimson Baitfish', category: 'Baits' }
];

const IGNORED_RECIPE_AND_PRICE_KEYS = new Set([
  'coins', 'coin', 'sfl_coin_rate',
  'oil /1', 'oil 50/3 harvest',
  'chiogga', 'olive founder', 'spaghettti al limone', 'power smothie', 'treasurecrab'
]);

const SINGULAR_ALIAS_KEYS = {
  eggs: 'egg',
  merinowool: 'merino wool'
};

let _draftCustomPrices = null;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function titleCase(str) {
  return String(str || '')
    .split(/\s+/)
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function detectCatalogCategory(cleanKey) {
  if (/pickaxe|axe|rod|shovel|drill|pot/.test(cleanKey)) return 'Tools';
  if (/pansy|cosmos|lavender|gladiolus|edelweiss|clover|daffodil|balloon|lotus|carnation|frostbloom|prism petal|enigma/.test(cleanKey)) return 'Flowers';
  if (/doll/.test(cleanKey)) return 'Dolls';
  if (/crab|lobster|shrimp|mussel|isopod|sea slug|sea snail|garden eel|sea grapes|octopus|barnacle|oyster|anemone|sea urchin|snapper|flounder|anchovy|butterflyfish|halibut|blowfish|porgy|clownfish|sea bass|sea horse|muskellunge|mackerel|squid|eel|tilapia|napoleanfish|surgeonfish|turkeyfish|walleye|angelfish|ray|blackfish|shark|tuna|mahi|marlin|weakfish|oarfish|football fish|sunfish|cobia|knifejaw|trout|coelacanth|parrotfish/.test(cleanKey)) return 'Fish & Sea';
  if (/juice|shake|smoothie|smoothies|lot|detox|blast/.test(cleanKey)) return 'Drinks';
  if (/cake|pie|cheese|broth|mash|tofu|omelette|stew|potato|pizza|popcorn|soup|roast|carrot|tart|bun|ganoush|salad|burger|sandwich|brunch|treat|pancakes|veggies|spaghetti|rice|scramble|blaze|bite|fries|cheddar|sauerkraut|syrup|antipasto|eggs|aged|pickled|surprise|mix|blend|worm|grub|wiggler/.test(cleanKey)) return 'Crafted / Food';
  if (/timber|crimsteel|cushion|fibre|bee box|hardened leather|refined salt|fish stick|crab stick|fish oil|fish flake/.test(cleanKey)) return 'Materials';
  if (/emblem/.test(cleanKey)) return 'Emblems';
  return 'Items';
}

export function buildCombinedCatalog(customPrices = {}) {
  const byKey = new Map();
  const seenStripped = new Set();

  const registerItem = (rawName, category = null) => {
    const normalized = String(rawName || '').toLowerCase().trim();
    if (!normalized) return;
    const clean = SINGULAR_ALIAS_KEYS[normalized] || normalized;
    if (IGNORED_RECIPE_AND_PRICE_KEYS.has(clean)) return;
    if (clean.includes('-') || clean.includes('_')) return;

    const stripped = clean.replace(/[^a-z0-9]/g, '');
    if (!stripped) return;

    if (!byKey.has(clean)) {
      // Avoid adding an unspaced alias (e.g. "pumpkinsoup") if "pumpkin soup" is already registered
      if (seenStripped.has(stripped)) return;
      seenStripped.add(stripped);
      byKey.set(clean, {
        key: clean,
        label: titleCase(clean),
        category: category || detectCatalogCategory(clean)
      });
    }
  };

  // 1. Core curated resources, animals, crops, fruits, exotics, baits
  CORE_CUSTOM_PRICE_CATALOG.forEach(item => {
    seenStripped.add(item.key.replace(/[^a-z0-9]/g, ''));
    byKey.set(item.key, { ...item });
  });

  // 2. All craftable recipes (Tools, Flowers, Fish/Sea, Foods, Drinks, Dolls, Aging Shed)
  Object.keys(SFL_RECIPES || {}).forEach(k => registerItem(k));

  // 3. Baseline & live market prices
  Object.keys(BASELINE_PRICES || {}).forEach(k => registerItem(k));
  Object.keys(state.priceMap || {}).forEach(k => registerItem(k));

  // 4. Non-chore items in loaded deliveries & non-animal bounties (explicitly excludes chores!)
  const deliveryCollections = [
    ...(state.globalData?.deliveries || []),
    ...(state.globalData?.archiveDeliveries || [])
  ];
  deliveryCollections.forEach(d => {
    if (!d || !Array.isArray(d.itemDetails)) return;
    d.itemDetails.forEach(det => registerItem(det?.name, 'In Deliveries'));
  });

  const bountyCollections = [
    ...(state.globalData?.bounties || []),
    ...(state.globalData?.archiveBounties || [])
  ];
  bountyCollections.forEach(b => {
    if (!b || !b.name || isAnimalBounty(b)) return;
    registerItem(b.name, 'In Bounties');
  });

  // 5. Any user-saved or draft overrides
  Object.keys(customPrices || {}).forEach(k => registerItem(k, 'Custom'));

  return Array.from(byKey.values());
}

/** Updates the active override & tax counter badge in the main toolbar. */
export function updateCustomPricesBadge() {
  if (typeof document === 'undefined') return;
  const count = Object.keys(getCustomPrices()).length;
  const taxPct = getTaxPercent();
  const badge = document.getElementById('customPricesCountBadge');
  if (badge) {
    if (count > 0 && taxPct > 0) {
      badge.textContent = `${count} • -${taxPct}%`;
      badge.style.display = 'inline-flex';
    } else if (count > 0) {
      badge.textContent = String(count);
      badge.style.display = 'inline-flex';
    } else if (taxPct > 0) {
      badge.textContent = `-${taxPct}%`;
      badge.style.display = 'inline-flex';
    } else {
      badge.style.display = 'none';
    }
  }
}

function captureDraftInputsFromModal() {
  const modal = document.getElementById('customPricesModal');
  if (!modal) return;
  if (!_draftCustomPrices) _draftCustomPrices = { ...getCustomPrices() };
  const inputs = modal.querySelectorAll?.('.custom-price-field') || [];
  inputs.forEach(input => {
    const key = String(input.getAttribute('data-item-key') || '').toLowerCase().trim();
    if (!key || key === 'coins' || key === 'coin') return;
    const raw = String(input.value || '').trim();
    if (raw === '') {
      delete _draftCustomPrices[key];
      return;
    }
    const parsed = parseFloat(raw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      _draftCustomPrices[key] = parsed;
    }
  });
}

export function openCustomPricesModal() {
  const modal = document.getElementById('customPricesModal');
  if (!modal) return;
  _draftCustomPrices = { ...getCustomPrices() };
  const searchEl = modal.querySelector('#customPricesSearchInput');
  if (searchEl) searchEl.value = '';
  const onlyEl = modal.querySelector('#customPricesOverridesOnly');
  if (onlyEl) onlyEl.checked = false;
  const taxEl = modal.querySelector('#customPricesTaxSelect');
  if (taxEl) taxEl.value = String(getTaxPercent());

  renderCustomPricesList();
  modal.classList.add('show');
}

export function closeCustomPricesModal() {
  _draftCustomPrices = null;
  const modal = document.getElementById('customPricesModal');
  if (modal) modal.classList.remove('show');
}

export function renderCustomPricesList() {
  const modal = document.getElementById('customPricesModal');
  if (!modal) return;
  const listEl = modal.querySelector('#customPricesList');
  if (!listEl) return;

  const activePrices = _draftCustomPrices || getCustomPrices();
  const queryRaw = (modal.querySelector('#customPricesSearchInput')?.value || '').trim().toLowerCase();
  const queryNorm = queryRaw.replace(/[-_]/g, ' ').replace(/\s+/g, ' ');
  const queryStripped = queryRaw.replace(/[^a-z0-9]/g, '');
  const overridesOnly = Boolean(modal.querySelector('#customPricesOverridesOnly')?.checked);

  const items = buildCombinedCatalog(activePrices).filter(item => {
    const hasOverride = activePrices[item.key] !== undefined;
    if (overridesOnly && !hasOverride) return false;
    if (queryNorm) {
      const labelLower = item.label.toLowerCase();
      const keyLower = item.key.toLowerCase();
      const catLower = item.category.toLowerCase();
      const labelStripped = labelLower.replace(/[^a-z0-9]/g, '');
      return (
        labelLower.includes(queryNorm) ||
        keyLower.includes(queryNorm) ||
        catLower.includes(queryNorm) ||
        (queryStripped.length > 0 && labelStripped.includes(queryStripped))
      );
    }
    return true;
  });

  const savedPrices = getCustomPrices();
  const activeCountEl = modal.querySelector('#customPricesActiveSummary');
  if (activeCountEl) {
    const totalActive = Object.keys(savedPrices).length;
    const taxPct = getTaxPercent();
    const parts = [];
    if (totalActive > 0) {
      parts.push(`${totalActive} active override${totalActive === 1 ? '' : 's'}`);
    }
    if (taxPct > 0) {
      parts.push(`Tax -${taxPct}% on all tasks`);
    }
    activeCountEl.textContent = parts.length > 0
      ? `${parts.join(' • ')} (saved locally in browser)`
      : 'No overrides active — all items using market rates';
  }

  if (items.length === 0) {
    listEl.innerHTML = `<div class="custom-prices-empty">No items match "${escapeHtml(queryRaw || 'filter')}".</div>`;
    return;
  }

  listEl.innerHTML = items.map(item => {
    const marketRate = getMarketUnitPrice(item.key) || BASELINE_PRICES[item.key] || 0;
    const overrideVal = activePrices[item.key];
    const hasOverride = overrideVal !== undefined;
    const isFree = hasOverride && overrideVal === 0;
    const inputVal = hasOverride ? String(overrideVal) : '';
    const iconHtml = renderItemIcon(item.label, '📦', 22);
    const safeKeyAttr = escapeHtml(item.key);
    const safeLabel = escapeHtml(item.label);

    return `
      <div class="custom-price-row ${hasOverride ? 'has-override' : ''}" data-item-key="${safeKeyAttr}">
        <div class="custom-price-item-info">
          ${iconHtml}
          <div class="custom-price-item-text">
            <div class="custom-price-name-line">
              <strong>${safeLabel}</strong>
              <span class="custom-price-cat">${escapeHtml(item.category)}</span>
              ${isFree ? '<span class="custom-price-badge free">FREE (0)</span>' : (hasOverride ? '<span class="custom-price-badge">CUSTOM</span>' : '')}
            </div>
            <span class="custom-price-market">Market: ${formatSFL(marketRate)} SFL</span>
          </div>
        </div>
        <div class="custom-price-controls">
          <input
            type="number"
            min="0"
            step="any"
            value="${escapeHtml(inputVal)}"
            data-item-key="${safeKeyAttr}"
            class="custom-price-field"
            placeholder="${marketRate > 0 ? Number(marketRate).toFixed(4) : '0.0000'}"
            title="Custom SFL unit price for ${safeLabel} (enter 0 for Free)"
            onkeydown="if(event.key==='Enter') saveCustomPricesFromModal()"
          />
          <span class="custom-price-unit">SFL</span>
          <button
            type="button"
            class="btn btn-wood custom-price-clear-btn"
            onclick="clearCustomPriceRow('${safeKeyAttr}')"
            title="Reset ${safeLabel} to market price"
            ${!hasOverride ? 'disabled' : ''}
          >✕</button>
        </div>
      </div>
    `;
  }).join('');
}

export function filterCustomPricesList() {
  captureDraftInputsFromModal();
  renderCustomPricesList();
}

async function commitCustomPricesChange(nextPrices, { closeModal = false, taxPercent = undefined } = {}) {
  saveCustomPricesConfig(nextPrices);
  _draftCustomPrices = closeModal ? null : { ...getCustomPrices() };
  if (taxPercent !== undefined) {
    saveTaxPercentConfig(taxPercent);
  }
  applyCustomPricesToItems();
  updateCustomPricesBadge();

  if (closeModal) {
    closeCustomPricesModal();
  } else {
    renderCustomPricesList();
  }

  try {
    const { recalculateAll } = await import('./render.js');
    recalculateAll();
  } catch (e) {}
}

export async function handleCustomTaxChange(val) {
  saveTaxPercentConfig(val);
  applyCustomPricesToItems();
  updateCustomPricesBadge();
  renderCustomPricesList();

  try {
    const { recalculateAll } = await import('./render.js');
    recalculateAll();
  } catch (e) {}
}

export async function clearCustomPriceRow(itemKey) {
  const cleanKey = String(itemKey || '').toLowerCase().trim();
  if (!cleanKey) return;
  captureDraftInputsFromModal();
  if (_draftCustomPrices) delete _draftCustomPrices[cleanKey];

  const current = getCustomPrices();
  if (current[cleanKey] === undefined) {
    renderCustomPricesList();
    return;
  }
  const next = { ...current };
  delete next[cleanKey];
  await commitCustomPricesChange(next, { closeModal: false });
}

export async function saveCustomPricesFromModal() {
  const modal = document.getElementById('customPricesModal');
  if (!modal) return;

  captureDraftInputsFromModal();
  const nextPrices = { ...(_draftCustomPrices || getCustomPrices()) };

  const taxEl = modal.querySelector('#customPricesTaxSelect');
  const nextTax = taxEl ? taxEl.value : undefined;

  await commitCustomPricesChange(nextPrices, { closeModal: true, taxPercent: nextTax });
}

export async function resetCustomPricesToDefault() {
  const modal = document.getElementById('customPricesModal');
  const taxEl = modal ? modal.querySelector('#customPricesTaxSelect') : null;
  if (taxEl) taxEl.value = '0';
  _draftCustomPrices = {};
  await commitCustomPricesChange({}, { closeModal: false, taxPercent: 0 });
}
