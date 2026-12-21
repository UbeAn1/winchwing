// In-flight HUD: the instrument bridge (airspeed dial, winch line payout bar, the central line
// tension gauge with jade / ochre / redline bands, heading compass with target bugs, gear and
// surge lamps, altitude dial), the sortie plate, phase / timer / chain bar, winch radar scope,
// ring and truck world markers, overload warnings, glide approach guidance, toasts, optional
// touch buttons and the bottom FLIGHTS tick strip carrying the 1,440-flight scale string.

import { DECK, FONTS, PALETTE, SCALE, SCALE_STRING, TENSION, VIEW } from '../config.js';
import { clamp, angleDelta, deg, wrapAngle } from '../math.js';
import { projectPoint } from './camera.js';
import {
  drawText,
  drawPanel,
  fillRoundRect,
  strokeRoundRect,
  roundRectPath,
  pushHotspot,
  measureText,
  drawKeyHint,
} from './paint.js';
import { nextRing } from '../world.js';
import { activeRingIndex } from '../rings.js';

const COMPASS_LABELS = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

function polar(cx, cy, radius, angle) {
  return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
}

function dial(ctx, cx, cy, r, value, maxValue, options = {}) {
  const {
    label,
    unit,
    display,
    majorTicks = 7,
    minorPerMajor = 2,
    redFrom = null,
    digits = 0,
    accent = PALETTE.hudJade,
    valueColor = PALETTE.hudText,
  } = options;
  const start = Math.PI * 0.8;
  const end = Math.PI * 2.2;
  const sweep = end - start;
  const frac = clamp(value / maxValue, 0, 1);

  drawText(ctx, label, cx, cy - r - 10, {
    size: 9.5,
    family: FONTS.mono,
    weight: 600,
    tracking: 1.6,
    color: PALETTE.hudDim,
    align: 'center',
  });

  // bezel
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, start - 0.18, end + 0.18);
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // base track
  ctx.beginPath();
  ctx.arc(cx, cy, r, start, end);
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.16)';
  ctx.lineWidth = 6;
  ctx.stroke();

  // coloured value arc
  ctx.beginPath();
  ctx.arc(cx, cy, r, start, start + sweep * frac);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.stroke();

  if (redFrom !== null) {
    const a0 = start + sweep * clamp(redFrom / maxValue, 0, 1);
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, end);
    ctx.strokeStyle = 'rgba(255, 107, 82, 0.85)';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // ticks
  const totalTicks = (majorTicks - 1) * minorPerMajor;
  for (let i = 0; i <= totalTicks; i += 1) {
    const t = i / totalTicks;
    const ang = start + sweep * t;
    const isMajor = i % minorPerMajor === 0;
    const r0 = r - (isMajor ? 10 : 6);
    const r1 = r - 2;
    const p0 = polar(cx, cy, r0, ang);
    const p1 = polar(cx, cy, r1, ang);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.strokeStyle = isMajor ? 'rgba(243, 238, 223, 0.78)' : 'rgba(243, 238, 223, 0.34)';
    ctx.lineWidth = isMajor ? 1.6 : 1;
    ctx.stroke();
  }

  // needle
  const nAng = start + sweep * frac;
  const tip = polar(cx, cy, r - 6, nAng);
  const tail = polar(cx, cy, 9, nAng + Math.PI);
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.strokeStyle = '#ff9a63';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#1b2f37';
  ctx.fill();
  ctx.strokeStyle = PALETTE.ochreBright;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // digital readout
  drawText(ctx, display !== undefined ? display : String(Math.round(value)), cx, cy + 8, {
    size: 22,
    family: FONTS.mono,
    weight: 700,
    color: valueColor,
    align: 'center',
  });
  drawText(ctx, unit, cx, cy + 24, {
    size: 8.5,
    family: FONTS.mono,
    color: PALETTE.hudDim,
    align: 'center',
    tracking: 0.8,
  });
}

function drawWorldMarkers(ctx, cam, world, ui) {
  const a = world.aircraft;
  const spec = world.spec;
  const time = world.time;
  const ring = nextRing(world);
  const horizonLimitY = world.phase === 'glide' ? 430 : 520;

  // --- next ring marker ---
  if (ring) {
    const c = projectPoint(cam, ring.x, ring.y, ring.z);
    const dist = Math.hypot(ring.x - a.x, ring.y - a.y, ring.z - a.z);
    const altDiff = ring.alt - a.y;
    const label = `RING ${ring.index + 1} · ${Math.round(dist)} m · ALT ${altDiff >= 0 ? '+' : ''}${Math.round(altDiff)}`;
    let sx;
    let sy;
    let offscreen = false;
    if (c && c.x > 70 && c.x < VIEW.width - 70 && c.y > 150 && c.y < horizonLimitY && c.depth > 4) {
      sx = c.x;
      sy = c.y;
      // reticle brackets around the hoop
      const rPix = clamp(ring.radius * c.scale * 1.25, 18, 240);
      ctx.save();
      ctx.strokeStyle = 'rgba(166, 255, 234, 0.8)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 4; k += 1) {
        const bx = sx + (k % 2 === 0 ? -1 : 1) * rPix;
        const by = sy + (k < 2 ? -1 : 1) * rPix;
        ctx.beginPath();
        ctx.moveTo(bx, by + (k < 2 ? 1 : -1) * rPix * 0.24);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + (k % 2 === 0 ? 1 : -1) * rPix * 0.24, by);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      offscreen = true;
      const rel = angleDelta(cam.yawFinal, Math.atan2(ring.x - a.x, ring.z - a.z));
      sx = clamp(VIEW.width / 2 + (rel / 0.72) * 560, 90, VIEW.width - 90);
      sy = clamp(300 - (ring.y - a.y) * 1.4, 170, horizonLimitY - 20);
      if (Math.abs(rel) < 0.4 && c && c.depth <= 4) {
        sx = VIEW.width / 2;
        sy = horizonLimitY - 10;
      }
      const pulse = 0.7 + 0.3 * Math.sin(time * 5);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rel >= 0 ? -Math.PI / 2 : Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(11, 8);
      ctx.lineTo(0, 3);
      ctx.lineTo(-11, 8);
      ctx.closePath();
      ctx.fillStyle = `rgba(120, 245, 214, ${pulse})`;
      ctx.fill();
      ctx.restore();
    }
    const plateW = measureText(ctx, label, 11, 600, FONTS.mono, 0.6) + 24;
    const lx = clamp(sx - plateW / 2, 16, VIEW.width - plateW - 16);
    const ringPix = c && c.depth > 4 ? ring.radius * c.scale : 0;
    const ly = clamp(sy - ringPix * 0.9 - 40, 146, VIEW.height - 230);
    fillRoundRect(ctx, lx, ly, plateW, 24, 6, 'rgba(11, 29, 35, 0.82)');
    strokeRoundRect(ctx, lx + 0.5, ly + 0.5, plateW - 1, 23, 6, 'rgba(99, 226, 194, 0.45)', 1);
    drawText(ctx, label, lx + 12, ly + 16, { size: 11, family: FONTS.mono, weight: 600, color: PALETTE.hudJade, tracking: 0.6 });
    if (!offscreen && ringPix > 0) {
      ctx.beginPath();
      ctx.moveTo(sx, ly + 24);
      ctx.lineTo(sx, Math.max(ly + 24, sy - ringPix * 0.98));
      ctx.strokeStyle = 'rgba(99, 226, 194, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  // --- winch truck marker ---
  const pulleyQ = projectPoint(cam, world.pulley.x, world.pulley.y + 1.2, world.pulley.z);
  const truckDist = Math.hypot(world.truck.x - a.x, world.truck.z - a.z, world.truck.y || 0);
  if (pulleyQ && pulleyQ.x > 40 && pulleyQ.x < VIEW.width - 40 && pulleyQ.y > 140 && pulleyQ.y < VIEW.height - 160 && pulleyQ.depth > 4) {
    const label = `WINCH · ${Math.round(truckDist)} m`;
    const tw = measureText(ctx, label, 9.5, 600, FONTS.mono, 0.5) + 16;
    const lx = clamp(pulleyQ.x - tw / 2, 14, VIEW.width - tw - 14);
    const ly = clamp(pulleyQ.y - 34, 130, VIEW.height - 190);
    const hot = world.cable.status === 'overload' && world.phase === 'tether';
    fillRoundRect(ctx, lx, ly, tw, 19, 5, hot ? 'rgba(80, 24, 18, 0.82)' : 'rgba(11, 29, 35, 0.72)');
    strokeRoundRect(ctx, lx + 0.5, ly + 0.5, tw - 1, 18, 5, hot ? 'rgba(255, 120, 92, 0.75)' : 'rgba(242, 176, 90, 0.42)', 1);
    drawText(ctx, label, lx + 8, ly + 13, { size: 9.5, family: FONTS.mono, weight: 600, color: hot ? '#ffc2a8' : PALETTE.hudOchre, tracking: 0.5 });
    // little stem down to the pulley
    ctx.beginPath();
    ctx.moveTo(pulleyQ.x, ly + 19);
    ctx.lineTo(pulleyQ.x, Math.min(pulleyQ.y - 4, ly + 34));
    ctx.strokeStyle = hot ? 'rgba(255, 140, 108, 0.6)' : 'rgba(242, 176, 90, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else if (world.phase === 'tether') {
    const rel = angleDelta(cam.yawFinal, Math.atan2(world.truck.x - a.x, world.truck.z - a.z));
    const sx = clamp(VIEW.width / 2 + (rel / 0.8) * 560, 70, VIEW.width - 70);
    const sy = clamp(430, 150, 500);
    const pulse = 0.55 + 0.35 * Math.sin(time * 4);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rel >= 0 ? -Math.PI / 2 : Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(9, 6);
    ctx.lineTo(0, 2);
    ctx.lineTo(-9, 6);
    ctx.closePath();
    ctx.fillStyle = `rgba(242, 176, 90, ${pulse})`;
    ctx.fill();
    ctx.restore();
    drawText(ctx, `WINCH ${Math.round(truckDist)} m`, sx, sy + 24, {
      size: 9.5,
      family: FONTS.mono,
      weight: 600,
      color: PALETTE.hudOchre,
      align: 'center',
    });
  }

  // --- barge marker during glide ---
  if (world.barge.active) {
    const barge = world.barge;
    const c = projectPoint(cam, barge.x, barge.y + 6, barge.z);
    const dist = Math.hypot(barge.x - a.x, barge.z - a.z);
    const label = `RECOVERY DECK · ${Math.round(dist)} m`;
    if (c && c.x > 50 && c.x < VIEW.width - 50 && c.y > 140 && c.y < 520 && c.depth > 4) {
      const w = measureText(ctx, label, 10, 600, FONTS.mono, 0.5) + 18;
      const lx = clamp(c.x - w / 2, 16, VIEW.width - w - 16);
      const ly = clamp(c.y - 44, 134, 450);
      fillRoundRect(ctx, lx, ly, w, 21, 6, 'rgba(11, 29, 35, 0.8)');
      strokeRoundRect(ctx, lx + 0.5, ly + 0.5, w - 1, 20, 6, 'rgba(99, 226, 194, 0.55)', 1);
      drawText(ctx, label, lx + 9, ly + 14.5, { size: 10, family: FONTS.mono, weight: 600, color: PALETTE.hudJade, tracking: 0.5 });
    } else {
      const rel = angleDelta(cam.yawFinal, Math.atan2(barge.x - a.x, barge.z - a.z));
      const sx = clamp(VIEW.width / 2 + (rel / 0.75) * 560, 80, VIEW.width - 80);
      const sy = 430;
      const pulse = 0.65 + 0.3 * Math.sin(time * 5);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rel >= 0 ? -Math.PI / 2 : Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(10, 7);
      ctx.lineTo(0, 2);
      ctx.lineTo(-10, 7);
      ctx.closePath();
      ctx.fillStyle = `rgba(99, 226, 194, ${pulse})`;
      ctx.fill();
      ctx.restore();
      drawText(ctx, label, sx, sy + 26, { size: 10, family: FONTS.mono, weight: 600, color: PALETTE.hudJade, align: 'center' });
    }
  }
}

function drawTensionGauge(ctx, world) {
  const spec = world.spec;
  const cable = world.cable;
  const cx = 640;
  const cy = 648;
  const r = 70;
  const start = Math.PI * 0.88;
  const end = Math.PI * 2.12;
  const sweep = end - start;
  const maxV = TENSION.gaugeMax;
  const value = world.phase === 'tether' ? cable.tension : 0;
  const status = world.phase === 'tether' ? cable.status : 'cut';
  const valToAng = (v) => start + clamp(v / maxV, 0, 1) * sweep;

  drawText(ctx, 'LINE TENSION', cx, 571, {
    size: 9.5,
    family: FONTS.mono,
    weight: 700,
    tracking: 1.9,
    color: PALETTE.hudDim,
    align: 'center',
  });

  // base arc
  ctx.beginPath();
  ctx.arc(cx, cy, r, start, end);
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.16)';
  ctx.lineWidth = 11;
  ctx.lineCap = 'butt';
  ctx.stroke();

  const band = (v0, v1, color, width = 10) => {
    if (v1 <= v0) return;
    const a0 = valToAng(v0);
    const a1 = valToAng(Math.min(v1, maxV));
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const redline = spec.redline;
  const flash = cable.status === 'overload';
  band(0, TENSION.slackBelow, 'rgba(130, 158, 168, 0.6)');
  band(TENSION.slackBelow, TENSION.sweetLow, 'rgba(120, 160, 170, 0.45)');
  band(TENSION.sweetLow, TENSION.sweetHigh, flash ? '#2e8f82' : '#46c8ab');
  band(TENSION.sweetHigh, Math.min(redline, maxV), flash ? '#a3622a' : '#e09a4a');
  band(redline, maxV, flash ? (Math.sin(world.time * 26) > 0 ? '#ff7358' : '#b83f2c') : '#e85f48');
  if (redline > maxV) {
    band(maxV - 5, maxV, '#e09a4a');
  }

  // tick marks
  for (let v = 0; v <= maxV; v += 5) {
    const major = v % 20 === 0;
    const ang = valToAng(v);
    const p0 = polar(cx, cy, r - (major ? 12 : 8), ang);
    const p1 = polar(cx, cy, r + (major ? 8 : 5), ang);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.strokeStyle = major ? 'rgba(243, 238, 223, 0.85)' : 'rgba(243, 238, 223, 0.34)';
    ctx.lineWidth = major ? 1.7 : 1;
    ctx.stroke();
    if (v % 40 === 0 || v === maxV) {
      const lp = polar(cx, cy, r - 22, ang);
      drawText(ctx, String(v), lp.x, lp.y + 3.5, { size: 8.2, family: FONTS.mono, color: 'rgba(205, 217, 216, 0.82)', align: 'center' });
    }
  }
  // redline triangle
  const rlAng = valToAng(Math.min(redline, maxV));
  const rlTip = polar(cx, cy, r + 10, rlAng);
  const rlL = polar(cx, cy, r + 19, rlAng - 0.05);
  const rlR = polar(cx, cy, r + 19, rlAng + 0.05);
  ctx.beginPath();
  ctx.moveTo(rlTip.x, rlTip.y);
  ctx.lineTo(rlL.x, rlL.y);
  ctx.lineTo(rlR.x, rlR.y);
  ctx.closePath();
  ctx.fillStyle = '#ff6b52';
  ctx.fill();

  // digital value
  const needleColor = status === 'overload' ? '#ff7358' : status === 'caution' ? '#f2b05a' : status === 'slack' ? '#b9c9c9' : '#7ff2d8';
  drawText(ctx, world.phase === 'tether' ? String(Math.round(value)) : '—', cx, 629, {
    size: 30,
    family: FONTS.mono,
    weight: 700,
    color: needleColor,
    align: 'center',
  });
  drawText(ctx, world.phase === 'tether' ? 'LINE LOAD' : 'LINE PARTED', cx, 643, {
    size: 8,
    family: FONTS.mono,
    weight: 600,
    tracking: 1.3,
    color: status === 'overload' ? '#ff9a7c' : PALETTE.hudDim,
    align: 'center',
  });

  if (world.phase === 'tether') {
    // needle
    const nAng = valToAng(value);
    const tip = polar(cx, cy, r - 9, nAng);
    const tail = polar(cx, cy, 11, nAng + Math.PI);
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.strokeStyle = needleColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#1a2d35';
    ctx.fill();
    ctx.strokeStyle = needleColor;
    ctx.lineWidth = 2;
    ctx.stroke();
    // overload progress arc just outside the band near the redline
    if (cable.overload > 0 || cable.status === 'overload') {
      const t = clamp(cable.overload / spec.redlineGrace, 0, 1);
      ctx.beginPath();
      ctx.arc(cx, cy, r + 12, end - sweep * 0.26, end - sweep * 0.26 + sweep * 0.26 * t);
      ctx.strokeStyle = '#ff7358';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#1a2d35';
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,214,214,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // status word at bottom of gauge
  const statusWords = {
    slack: 'LINE SLACK',
    taut: 'LINE TAUT',
    sweet: 'JADE BAND',
    caution: 'LOAD HIGH',
    overload: 'OVERLOAD',
    cut: 'LINE CUT',
  };
  drawText(ctx, statusWords[status] || '', cx, 668, {
    size: 9,
    family: FONTS.mono,
    weight: 700,
    tracking: 1.4,
    color: needleColor,
    align: 'center',
  });
}

function drawCompassTape(ctx, world) {
  const a = world.aircraft;
  const x = 746;
  const y = 580;
  const w = 216;
  const h = 34;
  const cx = x + w / 2;
  drawText(ctx, 'HEADING', x + 2, 573, { size: 9.5, family: FONTS.mono, weight: 600, tracking: 1.6, color: PALETTE.hudDim });
  fillRoundRect(ctx, x, y, w, h, 7, 'rgba(8, 22, 28, 0.66)');
  strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 7, 'rgba(238,230,208,0.16)', 1);
  ctx.save();
  roundRectPath(ctx, x + 1, y + 1, w - 2, h - 2, 6);
  ctx.clip();
  const pxPerDeg = 3.15;
  const headingDeg = ((deg(a.heading) % 360) + 360) % 360;
  for (let d = 0; d < 360; d += 5) {
    const delta = angleDelta(a.heading, (d * Math.PI) / 180);
    const dx = deg(delta) * pxPerDeg;
    if (Math.abs(dx) > w / 2 + 10) continue;
    const tx = cx + dx;
    const major = d % 30 === 0;
    const mid = d % 10 === 0;
    ctx.beginPath();
    ctx.moveTo(tx, y + h - 2);
    ctx.lineTo(tx, y + h - (major ? 12 : mid ? 8 : 5));
    ctx.strokeStyle = major ? 'rgba(243, 238, 223, 0.85)' : 'rgba(243, 238, 223, 0.4)';
    ctx.lineWidth = major ? 1.6 : 1;
    ctx.stroke();
    if (major) {
      const label = COMPASS_LABELS[d] || String(d);
      drawText(ctx, label, tx, y + 15, {
        size: COMPASS_LABELS[d] ? 11 : 8.5,
        family: FONTS.mono,
        weight: 700,
        color: COMPASS_LABELS[d] ? (d === 0 ? PALETTE.hudJade : PALETTE.hudText) : 'rgba(205, 217, 216, 0.75)',
        align: 'center',
      });
    }
  }
  // target bugs: ring, winch, barge
  const ring = nextRing(world);
  const bugs = [];
  if (ring) bugs.push({ pos: Math.atan2(ring.x - a.x, ring.z - a.z), color: PALETTE.hudJade });
  bugs.push({ pos: Math.atan2(world.truck.x - a.x, world.truck.z - a.z), color: PALETTE.hudOchre });
  if (world.barge.active) bugs.push({ pos: Math.atan2(world.barge.x - a.x, world.barge.z - a.z), color: '#ffe3a6' });
  for (const bug of bugs) {
    const dx = deg(angleDelta(a.heading, bug.pos)) * pxPerDeg;
    if (Math.abs(dx) > w / 2 - 4) continue;
    const bx = cx + dx;
    ctx.beginPath();
    ctx.moveTo(bx, y + 2);
    ctx.lineTo(bx + 4, y + 8);
    ctx.lineTo(bx - 4, y + 8);
    ctx.closePath();
    ctx.fillStyle = bug.color;
    ctx.fill();
  }
  ctx.restore();
  // centre caret
  ctx.beginPath();
  ctx.moveTo(cx, y - 2);
  ctx.lineTo(cx - 5, y - 9);
  ctx.lineTo(cx + 5, y - 9);
  ctx.closePath();
  ctx.fillStyle = '#f3eedf';
  ctx.fill();
  // numeric heading
  const hdg = Math.round(headingDeg) % 360;
  drawText(ctx, `${String(hdg).padStart(3, '0')}°`, cx, 640, {
    size: 17,
    family: FONTS.mono,
    weight: 700,
    color: PALETTE.hudText,
    align: 'center',
  });
  drawText(ctx, 'HDG', x + 2, 640, { size: 9, family: FONTS.mono, weight: 600, tracking: 1.2, color: PALETTE.hudDim });
}

function drawLineBlock(ctx, world) {
  const a = world.aircraft;
  const spec = world.spec;
  const x = 292;
  drawText(ctx, `LINE · ${spec.line.name}`, x, 573, { size: 9.5, family: FONTS.mono, weight: 600, tracking: 1.2, color: PALETTE.hudDim });

  // payout big number
  drawText(ctx, String(Math.round(a.L)), x, 608, { size: 32, family: FONTS.mono, weight: 700, color: PALETTE.hudText });
  const lw = measureText(ctx, String(Math.round(a.L)), 32, 700, FONTS.mono);
  drawText(ctx, 'm', x + lw + 5, 608, { size: 14, family: FONTS.mono, weight: 600, color: PALETTE.hudDim });
  drawText(ctx, 'PAYOUT', x + lw + 26, 588, { size: 8.5, family: FONTS.mono, weight: 600, tracking: 1.2, color: PALETTE.hudDim });

  // status pill
  const status = world.phase === 'tether' ? world.cable.status : 'cut';
  const pillMap = {
    slack: { text: 'SLACK', color: '#9db6bb', bg: 'rgba(90, 120, 130, 0.3)' },
    taut: { text: 'TAUT', color: '#cfe4df', bg: 'rgba(70, 110, 114, 0.34)' },
    sweet: { text: 'JADE BAND', color: '#7ff2d8', bg: 'rgba(32, 116, 102, 0.42)' },
    caution: { text: 'CAUTION', color: '#ffcd8a', bg: 'rgba(120, 76, 28, 0.48)' },
    overload: { text: 'OVERLOAD', color: '#ffd1c2', bg: 'rgba(150, 42, 28, 0.66)' },
    cut: { text: 'CUT', color: '#d7c9b0', bg: 'rgba(70, 68, 62, 0.4)' },
  };
  const pill = pillMap[status] || pillMap.taut;
  const pillW = 94;
  const pillX = x + 148;
  fillRoundRect(ctx, pillX, 582, pillW, 22, 6, pill.bg);
  strokeRoundRect(ctx, pillX + 0.5, 582.5, pillW - 1, 21, 6, pill.color, 1);
  drawText(ctx, pill.text, pillX + pillW / 2, 597, { size: 9.5, family: FONTS.mono, weight: 700, tracking: 1.1, color: pill.color, align: 'center' });

  // payout bar between minL and maxL
  const barX = x;
  const barY = 626;
  const barW = 248;
  const barH = 11;
  fillRoundRect(ctx, barX, barY, barW, barH, 5, 'rgba(6, 18, 23, 0.72)');
  strokeRoundRect(ctx, barX + 0.5, barY + 0.5, barW - 1, barH - 1, 5, 'rgba(238, 230, 208, 0.2)', 1);
  const fracL = clamp((a.L - spec.minL) / Math.max(spec.maxL - spec.minL, 1), 0, 1);
  // jade fill up to the marker
  const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  g.addColorStop(0, 'rgba(95, 224, 192, 0.35)');
  g.addColorStop(1, 'rgba(95, 224, 192, 0.7)');
  fillRoundRect(ctx, barX + 1, barY + 1, Math.max(2, (barW - 2) * fracL), barH - 2, 4, g);
  // startL tick
  const fracStart = clamp((spec.startL - spec.minL) / Math.max(spec.maxL - spec.minL, 1), 0, 1);
  ctx.beginPath();
  ctx.moveTo(barX + barW * fracStart, barY + 1);
  ctx.lineTo(barX + barW * fracStart, barY + barH - 1);
  ctx.strokeStyle = 'rgba(243, 238, 223, 0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // marker
  const mx = barX + 1 + (barW - 2) * fracL;
  ctx.beginPath();
  ctx.moveTo(mx, barY - 3);
  ctx.lineTo(mx + 6, barY - 10);
  ctx.lineTo(mx - 6, barY - 10);
  ctx.closePath();
  ctx.fillStyle = '#f2b05a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(mx, barY + barH / 2, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#f7f2e2';
  ctx.fill();

  drawText(ctx, `${spec.minL} m`, barX, 656, { size: 8.5, family: FONTS.mono, color: PALETTE.hudDim });
  drawText(ctx, `${spec.maxL} m`, barX + barW, 656, { size: 8.5, family: FONTS.mono, color: PALETTE.hudDim, align: 'right' });
  drawText(ctx, 'SHORT', barX, 668, { size: 8, family: FONTS.mono, tracking: 0.8, color: 'rgba(169,188,192,0.7)' });
  drawText(ctx, 'DEEP', barX + barW, 668, { size: 8, family: FONTS.mono, tracking: 0.8, color: 'rgba(169,188,192,0.7)', align: 'right' });

  // reel / surge indicators
  const reelingIn = world.phase === 'tether' && a.reelEff > 0.08;
  const payingOut = world.phase === 'tether' && a.reelEff < -0.08;
  const surging = world.phase === 'tether' && Math.abs(a.reelEff) > 1.05;
  let reelLabel = '— DRUM HOLD';
  let reelColor = 'rgba(169,188,192,0.65)';
  if (surging) {
    reelLabel = a.reelEff > 0 ? '▲ SURGE REEL' : '▼ SURGE PAYOUT';
    reelColor = '#ffd18c';
  } else if (reelingIn) {
    reelLabel = '▲ REEL IN';
    reelColor = PALETTE.hudJade;
  } else if (payingOut) {
    reelLabel = '▼ PAY OUT';
    reelColor = PALETTE.hudOchre;
  }
  drawText(ctx, reelLabel, barX + barW / 2, 668, {
    size: 8.5,
    family: FONTS.mono,
    weight: 700,
    tracking: 0.8,
    color: reelColor,
    align: 'center',
  });
}

function drawGearAndHints(ctx, world) {
  const a = world.aircraft;
  const x = 746;
  const gearDown = a.gearDown;
  const gearLabel = gearDown ? 'GEAR ▼ DOWN' : 'GEAR ▲ UP';
  const gearColor = gearDown ? PALETTE.hudJade : PALETTE.hudDim;
  fillRoundRect(ctx, x, 650, 86, 18, 4, gearDown ? 'rgba(32, 112, 98, 0.45)' : 'rgba(30, 46, 52, 0.6)');
  strokeRoundRect(ctx, x + 0.5, 650.5, 85, 17, 4, gearColor, 1);
  drawText(ctx, gearLabel, x + 43, 662.5, { size: 8.5, family: FONTS.mono, weight: 700, tracking: 0.7, color: gearColor, align: 'center' });
  const surgeOn = world.phase === 'tether' ? Math.abs(a.reelEff) > 1.05 : a.brake;
  fillRoundRect(ctx, x + 92, 650, 56, 18, 4, surgeOn ? 'rgba(224, 150, 70, 0.85)' : 'rgba(30, 46, 52, 0.6)');
  strokeRoundRect(ctx, x + 92.5, 650.5, 55, 17, 4, surgeOn ? '#ffe0aa' : 'rgba(169,188,192,0.4)', 1);
  drawText(ctx, world.phase === 'glide' ? 'BRAKE' : 'SURGE', x + 120, 662.5, { size: 8.5, family: FONTS.mono, weight: 700, tracking: 0.7, color: surgeOn ? '#1a262a' : PALETTE.hudDim, align: 'center' });
  drawText(ctx, 'W/S REEL · SHIFT SURGE · G GEAR', x + 154, 662.5, {
    size: 7.6,
    family: FONTS.mono,
    color: 'rgba(169,188,192,0.72)',
    align: 'left',
    tracking: 0.2,
  });
}

function drawRadar(ctx, world, ui) {
  const cx = 1214;
  const cy = 104;
  const r = 44;
  const a = world.aircraft;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 26, 33, 0.84)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.08)';
  ctx.stroke();
  ctx.restore();

  drawText(ctx, 'WINCH RADAR', cx, cy - r - 7, {
    size: 8.5,
    family: FONTS.mono,
    weight: 600,
    tracking: 1.3,
    color: PALETTE.hudDim,
    align: 'center',
  });

  const range = 230;
  const toScope = (wx, wz, clampEdge = true) => {
    const dx = wx - a.x;
    const dz = wz - a.z;
    const fwd = dx * Math.sin(a.heading) + dz * Math.cos(a.heading);
    const right = dx * Math.cos(a.heading) - dz * Math.sin(a.heading);
    let px = (right / range) * (r - 6);
    let py = -(fwd / range) * (r - 6);
    const len = Math.hypot(px, py);
    if (len > r - 6) {
      if (clampEdge) {
        px = (px / len) * (r - 6);
        py = (py / len) * (r - 6);
      } else {
        return { x: cx + (px / len) * (r - 4), y: cy + (py / len) * (r - 4), out: true };
      }
    }
    return { x: cx + px, y: cy + py, out: false };
  };

  // rings: next bright, others dim
  const activeIdx = activeRingIndex(world.rings, world.ringIndex);
  for (let i = world.ringIndex; i < world.rings.length && i < world.ringIndex + 4; i += 1) {
    const ring = world.rings[i];
    if (ring.passed || ring.missed) continue;
    const p = toScope(ring.x, ring.z, true);
    const isNext = i === activeIdx;
    ctx.beginPath();
    ctx.arc(p.x, p.y, isNext ? 3.4 : 2.1, 0, Math.PI * 2);
    ctx.strokeStyle = isNext ? '#7ff2d8' : 'rgba(110, 236, 208, 0.45)';
    ctx.lineWidth = isNext ? 1.8 : 1.2;
    ctx.stroke();
    if (isNext) {
      ctx.fillStyle = 'rgba(127, 242, 216, 0.35)';
      ctx.fill();
    }
  }
  // winch truck
  const tp = toScope(world.truck.x, world.truck.z, true);
  ctx.beginPath();
  ctx.rect(tp.x - 2.6, tp.y - 2.6, 5.2, 5.2);
  ctx.fillStyle = world.cable.status === 'overload' && world.phase === 'tether' ? '#ff7a5c' : PALETTE.hudOchre;
  ctx.fill();
  // barge
  if (world.barge.active) {
    const bp = toScope(world.barge.x, world.barge.z, true);
    ctx.save();
    ctx.translate(bp.x, bp.y);
    ctx.rotate(-world.barge.heading + a.heading);
    ctx.fillStyle = '#ffe2a6';
    ctx.fillRect(-5.5, -1.8, 11, 3.6);
    ctx.restore();
  }
  // own aircraft arrow at centre
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(5, 5);
  ctx.lineTo(0, 2.5);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fillStyle = PALETTE.hudText;
  ctx.fill();
  ctx.restore();
  // wind arrow lower-left
  const wind = world.spec.windVec;
  const windMag = Math.hypot(wind.x, wind.z);
  if (windMag > 0.2) {
    const rel = Math.atan2(wind.x, wind.z) - a.heading;
    const wx = cx + Math.cos(rel) * 14;
    const wy = cy - Math.sin(rel) * 14;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(wx, wy);
    ctx.strokeStyle = 'rgba(143, 196, 214, 0.75)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // mute / pause buttons
  const pauseFocused = false;
  const btn = (x, label, action, id) => {
    fillRoundRect(ctx, x, 14, 38, 28, 7, 'rgba(15, 31, 38, 0.82)');
    strokeRoundRect(ctx, x + 0.5, 14.5, 37, 27, 7, 'rgba(238, 230, 208, 0.26)', 1);
    drawText(ctx, label, x + 19, 33, { size: 10, family: FONTS.mono, weight: 700, color: PALETTE.hudText, align: 'center', tracking: 0.4 });
    pushHotspot(ui, { id, action, x, y: 14, w: 38, h: 28 });
  };
  btn(1186, 'II', 'hud:pause', 'hud-pause');
  btn(1230, '♪', 'hud:mute', 'hud-mute');
  if (pauseFocused) {
    // reserved
  }
}

function drawTopBars(ctx, world, ui) {
  const spec = world.spec;
  const sortie = world.sortie;
  // --- sortie plate ---
  drawPanel(ctx, 18, 14, 400, 58, { accent: PALETTE.hudJade, radius: 10 });
  drawText(ctx, 'WINCHWING', 32, 37, { size: 15, weight: 700, family: FONTS.display, tracking: 1.8, color: PALETTE.hudJade });
  drawText(ctx, `· SORTIE ${String(sortie.index).padStart(2, '0')}/${SCALE.sorties}`, 134, 36.5, { size: 11, family: FONTS.mono, weight: 600, color: PALETTE.hudDim, tracking: 0.5 });
  drawText(ctx, sortie.name, 258, 37, { size: 15, weight: 700, family: FONTS.display, tracking: 1.5, color: PALETTE.hudText });
  drawText(ctx, `${spec.wind.name} ${spec.wind.tag} · ${spec.airframe.name} · ${spec.line.name}`, 32, 56, {
    size: 10,
    family: FONTS.mono,
    weight: 500,
    color: 'rgba(207, 220, 218, 0.86)',
    tracking: 0.3,
  });

  // --- phase / timer / chain bar ---
  drawPanel(ctx, 458, 14, 364, 58, { radius: 10 });
  const phase = world.phase;
  let col1Label = 'PHASE';
  let col1Value = 'TETHERED';
  let col1Color = PALETTE.hudJade;
  let col2Label = 'LINE WINDOW';
  let col2Value = '';
  let col2Color = PALETTE.hudText;
  let col3Label = 'CHAIN';
  let col3Value = world.chain > 0 ? `x${world.chain}` : '—';
  let col3Color = world.chain >= 4 ? PALETTE.hudOchre : world.chain > 0 ? PALETTE.hudText : PALETTE.hudDim;
  if (phase === 'tether') {
    const remain = Math.max(0, sortie.tetherTime - world.tetherElapsed);
    col2Value = `${Math.floor(remain / 60)}:${String(Math.floor(remain % 60)).padStart(2, '0')}`;
    col2Color = remain < 15 ? '#ffb08a' : PALETTE.hudText;
  } else if (phase === 'glide') {
    col1Value = 'GLIDE';
    col1Color = PALETTE.hudOchre;
    col2Label = 'GEAR';
    col2Value = world.aircraft.gearDown ? 'DOWN' : 'UP';
    col2Color = world.aircraft.gearDown ? PALETTE.hudJade : '#ffb08a';
    col3Label = 'DECK';
    col3Value = world.barge.active ? `${Math.round(Math.hypot(world.barge.x - world.aircraft.x, world.barge.z - world.aircraft.z))}m` : '—';
    col3Color = PALETTE.hudJade;
  } else {
    col1Value = phase === 'landed' ? 'ON DECK' : 'DITCHED';
    col1Color = phase === 'landed' ? PALETTE.hudJade : '#ff8a70';
    col2Label = 'SCORE';
    col2Value = String(world.scoreParts.rings + world.scoreParts.bonus + world.scoreParts.release + world.scoreParts.landing);
    col3Label = 'RINGS';
    col3Value = `${world.ringsPassed}/${world.rings.length}`;
  }
  drawText(ctx, col1Label, 474, 31, { size: 8.5, family: FONTS.mono, weight: 600, tracking: 1.4, color: PALETTE.hudDim });
  drawText(ctx, col1Value, 474, 54, { size: 17, family: FONTS.display, weight: 700, tracking: 1.2, color: col1Color });
  ctx.beginPath();
  ctx.moveTo(586, 24);
  ctx.lineTo(586, 62);
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  drawText(ctx, col2Label, 600, 31, { size: 8.5, family: FONTS.mono, weight: 600, tracking: 1.4, color: PALETTE.hudDim });
  drawText(ctx, col2Value, 600, 55, { size: 24, family: FONTS.mono, weight: 700, color: col2Color });
  ctx.beginPath();
  ctx.moveTo(718, 24);
  ctx.lineTo(718, 62);
  ctx.stroke();
  drawText(ctx, col3Label, 732, 31, { size: 8.5, family: FONTS.mono, weight: 600, tracking: 1.4, color: PALETTE.hudDim });
  drawText(ctx, col3Value, 732, 55, { size: 24, family: FONTS.mono, weight: 700, color: col3Color });
  if (phase === 'tether') {
    // ring progress pips
    const x0 = 792;
    for (let i = 0; i < world.rings.length; i += 1) {
      const ring = world.rings[i];
      const px = 786 + (i % 6) * 10;
      const py = 32 + Math.floor(i / 6) * 10;
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fillStyle = ring.passed ? PALETTE.hudJade : ring.missed ? 'rgba(255,120,92,0.7)' : i === world.ringIndex ? PALETTE.hudOchre : 'rgba(238,230,208,0.22)';
      ctx.fill();
    }
  }
}

function drawWarningsAndToast(ctx, world) {
  const cable = world.cable;
  const spec = world.spec;
  let bannerBottom = 80;
  if (world.phase === 'tether' && cable.status === 'overload') {
    const pulse = 0.72 + 0.28 * Math.sin(world.time * 24);
    const bx = 404;
    const by = 82;
    const bw = 472;
    const bh = 46;
    fillRoundRect(ctx, bx, by, bw, bh, 10, `rgba(104, 26, 18, ${0.78 + 0.16 * pulse})`);
    strokeRoundRect(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, 10, `rgba(255, 132, 98, ${0.7 + 0.3 * pulse})`, 2);
    drawText(ctx, 'LINE OVERLOAD', bx + 18, by + 22, { size: 16, weight: 700, family: FONTS.display, tracking: 1.8, color: '#ffe2d4' });
    drawText(ctx, 'PAY OUT — S / ↓', bx + 18, by + 38, { size: 10, family: FONTS.mono, weight: 600, color: '#ffc0a8', tracking: 0.6 });
    // overload progress
    const t = clamp(cable.overload / spec.redlineGrace, 0, 1);
    const barX = bx + 178;
    const barW = 184;
    fillRoundRect(ctx, barX, by + 30, barW, 8, 4, 'rgba(0,0,0,0.45)');
    fillRoundRect(ctx, barX, by + 30, Math.max(2, barW * t), 8, 4, '#ff8a5e');
    drawText(ctx, `SNAP IN ${(Math.max(0, spec.redlineGrace - cable.overload)).toFixed(1)}s`, barX + barW + 12, by + 26, { size: 9.5, family: FONTS.mono, weight: 700, color: '#ffd0bc', align: 'left' });
    drawText(ctx, `REDLINE ${Math.round(spec.redline)}`, bx + bw - 16, by + 39, { size: 9, family: FONTS.mono, weight: 600, color: 'rgba(255,210,190,0.8)', align: 'right' });
    bannerBottom = by + bh + 6;
  } else if (world.phase === 'tether' && cable.status === 'caution') {
    const by = 82;
    fillRoundRect(ctx, 464, by, 352, 30, 8, 'rgba(92, 58, 22, 0.8)');
    strokeRoundRect(ctx, 464.5, by + 0.5, 351, 29, 8, 'rgba(242, 176, 90, 0.6)', 1);
    drawText(ctx, 'LINE LOAD HIGH — EASE THE DRUM', 640, by + 20, { size: 11, family: FONTS.mono, weight: 700, tracking: 1.1, color: '#ffd49a', align: 'center' });
    bannerBottom = by + 36;
  } else if (world.phase === 'tether' && cable.status === 'slack') {
    const by = 82;
    fillRoundRect(ctx, 478, by, 324, 28, 8, 'rgba(28, 52, 60, 0.76)');
    strokeRoundRect(ctx, 478.5, by + 0.5, 323, 27, 8, 'rgba(169, 188, 192, 0.42)', 1);
    drawText(ctx, 'LINE SLACK — REEL IN FOR THE JADE BAND', 640, by + 19, { size: 10.5, family: FONTS.mono, weight: 600, tracking: 0.8, color: '#cfdcda', align: 'center' });
    bannerBottom = by + 34;
  }

  // toast
  if (world.toast) {
    const t = world.toast;
    const life = clamp(t.time / 0.5, 0, 1);
    const color = t.tone === 'red' ? '#ff9a7e' : t.tone === 'ochre' ? PALETTE.hudOchre : PALETTE.hudJade;
    const y = bannerBottom + 34;
    ctx.save();
    ctx.globalAlpha = life;
    drawText(ctx, t.text, 640, y, {
      size: 23,
      weight: 700,
      family: FONTS.display,
      tracking: 2.2,
      color,
      align: 'center',
      shadow: true,
    });
    drawText(ctx, t.sub, 640, y + 19, {
      size: 10.5,
      family: FONTS.mono,
      weight: 600,
      tracking: 1,
      color: 'rgba(243, 238, 223, 0.85)',
      align: 'center',
      shadow: true,
    });
    ctx.restore();
  }
}

function drawGlidePanel(ctx, world) {
  const a = world.aircraft;
  const barge = world.barge;
  if (!barge.active) return;
  const spec = world.spec;
  const bx = 356;
  const by = 152;
  const bw = 568;
  const bh = 90;
  drawPanel(ctx, bx, by, bw, bh, { radius: 12, border: 'rgba(99, 226, 194, 0.42)', accent: PALETTE.hudJade });
  const dist = Math.hypot(barge.x - a.x, barge.z - a.z);
  drawText(ctx, 'RECOVERY BARGE', bx + 20, by + 24, { size: 9.5, family: FONTS.mono, weight: 700, tracking: 1.6, color: PALETTE.hudJade });
  drawText(ctx, `${Math.round(dist)} m`, bx + 20, by + 50, { size: 25, family: FONTS.mono, weight: 700, color: PALETTE.hudText });
  drawText(ctx, `DECK ±${Math.round(spec.alignLimit)}° ALIGN`, bx + 150, by + 24, { size: 9, family: FONTS.mono, weight: 600, tracking: 1.2, color: PALETTE.hudDim });
  // alignment tape
  const tapeX = bx + 150;
  const tapeY = by + 38;
  const tapeW = 200;
  const tapeH = 12;
  fillRoundRect(ctx, tapeX, tapeY, tapeW, tapeH, 6, 'rgba(6, 18, 23, 0.75)');
  strokeRoundRect(ctx, tapeX + 0.5, tapeY + 0.5, tapeW - 1, tapeH - 1, 6, 'rgba(238, 230, 208, 0.2)', 1);
  // greenish centre window = alignment tolerance
  const tolFrac = clamp(spec.alignLimit / 30, 0, 1);
  fillRoundRect(ctx, tapeX + tapeW / 2 - (tapeW / 2) * tolFrac, tapeY + 1, tapeW * tolFrac, tapeH - 2, 4, 'rgba(95, 224, 192, 0.26)');
  ctx.beginPath();
  ctx.moveTo(tapeX + tapeW / 2, tapeY);
  ctx.lineTo(tapeX + tapeW / 2, tapeY + tapeH);
  ctx.strokeStyle = 'rgba(243, 238, 223, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const track = Math.hypot(a.vx, a.vz) > 2 ? Math.atan2(a.vx, a.vz) : a.heading;
  const alignDeg = deg(angleDelta(track, barge.heading));
  const alignOk = Math.abs(alignDeg) <= spec.alignLimit;
  const markerX = tapeX + tapeW / 2 + clamp(alignDeg / 30, -1, 1) * (tapeW / 2 - 8);
  ctx.beginPath();
  ctx.moveTo(markerX, tapeY - 4);
  ctx.lineTo(markerX + 6, tapeY - 13);
  ctx.lineTo(markerX - 6, tapeY - 13);
  ctx.closePath();
  ctx.fillStyle = alignOk ? '#7ff2d8' : '#ffab66';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(markerX, tapeY + tapeH / 2, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#f7f2e2';
  ctx.fill();
  drawText(ctx, `ALIGN ${alignDeg >= 0 ? '+' : ''}${Math.round(alignDeg)}° · TRACK vs DECK`, tapeX, by + 66, { size: 9, family: FONTS.mono, weight: 600, color: alignOk ? PALETTE.hudJade : '#ffbe86' });
  drawText(ctx, `SINK ${a.descentRate.toFixed(1)} m/s`, bx + 366, by + 24, { size: 9.5, family: FONTS.mono, weight: 600, tracking: 0.8, color: a.descentRate <= spec.descentLimit ? PALETTE.hudDim : '#ff9a7c' });
  drawText(ctx, `SPEED ${Math.round(a.airspeed)}`, bx + 366, by + 40, { size: 9.5, family: FONTS.mono, weight: 600, tracking: 0.8, color: PALETTE.hudDim });
  // gear chip
  const gearOn = a.gearDown;
  const pulse = 0.65 + 0.35 * Math.sin(world.time * 8);
  fillRoundRect(ctx, bx + 366, by + 50, 180, 24, 6, gearOn ? 'rgba(32, 112, 98, 0.55)' : `rgba(126, 82, 30, ${0.5 + 0.3 * pulse})`);
  strokeRoundRect(ctx, bx + 366.5, by + 50.5, 179, 23, 6, gearOn ? PALETTE.hudJade : '#ffb35c', 1.4);
  drawText(ctx, gearOn ? 'GEAR DOWN · DECK READY' : 'GEAR UP — PRESS G', bx + 456, by + 66, {
    size: 10,
    family: FONTS.mono,
    weight: 700,
    tracking: 0.8,
    color: gearOn ? '#9ff7e2' : '#ffe0b0',
    align: 'center',
  });
  drawText(ctx, 'A/D STEER · W/S TRIM · SHIFT BRAKE · G GEAR', bx + bw / 2, by + 84, {
    size: 8.5,
    family: FONTS.mono,
    weight: 500,
    tracking: 0.9,
    color: 'rgba(190, 208, 208, 0.72)',
    align: 'center',
  });
}

function drawFlightStrip(ctx, world, game) {
  const y = 684;
  const h = 36;
  ctx.fillStyle = 'rgba(9, 22, 28, 0.9)';
  ctx.fillRect(0, y, VIEW.width, h);
  ctx.beginPath();
  ctx.moveTo(0, y + 0.5);
  ctx.lineTo(VIEW.width, y + 0.5);
  ctx.strokeStyle = 'rgba(238, 230, 208, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  drawText(ctx, 'FLIGHTS', 18, y + 22, { size: 10, family: FONTS.mono, weight: 700, tracking: 1.6, color: PALETTE.hudJade });
  // tick ruler: 12 major ticks (one per sortie), 4 minor between each
  const rulerX = 86;
  const rulerW = 240;
  const baseY = y + 20;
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
    ctx.strokeStyle = major ? 'rgba(243, 238, 223, 0.78)' : 'rgba(243, 238, 223, 0.32)';
    ctx.lineWidth = major ? 1.4 : 1;
    ctx.stroke();
    if (major && i < totalTicks) {
      const n = i / 4 + 1;
      drawText(ctx, String(n).padStart(2, '0'), tx + 3, baseY - 9, {
        size: 6.5,
        family: FONTS.mono,
        color: n === world.sortie.index ? PALETTE.hudOchre : 'rgba(190, 208, 208, 0.6)',
      });
    }
  }
  // current sortie marker
  const curX = rulerX + (rulerW * (world.sortie.index - 1 + 0.5)) / SCALE.sorties;
  ctx.beginPath();
  ctx.moveTo(curX, baseY + 3);
  ctx.lineTo(curX - 4, baseY + 9);
  ctx.lineTo(curX + 4, baseY + 9);
  ctx.closePath();
  ctx.fillStyle = PALETTE.hudOchre;
  ctx.fill();
  // logged flights fill line
  const logCount = game && game.profile ? Object.keys(game.profile.log).length : 0;
  const fillFrac = clamp(logCount / SCALE.flights, 0, 1);
  if (fillFrac > 0) {
    ctx.beginPath();
    ctx.moveTo(rulerX, baseY + 3);
    ctx.lineTo(rulerX + rulerW * fillFrac, baseY + 3);
    ctx.strokeStyle = 'rgba(95, 224, 192, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  drawText(ctx, `LOG ${String(logCount).padStart(3, '0')} / 1,440`, rulerX + rulerW + 14, y + 23, {
    size: 10.5,
    family: FONTS.mono,
    weight: 700,
    color: PALETTE.hudText,
    tracking: 0.5,
  });
  drawText(ctx, SCALE_STRING, VIEW.width - 16, y + 23, {
    size: 9.2,
    family: FONTS.mono,
    weight: 500,
    color: 'rgba(190, 208, 208, 0.82)',
    align: 'right',
    tracking: 0.2,
  });
}

function drawTouchControls(ctx, ui, world) {
  const button = (cx, cy, r, label, sub, action, hold, active = false) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = active ? 'rgba(224, 154, 73, 0.78)' : 'rgba(14, 32, 39, 0.72)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffe4b4' : 'rgba(238, 230, 208, 0.36)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
    drawText(ctx, label, cx, cy + (sub ? 1 : 5), { size: r > 30 ? 16 : 12, weight: 700, family: FONTS.display, color: PALETTE.hudText, align: 'center' });
    if (sub) drawText(ctx, sub, cx, cy + 17, { size: 8, family: FONTS.mono, weight: 600, color: PALETTE.hudDim, align: 'center', tracking: 0.4 });
    pushHotspot(ui, { id: `touch-${action}`, action, x: cx - r, y: cy - r, w: r * 2, h: r * 2, hold });
  };
  button(62, 452, 36, '◀', 'SWING', 'touch:left', true);
  button(144, 452, 36, '▶', 'SWING', 'touch:right', true);
  button(1222, 402, 38, '▲', 'REEL IN', 'touch:reelIn', true);
  button(1222, 488, 38, '▼', 'PAY OUT', 'touch:reelOut', true);
  button(1144, 452, 30, 'SURGE', '', 'touch:surge', true);
  if (!world.aircraft.gearDown) button(1108, 388, 28, 'G', 'GEAR', 'hud:gear', false);
  else button(1108, 388, 28, 'G', 'GEAR', 'hud:gear', false, true);
}

export function drawHud(ctx, cam, world, ui, game) {
  drawWorldMarkers(ctx, cam, world, ui);
  drawTopBars(ctx, world, ui);
  drawRadar(ctx, world, ui);
  drawWarningsAndToast(ctx, world);

  if (world.phase === 'glide') drawGlidePanel(ctx, world);

  // instrument bridge
  drawPanel(ctx, 140, 556, 1000, 122, { radius: 14, fill: 'rgba(11, 27, 34, 0.88)' });
  dial(ctx, 226, 622, 42, world.phase === 'glide' || world.phase === 'landed' || world.phase === 'ditched' ? world.aircraft.airspeed : world.aircraft.airspeed, 70, {
    label: 'AIRSPEED',
    unit: 'M/S',
    majorTicks: 8,
    accent: PALETTE.hudJade,
    redFrom: null,
  });
  drawLineBlock(ctx, world);
  drawTensionGauge(ctx, world);
  drawCompassTape(ctx, world);
  drawGearAndHints(ctx, world);
  dial(ctx, 1054, 622, 42, world.aircraft.y, 130, {
    label: 'ALTITUDE',
    unit: 'M',
    majorTicks: 7,
    accent: PALETTE.hudOchre,
  });

  drawFlightStrip(ctx, world, game);
  if (game && game.touchMode) drawTouchControls(ctx, ui, world);
}
