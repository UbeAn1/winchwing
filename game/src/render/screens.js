// Menu and debrief screens drawn over the live salt-pan backdrop: the title card with its
// WINCHWING wordmark and FLIGHTS ledger, the sortie board (12 sorties, 4 winds, 3 airframes,
// 10 line settings → 1,440 flights), the 18-refit hangar, the 20-feat ledger, the pause panel and
// the full sortie debrief with rating, stage stars, score breakdown, flight record and unlocks.

import { FONTS, PALETTE, SCALE, SCALE_STRING, VIEW } from '../config.js';
import { clamp, formatInt } from '../math.js';
import { SORTIES, STAGES, stagesForSortie } from '../sorties.js';
import { WINDS, AIRFRAMES, LINE_SETTINGS, resolveSpec, flightNumber } from '../fleet.js';
import { REFITS, unlockedRefits, nextRefit } from '../refits.js';
import { FEATS, findFeat } from '../feats.js';
import {
  totalStars,
  stageStars,
  unlockedRefitIds,
  featsUnlockedCount,
  flightLogCount,
  nextStarMilestone,
} from '../campaign.js';
import {
  drawText,
  drawWrapped,
  measureText,
  drawPanel,
  drawButton,
  drawStars,
  drawDiamond,
  drawPlaneGlyph,
  fillRoundRect,
  strokeRoundRect,
  pushHotspot,
  wrapText,
} from './paint.js';

function starText(n) {
  return '★'.repeat(n);
}

function formatClock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Bottom FLIGHTS ledger strip shared by every menu screen and the title card. */
export function drawScaleFooter(ctx, profile, activeSortieIndex = 0) {
  const y = 684;
  const h = 36;
  ctx.fillStyle = 'rgba(9, 22, 28, 0.92)';
  ctx.fillRect(0, y, VIEW.width, h);
  ctx.beginPath();
  ctx.moveTo(0, y + 0.5);
  ctx.lineTo(VIEW.width, y + 0.5);
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  drawText(ctx, 'FLIGHTS', 18, y + 22, { size: 10, family: FONTS.mono, weight: 700, tracking: 1.6, color: PALETTE.hudJade });
  const rulerX = 86;
  const rulerW = 236;
  const baseY = y + 19;
  ctx.beginPath();
  ctx.moveTo(rulerX, baseY);
  ctx.lineTo(rulerX + rulerW, baseY);
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.34)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const totalTicks = SCALE.sorties * 4;
  for (let i = 0; i <= totalTicks; i += 1) {
    const tx = rulerX + (rulerW * i) / totalTicks;
    const major = i % 4 === 0;
    ctx.beginPath();
    ctx.moveTo(tx, baseY);
    ctx.lineTo(tx, baseY - (major ? 8 : 4));
    ctx.strokeStyle = major ? 'rgba(243, 238, 223, 0.8)' : 'rgba(243, 238, 223, 0.34)';
    ctx.lineWidth = major ? 1.4 : 1;
    ctx.stroke();
    if (major && i < totalTicks) {
      const n = i / 4 + 1;
      drawText(ctx, String(n).padStart(2, '0'), tx + 3, baseY - 9, {
        size: 6.5,
        family: FONTS.mono,
        color: n === activeSortieIndex ? PALETTE.hudOchre : 'rgba(190, 208, 208, 0.6)',
      });
    }
  }
  if (activeSortieIndex > 0) {
    const curX = rulerX + (rulerW * (activeSortieIndex - 1 + 0.5)) / SCALE.sorties;
    ctx.beginPath();
    ctx.moveTo(curX, baseY + 3);
    ctx.lineTo(curX - 4, baseY + 9);
    ctx.lineTo(curX + 4, baseY + 9);
    ctx.closePath();
    ctx.fillStyle = PALETTE.hudOchre;
    ctx.fill();
  }
  const logCount = profile ? flightLogCount(profile) : 0;
  const fillFrac = clamp(logCount / SCALE.flights, 0, 1);
  if (fillFrac > 0) {
    ctx.beginPath();
    ctx.moveTo(rulerX, baseY + 3);
    ctx.lineTo(rulerX + rulerW * fillFrac, baseY + 3);
    ctx.strokeStyle = 'rgba(95, 224, 192, 0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  drawText(ctx, `LOG ${String(logCount).padStart(3, '0')} / 1,440`, rulerX + rulerW + 12, y + 22.5, {
    size: 10.5,
    family: FONTS.mono,
    weight: 700,
    color: PALETTE.hudText,
    tracking: 0.4,
  });
  drawText(ctx, SCALE_STRING, VIEW.width - 16, y + 22.5, {
    size: 9.2,
    family: FONTS.mono,
    weight: 500,
    color: 'rgba(190, 208, 208, 0.84)',
    align: 'right',
    tracking: 0.2,
  });
}

function drawMenuDim(ctx, alpha = 0.72) {
  const g = ctx.createLinearGradient(0, 0, VIEW.width, VIEW.height);
  g.addColorStop(0, `rgba(7, 19, 25, ${Math.min(0.92, alpha + 0.1)})`);
  g.addColorStop(0.55, `rgba(7, 19, 25, ${alpha})`);
  g.addColorStop(1, `rgba(9, 24, 30, ${Math.min(0.92, alpha + 0.06)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const vignette = ctx.createRadialGradient(640, 360, 280, 640, 360, 760);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(2, 8, 11, 0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function headerBack(ctx, ui, action, id, label = 'BACK') {
  drawButton(ctx, ui, {
    id,
    action,
    x: 1156,
    y: 20,
    w: 86,
    h: 32,
    label,
    style: 'secondary',
    size: 12,
  });
}

// ---------------------------------------------------------------------------------------------
// TITLE
// ---------------------------------------------------------------------------------------------

export function drawTitleScreen(ctx, ui, frame) {
  const { profile, game } = frame;
  const focus = game.titleFocus;
  // left legibility gradient over the live attract world
  const g = ctx.createLinearGradient(0, 0, 940, 0);
  g.addColorStop(0, 'rgba(7, 20, 26, 0.9)');
  g.addColorStop(0.5, 'rgba(7, 20, 26, 0.68)');
  g.addColorStop(1, 'rgba(7, 20, 26, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const topShade = ctx.createLinearGradient(0, 0, 0, 150);
  topShade.addColorStop(0, 'rgba(5, 16, 21, 0.55)');
  topShade.addColorStop(1, 'rgba(5, 16, 21, 0)');
  ctx.fillStyle = topShade;
  ctx.fillRect(0, 0, VIEW.width, 150);
  const bottomShade = ctx.createLinearGradient(0, 560, 0, 684);
  bottomShade.addColorStop(0, 'rgba(5, 16, 21, 0)');
  bottomShade.addColorStop(1, 'rgba(5, 16, 21, 0.72)');
  ctx.fillStyle = bottomShade;
  ctx.fillRect(0, 560, VIEW.width, 124);

  drawText(ctx, 'SALTFALL AIR WORKS · WINCH FLIGHT ORDER 12/20', 64, 52, {
    size: 11,
    family: FONTS.mono,
    weight: 600,
    tracking: 2.3,
    color: PALETTE.hudJade,
  });

  // wordmark: WINCH in bone, WING in jade
  const winchW = measureText(ctx, 'WINCH', 104, 700, FONTS.display, 5);
  drawText(ctx, 'WINCH', 62, 178, { size: 104, weight: 700, family: FONTS.display, tracking: 5, color: '#f6f1e2', shadow: true });
  drawText(ctx, 'WING', 62 + winchW, 178, { size: 104, weight: 700, family: FONTS.display, tracking: 5, color: '#63e2c2', shadow: true });
  ctx.fillStyle = PALETTE.ochre;
  ctx.fillRect(66, 194, winchW * 2 + 4, 5);
  drawText(ctx, 'TETHERED FLIGHT OVER THE SALTFALL', 66, 232, {
    size: 20,
    weight: 600,
    family: FONTS.display,
    tracking: 3.6,
    color: '#f2b05a',
  });
  drawWrapped(
    ctx,
    'Reel in to swing tight. Pay out to climb. Hold the needle in the jade band — and when the line parts, glide down onto the moving brine barge.',
    66,
    262,
    520,
    20,
    { size: 13.5, weight: 500, color: 'rgba(236, 231, 216, 0.88)' },
  );

  // progress chips
  const stars = totalStars(profile);
  const feats = featsUnlockedCount(profile);
  const chips = [
    { label: 'STAGE STARS', value: `${stars} / 72` },
    { label: 'FEATS', value: `${feats} / 20` },
    { label: 'FLIGHT LOG', value: `${flightLogCount(profile)} / 1,440` },
  ];
  chips.forEach((chip, i) => {
    const x = 66 + i * 178;
    drawPanel(ctx, x, 306, 166, 48, { radius: 10, fill: 'rgba(12, 30, 37, 0.8)' });
    drawText(ctx, chip.label, x + 14, 324, { size: 8.5, family: FONTS.mono, weight: 600, tracking: 1.4, color: PALETTE.hudDim });
    drawText(ctx, chip.value, x + 14, 344, { size: 16, family: FONTS.mono, weight: 700, color: i === 0 ? PALETTE.hudJade : i === 1 ? PALETTE.hudOchre : PALETTE.hudText });
  });

  // menu
  const items = [
    { label: 'FLY SORTIE', sub: '12 sorties · 4 winds · 3 airframes · 10 lines', action: 'menu:fly', style: 'primary' },
    { label: 'HANGAR · REFITS', sub: `${unlockedRefits(stars).length} of 18 refits installed · ★ ${stars} / 72`, action: 'menu:hangar', style: 'secondary' },
    { label: 'FEATS', sub: `${feats} of 20 flight feats earned`, action: 'menu:feats', style: 'secondary' },
  ];
  items.forEach((item, i) => {
    drawButton(ctx, ui, {
      id: `title-${i}`,
      action: item.action,
      x: 64,
      y: 384 + i * 58,
      w: 380,
      h: 48,
      label: item.label,
      sub: item.sub,
      style: item.style,
      focused: focus === i,
      size: 15,
      kbd: i === 0 ? 'SPACE' : null,
    });
  });

  drawButton(ctx, ui, {
    id: 'title-mute',
    action: 'menu:mute',
    x: 1136,
    y: 22,
    w: 112,
    h: 32,
    label: profile.mute ? 'SOUND OFF' : 'SOUND ON',
    style: 'ghost',
    size: 10.5,
    kbd: 'M',
  });
  drawText(ctx, '↑↓ SELECT · SPACE CONFIRM', 66, 578, { size: 10, family: FONTS.mono, weight: 600, tracking: 1.2, color: 'rgba(206, 220, 218, 0.84)' });
  drawText(ctx, 'A/D SWING · W/S REEL · SHIFT SURGE · G GEAR · R RESTART · ESC PAUSE · MOUSE DRAG & TOUCH', 66, 596, {
    size: 9.2,
    family: FONTS.mono,
    weight: 500,
    tracking: 0.3,
    color: 'rgba(180, 200, 200, 0.76)',
  });

  // right-side vertical tag
  drawText(ctx, 'SALT PAN · COPPER BENCH · BRINE CANAL', 1240, 648, {
    size: 9.5,
    family: FONTS.mono,
    weight: 600,
    tracking: 1.8,
    color: 'rgba(242, 240, 228, 0.72)',
    align: 'right',
  });

  drawScaleFooter(ctx, profile, 0);
}

// ---------------------------------------------------------------------------------------------
// SORTIE BOARD
// ---------------------------------------------------------------------------------------------

export function drawBoardScreen(ctx, ui, frame) {
  const { profile, game, previewSpec, previewPar } = frame;
  drawMenuDim(ctx, 0.76);
  const sel = game.selection;
  const focus = game.boardFocus;

  drawText(ctx, 'SORTIE BOARD', 40, 50, { size: 33, weight: 700, family: FONTS.display, tracking: 3.2, color: PALETTE.hudText, shadow: true });
  drawText(ctx, 'CHOOSE SORTIE · WIND · AIRFRAME · LINE SETTING — 12 x 4 x 3 x 10 = 1,440 FLIGHTS', 42, 72, {
    size: 10.5,
    family: FONTS.mono,
    weight: 600,
    tracking: 0.9,
    color: PALETTE.hudJade,
  });
  drawText(ctx, `STARS ${totalStars(profile)} / 72 · FEATS ${featsUnlockedCount(profile)} / 20 · LOG ${flightLogCount(profile)} / 1,440`, 1132, 48, {
    size: 10.5,
    family: FONTS.mono,
    weight: 600,
    color: PALETTE.hudDim,
    align: 'right',
    tracking: 0.5,
  });
  headerBack(ctx, ui, 'board:back', 'board-back');

  // --- sortie list ---
  const listX = 40;
  const listY = 92;
  const rowH = 41;
  const rowGap = 3;
  const listW = 420;
  if (focus === 'sortie') {
    strokeRoundRect(ctx, listX - 5, listY - 5, listW + 10, SORTIES.length * (rowH + rowGap) + 7, 12, 'rgba(99, 226, 194, 0.4)', 1.5);
  }
  SORTIES.forEach((sortie, i) => {
    const y = listY + i * (rowH + rowGap);
    const selected = i === sel.sortieIdx;
    ctx.save();
    if (selected) {
      fillRoundRect(ctx, listX, y, listW, rowH, 8, 'rgba(26, 76, 74, 0.9)');
      strokeRoundRect(ctx, listX + 0.5, y + 0.5, listW - 1, rowH - 1, 8, PALETTE.hudJade, 1.8);
    } else {
      fillRoundRect(ctx, listX, y, listW, rowH, 8, 'rgba(12, 28, 35, 0.74)');
      strokeRoundRect(ctx, listX + 0.5, y + 0.5, listW - 1, rowH - 1, 8, 'rgba(238, 230, 208, 0.14)', 1);
    }
    ctx.restore();
    drawText(ctx, String(sortie.index).padStart(2, '0'), listX + 14, y + 25, {
      size: 12,
      family: FONTS.mono,
      weight: 700,
      color: selected ? PALETTE.hudOchre : 'rgba(242, 176, 90, 0.78)',
    });
    drawText(ctx, sortie.name, listX + 46, y + 19, {
      size: 14,
      weight: 700,
      family: FONTS.display,
      tracking: 1.1,
      color: selected ? '#fbf6e8' : PALETTE.hudText,
    });
    drawText(ctx, sortie.site, listX + 46, y + 33, {
      size: 8.5,
      family: FONTS.mono,
      weight: 500,
      tracking: 0.4,
      color: selected ? 'rgba(210, 234, 228, 0.85)' : 'rgba(169, 188, 192, 0.8)',
    });
    // stage stars: TETHER / BREAK / DECK
    const ids = [`${sortie.id}-a`, `${sortie.id}-b`, `${sortie.id}-c`];
    ids.forEach((id, k) => {
      const earned = stageStars(profile, id);
      const sx = listX + 266 + k * 34;
      drawStars(ctx, sx, y + 21, earned, 2, 9, k === 2 ? PALETTE.hudJade : PALETTE.hudOchre, 'rgba(238, 230, 208, 0.2)');
    });
    const best = profile.sorties[sortie.id];
    if (best) {
      const badgeColor = best.rating === 'S' ? PALETTE.hudJade : best.rating === 'A' ? PALETTE.hudOchre : 'rgba(238, 230, 208, 0.7)';
      fillRoundRect(ctx, listX + listW - 30, y + 10, 22, 21, 5, 'rgba(8, 22, 28, 0.72)');
      strokeRoundRect(ctx, listX + listW - 29.5, y + 10.5, 21, 20, 5, badgeColor, 1.2);
      drawText(ctx, best.rating, listX + listW - 19, y + 26, { size: 13, weight: 700, family: FONTS.display, color: badgeColor, align: 'center' });
    }
    pushHotspot(ui, { id: `sortie-${i}`, action: 'board:sortie', payload: i, x: listX, y, w: listW, h: rowH });
  });

  const sortie = SORTIES[sel.sortieIdx];
  const wind = WINDS[sel.windIdx];
  const airframe = AIRFRAMES[sel.airframeIdx];
  const line = LINE_SETTINGS[sel.lineIdx];

  // --- sortie detail card ---
  drawPanel(ctx, 488, 92, 752, 102, { radius: 12, accent: PALETTE.hudOchre });
  drawText(ctx, `SORTIE ${String(sortie.index).padStart(2, '0')} / ${SCALE.sorties} · ${sortie.site}`, 508, 114, {
    size: 9.5,
    family: FONTS.mono,
    weight: 600,
    tracking: 1.3,
    color: PALETTE.hudOchre,
  });
  drawText(ctx, sortie.name, 508, 142, { size: 26, weight: 700, family: FONTS.display, tracking: 2.2, color: PALETTE.hudText });
  drawWrapped(ctx, sortie.blurb, 508, 162, 560, 15, { size: 11.5, weight: 500, color: 'rgba(222, 228, 218, 0.86)' });
  const statX = 1112;
  drawText(ctx, 'RINGS', statX, 116, { size: 8, family: FONTS.mono, weight: 600, tracking: 1.2, color: PALETTE.hudDim });
  drawText(ctx, String(sortie.rings), statX + 108, 118, { size: 13, family: FONTS.mono, weight: 700, color: PALETTE.hudText, align: 'right' });
  drawText(ctx, 'WINDOW', statX, 136, { size: 8, family: FONTS.mono, weight: 600, tracking: 1.2, color: PALETTE.hudDim });
  drawText(ctx, formatClock(sortie.tetherTime), statX + 108, 138, { size: 13, family: FONTS.mono, weight: 700, color: PALETTE.hudText, align: 'right' });
  drawText(ctx, 'PAR', statX, 156, { size: 8, family: FONTS.mono, weight: 600, tracking: 1.2, color: PALETTE.hudDim });
  drawText(ctx, formatInt(previewPar), statX + 108, 158, { size: 13, family: FONTS.mono, weight: 700, color: PALETTE.hudOchre, align: 'right' });
  drawText(ctx, 'RING RADIUS', statX, 176, { size: 8, family: FONTS.mono, weight: 600, tracking: 1.2, color: PALETTE.hudDim });
  drawText(ctx, `${sortie.ringRadius.toFixed(1)} m`, statX + 108, 178, { size: 11.5, family: FONTS.mono, weight: 600, color: PALETTE.hudText, align: 'right' });

  // --- wind row ---
  drawText(ctx, 'WIND · 4 SETTINGS', 488, 217, {
    size: 9.5,
    family: FONTS.mono,
    weight: 700,
    tracking: 1.5,
    color: focus === 'wind' ? PALETTE.hudJade : PALETTE.hudDim,
  });
  WINDS.forEach((w, i) => {
    const x = 488 + i * 190;
    const y = 225;
    const selected = i === sel.windIdx;
    fillRoundRect(ctx, x, y, 180, 50, 9, selected ? 'rgba(28, 78, 76, 0.9)' : 'rgba(12, 28, 35, 0.74)');
    strokeRoundRect(ctx, x + 0.5, y + 0.5, 179, 49, 9, selected ? PALETTE.hudJade : 'rgba(238, 230, 208, 0.15)', selected ? 1.8 : 1);
    drawText(ctx, w.code, x + 12, y + 17, { size: 8.5, family: FONTS.mono, weight: 700, color: PALETTE.hudOchre, tracking: 0.6 });
    drawText(ctx, w.name, x + 12, y + 33, { size: 11.5, weight: 700, family: FONTS.display, tracking: 0.9, color: selected ? '#fbf6e8' : PALETTE.hudText });
    drawText(ctx, w.tag, x + 168, y + 33, { size: 11, family: FONTS.mono, weight: 700, color: selected ? PALETTE.hudJade : PALETTE.hudDim, align: 'right' });
    drawText(ctx, `SCORE ${w.tag} · GUST ${w.gustAmp.toFixed(1)}`, x + 12, y + 44, { size: 7.4, family: FONTS.mono, color: 'rgba(180, 200, 200, 0.72)' });
    pushHotspot(ui, { id: `wind-${i}`, action: 'board:wind', payload: i, x, y, w: 180, h: 50 });
  });

  // --- airframe row ---
  drawText(ctx, 'AIRFRAME · 3 TYPES', 488, 300, {
    size: 9.5,
    family: FONTS.mono,
    weight: 700,
    tracking: 1.5,
    color: focus === 'airframe' ? PALETTE.hudJade : PALETTE.hudDim,
  });
  AIRFRAMES.forEach((a, i) => {
    const x = 488 + i * 253;
    const y = 308;
    const selected = i === sel.airframeIdx;
    fillRoundRect(ctx, x, y, 242, 76, 9, selected ? 'rgba(28, 78, 76, 0.9)' : 'rgba(12, 28, 35, 0.74)');
    strokeRoundRect(ctx, x + 0.5, y + 0.5, 241, 75, 9, selected ? PALETTE.hudJade : 'rgba(238, 230, 208, 0.15)', selected ? 1.8 : 1);
    drawPlaneGlyph(ctx, x + 36, y + 30, 0.78, a.colors);
    drawText(ctx, a.name, x + 74, y + 22, { size: 13, weight: 700, family: FONTS.display, tracking: 1.1, color: selected ? '#fbf6e8' : PALETTE.hudText });
    drawText(ctx, a.role, x + 74, y + 35, { size: 7.5, family: FONTS.mono, weight: 600, tracking: 0.8, color: PALETTE.hudOchre });
    const statDefs = [
      ['SPD', a.stats.speed, PALETTE.hudJade],
      ['SWING', a.stats.swing, PALETTE.hudJade],
      ['LOAD', a.stats.strength, PALETTE.hudOchre],
      ['GLIDE', a.stats.glide, PALETTE.hudOchre],
    ];
    statDefs.forEach((st, k) => {
      const sx = x + 14 + k * 56;
      drawText(ctx, st[0], sx, y + 54, { size: 7.2, family: FONTS.mono, weight: 600, tracking: 0.5, color: 'rgba(190, 208, 208, 0.85)' });
      fillRoundRect(ctx, sx, y + 59, 46, 6, 3, 'rgba(6, 18, 23, 0.72)');
      fillRoundRect(ctx, sx, y + 59, 46 * clamp(st[1], 0, 1), 6, 3, st[2]);
    });
    pushHotspot(ui, { id: `airframe-${i}`, action: 'board:airframe', payload: i, x, y, w: 242, h: 76 });
  });

  // --- line setting row ---
  drawText(ctx, 'LINE SETTING · 10 WINCH DRUMS', 488, 405, {
    size: 9.5,
    family: FONTS.mono,
    weight: 700,
    tracking: 1.5,
    color: focus === 'line' ? PALETTE.hudJade : PALETTE.hudDim,
  });
  LINE_SETTINGS.forEach((l, i) => {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const x = 488 + col * 151;
    const y = 413 + row * 43;
    const selected = i === sel.lineIdx;
    fillRoundRect(ctx, x, y, 143, 38, 8, selected ? 'rgba(28, 78, 76, 0.92)' : 'rgba(12, 28, 35, 0.74)');
    strokeRoundRect(ctx, x + 0.5, y + 0.5, 142, 37, 8, selected ? PALETTE.hudJade : 'rgba(238, 230, 208, 0.15)', selected ? 1.8 : 1);
    ctx.beginPath();
    ctx.arc(x + 15, y + 19, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = l.tint;
    ctx.fill();
    strokeRoundRect(ctx, x + 10.5, y + 14.5, 9, 9, 4.5, 'rgba(10, 22, 26, 0.6)', 1);
    drawText(ctx, l.code, x + 25, y + 14, { size: 7.2, family: FONTS.mono, weight: 700, color: PALETTE.hudOchre, tracking: 0.5 });
    drawText(ctx, l.name, x + 25, y + 29, { size: 11.3, weight: 700, family: FONTS.display, tracking: 0.8, color: selected ? '#fbf6e8' : PALETTE.hudText });
    pushHotspot(ui, { id: `line-${i}`, action: 'board:line', payload: i, x, y, w: 143, h: 38 });
  });
  drawText(ctx, `${line.code} · ${line.name} — ${line.blurb}`, 488, 508, {
    size: 10.2,
    weight: 500,
    color: 'rgba(230, 232, 220, 0.9)',
  });
  drawText(
    ctx,
    `PAYOUT ${line.minL}-${line.maxL} m · DRUM ${line.reelRate.toFixed(1)} m/s · LOAD x${line.tensionScale.toFixed(2)} · SNAP x${line.snapFactor.toFixed(2)} · CLIMB x${line.climbFactor.toFixed(2)}`,
    488,
    525,
    { size: 9.2, family: FONTS.mono, weight: 500, tracking: 0.3, color: PALETTE.hudDim },
  );

  // --- footer launch panel ---
  drawPanel(ctx, 488, 540, 752, 92, { radius: 12, border: 'rgba(242, 176, 90, 0.4)' });
  const flightNo = flightNumber(sel.sortieIdx, sel.windIdx, sel.airframeIdx, sel.lineIdx);
  drawText(ctx, `FLIGHT #${String(flightNo + 1).padStart(4, '0')} OF 1,440 · PAR ${formatInt(previewPar)} · ${previewSpec.wind.name} ${previewSpec.wind.tag}`, 508, 562, {
    size: 10,
    family: FONTS.mono,
    weight: 700,
    tracking: 0.6,
    color: PALETTE.hudJade,
  });
  drawText(ctx, `${sortie.name} · ${airframe.name} · ${line.name}`, 508, 586, {
    size: 15,
    weight: 700,
    family: FONTS.display,
    tracking: 1.2,
    color: PALETTE.hudText,
  });
  drawText(ctx, `TETHER: thread ${sortie.rings} rings · BREAK: clean release · DECK: berth on the barge`, 508, 606, {
    size: 9.2,
    family: FONTS.mono,
    weight: 500,
    color: 'rgba(180, 200, 200, 0.82)',
  });
  drawButton(ctx, ui, {
    id: 'board-launch',
    action: 'board:launch',
    x: 1024,
    y: 552,
    w: 200,
    h: 50,
    label: 'LAUNCH FLIGHT',
    sub: '1,440 FLIGHTS TABLE',
    style: 'primary',
    focused: focus === 'actions' && game.boardActionFocus === 0,
    size: 16,
    kbd: 'SPACE',
  });
  drawButton(ctx, ui, {
    id: 'board-back-2',
    action: 'board:back',
    x: 938,
    y: 562,
    w: 74,
    h: 34,
    label: 'BACK',
    style: 'secondary',
    focused: focus === 'actions' && game.boardActionFocus === 1,
    size: 11,
  });

  drawScaleFooter(ctx, profile, sortie.index);
}

// ---------------------------------------------------------------------------------------------
// HANGAR · REFITS
// ---------------------------------------------------------------------------------------------

export function drawHangarScreen(ctx, ui, frame) {
  const { profile } = frame;
  drawMenuDim(ctx, 0.78);
  const stars = totalStars(profile);
  const next = nextRefit(stars);
  drawText(ctx, 'HANGAR · REFITS', 40, 50, { size: 33, weight: 700, family: FONTS.display, tracking: 3.2, color: PALETTE.hudText, shadow: true });
  drawText(ctx, 'STAGE STARS UNLOCK REFITS — 36 STAGES x 2 STARS = 72 · 18 REFITS INSTALLED AUTOMATICALLY', 42, 72, {
    size: 10.5,
    family: FONTS.mono,
    weight: 600,
    tracking: 0.8,
    color: PALETTE.hudJade,
  });
  drawText(
    ctx,
    `STARS ${stars} / 72${next ? ` · NEXT: ${next.code} ${next.name} AT ★ ${next.unlockAt}` : ' · ALL REFITS INSTALLED'}`,
    1132,
    46,
    { size: 10.5, family: FONTS.mono, weight: 600, color: PALETTE.hudDim, align: 'right' },
  );
  headerBack(ctx, ui, 'hangar:back', 'hangar-back');

  REFITS.forEach((refit, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 40 + col * 408;
    const y = 94 + row * 92;
    const w = 396;
    const h = 84;
    const unlocked = stars >= refit.unlockAt;
    fillRoundRect(ctx, x, y, w, h, 10, unlocked ? 'rgba(23, 66, 63, 0.88)' : 'rgba(11, 26, 33, 0.76)');
    strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 10, unlocked ? 'rgba(99, 226, 194, 0.62)' : 'rgba(238, 230, 208, 0.14)', unlocked ? 1.6 : 1);
    if (unlocked) {
      ctx.fillStyle = PALETTE.hudJade;
      ctx.fillRect(x, y + 12, 4, h - 24);
    }
    drawText(ctx, `${refit.code} · ${refit.group}`, x + 16, y + 19, {
      size: 8.6,
      family: FONTS.mono,
      weight: 700,
      tracking: 1.1,
      color: unlocked ? PALETTE.hudOchre : 'rgba(242, 176, 90, 0.7)',
    });
    drawText(ctx, refit.name, x + 16, y + 39, {
      size: 14,
      weight: 700,
      family: FONTS.display,
      tracking: 1.2,
      color: unlocked ? '#fbf6e8' : 'rgba(243, 238, 223, 0.82)',
    });
    drawWrapped(ctx, refit.effect, x + 16, y + 56, 280, 13, {
      size: 10.2,
      weight: 500,
      color: unlocked ? 'rgba(214, 232, 224, 0.88)' : 'rgba(169, 188, 192, 0.76)',
    });
    if (unlocked) {
      drawDiamond(ctx, x + w - 34, y + 26, 6, PALETTE.hudJade);
      drawText(ctx, 'INSTALLED', x + w - 16, y + 58, { size: 9, family: FONTS.mono, weight: 700, tracking: 1, color: PALETTE.hudJade, align: 'right' });
    } else {
      drawText(ctx, `★ ${refit.unlockAt}`, x + w - 16, y + 34, { size: 14, family: FONTS.mono, weight: 700, color: 'rgba(242, 176, 90, 0.9)', align: 'right' });
      drawText(ctx, 'STARS NEEDED', x + w - 16, y + 50, { size: 7.2, family: FONTS.mono, weight: 600, tracking: 0.8, color: 'rgba(169, 188, 192, 0.7)', align: 'right' });
      const frac = clamp(stars / refit.unlockAt, 0, 1);
      fillRoundRect(ctx, x + w - 86, y + 60, 70, 5, 2.5, 'rgba(6, 18, 23, 0.72)');
      fillRoundRect(ctx, x + w - 86, y + 60, 70 * frac, 5, 2.5, 'rgba(242, 176, 90, 0.75)');
    }
  });
  drawScaleFooter(ctx, profile, 0);
}

// ---------------------------------------------------------------------------------------------
// FEATS LEDGER
// ---------------------------------------------------------------------------------------------

export function drawFeatsScreen(ctx, ui, frame) {
  const { profile } = frame;
  drawMenuDim(ctx, 0.78);
  const earnedCount = featsUnlockedCount(profile);
  drawText(ctx, 'FEATS · 20', 40, 50, { size: 33, weight: 700, family: FONTS.display, tracking: 3.2, color: PALETTE.hudText, shadow: true });
  drawText(ctx, 'FLIGHT LEDGER ACHIEVEMENTS — EARNED ACROSS THE 12 SORTIES, 4 WINDS, 3 AIRFRAMES, 10 LINE SETTINGS', 42, 72, {
    size: 10.5,
    family: FONTS.mono,
    weight: 600,
    tracking: 0.8,
    color: PALETTE.hudJade,
  });
  drawText(ctx, `${earnedCount} / 20 EARNED · STARS ${totalStars(profile)} / 72`, 1132, 46, {
    size: 10.5,
    family: FONTS.mono,
    weight: 600,
    color: PALETTE.hudDim,
    align: 'right',
  });
  headerBack(ctx, ui, 'feats:back', 'feats-back');

  FEATS.forEach((feat, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 40 + col * 612;
    const y = 88 + row * 58;
    const w = 600;
    const h = 52;
    const earned = Boolean(profile.feats[feat.id]);
    fillRoundRect(ctx, x, y, w, h, 9, earned ? 'rgba(23, 66, 63, 0.86)' : 'rgba(11, 26, 33, 0.72)');
    strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 9, earned ? 'rgba(99, 226, 194, 0.55)' : 'rgba(238, 230, 208, 0.12)', earned ? 1.5 : 1);
    drawText(ctx, feat.code, x + 16, y + 20, { size: 8.8, family: FONTS.mono, weight: 700, color: earned ? PALETTE.hudOchre : 'rgba(242, 176, 90, 0.65)' });
    drawText(ctx, feat.name, x + 58, y + 22, {
      size: 13.5,
      weight: 700,
      family: FONTS.display,
      tracking: 1.1,
      color: earned ? '#fbf6e8' : 'rgba(243, 238, 223, 0.8)',
    });
    drawText(ctx, feat.desc, x + 58, y + 39, {
      size: 10.2,
      weight: 500,
      color: earned ? 'rgba(214, 232, 224, 0.88)' : 'rgba(169, 188, 192, 0.76)',
    });
    if (earned) {
      drawDiamond(ctx, x + w - 28, y + h / 2, 7, PALETTE.hudJade);
      drawText(ctx, 'EARNED', x + w - 44, y + h / 2 + 4, { size: 8.6, family: FONTS.mono, weight: 700, tracking: 0.8, color: PALETTE.hudJade, align: 'right' });
    } else {
      drawDiamond(ctx, x + w - 28, y + h / 2, 6, 'rgba(238, 230, 208, 0.16)');
      drawText(ctx, 'LOCKED', x + w - 44, y + h / 2 + 4, { size: 8.6, family: FONTS.mono, weight: 600, tracking: 0.8, color: 'rgba(169, 188, 192, 0.6)', align: 'right' });
    }
  });
  drawScaleFooter(ctx, profile, 0);
}

// ---------------------------------------------------------------------------------------------
// PAUSE
// ---------------------------------------------------------------------------------------------

export function drawPauseOverlay(ctx, ui, frame) {
  const { game, world } = frame;
  ctx.fillStyle = 'rgba(5, 15, 20, 0.68)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 440;
  const h = 428;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  drawPanel(ctx, x, y, w, h, { radius: 16, accent: PALETTE.hudJade, fill: 'rgba(11, 27, 34, 0.94)' });
  drawText(ctx, 'PAUSED', x + w / 2, y + 54, { size: 32, weight: 700, family: FONTS.display, tracking: 3.4, color: PALETTE.hudText, align: 'center' });
  drawText(ctx, `SORTIE ${String(world.sortie.index).padStart(2, '0')} · ${world.sortie.name}`, x + w / 2, y + 80, {
    size: 11,
    family: FONTS.mono,
    weight: 600,
    tracking: 0.8,
    color: PALETTE.hudJade,
    align: 'center',
  });
  drawText(ctx, `${world.wind.name} · ${world.airframe.name} · ${world.line.name}`, x + w / 2, y + 98, {
    size: 9.8,
    family: FONTS.mono,
    color: PALETTE.hudDim,
    align: 'center',
  });
  const items = [
    { label: 'RESUME', action: 'pause:resume', style: 'primary' },
    { label: 'RESTART SORTIE', action: 'pause:restart', style: 'secondary' },
    { label: 'SORTIE BOARD', action: 'pause:quit', style: 'secondary' },
    { label: frame.profile.mute ? 'SOUND OFF' : 'SOUND ON', action: 'pause:mute', style: 'secondary' },
    { label: 'TITLE', action: 'pause:title', style: 'ghost' },
  ];
  items.forEach((item, i) => {
    drawButton(ctx, ui, {
      id: `pause-${i}`,
      action: item.action,
      x: x + 60,
      y: y + 124 + i * 56,
      w: w - 120,
      h: 44,
      label: item.label,
      style: item.style,
      focused: game.pauseFocus === i,
      size: 14,
    });
  });
  drawText(ctx, 'ESC RESUME · R RESTART · M MUTE', x + w / 2, y + h - 20, {
    size: 9.5,
    family: FONTS.mono,
    weight: 500,
    tracking: 0.8,
    color: 'rgba(169, 188, 192, 0.75)',
    align: 'center',
  });
}

// ---------------------------------------------------------------------------------------------
// DEBRIEF
// ---------------------------------------------------------------------------------------------

function resultTextForStage(kind, summary, worldSpec) {
  const stars = summary.stageStars;
  if (kind === 'tether') {
    const base = `${summary.ringsPassed} / ${summary.ringTotal} rings threaded`;
    if (termsClean(summary)) return { text: base, sub: 'every ring, clean line', color: PALETTE.hudJade };
    return { text: base, sub: summary.ringsPassed >= summary.ringTotal ? 'all rings' : 'chain broken', color: stars.tether >= 1 ? PALETTE.hudOchre : '#ff9a7c' };
  }
  if (kind === 'break') {
    if (summary.releaseCause === 'clean') return { text: 'CLEAN RELEASE', sub: `+${worldSpec.releaseBonus} · line parted by choice`, color: PALETTE.hudJade };
    if (summary.releaseCause === 'snap') return { text: 'CABLE SNAP', sub: 'line overloaded past redline', color: '#ff9a7c' };
    if (summary.releaseCause === 'timeout') return { text: 'WINDOW CLOSED', sub: 'line sheared on the timer', color: PALETTE.hudOchre };
    return { text: 'RELEASE AFTER MISSES', sub: 'some rings slipped by', color: PALETTE.hudOchre };
  }
  if (summary.landed) {
    const m = summary.landingMetrics || {};
    const label = summary.landingQuality === 'feather' ? 'FEATHER DECK' : summary.landingQuality === 'good' ? 'ON DECK' : 'HARD SETDOWN';
    return {
      text: label,
      sub: `align ${Math.round(m.alignDeg || 0)}° · sink ${(m.descent || 0).toFixed(1)} m/s · ${(m.lateral || 0).toFixed(1)} m off centre`,
      color: summary.landingQuality === 'feather' ? PALETTE.hudJade : PALETTE.hudOchre,
    };
  }
  return { text: 'DITCHED', sub: summary.ditchReason || 'missed the barge', color: '#ff9a7c' };
}

function termsClean(summary) {
  return summary.ringsPassed === summary.ringTotal && summary.ringTotal > 0;
}

export function drawDebriefScreen(ctx, ui, frame) {
  const { profile, game, debrief } = frame;
  const { summary, spec, unlock } = debrief;
  // dim the frozen world behind the debrief card
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, 'rgba(6, 17, 22, 0.82)');
  g.addColorStop(0.5, 'rgba(6, 17, 22, 0.74)');
  g.addColorStop(1, 'rgba(6, 17, 22, 0.86)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const cx = 120;
  const cy = 30;
  const cw = 1040;
  const ch = 634;
  drawPanel(ctx, cx, cy, cw, ch, { radius: 16, fill: 'rgba(11, 27, 34, 0.94)', border: 'rgba(238, 230, 208, 0.22)' });

  // --- header band ---
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx + 1, cy + 1, cw - 2, 122);
  ctx.clip();
  const band = ctx.createLinearGradient(cx, cy, cx + cw, cy + 122);
  band.addColorStop(0, 'rgba(26, 64, 68, 0.72)');
  band.addColorStop(0.6, 'rgba(16, 40, 47, 0.42)');
  band.addColorStop(1, 'rgba(46, 48, 38, 0.5)');
  ctx.fillStyle = band;
  ctx.fillRect(cx, cy, cw, 122);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(cx + 1, cy + 123.5);
  ctx.lineTo(cx + cw - 1, cy + 123.5);
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const sortie = spec.sortie;
  drawText(ctx, summary.landed ? 'SORTIE DEBRIEF · RECOVERED ON DECK' : 'SORTIE DEBRIEF · DITCHED', cx + 32, cy + 34, {
    size: 10.5,
    family: FONTS.mono,
    weight: 700,
    tracking: 2.1,
    color: summary.landed ? PALETTE.hudJade : '#ff9a7c',
  });
  drawText(ctx, `${String(sortie.index).padStart(2, '0')} · ${sortie.name}`, cx + 32, cy + 72, {
    size: 32,
    weight: 700,
    family: FONTS.display,
    tracking: 2.6,
    color: PALETTE.hudText,
  });
  drawText(
    ctx,
    `WIND ${spec.wind.name} ${spec.wind.tag} · AIRFRAME ${spec.airframe.name} · LINE ${spec.line.name} · FLIGHT #${String(summary.flightNumber + 1).padStart(4, '0')} / 1,440`,
    cx + 32,
    cy + 96,
    { size: 10, family: FONTS.mono, weight: 600, tracking: 0.4, color: 'rgba(200, 218, 216, 0.86)' },
  );
  drawText(
    ctx,
    `TIME ${formatClock(summary.totalTime)} · TETHER ${formatClock(summary.tetherElapsed)} · GLIDE ${formatClock(summary.glideElapsed)} · ${sortie.site}`,
    cx + 32,
    cy + 112,
    { size: 9, family: FONTS.mono, weight: 500, tracking: 0.4, color: 'rgba(169, 188, 192, 0.8)' },
  );

  // score block beside the rating badge
  drawText(ctx, 'TOTAL SCORE', cx + cw - 244, cy + 45, { size: 9, family: FONTS.mono, weight: 600, tracking: 1.4, color: PALETTE.hudDim, align: 'right' });
  drawText(ctx, formatInt(summary.totalScore), cx + cw - 244, cy + 72, { size: 25, family: FONTS.mono, weight: 700, color: PALETTE.hudText, align: 'right' });
  drawText(ctx, `PAR ${formatInt(summary.par)} · ${Math.round(summary.ratio * 100)}%`, cx + cw - 244, cy + 92, {
    size: 10,
    family: FONTS.mono,
    weight: 600,
    tracking: 0.4,
    color: summary.rating === 'S' ? PALETTE.hudJade : PALETTE.hudDim,
    align: 'right',
  });
  drawText(ctx, `WIND ${spec.wind.tag}`, cx + cw - 244, cy + 108, { size: 9.5, family: FONTS.mono, weight: 600, color: PALETTE.hudOchre, align: 'right' });

  const ratingColor = summary.rating === 'S' ? '#7ff2d8' : summary.rating === 'A' ? '#9fe6b8' : summary.rating === 'B' ? PALETTE.hudOchre : summary.rating === 'C' ? '#e0b27c' : '#ff8a70';
  const rcx = cx + cw - 96;
  const rcy = cy + 62;
  ctx.beginPath();
  ctx.arc(rcx, rcy, 46, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8, 21, 27, 0.85)';
  ctx.fill();
  ctx.strokeStyle = ratingColor;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rcx, rcy, 51, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(243, 238, 223, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();
  drawText(ctx, summary.rating, rcx, rcy + 19, { size: 58, weight: 700, family: FONTS.display, color: ratingColor, align: 'center' });
  drawText(ctx, summary.ratingLabel, rcx, cy + 126 + 8, { size: 10, weight: 700, family: FONTS.display, tracking: 2, color: ratingColor, align: 'center' });

  // --- left column: stage stars + score breakdown ---
  const leftX = cx + 30;
  drawText(ctx, 'STAGE STARS', leftX, cy + 152, { size: 10, family: FONTS.mono, weight: 700, tracking: 1.8, color: PALETTE.hudJade });
  drawText(ctx, `${summary.starsEarned} / 6 THIS FLIGHT`, cx + 520, cy + 152, {
    size: 9.5,
    family: FONTS.mono,
    weight: 600,
    color: PALETTE.hudDim,
    align: 'right',
  });
  const stageDefs = [
    { key: 'tether', kind: 'tether', label: 'TETHER', sub: `THREAD ${summary.ringTotal} RINGS`, stars: summary.stageStars.tether },
    { key: 'break', kind: 'break', label: 'BREAK', sub: 'CLEAN RELEASE', stars: summary.stageStars.break },
    { key: 'deck', kind: 'deck', label: 'DECK', sub: 'BERTH ON BARGE', stars: summary.stageStars.deck },
  ];
  stageDefs.forEach((st, i) => {
    const y = cy + 164 + i * 44;
    fillRoundRect(ctx, leftX, y, 490, 38, 8, 'rgba(16, 38, 45, 0.75)');
    strokeRoundRect(ctx, leftX + 0.5, y + 0.5, 489, 37, 8, 'rgba(238, 230, 208, 0.12)', 1);
    drawText(ctx, st.label, leftX + 14, y + 23, { size: 13, weight: 700, family: FONTS.display, tracking: 1.4, color: PALETTE.hudText });
    drawText(ctx, st.sub, leftX + 92, y + 16, { size: 8, family: FONTS.mono, weight: 600, tracking: 0.8, color: PALETTE.hudDim });
    const res = resultTextForStage(st.kind, summary, { releaseBonus: spec ? 500 : 500 });
    drawText(ctx, res.text, leftX + 92, y + 30, { size: 10.5, weight: 600, color: res.color });
    const sw = 490;
    drawStars(ctx, leftX + sw - 232, y + 20, st.stars, 2, 15, PALETTE.hudOchre, 'rgba(238, 230, 208, 0.2)');
    drawText(ctx, res.sub, leftX + sw - 188, y + 24, { size: 8.2, family: FONTS.mono, weight: 500, color: 'rgba(185, 205, 204, 0.82)' });
  });

  drawText(ctx, 'SCORE BREAKDOWN', leftX, cy + 314, { size: 10, family: FONTS.mono, weight: 700, tracking: 1.8, color: PALETTE.hudJade });
  const mult = spec.scoreScale * (sortie.parBase || 1);
  const rows = [
    ['RINGS · CHAIN', formatInt(summary.scoreParts.rings)],
    ['JADE BAND & DEAD-CENTRE BONUS', formatInt(summary.scoreParts.bonus)],
    ['RELEASE', formatInt(summary.scoreParts.release)],
    ['BARGE LANDING', formatInt(summary.scoreParts.landing)],
    ['RAW SCORE', formatInt(summary.rawScore)],
    [`SORTIE x WIND (${spec.wind.tag} x ${(sortie.parBase || 1).toFixed(2)})`, `x${mult.toFixed(2)}`],
  ];
  rows.forEach((row, i) => {
    const y = cy + 336 + i * 22;
    drawText(ctx, row[0], leftX + 2, y, { size: 10.2, family: FONTS.mono, weight: 500, color: 'rgba(206, 220, 218, 0.86)' });
    drawText(ctx, row[1], leftX + 488, y, { size: 11.5, family: FONTS.mono, weight: 700, color: PALETTE.hudText, align: 'right' });
  });
  ctx.beginPath();
  ctx.moveTo(leftX, cy + 470);
  ctx.lineTo(leftX + 490, cy + 470);
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();
  drawText(ctx, 'TOTAL SCORE', leftX + 2, cy + 494, { size: 13, weight: 700, family: FONTS.display, tracking: 1.8, color: PALETTE.hudOchre });
  drawText(ctx, formatInt(summary.totalScore), leftX + 488, cy + 497, { size: 25, family: FONTS.mono, weight: 700, color: PALETTE.hudText, align: 'right' });

  // --- right column: flight record + unlocks ---
  const rightX = cx + 556;
  drawText(ctx, 'FLIGHT RECORD', rightX, cy + 152, { size: 10, family: FONTS.mono, weight: 700, tracking: 1.8, color: PALETTE.hudJade });
  const m = summary.landingMetrics || {};
  let landingValue = 'DITCHED';
  if (summary.landed) {
    const q = summary.landingQuality === 'feather' ? 'FEATHER' : summary.landingQuality === 'good' ? 'GOOD' : 'ROUGH';
    landingValue = `${q} · ${Math.round(m.alignDeg || 0)}° · ${(m.descent || 0).toFixed(1)} m/s`;
  } else {
    landingValue = (summary.ditchReason || 'DITCHED').slice(0, 30);
  }
  const releaseText =
    summary.releaseCause === 'clean' ? 'CLEAN RELEASE' : summary.releaseCause === 'snap' ? 'CABLE SNAP' : summary.releaseCause === 'timeout' ? 'TIMEOUT' : 'INCOMPLETE';
  const records = [
    ['RINGS THREADED', `${summary.ringsPassed} / ${summary.ringTotal}`],
    ['BEST CHAIN', summary.bestChain > 0 ? `x${summary.bestChain}` : '—'],
    ['DEAD CENTRE', String(summary.bullsEye)],
    ['JADE BAND HELD', `${summary.sweetSeconds.toFixed(1)} s`],
    ['PEAK LINE LOAD', `${Math.round(summary.maxTension)} / ${Math.round(spec.redline)}`],
    ['RELEASE', releaseText],
    ['PEAK ALTITUDE', `${Math.round(summary.maxAlt)} m`],
    ['SURGE USED', `${summary.surgeSeconds.toFixed(1)} s`],
  ];
  records.forEach((rec, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = rightX + col * 232;
    const y = cy + 176 + row * 26;
    drawText(ctx, rec[0], x, y, { size: 8.4, family: FONTS.mono, weight: 600, tracking: 0.8, color: PALETTE.hudDim });
    drawText(ctx, rec[1], x + 216, y, { size: 11.5, family: FONTS.mono, weight: 700, color: PALETTE.hudText, align: 'right' });
    ctx.beginPath();
    ctx.moveTo(x, y + 6.5);
    ctx.lineTo(x + 216, y + 6.5);
    ctx.strokeStyle = 'rgba(238, 230, 208, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
  drawText(ctx, 'LANDING', rightX, cy + 286, { size: 8.4, family: FONTS.mono, weight: 600, tracking: 0.8, color: PALETTE.hudDim });
  drawText(ctx, landingValue, rightX + 464, cy + 286, {
    size: 11,
    family: FONTS.mono,
    weight: 700,
    color: summary.landed ? (summary.landingQuality === 'feather' ? PALETTE.hudJade : PALETTE.hudOchre) : '#ff9a7c',
    align: 'right',
  });

  drawText(ctx, 'NEW UNLOCKS', rightX, cy + 322, { size: 10, family: FONTS.mono, weight: 700, tracking: 1.8, color: PALETTE.hudJade });
  let uy = cy + 342;
  const newFeats = unlock ? unlock.newFeats : [];
  const newRefits = unlock ? unlock.newRefits : [];
  if (newFeats.length === 0 && newRefits.length === 0) {
    drawText(ctx, 'No new ledger entries this flight.', rightX, uy + 4, { size: 10.5, weight: 500, color: 'rgba(185, 205, 204, 0.8)' });
    uy += 22;
  }
  for (const feat of newFeats.slice(0, 4)) {
    fillRoundRect(ctx, rightX, uy - 4, 464, 26, 6, 'rgba(22, 66, 62, 0.72)');
    strokeRoundRect(ctx, rightX + 0.5, uy - 3.5, 463, 25, 6, 'rgba(99, 226, 194, 0.45)', 1);
    drawDiamond(ctx, rightX + 16, uy + 9, 5, PALETTE.hudJade);
    drawText(ctx, feat.name, rightX + 30, uy + 13, { size: 11, weight: 700, family: FONTS.display, tracking: 1, color: '#fbf6e8' });
    drawText(ctx, `FEAT · ${feat.desc}`, rightX + 452, uy + 12.5, { size: 8.4, family: FONTS.mono, weight: 500, color: 'rgba(200, 222, 216, 0.86)', align: 'right' });
    uy += 30;
  }
  if (newFeats.length > 4) {
    drawText(ctx, `+ ${newFeats.length - 4} more feats logged`, rightX + 4, uy + 8, { size: 9.5, family: FONTS.mono, color: PALETTE.hudJade });
    uy += 18;
  }
  for (const refit of newRefits.slice(0, 3)) {
    fillRoundRect(ctx, rightX, uy - 4, 464, 34, 6, 'rgba(86, 58, 26, 0.72)');
    strokeRoundRect(ctx, rightX + 0.5, uy - 3.5, 463, 33, 6, 'rgba(242, 176, 90, 0.6)', 1);
    drawText(ctx, `REFIT ${refit.code}`, rightX + 12, uy + 12, { size: 8.4, family: FONTS.mono, weight: 700, tracking: 0.8, color: PALETTE.hudOchre });
    drawText(ctx, refit.name, rightX + 86, uy + 14, { size: 12, weight: 700, family: FONTS.display, tracking: 1, color: '#fff3dc' });
    drawText(ctx, refit.effect, rightX + 12, uy + 26, { size: 8.8, family: FONTS.mono, weight: 500, color: 'rgba(244, 224, 196, 0.88)' });
    uy += 38;
  }
  if (newRefits.length > 3) {
    drawText(ctx, `+ ${newRefits.length - 3} more refits installed`, rightX + 4, uy + 8, { size: 9.5, family: FONTS.mono, color: PALETTE.hudOchre });
    uy += 18;
  }
  const next = nextRefit(summary.totalStars || 0);
  if (next && uy < cy + 560) {
    drawText(ctx, `NEXT REFIT · ${next.code} ${next.name} AT ★ ${next.unlockAt} · STARS ${summary.totalStars || 0} / 72`, rightX, cy + 556, {
      size: 8.8,
      family: FONTS.mono,
      weight: 600,
      tracking: 0.5,
      color: 'rgba(185, 205, 204, 0.8)',
    });
  }

  // --- action buttons ---
  const focus = game.debriefFocus;
  const by = cy + 574;
  drawButton(ctx, ui, {
    id: 'debrief-next',
    action: 'debrief:next',
    x: cx + 28,
    y: by,
    w: 226,
    h: 44,
    label: summary.sortieIndex >= 12 ? 'SORTIE BOARD →' : 'NEXT SORTIE →',
    style: 'primary',
    focused: focus === 0,
    size: 14,
    kbd: 'SPACE',
  });
  drawButton(ctx, ui, {
    id: 'debrief-retry',
    action: 'debrief:retry',
    x: cx + 266,
    y: by,
    w: 118,
    h: 44,
    label: 'RETRY',
    style: 'secondary',
    focused: focus === 1,
    size: 12.5,
    kbd: 'R',
  });
  drawButton(ctx, ui, {
    id: 'debrief-board',
    action: 'debrief:board',
    x: cx + 396,
    y: by,
    w: 150,
    h: 44,
    label: 'SORTIE BOARD',
    style: 'secondary',
    focused: focus === 2,
    size: 12.5,
  });
  drawButton(ctx, ui, {
    id: 'debrief-title',
    action: 'debrief:title',
    x: cx + 558,
    y: by,
    w: 104,
    h: 44,
    label: 'TITLE',
    style: 'ghost',
    focused: focus === 3,
    size: 12.5,
  });
  drawText(ctx, `STAGE STARS ${summary.totalStars || 0} / 72`, cx + cw - 28, by + 19, {
    size: 10.5,
    family: FONTS.mono,
    weight: 700,
    color: PALETTE.hudOchre,
    align: 'right',
  });
  drawText(ctx, `FLIGHT LOG ${summary.logCount || 0} / 1,440 · FEATS ${featsUnlockedCount(profile)} / 20`, cx + cw - 28, by + 35, {
    size: 9,
    family: FONTS.mono,
    weight: 500,
    color: 'rgba(180, 200, 200, 0.8)',
    align: 'right',
  });

  drawScaleFooter(ctx, profile, summary.sortieIndex || 0);
}
