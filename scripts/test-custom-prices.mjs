import assert from 'assert';
import {
  BASELINE_PRICES,
  sanitizeCustomPrices,
  sanitizeTaxPercent,
  getTaxMultiplier,
  getDirectMarketPrice,
  getItemUnitPrice,
  doesItemUseCustomPrices,
  recomputeTaskCost,
  cloneTaskWithBaselineCosts,
  getBaselineCostForTask
} from '../pricing.js';
import {
  state,
  getCustomPrices,
  saveCustomPricesConfig,
  getTaxPercent,
  saveTaxPercentConfig,
  applyCustomPricesToItems,
  recomputeCoinCosts
} from '../js/state.js';
import { saveProgressToCloudKV } from '../js/api.js';
import {
  openCustomPricesModal,
  filterCustomPricesList,
  clearCustomPriceRow,
  handleCustomTaxChange,
  saveCustomPricesFromModal,
  resetCustomPricesToDefault,
  buildCombinedCatalog
} from '../js/modal-custom-prices.js';

console.log('🧪 Starting Custom Resource Prices Verification Tests...\n');

// Test 1: Sanitization rules (0 allowed as Free, negatives/NaN dropped, coins excluded)
console.log('Test 1: Verifying sanitizeCustomPrices...');
{
  const cleaned = sanitizeCustomPrices({
    ' Wood ': '0',
    'STONE': 0.05,
    'coins': 0.0005,
    'Coin': 0,
    'bad': -5,
    'empty': '',
    'nanVal': 'abc',
    'Sunflower': '0.0001'
  });
  assert.deepStrictEqual(cleaned, {
    wood: 0,
    stone: 0.05,
    sunflower: 0.0001
  });
  console.log('✅ TEST 1 PASSED: Explicit 0 preserved; coins and invalid numbers rejected.\n');
}

// Test 2: Direct + SFL_RECIPES recursive propagation
console.log('Test 2: Verifying SFL_RECIPES recursive propagation with custom overrides...');
{
  const market = { ...BASELINE_PRICES, sfl_coin_rate: 1000, coins: 0.001, coin: 0.001 };
  const customFreeWood = { wood: 0 };

  // Pickaxe recipe: wood x3 + coins x16 => with wood=0, cost = 16 / 1000 = 0.016
  assert.strictEqual(doesItemUseCustomPrices('Pickaxe', customFreeWood), true);
  assert.ok(Math.abs(getItemUnitPrice('Pickaxe', market, customFreeWood) - 0.016) < 1e-9);

  // Rod recipe: wood x3 + stone x1 + coins x20 => 0 + stone + 0.020
  const expectedRod = BASELINE_PRICES.stone + 0.02;
  assert.ok(Math.abs(getItemUnitPrice('Rod', market, customFreeWood) - expectedRod) < 1e-9);

  // Explicit 0 in customPrices wins even if recipe exists
  const freePickaxe = { pickaxe: 0 };
  assert.strictEqual(getItemUnitPrice('Pickaxe', market, freePickaxe), 0);

  // Untraded 0 in market map is NOT treated as free override
  const marketWithZeroWood = { ...market, wood: 0 };
  assert.strictEqual(getDirectMarketPrice('wood', marketWithZeroWood, null), 0);
  assert.strictEqual(getDirectMarketPrice('wood', marketWithZeroWood, { wood: 0 }), 0);

  // Sunflower=0 propagates through Yellow Pansy (50 sunflower + 16 coins)
  const expectedYellowPansy = 16 / 1000;
  assert.ok(Math.abs(getItemUnitPrice('Yellow Pansy', market, { sunflower: 0 }) - expectedYellowPansy) < 1e-9);

  console.log('✅ TEST 2 PASSED: Composite recipe items recalculate accurately.\n');
}

// Test 3: applyCustomPricesToItems covers all collections & protects manual userCost edits
console.log('Test 3: Verifying full task repricing + manual override protection + rollback...');
{
  state.priceMap = { ...BASELINE_PRICES, sfl_coin_rate: 1000, coins: 0.001, coin: 0.001 };
  state.globalData = {
    deliveries: [
      {
        id: 'deliv_1',
        itemDetails: [
          { name: 'Pickaxe', qty: 1, unitPrice: 0.05975623, lineCost: 0.05975623 },
          { name: 'Coins', qty: 10, unitPrice: 0.001, lineCost: 0.01 }
        ],
        itemsCost: 0.06975623,
        cost: 0.06975623
      }
    ],
    archiveDeliveries: [
      {
        id: 'deliv_manual',
        isCustomCost: true,
        userCost: 1.5,
        itemDetails: [{ name: 'Wood', qty: 10, unitPrice: 0.0145, lineCost: 0.145 }],
        itemsCost: 1.5,
        cost: 1.5
      }
    ],
    bounties: [
      { id: 'b1', name: 'Sunflower', cost: 0.01, itemsCost: 0.01 }
    ],
    archiveBounties: [
      { id: 'b2', name: 'Wood', cost: 0.14, itemsCost: 0.14 }
    ],
    chores: [
      { id: 'c1', itemDetails: [{ name: 'Wood', qty: 5, unitPrice: 0.0145, lineCost: 0.0725 }], itemsCost: 0.0725, cost: 0.0725 }
    ],
    archiveChores: [
      { id: 'c2', itemDetails: [{ name: 'Stone', qty: 2, unitPrice: 0.02585, lineCost: 0.0517 }], itemsCost: 0.0517, cost: 0.0517 }
    ],
    cloudHistory: {
      weeks: {
        '2026-11-16': {
          bounties: [{ id: 'wb1', name: 'Wood', cost: 0.14, itemsCost: 0.14 }],
          chores: [{ id: 'wc1', itemDetails: [{ name: 'Stone', qty: 1, unitPrice: 0.02585, lineCost: 0.02585 }], itemsCost: 0.02585, cost: 0.02585 }]
        }
      }
    }
  };

  saveCustomPricesConfig({ wood: 0, sunflower: 0.001, stone: 0.1 });
  applyCustomPricesToItems();

  // Active delivery with Pickaxe (wood=0 -> 0.016) + Coins (0.01) = 0.026
  assert.ok(Math.abs(state.globalData.deliveries[0].itemsCost - 0.026) < 1e-9);
  // Manual delivery preserved at 1.5
  assert.strictEqual(state.globalData.archiveDeliveries[0].cost, 1.5);
  // Bounties & archiveBounties updated
  assert.strictEqual(state.globalData.bounties[0].cost, 0.001);
  assert.strictEqual(state.globalData.archiveBounties[0].cost, 0);
  // Chores & archiveChores updated
  assert.strictEqual(state.globalData.chores[0].cost, 0);
  assert.ok(Math.abs(state.globalData.archiveChores[0].cost - 0.2) < 1e-9);
  // Historical week tasks updated
  assert.strictEqual(state.globalData.cloudHistory.weeks['2026-11-16'].bounties[0].cost, 0);
  assert.ok(Math.abs(state.globalData.cloudHistory.weeks['2026-11-16'].chores[0].cost - 0.1) < 1e-9);

  // Coin ratio change composes with active custom prices cleanly
  recomputeCoinCosts(0); // Free coins -> Pickaxe (wood=0 + 0 coins) + 0 coins = 0
  assert.strictEqual(state.globalData.deliveries[0].itemsCost, 0);

  // Full rollback restores original market prices
  recomputeCoinCosts(1000);
  saveCustomPricesConfig({});
  applyCustomPricesToItems();
  assert.ok(Math.abs(state.globalData.deliveries[0].itemsCost - 0.06975623) < 1e-9);
  assert.strictEqual(state.globalData.bounties[0].cost, 0.01);
  assert.strictEqual(state.globalData.archiveBounties[0].cost, 0.14);
  assert.ok(Math.abs(state.globalData.chores[0].cost - 0.0725) < 1e-9);
  assert.ok(Math.abs(state.globalData.archiveChores[0].cost - 0.0517) < 1e-9);

  console.log('✅ TEST 3 PASSED: All task collections re-price, respect manual edits, and roll back cleanly.\n');
}

// Test 4: Scoped modal save, single-row clear, and reset workflows
console.log('Test 4: Verifying Custom Prices modal save, row clear, and reset...');
{
  const elements = {
    customPricesModal: {
      classList: { add() {}, remove() {} },
      querySelector: (sel) => {
        if (sel === '#customPricesSearchInput') return { value: '' };
        if (sel === '#customPricesOverridesOnly') return { checked: false };
        if (sel === '#customPricesList') return { innerHTML: '' };
        if (sel === '#customPricesActiveSummary') return { textContent: '' };
        return null;
      },
      querySelectorAll: (sel) => {
        if (sel === '.custom-price-field') {
          return [
            { getAttribute: () => 'wood', value: '0' },
            { getAttribute: () => 'stone', value: '0.03' },
            { getAttribute: () => 'iron', value: '' }
          ];
        }
        return [];
      }
    },
    customPricesCountBadge: { textContent: '', style: {} }
  };
  globalThis.document = {
    getElementById: (id) => elements[id] || null
  };

  openCustomPricesModal();
  filterCustomPricesList();
  await saveCustomPricesFromModal();
  assert.deepStrictEqual(getCustomPrices(), { wood: 0, stone: 0.03 });
  assert.strictEqual(elements.customPricesCountBadge.textContent, '2');

  await clearCustomPriceRow('wood');
  assert.deepStrictEqual(getCustomPrices(), { stone: 0.03 });
  assert.strictEqual(elements.customPricesCountBadge.textContent, '1');

  await resetCustomPricesToDefault();
  assert.deepStrictEqual(getCustomPrices(), {});
  assert.strictEqual(getTaxPercent(), 0);
  assert.strictEqual(elements.customPricesCountBadge.style.display, 'none');

  console.log('✅ TEST 4 PASSED: Modal save, single-row clear, and reset all verified.\n');
}

// Test 5: Market Tax % deduction across all tasks, 0% no-op, idempotency & composition
console.log('Test 5: Verifying Tax % deduction (cost - tax%), 0% unchanged, and idempotency...');
{
  assert.strictEqual(sanitizeTaxPercent(-5), 0);
  assert.strictEqual(sanitizeTaxPercent(0), 0);
  assert.strictEqual(sanitizeTaxPercent(2.5), 2.5);
  assert.strictEqual(sanitizeTaxPercent(150), 100);
  assert.strictEqual(getTaxMultiplier(0), 1);
  assert.strictEqual(getTaxMultiplier(10), 0.9);
  assert.strictEqual(getTaxMultiplier(25), 0.75);

  state.priceMap = { ...BASELINE_PRICES, sfl_coin_rate: 1000, coins: 0.001, coin: 0.001 };
  state.globalData = {
    deliveries: [
      {
        id: 'd_tax',
        itemDetails: [
          { name: 'Stone', qty: 10, unitPrice: 0.1, lineCost: 1.0 },
          { name: 'Coins', qty: 500, unitPrice: 0.001, lineCost: 0.5 }
        ],
        itemsCost: 1.5,
        cost: 1.5
      }
    ],
    archiveDeliveries: [
      {
        id: 'd_manual_tax',
        from: 'bert',
        name: 'bert',
        completed: true,
        checked: true,
        isCustomCost: true,
        userCost: 2.0,
        itemDetails: [{ name: 'Wood', qty: 10, unitPrice: 0.1, lineCost: 1.0 }],
        itemsCost: 2.0,
        cost: 2.0
      }
    ],
    bounties: [{ id: 'b_tax', name: 'Eggplant', cost: 1.0, itemsCost: 1.0 }],
    chores: [{ id: 'c_tax', items: { wood: 10 }, cost: 0.2, itemsCost: 0.2 }]
  };

  // 0% tax leaves task costs unchanged
  saveCustomPricesConfig({ wood: 0.02 });
  saveTaxPercentConfig(0);
  applyCustomPricesToItems();
  assert.ok(Math.abs(state.globalData.deliveries[0].cost - 1.5) < 1e-9);
  assert.ok(Math.abs(state.globalData.bounties[0].cost - 1.0) < 1e-9);
  assert.ok(Math.abs(state.globalData.chores[0].cost - 0.2) < 1e-9);

  // 10% tax subtracts 10% from all non-manual tasks
  const taxBadge = { textContent: '', style: {} };
  globalThis.document = {
    getElementById: (id) => id === 'customPricesCountBadge' ? taxBadge : null
  };
  await handleCustomTaxChange('10');
  assert.strictEqual(getTaxPercent(), 10);
  assert.ok(Math.abs(state.globalData.deliveries[0].cost - 1.35) < 1e-9); // 1.5 * 0.9
  assert.ok(Math.abs(state.globalData.bounties[0].cost - 0.9) < 1e-9); // 1.0 * 0.9
  assert.ok(Math.abs(state.globalData.chores[0].cost - 0.18) < 1e-9); // 0.2 * 0.9
  assert.strictEqual(state.globalData.archiveDeliveries[0].cost, 2.0); // Manual override unchanged

  // Idempotency: re-applying 10% tax does NOT double-deduct (must stay 1.35, not 1.215)
  applyCustomPricesToItems();
  assert.ok(Math.abs(state.globalData.deliveries[0].cost - 1.35) < 1e-9);
  assert.ok(Math.abs(state.globalData.bounties[0].cost - 0.9) < 1e-9);

  // 2.5% tax works accurately
  await handleCustomTaxChange('2.5');
  assert.ok(Math.abs(state.globalData.deliveries[0].cost - 1.4625) < 1e-9); // 1.5 * 0.975
  assert.ok(Math.abs(state.globalData.bounties[0].cost - 0.975) < 1e-9);

  // Reverting to 0% restores exact original costs
  await handleCustomTaxChange('0');
  assert.ok(Math.abs(state.globalData.deliveries[0].cost - 1.5) < 1e-9);
  assert.ok(Math.abs(state.globalData.bounties[0].cost - 1.0) < 1e-9);
  assert.ok(Math.abs(state.globalData.chores[0].cost - 0.2) < 1e-9);

  console.log('✅ TEST 5 PASSED: Tax % deduction, 0% no-op, idempotency, and rollback verified.\n');
}

// Test 6: Cloud Save DB Isolation (saveVault payload never saves customPrices/tax, keeps manual userCost)
console.log('Test 6: Verifying SAVE IN CLOUD payload excludes customPrices & tax while keeping manual userCost...');
{
  const todayStr = new Date().toISOString().split('T')[0];
  state.currentUser = 'testuser';
  state.currentVaultData = { farmId: '12345', weeks: {} };
  state.priceMap = { ...BASELINE_PRICES, sfl_coin_rate: 1000, coins: 0.001, coin: 0.001 };
  state.globalData = {
    deliveries: [
      {
        id: 'deliv_bert_d10',
        from: 'bert',
        name: 'bert',
        completed: true,
        checked: true,
        completedAt: 1795000000000,
        completedDate: todayStr,
        itemDetails: [{ name: 'Stone', qty: 10, unitPrice: 0.1, lineCost: 1.0 }],
        itemsCost: 1.0,
        cost: 1.0
      }
    ],
    archiveDeliveries: [
      {
        id: 'deliv_bert_d10',
        from: 'bert',
        name: 'bert',
        completed: true,
        checked: true,
        completedAt: 1795000000000,
        completedDate: todayStr,
        itemDetails: [{ name: 'Stone', qty: 10, unitPrice: 0.1, lineCost: 1.0 }],
        itemsCost: 1.0,
        cost: 1.0
      },
      {
        id: 'deliv_pharaoh_d5',
        from: 'pharaoh',
        name: 'pharaoh',
        completed: true,
        checked: true,
        completedDate: todayStr,
        isCustomCost: true,
        userCost: 2.0,
        itemDetails: [{ name: 'Wood', qty: 10, unitPrice: 0.1, lineCost: 1.0 }],
        itemsCost: 2.0,
        cost: 2.0
      }
    ],
    bounties: [
      { id: 'b_iso', name: 'Eggplant', cost: 1.0, itemsCost: 1.0, completed: true, checked: true }
    ],
    chores: [
      { id: 'c_iso', items: { wood: 10 }, cost: 0.2, itemsCost: 0.2, completed: true, checked: true }
    ]
  };

  saveCustomPricesConfig({ stone: 0.5, wood: 0 });
  saveTaxPercentConfig(25);
  applyCustomPricesToItems();

  // Browser UI sees taxed custom prices:
  // bert stone=0.5*10*0.75=3.75; manual pharaoh=2.0; bounty=1.0*0.75=0.75; chore=0
  assert.ok(Math.abs(state.globalData.deliveries[0].cost - 3.75) < 1e-9);
  assert.strictEqual(state.globalData.archiveDeliveries[1].cost, 2.0);
  assert.ok(Math.abs(state.globalData.bounties[0].cost - 0.75) < 1e-9);
  assert.strictEqual(state.globalData.chores[0].cost, 0);

  // Direct clone helper checks
  const clonedBert = cloneTaskWithBaselineCosts(state.globalData.deliveries[0], state.priceMap);
  assert.ok(Math.abs(clonedBert.cost - 1.0) < 1e-9);
  assert.strictEqual(clonedBert.marketCost, undefined);
  assert.strictEqual(clonedBert.itemDetails[0].marketUnitPrice, undefined);
  assert.strictEqual(getBaselineCostForTask(state.globalData.archiveDeliveries[1], state.priceMap), 2.0);

  let capturedPayload = null;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (_url, opts) => {
    capturedPayload = JSON.parse(opts.body);
    return {
      ok: true,
      json: async () => ({
        success: true,
        vaultData: {
          ...capturedPayload,
          logs: capturedPayload.logs,
          weeks: capturedPayload.weeks
        }
      })
    };
  };

  const origLocalStorage = globalThis.localStorage;
  const memStore = {};
  globalThis.localStorage = {
    getItem: (k) => memStore[k] ?? null,
    setItem: (k, v) => { memStore[k] = String(v); },
    removeItem: (k) => { delete memStore[k]; }
  };

  globalThis.document = {
    getElementById: (id) => {
      if (id === 'farmId') return { value: '12345' };
      if (id === 'trackCostInput') return { value: '0' };
      return null;
    },
    querySelectorAll: () => []
  };

  try {
    await saveProgressToCloudKV(true);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.localStorage = origLocalStorage;
  }

  assert.ok(capturedPayload, 'saveProgressToCloudKV must invoke fetch payload');
  assert.strictEqual(capturedPayload.customPrices, undefined, 'DB payload must NOT contain customPrices');
  assert.strictEqual(capturedPayload.taxPercent, undefined, 'DB payload must NOT contain taxPercent');

  // Verify DB payload stored exact untaxed market baseline costs (1.0 bert + 2.0 manual pharaoh + 1.0 bounty + 0.2 chore = 4.2)
  assert.ok(Math.abs(capturedPayload.cumulativeCost - 4.2) < 1e-9, `Expected 4.2 baseline cumulativeCost, got ${capturedPayload.cumulativeCost}`);
  assert.ok(Math.abs(capturedPayload.deliveries[0].cost - 1.0) < 1e-9);
  assert.strictEqual(capturedPayload.archiveDeliveries.find(d => d.id === 'deliv_pharaoh_d5').cost, 2.0);
  assert.ok(Math.abs(capturedPayload.bounties[0].cost - 1.0) < 1e-9);
  assert.ok(Math.abs(capturedPayload.chores[0].cost - 0.2) < 1e-9);

  // Live UI state keeps showing custom prices + 25% tax right after cloud save completes
  assert.ok(Math.abs(state.globalData.deliveries[0].cost - 3.75) < 1e-9);
  assert.ok(Math.abs(state.globalData.bounties[0].cost - 0.75) < 1e-9);
  assert.strictEqual(state.globalData.chores[0].cost, 0);

  console.log('✅ TEST 6 PASSED: DB payload isolated cleanly; manual userCost & UI state preserved.\n');
}

// Test 7: Catalog excludes Chores tasks & includes SFL_RECIPES items for Search
console.log('Test 7: Verifying Custom Prices catalog excludes chores and includes recipe items & flexible search...');
{
  state.priceMap = { ...BASELINE_PRICES };
  state.globalData = {
    deliveries: [],
    archiveDeliveries: [],
    bounties: [
      { id: 'b_reg', name: 'Blue Daffodil' },
      { id: 'b_anim', name: 'Chicken', level: 3 }
    ],
    chores: [
      { id: 'c_1', name: 'Fish 90 times', task: 'Fish 90 times', items: { wood: 5 } },
      { id: 'c_2', name: 'Harvest Beetroots 200 times' }
    ]
  };

  const catalog = buildCombinedCatalog({});
  const keys = new Set(catalog.map(c => c.key));

  // Chores must NEVER appear in Custom Prices catalog
  assert.strictEqual(keys.has('fish 90 times'), false, 'Chore task must NOT appear in catalog');
  assert.strictEqual(keys.has('harvest beetroots 200 times'), false, 'Chore task must NOT appear in catalog');
  assert.strictEqual(keys.has('chicken'), false, 'Animal bounty must NOT appear in catalog');

  // Craftables / recipes / fish / foods / flowers MUST appear so search works
  assert.strictEqual(keys.has('pickaxe'), true, 'Pickaxe must be searchable');
  assert.strictEqual(keys.has('pumpkin soup'), true, 'Pumpkin Soup must be searchable');
  assert.strictEqual(keys.has('cheese'), true, 'Cheese must be searchable');
  assert.strictEqual(keys.has('blue daffodil'), true, 'Blue Daffodil must be searchable');
  assert.strictEqual(keys.has('oyster'), true, 'Oyster must be searchable');
  assert.strictEqual(keys.has('sunflower'), true, 'Sunflower must be searchable');

  // Search filter test for "pumpkinsoup" (unspaced query) & "pickaxe"
  let renderedHtml = '';
  const searchBox = { value: 'pumpkinsoup' };
  const modalMock = {
    classList: { add() {}, remove() {} },
    querySelector: (sel) => {
      if (sel === '#customPricesSearchInput') return searchBox;
      if (sel === '#customPricesOverridesOnly') return { checked: false };
      if (sel === '#customPricesList') return { set innerHTML(v) { renderedHtml = v; }, get innerHTML() { return renderedHtml; } };
      if (sel === '#customPricesActiveSummary') return { textContent: '' };
      if (sel === '#customPricesTaxSelect') return { value: '0' };
      return null;
    },
    querySelectorAll: () => []
  };
  globalThis.document = {
    getElementById: (id) => id === 'customPricesModal' ? modalMock : null
  };

  filterCustomPricesList();
  assert.ok(renderedHtml.includes('Pumpkin Soup'), 'Unspaced search "pumpkinsoup" must find Pumpkin Soup');

  searchBox.value = 'fish 90 times';
  filterCustomPricesList();
  assert.strictEqual(renderedHtml.includes('Fish 90 Times'), false, 'Chore must never show up in search results');

  console.log('✅ TEST 7 PASSED: Chores excluded and full recipe catalog searchable.\n');
}

console.log('🎉 ALL CUSTOM RESOURCE PRICES TESTS PASSED WITH 100% SUCCESS! 🚀');
