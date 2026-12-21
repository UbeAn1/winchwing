// Shared canvas painting primitives for WINCHWING's 1280x720 frame: typography with tracking,
// glass panels, buttons wired to input hotspots, star pips and wrapped text. Every screen and
// instrument draws through these helpers so the look stays consistent across the game.

import { FONTS, PALETTE } from '../config.js';

export function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function applyFont(ctx, size, weight = 500, family = FONTS.body, tracking = 0) {
  ctx.font = `${weight} ${size}px ${family}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${tracking}px`;
}

export function drawText(ctx, value, x, y, options = {}) {
  const {
    size = 14,
    weight = 500,
    family = FONTS.body,
    color = PALETTE.hudText,
    align = 'left',
    baseline = 'alphabetic',
    tracking = 0,
    alpha = 1,
    shadow = false,
    maxWidth = undefined,
  } = options;
  ctx.save();
  ctx.globalAlpha *= alpha;
  applyFont(ctx, size, weight, family, tracking);
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (shadow) {
    ctx.fillStyle = 'rgba(6, 16, 20, 0.55)';
    ctx.fillText(value, x + 1.5, y + 2, maxWidth);
  }
  ctx.fillStyle = color;
  ctx.fillText(value, x, y, maxWidth);
  ctx.restore();
}

export function measureText(ctx, value, size = 14, weight = 500, family = FONTS.body, tracking = 0) {
  ctx.save();
  applyFont(ctx, size, weight, family, tracking);
  const width = ctx.measureText(value).width;
  ctx.restore();
  return width;
}

export function wrapText(ctx, value, maxWidth, size = 13, weight = 500, family = FONTS.body, tracking = 0) {
  ctx.save();
  applyFont(ctx, size, weight, family, tracking);
  const words = String(value).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line.length > 0 ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line.length > 0) lines.push(line);
  ctx.restore();
  return lines;
}

export function drawWrapped(ctx, value, x, y, maxWidth, lineHeight, options = {}) {
  const lines = wrapText(ctx, value, maxWidth, options.size || 13, options.weight || 500, options.family || FONTS.body, options.tracking || 0);
  lines.forEach((line, i) => drawText(ctx, line, x, y + i * lineHeight, options));
  return lines.length;
}

export function fillRoundRect(ctx, x, y, w, h, r, fill) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function strokeRoundRect(ctx, x, y, w, h, r, stroke, lineWidth = 1) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

/** Dark instrument glass panel with a hairline border and an optional accent rule. */
export function drawPanel(ctx, x, y, w, h, options = {}) {
  const {
    fill = PALETTE.inkGlass,
    border = PALETTE.plateLine,
    radius = 12,
    accent = null,
    accentSide = 'left',
    shine = true,
  } = options;
  ctx.save();
  ctx.shadowColor = 'rgba(4, 12, 16, 0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  fillRoundRect(ctx, x, y, w, h, radius, fill);
  ctx.restore();
  strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, radius, border, 1);
  if (shine) {
    const g = ctx.createLinearGradient(0, y, 0, y + Math.min(30, h * 0.5));
    g.addColorStop(0, PALETTE.glassShine);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    roundRectPath(ctx, x + 1, y + 1, w - 2, h - 2, radius);
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, Math.min(30, h * 0.5));
    ctx.restore();
  }
  if (accent) {
    ctx.save();
    ctx.fillStyle = accent;
    if (accentSide === 'left') roundRectPath(ctx, x, y + 10, 4, h - 20, 2);
    else if (accentSide === 'bottom') roundRectPath(ctx, x + 12, y + h - 4, w - 24, 4, 2);
    else roundRectPath(ctx, x + 12, y, w - 24, 4, 2);
    ctx.fill();
    ctx.restore();
  }
}

export function pushHotspot(ui, hotspot) {
  ui.hotspots.push(hotspot);
  return hotspot;
}

/**
 * A clickable button drawn and registered in one call. `style`: 'primary' | 'secondary' | 'ghost'
 * | 'danger'. `focused` adds a jade focus ring; `disabled` dims it and skips the hotspot.
 */
export function drawButton(ctx, ui, options) {
  const {
    id,
    action,
    payload = null,
    x,
    y,
    w,
    h,
    label,
    sub = null,
    style = 'secondary',
    focused = false,
    disabled = false,
    align = 'center',
    size = 15,
    hold = false,
    kbd = null,
  } = options;
  let fill = 'rgba(20, 40, 48, 0.86)';
  let border = 'rgba(238, 230, 208, 0.26)';
  let textColor = PALETTE.hudText;
  if (style === 'primary') {
    fill = focused ? '#e09a49' : '#cf8a3f';
    border = focused ? '#ffe4b4' : '#f0b467';
    textColor = '#16242a';
  } else if (style === 'ghost') {
    fill = 'rgba(14, 30, 37, 0.35)';
    border = 'rgba(238, 230, 208, 0.16)';
    textColor = PALETTE.hudDim;
  } else if (style === 'danger') {
    fill = 'rgba(96, 34, 28, 0.86)';
    border = 'rgba(255, 140, 112, 0.5)';
    textColor = '#ffe0d6';
  }
  if (focused && style !== 'primary') {
    border = PALETTE.hudJade;
    fill = 'rgba(24, 58, 62, 0.9)';
  }
  if (disabled) {
    ctx.save();
    ctx.globalAlpha = 0.42;
  }
  ctx.save();
  ctx.shadowColor = 'rgba(3, 10, 14, 0.35)';
  ctx.shadowBlur = style === 'primary' ? 16 : 8;
  ctx.shadowOffsetY = 3;
  roundRectPath(ctx, x, y, w, h, Math.min(11, h * 0.3));
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.min(11, h * 0.3), border, focused ? 2 : 1);
  if (focused) {
    strokeRoundRect(ctx, x - 3.5, y - 3.5, w + 7, h + 7, Math.min(13, h * 0.35), 'rgba(99, 226, 194, 0.4)', 1.5);
  }
  const tx = align === 'left' ? x + 18 : x + w / 2;
  const labelY = sub ? y + h / 2 - 2 : y + h / 2 + size * 0.35;
  drawText(ctx, label, tx, labelY, {
    size,
    weight: style === 'primary' ? 700 : 600,
    family: FONTS.display,
    tracking: 1.4,
    color: textColor,
    align,
    baseline: 'alphabetic',
  });
  if (sub) {
    drawText(ctx, sub, tx, y + h / 2 + 14, {
      size: 10.5,
      weight: 500,
      family: FONTS.mono,
      tracking: 0.4,
      color: style === 'primary' ? 'rgba(22,36,42,0.78)' : PALETTE.hudDim,
      align,
    });
  }
  if (kbd) {
    drawText(ctx, kbd, x + w - 14, y + h / 2 + 4, {
      size: 10,
      family: FONTS.mono,
      color: style === 'primary' ? 'rgba(22,36,42,0.72)' : 'rgba(169,188,192,0.8)',
      align: 'right',
    });
  }
  if (disabled) ctx.restore();
  else pushHotspot(ui, { id, action, payload, x, y, w, h, hold, label });
  return { x, y, w, h };
}

export function drawStars(ctx, x, y, earned, max = 2, size = 13, onColor = PALETTE.hudOchre, offColor = 'rgba(238,230,208,0.22)') {
  for (let i = 0; i < max; i += 1) {
    const cx = x + i * (size * 1.5) + size * 0.5;
    const cy = y;
    const r = size * 0.55;
    ctx.beginPath();
    for (let k = 0; k < 10; k += 1) {
      const radius = k % 2 === 0 ? r : r * 0.45;
      const ang = -Math.PI / 2 + (k * Math.PI) / 5;
      const px = cx + Math.cos(ang) * radius;
      const py = cy + Math.sin(ang) * radius;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = i < earned ? onColor : offColor;
    ctx.fill();
  }
}

export function drawDiamond(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawKeyHint(ctx, keys, text, x, y, options = {}) {
  const { color = PALETTE.hudDim, keyColor = PALETTE.hudText, size = 11, align = 'left' } = options;
  ctx.save();
  applyFont(ctx, size, 500, FONTS.mono, 0.3);
  ctx.textBaseline = 'middle';
  const keyW = ctx.measureText(keys).width + 14;
  const textW = ctx.measureText(text).width;
  const total = keyW + 8 + textW;
  let cx = x;
  if (align === 'center') cx = x - total / 2;
  else if (align === 'right') cx = x - total;
  roundRectPath(ctx, cx, y - 10, keyW, 20, 5);
  ctx.fillStyle = 'rgba(238, 230, 208, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = keyColor;
  ctx.textAlign = 'center';
  ctx.fillText(keys, cx + keyW / 2, y + 0.5);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.fillText(text, cx + keyW + 8, y + 0.5);
  ctx.restore();
  return total;
}

/** A small side-view winchwing silhouette used on cards and badges. */
export function drawPlaneGlyph(ctx, x, y, scale, colors) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = colors.body;
  ctx.beginPath();
  ctx.moveTo(-26, 0);
  ctx.lineTo(6, -3.5);
  ctx.lineTo(26, -1.5);
  ctx.lineTo(28, 1.5);
  ctx.lineTo(4, 4);
  ctx.lineTo(-22, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colors.stripe;
  ctx.beginPath();
  ctx.moveTo(-6, 2);
  ctx.lineTo(12, 1);
  ctx.lineTo(10, 4.5);
  ctx.lineTo(-8, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.moveTo(16, -2);
  ctx.lineTo(27, -1.4);
  ctx.lineTo(28, 1.4);
  ctx.lineTo(16, 2);
  ctx.closePath();
  ctx.fill();
  // high wing
  ctx.fillStyle = colors.body;
  ctx.beginPath();
  ctx.moveTo(-2, -9);
  ctx.lineTo(12, -10);
  ctx.lineTo(15, -4);
  ctx.lineTo(0, -3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colors.stripe;
  ctx.fillRect(8, -9.6, 4, 5);
  // tail
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.moveTo(-25, -1);
  ctx.lineTo(-20, -12);
  ctx.lineTo(-15, -11);
  ctx.lineTo(-14, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colors.shade;
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.lineTo(-16, 0);
  ctx.lineTo(-17, 3);
  ctx.lineTo(-27, 2.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
