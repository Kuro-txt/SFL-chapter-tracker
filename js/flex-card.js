/**
 * flex-card.js — Native Canvas Flex Share Card Generator
 * Renders Total Tickets, Rank, Track Level, Vault Cost, Avg/Tix, and the
 * Weekly Progression SVG chart into a crisp 2x PNG card and copies it to clipboard.
 * Intentionally excludes username and Farm ID for privacy.
 */

const CARD_WIDTH = 1080;
const CARD_PADDING = 32;
const DPR = 2;

const THEMES = {
  light: {
    outerBg: '#3b5323',
    outerDotA: '#4d6b2c',
    outerDotB: '#2d401a',
    headerTop: '#8B5A2B',
    headerBottom: '#5C4033',
    headerBorder: '#3E2723',
    headerShadow: '#271813',
    titleText: '#FFF8DC',
    subtitleText: '#EEDC82',
    panelBg: '#FDF5E6',
    panelBorder: '#8B5A2B',
    panelShadow: '#5C4033',
    cardBg: '#FFF8DC',
    cardBorder: '#8B5A2B',
    cardShadow: '#5C4033',
    mutedText: '#8B5A2B',
    bodyText: '#3E2723',
    costText: '#8B4513',
    ratioText: '#2E7D32',
    rankBg: '#FFF3E0',
    rankBorder: '#FFB74D',
    rankText: '#E65100',
    trackBg: '#E8F5E9',
    trackBorder: '#81C784',
    trackText: '#1B5E20',
    chartBg: '#FFFDF7',
    chartBorder: '#D2B48C',
    footerText: '#8C7853'
  },
  dark: {
    outerBg: '#0B1120',
    outerDotA: '#131C31',
    outerDotB: '#080D18',
    headerTop: '#1E293B',
    headerBottom: '#0F172A',
    headerBorder: '#38BDF8',
    headerShadow: '#020617',
    titleText: '#F8FAFC',
    subtitleText: '#7DD3FC',
    panelBg: '#131B26',
    panelBorder: '#28374D',
    panelShadow: '#090E16',
    cardBg: '#0F172A',
    cardBorder: '#38BDF8',
    cardShadow: '#020617',
    mutedText: '#94A3B8',
    bodyText: '#F1F5F9',
    costText: '#FDE047',
    ratioText: '#4ADE80',
    rankBg: 'rgba(234, 88, 12, 0.22)',
    rankBorder: '#FB923C',
    rankText: '#FDBA74',
    trackBg: 'rgba(22, 163, 74, 0.22)',
    trackBorder: '#22C55E',
    trackText: '#86EFAC',
    chartBg: '#0F172A',
    chartBorder: '#28374D',
    footerText: '#64748B'
  }
};

function cleanText(raw, fallback = '') {
  return String(raw || fallback).replace(/\s+/g, ' ').trim();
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

  const svgElement = doc.querySelector('#weeklyChartContainer svg');

  return {
    isDark,
    chapterLabel,
    totalTicketsText,
    vaultCostText,
    avgRatioText,
    rankText,
    trackLevelText,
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

function drawPill(ctx, text, x, y, { bg, border, color, font = '900 16px "Fredoka", sans-serif', padX = 14, height = 34 }) {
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
  const chartBoxW = innerWidth - 40;
  const chartScale = chartBoxW / serialized.width;
  const chartDrawH = Math.round(serialized.height * chartScale);

  const headerH = 82;
  const heroH = 118;
  const chartPadY = 20;
  const chartHeaderH = 38;
  const chartSectionH = chartHeaderH + chartDrawH + chartPadY * 2;
  const footerH = 38;
  const totalHeight = CARD_PADDING + headerH + 18 + heroH + 18 + chartSectionH + 14 + footerH + CARD_PADDING;

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH * DPR;
  canvas.height = totalHeight * DPR;
  const ctx = canvas.getContext('2d');
  ctx.scale(DPR, DPR);

  // Outer dotted background
  ctx.fillStyle = theme.outerBg;
  ctx.fillRect(0, 0, CARD_WIDTH, totalHeight);
  for (let gx = 0; gx < CARD_WIDTH; gx += 30) {
    for (let gy = 0; gy < totalHeight; gy += 30) {
      ctx.fillStyle = theme.outerDotA;
      ctx.beginPath();
      ctx.arc(gx + 6, gy + 6, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.outerDotB;
      ctx.beginPath();
      ctx.arc(gx + 21, gy + 21, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 1. Header Banner
  const hx = CARD_PADDING;
  const hy = CARD_PADDING;
  drawRoundedRect(ctx, hx, hy + 6, innerWidth, headerH, 14);
  ctx.fillStyle = theme.headerShadow;
  ctx.fill();

  const headerGrad = ctx.createLinearGradient(0, hy, 0, hy + headerH);
  headerGrad.addColorStop(0, theme.headerTop);
  headerGrad.addColorStop(1, theme.headerBottom);
  drawRoundedRect(ctx, hx, hy, innerWidth, headerH, 14);
  ctx.fillStyle = headerGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = theme.headerBorder;
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = '900 30px "Fredoka", sans-serif';
  ctx.fillStyle = theme.titleText;
  ctx.fillText('🌻 SUN-FORGE', hx + 24, hy + 34);

  ctx.font = '700 14px "Fredoka", sans-serif';
  ctx.fillStyle = theme.subtitleText;
  ctx.fillText('Sunflower Land Chapter Progress', hx + 26, hy + 62);

  if (data.chapterLabel) {
    ctx.font = '900 14px "Fredoka", sans-serif';
    const labelW = ctx.measureText(data.chapterLabel).width + 28;
    drawPill(ctx, data.chapterLabel, hx + innerWidth - labelW - 22, hy + (headerH - 34) / 2, {
      bg: data.isDark ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255, 248, 220, 0.16)',
      border: data.isDark ? '#38BDF8' : '#EEDC82',
      color: theme.titleText,
      font: '900 14px "Fredoka", sans-serif',
      padX: 14,
      height: 34
    });
  }

  // 2. Hero Total Tickets Panel
  const heroY = hy + headerH + 18;
  drawRoundedRect(ctx, hx, heroY + 6, innerWidth, heroH, 14);
  ctx.fillStyle = theme.panelShadow;
  ctx.fill();

  drawRoundedRect(ctx, hx, heroY, innerWidth, heroH, 14);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = theme.cardBorder;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '900 15px "Fredoka", sans-serif';
  ctx.fillStyle = theme.mutedText;
  ctx.fillText('🏆 TOTAL TICKETS', hx + 24, heroY + 18);

  let pillX = hx + 185;
  if (data.rankText) {
    const rw = drawPill(ctx, data.rankText, pillX, heroY + 12, {
      bg: theme.rankBg,
      border: theme.rankBorder,
      color: theme.rankText,
      font: '900 14px "Fredoka", sans-serif',
      padX: 12,
      height: 28
    });
    pillX += rw + 10;
  }
  if (data.trackLevelText) {
    drawPill(ctx, data.trackLevelText, pillX, heroY + 12, {
      bg: theme.trackBg,
      border: theme.trackBorder,
      color: theme.trackText,
      font: '900 14px "Fredoka", sans-serif',
      padX: 12,
      height: 28
    });
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '900 44px "Fredoka", sans-serif';
  ctx.fillStyle = theme.bodyText;
  ctx.fillText(data.totalTicketsText, hx + 24, heroY + 78);

  // Right-side cost & efficiency metrics
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = '800 13px "Fredoka", sans-serif';
  ctx.fillStyle = theme.mutedText;
  ctx.fillText('VAULT COST', hx + innerWidth - 220, heroY + 28);
  ctx.fillText('AVG / TIX', hx + innerWidth - 26, heroY + 28);

  ctx.font = '900 22px "JetBrains Mono", monospace';
  ctx.fillStyle = theme.costText;
  ctx.fillText(data.vaultCostText, hx + innerWidth - 220, heroY + 52);

  ctx.fillStyle = theme.ratioText;
  ctx.fillText(data.avgRatioText, hx + innerWidth - 26, heroY + 52);

  // 3. Weekly Progression Chart Panel
  const chartPanelY = heroY + heroH + 18;
  drawRoundedRect(ctx, hx, chartPanelY + 6, innerWidth, chartSectionH, 14);
  ctx.fillStyle = theme.panelShadow;
  ctx.fill();

  drawRoundedRect(ctx, hx, chartPanelY, innerWidth, chartSectionH, 14);
  ctx.fillStyle = theme.panelBg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = theme.panelBorder;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '900 16px "Fredoka", sans-serif';
  ctx.fillStyle = theme.bodyText;
  ctx.fillText('📈 WEEKLY PROGRESSION', hx + 22, chartPanelY + 26);

  // Subtle chart frame
  const chartInnerX = hx + 20;
  const chartInnerY = chartPanelY + chartHeaderH + 8;
  drawRoundedRect(ctx, chartInnerX, chartInnerY, chartBoxW, chartDrawH + 16, 10);
  ctx.fillStyle = theme.chartBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = theme.chartBorder;
  ctx.stroke();

  const img = await loadSvgImage(serialized.markup);
  ctx.drawImage(img, chartInnerX, chartInnerY + 8, chartBoxW, chartDrawH);

  // 4. Footer watermark (no username / farm ID)
  const footerY = chartPanelY + chartSectionH + 22;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 13px "Fredoka", sans-serif';
  ctx.fillStyle = data.isDark ? '#94A3B8' : '#EEDC82';
  ctx.fillText('Generated with Sun-Forge • Sunflower Land Chapter Tracker', CARD_WIDTH / 2, footerY);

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
