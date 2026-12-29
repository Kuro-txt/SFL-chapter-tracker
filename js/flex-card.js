/**
 * flex-card.js — Native Canvas Flex Share Card Generator
 * Renders Total Tickets, Rank, Track Level, Vault Cost, Avg/Tix, category breakdown,
 * and the Weekly Progression SVG chart into a crisp 2x Discord-ready PNG card.
 * Intentionally excludes username and Farm ID for privacy.
 */

const CARD_WIDTH = 1120;
const CARD_PADDING = 36;
const DPR = 2;

const THEMES = {
  light: {
    bgTop: '#2E4A1C',
    bgMid: '#3B5E24',
    bgBot: '#1E3311',
    dotColor: 'rgba(182, 224, 114, 0.14)',
    glowA: 'rgba(255, 224, 102, 0.22)',
    glowB: 'rgba(134, 239, 172, 0.14)',
    frameBorder: '#EEDC82',
    frameOuter: '#1A2B0E',
    headerTop: '#9A6533',
    headerBottom: '#5A3A24',
    headerBorder: '#3A2112',
    headerSheen: 'rgba(255, 245, 200, 0.18)',
    titleText: '#FFF8DC',
    subtitleText: '#FDE68A',
    panelBg: '#FDF5E6',
    panelBorder: '#8B5A2B',
    panelShadow: 'rgba(20, 34, 10, 0.45)',
    heroTop: '#FFFDF5',
    heroBottom: '#FFEFC2',
    heroBorder: '#C98A2C',
    heroAccent: '#D97706',
    heroBigText: '#3E2723',
    tileBg: '#FFFFFF',
    tileBorder: '#E0C090',
    labelColor: '#8B5A2B',
    bodyText: '#3E2723',
    costAccent: '#D97706',
    costText: '#92400E',
    ratioAccent: '#16A34A',
    ratioText: '#166534',
    rankBg: '#FFF1D6',
    rankBorder: '#F59E0B',
    rankText: '#B45309',
    trackBg: '#DCFCE7',
    trackBorder: '#22C55E',
    trackText: '#166534',
    chipBg: '#F6E8CC',
    chipBorder: '#D4B07A',
    chipText: '#5C4033',
    chartBg: '#FFFDF9',
    chartBorder: '#D9B98B',
    legendDone: '#4CAF50',
    legendCur: '#D2691E',
    legendTarget: '#7B1FA2',
    legendPace: '#00838F',
    divider: 'rgba(255, 248, 220, 0.2)',
    footerText: '#FDE68A'
  },
  dark: {
    bgTop: '#070B14',
    bgMid: '#0D1528',
    bgBot: '#050811',
    dotColor: 'rgba(56, 189, 248, 0.08)',
    glowA: 'rgba(56, 189, 248, 0.22)',
    glowB: 'rgba(168, 85, 247, 0.16)',
    frameBorder: 'rgba(56, 189, 248, 0.55)',
    frameOuter: '#020617',
    headerTop: '#1E293B',
    headerBottom: '#0F172A',
    headerBorder: '#38BDF8',
    headerSheen: 'rgba(125, 211, 252, 0.12)',
    titleText: '#F8FAFC',
    subtitleText: '#7DD3FC',
    panelBg: '#111A2B',
    panelBorder: '#2A3F5F',
    panelShadow: 'rgba(0, 0, 0, 0.55)',
    heroTop: '#17233B',
    heroBottom: '#0F172A',
    heroBorder: '#38BDF8',
    heroAccent: '#38BDF8',
    heroBigText: '#FFFFFF',
    tileBg: '#0B1220',
    tileBorder: '#283B5A',
    labelColor: '#94A3B8',
    bodyText: '#F1F5F9',
    costAccent: '#FBBF24',
    costText: '#FDE047',
    ratioAccent: '#4ADE80',
    ratioText: '#86EFAC',
    rankBg: 'rgba(249, 115, 22, 0.2)',
    rankBorder: '#FB923C',
    rankText: '#FDBA74',
    trackBg: 'rgba(34, 197, 94, 0.18)',
    trackBorder: '#4ADE80',
    trackText: '#86EFAC',
    chipBg: '#162238',
    chipBorder: '#2D4366',
    chipText: '#CBD5E1',
    chartBg: '#0B1220',
    chartBorder: '#263956',
    legendDone: '#4ADE80',
    legendCur: '#FB923C',
    legendTarget: '#C084FC',
    legendPace: '#38BDF8',
    divider: 'rgba(148, 163, 184, 0.22)',
    footerText: '#94A3B8'
  }
};

function cleanText(raw, fallback = '') {
  return String(raw || fallback).replace(/\s+/g, ' ').trim();
}

function parseLeadingInt(raw) {
  const m = String(raw || '').match(/(\d[\d,]*)\s*Tix/i);
  return m ? m[1] : null;
}

/**
 * Extracts public-safe flex card data from the DOM (never includes username or Farm ID).
 */
export function buildFlexCardData(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) {
    return {
      isDark: false,
      chapterLabel: 'CHAPTER TRACKER',
      totalTicketsText: '0 Tickets',
      vaultCostText: '0.000 SFL',
      avgRatioText: '0.000 SFL / Tix',
      rankText: '',
      trackLevelText: '',
      breakdown: [],
      svgElement: null
    };
  }

  const isDark = Boolean(doc.body?.classList?.contains('dark-mode'));
  const chapterLabel = cleanText(doc.getElementById('chapterWeekText')?.textContent, 'CHAPTER TRACKER');
  const totalTicketsText = cleanText(doc.getElementById('statTotalTickets')?.textContent, '0 Tickets');
  const vaultCostText = cleanText(doc.getElementById('statTotalCost')?.textContent, '0.000 SFL');
  const avgRatioText = cleanText(doc.getElementById('statTotalRatio')?.textContent, '0.000 SFL / Tix');

  const rankBadgeEl = doc.getElementById('statTotalRankBadge');
  const rawRankBadge = cleanText(rankBadgeEl?.textContent);
  const rankHidden = rankBadgeEl?.style?.display === 'none';
  const rankText = (!rankHidden && rawRankBadge && !rawRankBadge.includes('#--')) ? rawRankBadge : '';

  const trackBadgeEl = doc.getElementById('trackPointsBadge');
  const rawTrackBadge = cleanText(trackBadgeEl?.textContent);
  const trackHidden = trackBadgeEl?.style?.display === 'none';
  const trackLevelText = (!trackHidden && rawTrackBadge) ? rawTrackBadge : '';

  const breakdownDefs = [
    { id: 'tipTotalDeliv', label: 'Deliveries', icon: '📦' },
    { id: 'tipTotalBounty', label: 'Bounties', icon: '📜' },
    { id: 'tipTotalAnimalBounty', label: 'Animals', icon: '🐄' },
    { id: 'tipTotalChore', label: 'Chores', icon: '🧹' },
    { id: 'tipTotalTrack', label: 'Track', icon: '🛤️' },
    { id: 'tipTotalLogin', label: 'Login', icon: '🎁' }
  ];
  const breakdown = breakdownDefs
    .map(def => {
      const val = parseLeadingInt(doc.getElementById(def.id)?.textContent);
      return val && val !== '0' ? { ...def, value: val } : null;
    })
    .filter(Boolean);

  const svgElement = doc.querySelector('#weeklyChartContainer svg');

  return {
    isDark,
    chapterLabel,
    totalTicketsText,
    vaultCostText,
    avgRatioText,
    rankText,
    trackLevelText,
    breakdown,
    svgElement
  };
}

/**
 * Parses the SVG width/height and returns a standalone XML string safe for Blob URL rendering.
 */
export function serializeChartSvg(svgElement) {
  if (!svgElement) return null;

  const viewBox = (svgElement.getAttribute('viewBox') || '').trim().split(/\s+/).map(Number);
  const vbWidth = viewBox.length === 4 && viewBox[2] > 0 ? viewBox[2] : 980;
  const vbHeight = viewBox.length === 4 && viewBox[3] > 0 ? viewBox[3] : 275;

  const clone = svgElement.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(vbWidth));
  clone.setAttribute('height', String(vbHeight));
  clone.setAttribute('viewBox', `0 0 ${vbWidth} ${vbHeight}`);
  clone.setAttribute('font-family', "'Fredoka', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif");
  if (clone.style) {
    clone.style.minWidth = '';
    clone.style.width = `${vbWidth}px`;
    clone.style.height = `${vbHeight}px`;
    clone.style.display = 'block';
  }

  let markup = '';
  if (typeof XMLSerializer !== 'undefined') {
    markup = new XMLSerializer().serializeToString(clone);
  } else if (clone.outerHTML) {
    markup = clone.outerHTML;
  } else {
    return null;
  }

  if (!markup.includes('xmlns="http://www.w3.org/2000/svg"')) {
    markup = markup.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  return { markup, width: vbWidth, height: vbHeight };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCardShadow(ctx, x, y, w, h, r, shadowColor, offsetY = 8, blur = 20) {
  ctx.save();
  ctx.shadowColor = shadowColor;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = offsetY;
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = shadowColor;
  ctx.fill();
  ctx.restore();
}

function drawPill(ctx, text, x, y, { bg, border, color, font = '900 14px "Fredoka", sans-serif', padX = 13, height = 30 }) {
  ctx.save();
  ctx.font = font;
  const textW = ctx.measureText(text).width;
  const pillW = Math.ceil(textW + padX * 2);

  drawRoundedRect(ctx, x, y, pillW, height, height / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = border;
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, x + pillW / 2, y + height / 2 + 1);
  ctx.restore();
  return pillW;
}

function loadSvgImage(markup) {
  return new Promise((resolve, reject) => {
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

async function renderFlexCardCanvas(data) {
  const serialized = serializeChartSvg(data.svgElement);
  if (!serialized) {
    throw new Error('Fetch farm data first to generate your Flex card.');
  }

  const theme = data.isDark ? THEMES.dark : THEMES.light;
  const innerWidth = CARD_WIDTH - CARD_PADDING * 2;
  const chartInnerPad = 20;
  const chartBoxW = innerWidth - chartInnerPad * 2;
  const chartScale = chartBoxW / serialized.width;
  const chartDrawH = Math.round(serialized.height * chartScale);

  const hasBreakdown = data.breakdown && data.breakdown.length > 0;
  const headerH = 84;
  const heroH = hasBreakdown ? 186 : 138;
  const chartHeaderH = 44;
  const chartSectionH = chartHeaderH + chartDrawH + 34;
  const footerH = 38;
  const totalHeight = CARD_PADDING + headerH + 20 + heroH + 20 + chartSectionH + 18 + footerH + CARD_PADDING;

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH * DPR;
  canvas.height = totalHeight * DPR;
  const ctx = canvas.getContext('2d');
  ctx.scale(DPR, DPR);

  // 1. Rich Atmospheric Background
  const bgGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, totalHeight);
  bgGrad.addColorStop(0, theme.bgTop);
  bgGrad.addColorStop(0.5, theme.bgMid);
  bgGrad.addColorStop(1, theme.bgBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, totalHeight);

  // Subtle dot grid
  ctx.fillStyle = theme.dotColor;
  for (let gx = 16; gx < CARD_WIDTH; gx += 28) {
    for (let gy = 16; gy < totalHeight; gy += 28) {
      ctx.beginPath();
      ctx.arc(gx, gy, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft ambient corner glows
  const glow1 = ctx.createRadialGradient(CARD_WIDTH * 0.16, 170, 20, CARD_WIDTH * 0.16, 170, 360);
  glow1.addColorStop(0, theme.glowA);
  glow1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, CARD_WIDTH, totalHeight);

  const glow2 = ctx.createRadialGradient(CARD_WIDTH * 0.86, totalHeight * 0.72, 20, CARD_WIDTH * 0.86, totalHeight * 0.72, 380);
  glow2.addColorStop(0, theme.glowB);
  glow2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, CARD_WIDTH, totalHeight);

  // Subtle outer frame border
  drawRoundedRect(ctx, 12, 12, CARD_WIDTH - 24, totalHeight - 24, 22);
  ctx.lineWidth = 2;
  ctx.strokeStyle = theme.frameBorder;
  ctx.stroke();

  // 2. Header Banner
  const hx = CARD_PADDING;
  const hy = CARD_PADDING;
  drawCardShadow(ctx, hx, hy, innerWidth, headerH, 16, theme.panelShadow, 8, 18);

  const headerGrad = ctx.createLinearGradient(0, hy, 0, hy + headerH);
  headerGrad.addColorStop(0, theme.headerTop);
  headerGrad.addColorStop(1, theme.headerBottom);
  drawRoundedRect(ctx, hx, hy, innerWidth, headerH, 16);
  ctx.fillStyle = headerGrad;
  ctx.fill();

  // Top glossy sheen inside header
  drawRoundedRect(ctx, hx + 4, hy + 4, innerWidth - 8, 28, 12);
  ctx.fillStyle = theme.headerSheen;
  ctx.fill();

  drawRoundedRect(ctx, hx, hy, innerWidth, headerH, 16);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = theme.headerBorder;
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = '900 32px "Fredoka", sans-serif';
  ctx.fillStyle = theme.titleText;
  ctx.fillText('🌻 SUN-FORGE', hx + 26, hy + 34);

  ctx.font = '700 13.5px "Fredoka", sans-serif';
  ctx.fillStyle = theme.subtitleText;
  ctx.fillText('SUNFLOWER LAND  •  CHAPTER FLEX CARD', hx + 28, hy + 64);

  if (data.chapterLabel) {
    ctx.font = '900 14px "Fredoka", sans-serif';
    const labelW = ctx.measureText(data.chapterLabel).width + 30;
    drawPill(ctx, data.chapterLabel, hx + innerWidth - labelW - 22, hy + (headerH - 36) / 2, {
      bg: data.isDark ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255, 248, 220, 0.18)',
      border: data.isDark ? '#38BDF8' : '#FDE68A',
      color: theme.titleText,
      font: '900 14px "Fredoka", sans-serif',
      padX: 15,
      height: 36
    });
  }

  // 3. Hero Total Tickets Showcase Card
  const heroY = hy + headerH + 20;
  drawCardShadow(ctx, hx, heroY, innerWidth, heroH, 18, theme.panelShadow, 10, 22);

  const heroGrad = ctx.createLinearGradient(hx, heroY, hx + innerWidth, heroY + heroH);
  heroGrad.addColorStop(0, theme.heroTop);
  heroGrad.addColorStop(1, theme.heroBottom);
  drawRoundedRect(ctx, hx, heroY, innerWidth, heroH, 18);
  ctx.fillStyle = heroGrad;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = theme.heroBorder;
  ctx.stroke();

  // Left gold/cyan accent bar
  drawRoundedRect(ctx, hx + 16, heroY + 20, 6, hasBreakdown ? 94 : 98, 3);
  ctx.fillStyle = theme.heroAccent;
  ctx.fill();

  // Hero label + badges
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '900 14px "Fredoka", sans-serif';
  ctx.fillStyle = theme.labelColor;
  ctx.fillText('🏆 TOTAL CHAPTER TICKETS', hx + 36, heroY + 22);

  let badgeX = hx + 258;
  if (data.rankText) {
    const rw = drawPill(ctx, `RANK ${data.rankText}`, badgeX, heroY + 15, {
      bg: theme.rankBg,
      border: theme.rankBorder,
      color: theme.rankText,
      font: '900 13px "Fredoka", sans-serif',
      padX: 12,
      height: 27
    });
    badgeX += rw + 8;
  }
  if (data.trackLevelText) {
    drawPill(ctx, data.trackLevelText, badgeX, heroY + 15, {
      bg: theme.trackBg,
      border: theme.trackBorder,
      color: theme.trackText,
      font: '900 13px "Fredoka", sans-serif',
      padX: 12,
      height: 27
    });
  }

  // Big hero ticket number
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '900 50px "Fredoka", sans-serif';
  ctx.fillStyle = theme.heroBigText;
  ctx.fillText(data.totalTicketsText, hx + 36, heroY + 84);

  // Right stat mini-cards (Vault Cost & Avg / Tix)
  const tileW = 216;
  const tileH = 82;
  const tileY = heroY + 22;
  const ratioTileX = hx + innerWidth - tileW - 22;
  const costTileX = ratioTileX - tileW - 14;

  const drawStatTile = (x, title, value, accent, valueColor) => {
    drawRoundedRect(ctx, x, tileY, tileW, tileH, 12);
    ctx.fillStyle = theme.tileBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = theme.tileBorder;
    ctx.stroke();

    // Top color strip
    drawRoundedRect(ctx, x + 14, tileY + 10, 32, 4, 2);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '800 11.5px "Fredoka", sans-serif';
    ctx.fillStyle = theme.labelColor;
    ctx.fillText(title, x + 14, tileY + 22);

    ctx.font = '800 20px "JetBrains Mono", monospace';
    ctx.fillStyle = valueColor;
    ctx.fillText(value, x + 14, tileY + 44);
  };

  drawStatTile(costTileX, 'VAULT COST', data.vaultCostText, theme.costAccent, theme.costText);
  drawStatTile(ratioTileX, 'EFFICIENCY', data.avgRatioText.replace(/\s*\/\s*Tix/i, '/tix'), theme.ratioAccent, theme.ratioText);

  // Optional category breakdown strip
  if (hasBreakdown) {
    const stripY = heroY + 132;
    ctx.beginPath();
    ctx.setLineDash([6, 6]);
    ctx.moveTo(hx + 24, stripY - 12);
    ctx.lineTo(hx + innerWidth - 24, stripY - 12);
    ctx.strokeStyle = theme.tileBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    let chipX = hx + 24;
    for (const item of data.breakdown) {
      const text = `${item.icon} ${item.label}: ${item.value}`;
      const cw = drawPill(ctx, text, chipX, stripY, {
        bg: theme.chipBg,
        border: theme.chipBorder,
        color: theme.chipText,
        font: '800 13px "Fredoka", sans-serif',
        padX: 12,
        height: 30
      });
      chipX += cw + 10;
      if (chipX > hx + innerWidth - 150) break;
    }
  }

  // 4. Weekly Progression Chart Panel
  const chartPanelY = heroY + heroH + 20;
  drawCardShadow(ctx, hx, chartPanelY, innerWidth, chartSectionH, 18, theme.panelShadow, 10, 22);

  drawRoundedRect(ctx, hx, chartPanelY, innerWidth, chartSectionH, 18);
  ctx.fillStyle = theme.panelBg;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = theme.panelBorder;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '900 17px "Fredoka", sans-serif';
  ctx.fillStyle = theme.bodyText;
  ctx.fillText('📈 WEEKLY PROGRESSION', hx + 24, chartPanelY + 28);

  // Inline Legend on right side of chart header
  const legendItems = [
    { label: 'Completed', color: theme.legendDone, type: 'box' },
    { label: 'Current', color: theme.legendCur, type: 'box' },
    { label: 'Target', color: theme.legendTarget, type: 'line' },
    { label: 'Pace', color: theme.legendPace, type: 'line' }
  ];
  let lx = hx + innerWidth - 24;
  ctx.font = '800 12.5px "Fredoka", sans-serif';
  ctx.textBaseline = 'middle';
  for (let i = legendItems.length - 1; i >= 0; i--) {
    const leg = legendItems[i];
    const tw = ctx.measureText(leg.label).width;
    lx -= tw;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.labelColor;
    ctx.fillText(leg.label, lx, chartPanelY + 28);
    lx -= 20;
    if (leg.type === 'box') {
      drawRoundedRect(ctx, lx, chartPanelY + 22, 12, 12, 3);
      ctx.fillStyle = leg.color;
      ctx.fill();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([4, 3]);
      ctx.moveTo(lx, chartPanelY + 28);
      ctx.lineTo(lx + 14, chartPanelY + 28);
      ctx.strokeStyle = leg.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }
    lx -= 18;
  }

  // Chart inner surface
  const chartInnerX = hx + chartInnerPad;
  const chartInnerY = chartPanelY + chartHeaderH + 4;
  drawRoundedRect(ctx, chartInnerX, chartInnerY, chartBoxW, chartDrawH + 16, 12);
  ctx.fillStyle = theme.chartBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = theme.chartBorder;
  ctx.stroke();

  const img = await loadSvgImage(serialized.markup);
  ctx.drawImage(img, chartInnerX, chartInnerY + 8, chartBoxW, chartDrawH);

  // 5. Footer Branding (privacy-safe)
  const footerLineY = chartPanelY + chartSectionH + 14;
  ctx.beginPath();
  ctx.moveTo(hx + 60, footerLineY);
  ctx.lineTo(hx + innerWidth - 60, footerLineY);
  ctx.strokeStyle = theme.divider;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 13px "Fredoka", sans-serif';
  ctx.fillStyle = theme.footerText;
  ctx.fillText('SUN-FORGE  •  SUNFLOWER LAND CHAPTER PROGRESS  •  NO NAME / FARM ID', CARD_WIDTH / 2, footerLineY + 22);

  return canvas;
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode image.'));
    }, 'image/png');
  });
}

function triggerDownload(blob) {
  const dateStr = new Date().toISOString().split('T')[0];
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sun-forge-flex-${dateStr}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setFlexButtonState(btn, stateText) {
  if (!btn) return;
  if (!btn.dataset.defaultLabel) {
    btn.dataset.defaultLabel = btn.textContent;
  }
  btn.textContent = stateText;
  btn.disabled = stateText === '⏳...';
  btn.classList.toggle('copied', stateText.startsWith('✅') || stateText.startsWith('💾'));
}

export async function copyFlexCardToClipboard() {
  if (typeof document === 'undefined') return;
  const btn = document.getElementById('flexCardBtn');
  setFlexButtonState(btn, '⏳...');

  try {
    const data = buildFlexCardData(document);
    const canvas = await renderFlexCardCanvas(data);
    const blob = await canvasToPngBlob(canvas);

    let copied = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        copied = true;
      } catch (e) {
        copied = false;
      }
    }

    if (copied) {
      setFlexButtonState(btn, '✅ COPIED!');
    } else {
      triggerDownload(blob);
      setFlexButtonState(btn, '💾 SAVED!');
    }
  } catch (err) {
    if (typeof alert === 'function') {
      alert(err?.message || 'Unable to generate Flex card right now.');
    }
    setFlexButtonState(btn, '📸 FLEX');
    return;
  }

  setTimeout(() => {
    if (btn) setFlexButtonState(btn, btn.dataset.defaultLabel || '📸 FLEX');
  }, 2200);
}

export async function downloadFlexCard() {
  if (typeof document === 'undefined') return;
  const data = buildFlexCardData(document);
  const canvas = await renderFlexCardCanvas(data);
  const blob = await canvasToPngBlob(canvas);
  triggerDownload(blob);
}
