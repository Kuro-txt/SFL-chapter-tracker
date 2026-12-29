import assert from 'node:assert/strict';
import { buildFlexCardData, serializeChartSvg } from '../js/flex-card.js';

console.log('🧪 Starting Flex Share Card Tests...\n');

// Test 1: buildFlexCardData extracts public stats and omits username & farm ID
const mockSvg = {
  getAttribute: (name) => (name === 'viewBox' ? '0 0 980 275' : ''),
  cloneNode: () => ({
    attrs: {},
    style: {},
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
    get outerHTML() {
      const attrStr = Object.entries(this.attrs)
        .map(([k, v]) => `${k}="${v}"`)
        .join(' ');
      return `<svg ${attrStr}><rect width="10" height="10" /></svg>`;
    }
  })
};

const elements = {
  chapterWeekText: { textContent: 'WEEK 7 OF 12 WEEKS (UTC)' },
  statTotalTickets: { textContent: '  6,758   Tickets  ' },
  statTotalCost: { textContent: '123.456 SFL' },
  statTotalRatio: { textContent: '0.018 SFL / Tix' },
  statTotalRankBadge: { textContent: '#490', style: { display: 'inline-block' } },
  trackPointsBadge: { textContent: 'Lvl 43/60', style: { display: 'inline-block' } },
  tipTotalDeliv: { textContent: '📦 Deliveries: 1,234 Tix' },
  tipTotalBounty: { textContent: '📜 Bounties: 3,200 Tix' },
  tipTotalTrack: { textContent: '🛤️ Track: 300 Tix (0.000 SFL)' },
  tipTotalChore: { textContent: '🧹 Chores: 0 Tix' },
  displayUsername: { textContent: 'SECRET_PLAYER_NAME' },
  displayFarmId: { textContent: '999999' }
};

const mockDoc = {
  body: { classList: { contains: (cls) => cls === 'dark-mode' } },
  getElementById: (id) => elements[id] || null,
  querySelector: (sel) => (sel === '#weeklyChartContainer svg' ? mockSvg : null)
};

const data = buildFlexCardData(mockDoc);
assert.equal(data.isDark, true);
assert.equal(data.chapterLabel, 'WEEK 7 OF 12 WEEKS (UTC)');
assert.equal(data.totalTicketsText, '6,758 Tickets');
assert.equal(data.vaultCostText, '123.456 SFL');
assert.equal(data.avgRatioText, '0.018 SFL / Tix');
assert.equal(data.rankText, '#490');
assert.equal(data.trackLevelText, 'Lvl 43/60');
assert.equal(data.breakdown.length, 3, 'Should include only non-zero breakdown entries');
assert.equal(data.breakdown[0].value, '1,234');
assert.equal(data.breakdown[2].value, '300');
assert.equal('username' in data, false, 'Must not include username');
assert.equal('farmId' in data, false, 'Must not include farmId');
assert.ok(!JSON.stringify(data).includes('SECRET_PLAYER_NAME'), 'Must never leak username');
assert.ok(!JSON.stringify(data).includes('999999'), 'Must never leak farm ID');
console.log('✅ TEST 1 PASSED: Public stats extracted with zero username / Farm ID leakage.');

// Test 2: Hidden rank & track badges are omitted cleanly
elements.statTotalRankBadge = { textContent: '#--', style: { display: 'none' } };
elements.trackPointsBadge = { textContent: 'Lvl 0/60', style: { display: 'none' } };
const minimalData = buildFlexCardData(mockDoc);
assert.equal(minimalData.rankText, '');
assert.equal(minimalData.trackLevelText, '');
console.log('✅ TEST 2 PASSED: Hidden rank & track badges omitted cleanly.');

// Test 3: Missing DOM returns safe defaults
const emptyData = buildFlexCardData(null);
assert.equal(emptyData.totalTicketsText, '0 Tickets');
assert.equal(emptyData.svgElement, null);
console.log('✅ TEST 3 PASSED: Null DOM fallback verified.');

// Test 4: serializeChartSvg adds xmlns & preserves dimensions
const serialized = serializeChartSvg(mockSvg);
assert.ok(serialized !== null);
assert.equal(serialized.width, 980);
assert.equal(serialized.height, 275);
assert.ok(serialized.markup.includes('xmlns="http://www.w3.org/2000/svg"'));
assert.ok(serialized.markup.includes('viewBox="0 0 980 275"'));
console.log('✅ TEST 4 PASSED: SVG serialization includes xmlns and viewBox dimensions.');

console.log('\n🎉 ALL 4 FLEX SHARE CARD TESTS PASSED!');
