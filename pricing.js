import { SFL_RECIPES } from './recipes.js';

export { SFL_RECIPES };

// Standard baseline fallback prices for core game resources to guarantee recipes never calculate to 0.000 SFL
export const BASELINE_PRICES = {
  // Core Resources
  "wood": 0.01458541,
  "stone": 0.02585,
  "iron": 0.0701,
  "gold": 0.2882,
  "crimstone": 0.6689,
  "obsidian": 15.1,
  "sunstone": 0.250,
  "oil": 0.015,
  "sand": 0.005,
  "salt": 0.00571184,

  // Animals & Products
  "egg": 0.02998661,
  "eggs": 0.02998661,
  "milk": 0.08987917,
  "wool": 0.05914938,
  "merino wool": 0.007674,
  "merinowool": 0.007674,
  "leather": 0.07824,
  "feather": 0.0052,
  "honey": 0.1049,

  // Crops
  "sunflower": 0.00019987,
  "potato": 0.000235,
  "pumpkin": 0.00070173,
  "carrot": 0.0014494,
  "cabbage": 0.001453,
  "beetroot": 0.005788,
  "cauliflower": 0.00863867,
  "parsnip": 0.0109986,
  "eggplant": 0.0083,
  "corn": 0.015,
  "radish": 0.0096,
  "wheat": 0.016593,
  "kale": 0.022428,
  "barley": 0.021274,
  "soybean": 0.002296,
  "rice": 0.30348,
  "olive": 0.38898,
  "rhubarb": 0.000539,
  "zucchini": 0.000548,
  "yam": 0.0023062,
  "broccoli": 0.002488,
  "pepper": 0.005898,
  "onion": 0.01333,
  "turnip": 0.01419871,
  "artichoke": 0.01126667,

  // Fruits
  "apple": 0.021855,
  "banana": 0.021968,
  "orange": 0.01556667,
  "blueberry": 0.0189,
  "tomato": 0.007218,
  "lemon": 0.009472,
  "grape": 0.2344,

  // Exotics & Foraging
  "duskberry": 0.8865,
  "lunara": 0.4978,
  "celestine": 0.176,
  "ruffroot": 0.41485,
  "chewed bone": 0.38895,
  "heart leaf": 0.407,
  "moonfur": 3.2929,
  "ribbon": 0.4,
  "dewberry": 0.40556667,
  "wild grass": 0.4016,
  "frost pebble": 0.38388,
  "saltwort": 0.049996,

  // Baits & Fish
  "capsule bait": 0.02258,
  "umbrella bait": 0.0177,
  "crimson baitfish": 0.0299,

  // Emblems
  "goblin emblem": 0.050385,
  "bumpkin emblem": 0.0496955,
  "sunflorian emblem": 0.05142,
  "nightshade emblem": 0.043975
};

/** Normalizes seasonal/variant prefixes and suffixes on Sunflower Land item names. */
export function cleanItemName(name) {
  if (!name) return '';
  return String(name).toLowerCase()
    .replace(/\b(spring|summer|autumn|winter)\b/g, '')
    .replace(/\s+[ab]$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Validates and normalizes a user custom resource prices map (allows explicit 0, excludes coins). */
export function sanitizeCustomPrices(map) {
  if (!map || typeof map !== 'object') return {};
  const result = {};
  for (const [rawKey, rawVal] of Object.entries(map)) {
    const clean = String(rawKey || '').toLowerCase().trim();
    if (!clean || clean === 'coins' || clean === 'coin') continue;
    if (rawVal === '' || rawVal === null || rawVal === undefined) continue;
    const num = typeof rawVal === 'number' ? rawVal : parseFloat(rawVal);
    if (Number.isFinite(num) && num >= 0) {
      result[clean] = num;
    }
  }
  return result;
}

function getSearchVariants(name) {
  const clean = String(name || '').toLowerCase().trim();
  const baseClean = cleanItemName(clean);
  const stripped = clean.replace(/[^a-z0-9]/g, '');
  const baseStripped = baseClean.replace(/[^a-z0-9]/g, '');

  return [
    clean,
    stripped,
    baseClean,
    baseStripped,
    clean.replace(/\s+/g, '-'),
    clean.replace(/\s+/g, '_'),
    clean + 's',
    clean + 'es',
    clean.endsWith('s') ? clean.slice(0, -1) : clean,
    clean.endsWith('es') ? clean.slice(0, -2) : clean,
    clean.endsWith('ies') ? clean.slice(0, -3) + 'y' : clean
  ];
}

/** Looks up an explicit user custom price override (returns number >= 0, or undefined). */
export function lookupCustomPrice(name, customPrices) {
  if (!name || !customPrices || typeof customPrices !== 'object') return undefined;
  const variants = getSearchVariants(name);
  for (const v of variants) {
    if (!v || v === 'coins' || v === 'coin') continue;
    const val = customPrices[v];
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      return val;
    }
  }
  return undefined;
}

/** Resolves direct price checking explicit custom overrides first, then coin ratio / live market rate. */
export function getDirectMarketPrice(name, priceMap, customPrices = null) {
  if (!name) return 0;
  const clean = String(name).toLowerCase().trim();

  if (clean === 'coins' || clean === 'coin') {
    const isFree = priceMap && (
      priceMap['sfl_coin_rate'] === 0 ||
      priceMap['sfl_coin_rate'] === '0' ||
      priceMap['sfl_coin_rate'] === 'free' ||
      priceMap['coins'] === 0 ||
      priceMap['coin'] === 0
    );
    if (isFree) return 0;
    if (priceMap && priceMap['coins'] !== undefined && priceMap['coins'] > 0) return priceMap['coins'];
    const coinsPerSfl = (priceMap && priceMap['sfl_coin_rate'] && priceMap['sfl_coin_rate'] > 0) ? priceMap['sfl_coin_rate'] : 1000;
    return 1 / coinsPerSfl;
  }

  const customOverride = lookupCustomPrice(clean, customPrices);
  if (customOverride !== undefined) {
    return customOverride;
  }

  if (!priceMap) return 0;
  const searchNames = getSearchVariants(clean);
  let lowestPrice = 0;
  for (const v of searchNames) {
    if (priceMap[v] !== undefined && priceMap[v] > 0) {
      if (lowestPrice === 0 || priceMap[v] < lowestPrice) {
        lowestPrice = priceMap[v];
      }
    }
  }
  return lowestPrice;
}

function resolveRecipeEntry(name) {
  const clean = String(name || '').toLowerCase().trim();
  const stripped = clean.replace(/[^a-z0-9]/g, '');
  const baseName = cleanItemName(clean);
  const baseStripped = baseName.replace(/[^a-z0-9]/g, '');
  return SFL_RECIPES[clean] || SFL_RECIPES[stripped] || SFL_RECIPES[baseName] || SFL_RECIPES[baseStripped] || null;
}

/** Recursively resolves item unit price using customOverrides -> direct market -> SFL_RECIPES. */
export function getItemUnitPrice(itemName, priceMap, customPrices = {}, depth = 0) {
  if (typeof customPrices === 'number') {
    depth = customPrices;
    customPrices = {};
  }
  if (depth > 6 || !itemName) return 0;

  const customOverride = lookupCustomPrice(itemName, customPrices);
  if (customOverride !== undefined) {
    return customOverride;
  }

  const clean = String(itemName).toLowerCase().trim();
  const directPrice = getDirectMarketPrice(clean, priceMap, null);
  if (directPrice > 0) return directPrice;

  const recipe = resolveRecipeEntry(clean);
  if (recipe) {
    if (recipe.sfl !== undefined && Object.keys(recipe).length === 1) return recipe.sfl;

    let recipeTotal = 0;
    const coinsPerSfl = (priceMap && priceMap['sfl_coin_rate'] && priceMap['sfl_coin_rate'] > 0) ? priceMap['sfl_coin_rate'] : 1000;
    const isFreeCoins = priceMap && (
      priceMap['sfl_coin_rate'] === 0 ||
      priceMap['sfl_coin_rate'] === '0' ||
      priceMap['sfl_coin_rate'] === 'free' ||
      priceMap['coins'] === 0 ||
      priceMap['coin'] === 0
    );

    const ingredients = recipe.ingredients || recipe;
    if (typeof ingredients === 'object') {
      Object.entries(ingredients).forEach(([ingName, ingQty]) => {
        const cleanIng = ingName.toLowerCase().trim();
        if (cleanIng === 'coins' || cleanIng === 'coin') {
          if (!isFreeCoins) {
            recipeTotal += (typeof ingQty === 'number' ? ingQty : parseFloat(ingQty) || 0) / coinsPerSfl;
          }
        } else if (cleanIng === 'sfl') {
          recipeTotal += (typeof ingQty === 'number' ? ingQty : parseFloat(ingQty) || 0);
        } else if (typeof ingQty === 'number') {
          recipeTotal += getItemUnitPrice(ingName, priceMap, customPrices, depth + 1) * ingQty;
        }
      });
      const yieldQty = (recipe.yield && typeof recipe.yield === 'number' && recipe.yield > 0) ? recipe.yield : 1;
      return recipeTotal / yieldQty;
    }
  }
  return 0;
}

/** Returns true if itemName directly matches customPrices or depends on any overridden ingredient via SFL_RECIPES. */
export function doesItemUseCustomPrices(itemName, customPrices, depth = 0) {
  if (depth > 6 || !itemName || !customPrices || typeof customPrices !== 'object') return false;
  if (Object.keys(customPrices).length === 0) return false;

  if (lookupCustomPrice(itemName, customPrices) !== undefined) {
    return true;
  }

  const recipe = resolveRecipeEntry(itemName);
  if (!recipe) return false;

  const ingredients = recipe.ingredients || recipe;
  if (typeof ingredients !== 'object') return false;

  for (const [ingName, ingQty] of Object.entries(ingredients)) {
    const cleanIng = ingName.toLowerCase().trim();
    if (cleanIng === 'coins' || cleanIng === 'coin' || cleanIng === 'sfl') continue;
    if (typeof ingQty === 'number' && doesItemUseCustomPrices(ingName, customPrices, depth + 1)) {
      return true;
    }
  }
  return false;
}

/** Clamps and validates a tax percentage between 0 and 100. */
export function sanitizeTaxPercent(val) {
  if (val === '' || val === null || val === undefined) return 0;
  const num = typeof val === 'number' ? val : parseFloat(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(100, num);
}

/** Returns the cost multiplier for a tax discount (e.g. 10% tax -> 0.9, 0% -> 1). */
export function getTaxMultiplier(taxPercent = 0) {
  const pct = sanitizeTaxPercent(taxPercent);
  return pct === 0 ? 1 : (1 - pct / 100);
}

/**
 * Re-prices a single delivery, bounty, or chore using market priceMap + customPrices + taxPercent.
 * Effective cost = baseCost * (1 - taxPercent / 100).
 * Preserves manual userCost/isCustomCost edits and snapshots baseline market prices for clean rollback.
 */
export function recomputeTaskCost(item, priceMap = {}, customPrices = {}, taxPercent = 0) {
  if (!item || item.isCustomCost || item.userCost !== undefined) return;
  const cleanCustom = sanitizeCustomPrices(customPrices);
  const effectivePriceMap = { ...BASELINE_PRICES, ...(priceMap || {}) };
  const taxMult = getTaxMultiplier(taxPercent);

  if (Array.isArray(item.itemDetails) && item.itemDetails.length > 0) {
    item.itemDetails.forEach(det => {
      if (!det || !det.name) return;
      const qty = typeof det.qty === 'number' ? det.qty : parseFloat(det.qty) || 0;
      const cName = det.name.toLowerCase().trim();

      if (cName === 'coins' || cName === 'coin') {
        const coinPrice = getDirectMarketPrice('coins', effectivePriceMap, null);
        const taxedUnit = coinPrice * taxMult;
        det.unitPrice = taxedUnit;
        det.lineCost = qty * taxedUnit;
        return;
      }

      if (det.marketUnitPrice === undefined && typeof det.unitPrice === 'number') {
        det.marketUnitPrice = det.unitPrice;
      }

      let baseUnit = det.marketUnitPrice !== undefined ? det.marketUnitPrice : (det.unitPrice || 0);
      if (doesItemUseCustomPrices(det.name, cleanCustom)) {
        baseUnit = getItemUnitPrice(det.name, effectivePriceMap, cleanCustom);
      }

      const taxedUnit = baseUnit * taxMult;
      det.unitPrice = taxedUnit;
      det.lineCost = qty * taxedUnit;
    });

    const totalCost = item.itemDetails.reduce((sum, d) => sum + (d.lineCost || 0), 0);
    item.itemsCost = totalCost;
    item.cost = totalCost;
  } else if (item.items && typeof item.items === 'object' && Object.keys(item.items).length > 0) {
    if (item.marketCost === undefined) {
      const existingCost = typeof item.itemsCost === 'number' ? item.itemsCost : (typeof item.cost === 'number' ? item.cost : 0);
      item.marketCost = existingCost;
    }

    const entries = Object.entries(item.items);
    const hasCustomOrCoins = entries.some(([ing]) => {
      const cleanIng = String(ing || '').toLowerCase().trim();
      return cleanIng === 'coins' || cleanIng === 'coin' || doesItemUseCustomPrices(ing, cleanCustom);
    });

    if (hasCustomOrCoins) {
      let baseSum = 0;
      entries.forEach(([ingName, qty]) => {
        const numQty = typeof qty === 'number' ? qty : parseFloat(qty) || 0;
        baseSum += getItemUnitPrice(ingName, effectivePriceMap, cleanCustom) * numQty;
      });
      const taxedTotal = baseSum * taxMult;
      item.itemsCost = taxedTotal;
      item.cost = taxedTotal;
    } else if (item.marketCost !== undefined) {
      const taxedTotal = item.marketCost * taxMult;
      item.itemsCost = taxedTotal;
      item.cost = taxedTotal;
    }
  } else if (item.name) {
    if (item.marketCost === undefined) {
      const existingCost = typeof item.itemsCost === 'number' ? item.itemsCost : (typeof item.cost === 'number' ? item.cost : 0);
      item.marketCost = existingCost;
    }

    let baseCost = item.marketCost !== undefined ? item.marketCost : (item.itemsCost || item.cost || 0);
    if (doesItemUseCustomPrices(item.name, cleanCustom)) {
      baseCost = getItemUnitPrice(item.name, effectivePriceMap, cleanCustom);
    }

    const taxedCost = baseCost * taxMult;
    item.itemsCost = taxedCost;
    item.cost = taxedCost;
  }
}

/**
 * Returns a non-mutating clone of a task with client-only customPrices and tax % stripped
 * (restoring untaxed market baseline costs and deleting temporary snapshot keys).
 * Preserves explicit manual userCost / isCustomCost edits intact.
 */
export function cloneTaskWithBaselineCosts(item, priceMap = {}) {
  if (!item || typeof item !== 'object') return item;
  const clone = { ...item };
  delete clone.marketCost;

  if (clone.isCustomCost || clone.userCost !== undefined) {
    if (Array.isArray(item.itemDetails)) {
      clone.itemDetails = item.itemDetails.map(d => {
        if (!d || typeof d !== 'object') return d;
        const detCopy = { ...d };
        delete detCopy.marketUnitPrice;
        return detCopy;
      });
    }
    return clone;
  }

  const effectivePriceMap = { ...BASELINE_PRICES, ...(priceMap || {}) };

  if (Array.isArray(item.itemDetails) && item.itemDetails.length > 0) {
    let totalCost = 0;
    clone.itemDetails = item.itemDetails.map(d => {
      if (!d || typeof d !== 'object') return d;
      const detCopy = { ...d };
      const qty = typeof detCopy.qty === 'number' ? detCopy.qty : parseFloat(detCopy.qty) || 0;
      const cName = String(detCopy.name || '').toLowerCase().trim();

      let baseUnit;
      if (cName === 'coins' || cName === 'coin') {
        baseUnit = getDirectMarketPrice('coins', effectivePriceMap, null);
      } else {
        baseUnit = detCopy.marketUnitPrice !== undefined ? detCopy.marketUnitPrice : (detCopy.unitPrice || 0);
      }

      delete detCopy.marketUnitPrice;
      detCopy.unitPrice = baseUnit;
      detCopy.lineCost = qty * baseUnit;
      totalCost += detCopy.lineCost;
      return detCopy;
    });

    clone.itemsCost = totalCost;
    clone.cost = totalCost;
    return clone;
  }

  if (item.items && typeof item.items === 'object' && Object.keys(item.items).length > 0) {
    const entries = Object.entries(item.items);
    const hasOnlyCoins = entries.every(([ing]) => {
      const c = String(ing || '').toLowerCase().trim();
      return c === 'coins' || c === 'coin';
    });
    if (hasOnlyCoins) {
      const coinPrice = getDirectMarketPrice('coins', effectivePriceMap, null);
      const coinSum = entries.reduce((s, [, qty]) => s + (parseFloat(qty) || 0) * coinPrice, 0);
      clone.itemsCost = coinSum;
      clone.cost = coinSum;
      return clone;
    }
  }

  if (item.marketCost !== undefined) {
    clone.itemsCost = item.marketCost;
    clone.cost = item.marketCost;
  }

  return clone;
}

/** Returns the untaxed baseline market SFL cost (or preserved manual userCost) for any task. */
export function getBaselineCostForTask(item, priceMap = {}) {
  if (!item || typeof item !== 'object') return 0;
  if (item.isCustomCost || item.userCost !== undefined) {
    return item.userCost !== undefined ? item.userCost : (item.cost || item.itemsCost || 0);
  }
  const cloned = cloneTaskWithBaselineCosts(item, priceMap);
  return cloned.itemsCost !== undefined ? cloned.itemsCost : (cloned.cost || 0);
}
