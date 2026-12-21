// Salt-morning sky: a luminous blue-grey to cream gradient, a low pale-gold sun with a broad
// halo, wind-drawn cirrus streaks and three ranges of sharp cut-paper peaks. Each range is built
// from a deterministic set of triangular peaks over world azimuth, lit ochre on the sun side and
// shaded in slate on the lee side, with salt-snow caps on the tallest far peaks.

import { PALETTE, VIEW } from '../config.js';
import { clamp } from '../math.js';
import { createRandom, fbm1 } from '../random.js';
import { projectSkyDir } from './camera.js';

const RIDGE_LAYERS = [
  {
    key: 'far',
    seedOff: 3.1,
    base: 0.036,
    spacing: 0.52,
    widthMin: 0.3,
    widthMax: 0.52,
    heightMin: 0.06,
    heightMax: 0.108,
    top: '#8ea7b3',
    bottom: '#dfe4d9',
    sun: '#e6bf8d',
    shade: '#7b98a6',
    snow: 0.86,
    rim: 'rgba(255, 244, 224, 0.4)',
    haze: 0.3,
  },
  {
    key: 'mid',
    seedOff: 17.7,
    base: 0.024,
    spacing: 0.42,
    widthMin: 0.24,
    widthMax: 0.4,
    heightMin: 0.042,
    heightMax: 0.078,
    top: '#607f8d',
    bottom: '#c7d4cf',
    sun: '#d7aa74',
    shade: '#537280',
    snow: 0.94,
    rim: 'rgba(255, 240, 214, 0.32)',
    haze: 0.2,
  },
  {
    key: 'near',
    seedOff: 41.3,
    base: 0.013,
    spacing: 0.32,
    widthMin: 0.17,
    widthMax: 0.28,
    heightMin: 0.028,
    heightMax: 0.054,
    top: '#416370',
    bottom: '#a9babb',
    sun: '#c49666',
    shade: '#365461',
    snow: 0,
    rim: 'rgba(255, 236, 206, 0.26)',
    haze: 0.1,
  },
];

const ridgeCache = new Map();

function getPeaks(layer, seed) {
  const key = `${layer.key}:${seed}`;
  if (ridgeCache.has(key)) return ridgeCache.get(key);
  const rng = createRandom(seed * 7919 + layer.key.charCodeAt(0) * 131 + layer.seedOff);
  const peaks = [];
  const span = 4.4;
  let az = -span;
  let guard = 0;
  while (az < span && guard < 80) {
    guard += 1;
    const width = layer.widthMin + rng() * (layer.widthMax - layer.widthMin);
    const height = layer.heightMin + rng() * (layer.heightMax - layer.heightMin);
    const tall = rng();
    peaks.push({
      az,
      width,
      height: height * (0.72 + tall * 0.42),
      snow: layer.snow > 0 ? (layer.snow > 0.9 ? tall > 0.72 : tall > 0.58) : false,
    });
    az += layer.spacing * (0.72 + rng() * 0.58);
  }
  ridgeCache.set(key, peaks);
  return peaks;
}

function ridgeElevation(layer, peaks, azimuth, seed) {
  let best = 0;
  let bestPeak = null;
  for (let i = 0; i < peaks.length; i += 1) {
    const p = peaks[i];
    const d = Math.abs(azimuth - p.az);
    if (d < p.width) {
      const h = p.height * (1 - d / p.width);
      if (h > best) {
        best = h;
        bestPeak = p;
      }
    }
  }
  const texture = (fbm1(azimuth * 9 + layer.seedOff, seed + 5, 2) - 0.5) * 0.005;
  return { elev: layer.base + best + texture, best, peak: bestPeak };
}

export function drawSky(ctx, cam, env) {
  const horizon = cam.horizonY;
  const mist = clamp(env.mist || 0, 0, 1);
  const time = env.time || 0;
  const seed = env.seed || 1;

  // --- sky gradient (the visible band above the horizon takes most of the colour range) ---
  const skyTop = horizon - 340;
  const sky = ctx.createLinearGradient(0, skyTop, 0, horizon + 8);
  sky.addColorStop(0, '#2e5f7d');
  sky.addColorStop(0.28, '#4e829f');
  sky.addColorStop(0.55, '#7ba8ba');
  sky.addColorStop(0.78, '#b3cdcc');
  sky.addColorStop(0.93, '#e2e3d2');
  sky.addColorStop(1, PALETTE.horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(-160, skyTop - 120, VIEW.width + 320, horizon - skyTop + 130);

  const wash = ctx.createLinearGradient(-100, horizon - 260, VIEW.width + 100, horizon - 20);
  wash.addColorStop(0, 'rgba(116, 186, 180, 0.24)');
  wash.addColorStop(0.52, 'rgba(255, 255, 255, 0)');
  wash.addColorStop(1, 'rgba(250, 226, 172, 0.32)');
  ctx.fillStyle = wash;
  ctx.fillRect(-160, horizon - 280, VIEW.width + 320, 300);

  // --- low pale-gold sun with broad halo ---
  const sunAz = env.sunAz ?? 0.26;
  const sunEl = env.sunEl ?? 0.13;
  const sun = projectSkyDir(cam, sunAz, sunEl - mist * 0.03);
  if (sun.depth > 0.05) {
    const sx = clamp(sun.x, -280, VIEW.width + 280);
    const sy = sun.y;
    const halo = ctx.createRadialGradient(sx, sy, 6, sx, sy, 560);
    halo.addColorStop(0, 'rgba(255, 250, 232, 0.96)');
    halo.addColorStop(0.06, 'rgba(255, 243, 208, 0.82)');
    halo.addColorStop(0.2, 'rgba(250, 226, 176, 0.46)');
    halo.addColorStop(0.5, 'rgba(246, 223, 180, 0.18)');
    halo.addColorStop(1, 'rgba(246, 223, 180, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 570, sy - 570, 1140, 1140);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(1, 0.3);
    const bloom = ctx.createRadialGradient(0, 0, 10, 0, 0, 330);
    bloom.addColorStop(0, 'rgba(255, 249, 228, 0.6)');
    bloom.addColorStop(0.5, 'rgba(252, 233, 190, 0.22)');
    bloom.addColorStop(1, 'rgba(252, 233, 190, 0)');
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(0, 0, 330, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(sx, sy, 32, 0, Math.PI * 2);
    ctx.fillStyle = '#fffcea';
    ctx.fill();
  }

  drawClouds(ctx, cam, env, horizon, mist, time, seed);

  // --- sharp cut-paper mountain ranges ---
  const x0 = -180;
  const x1 = VIEW.width + 180;
  for (const layer of RIDGE_LAYERS) {
    const peaks = getPeaks(layer, seed);
    const columns = 120;
    const xs = [];
    const ys = [];
    const elevs = [];
    const peakAt = [];
    for (let i = 0; i <= columns; i += 1) {
      const sx = x0 + ((x1 - x0) * i) / columns;
      const azimuth = cam.yawFinal + Math.atan((sx - VIEW.width / 2) / cam.f);
      const { elev, peak } = ridgeElevation(layer, peaks, azimuth, seed);
      const p = projectSkyDir(cam, azimuth, elev);
      xs.push(p.depth > 0.02 ? p.x : sx);
      ys.push(p.depth > 0.02 ? p.y : horizon - Math.tan(elev) * cam.f);
      elevs.push(elev);
      peakAt.push(peak);
    }
    const baseY = horizon + 130;
    const silhouette = () => {
      ctx.beginPath();
      ctx.moveTo(xs[0], baseY);
      for (let i = 0; i <= columns; i += 1) ctx.lineTo(xs[i], ys[i]);
      ctx.lineTo(xs[columns], baseY);
      ctx.closePath();
    };
    const grad = ctx.createLinearGradient(0, horizon - layer.heightMax * cam.f - 10, 0, horizon + 26);
    grad.addColorStop(0, layer.top);
    grad.addColorStop(0.66, layer.top);
    grad.addColorStop(1, layer.bottom);
    silhouette();
    ctx.fillStyle = grad;
    ctx.fill();

    // peak face shading clipped inside the range silhouette
    ctx.save();
    silhouette();
    ctx.clip();
    const drawnPeaks = new Set();
    for (let i = 1; i < columns; i += 1) {
      if (ys[i] <= ys[i - 1] && ys[i] < ys[i + 1]) {
        const peak = peakAt[i];
        if (!peak || drawnPeaks.has(peak)) continue;
        drawnPeaks.add(peak);
        const px = xs[i];
        const py = ys[i];
        const heightPx = Math.max(10, horizon - py);
        const sunFootAz = peak.az - peak.width * 0.95;
        const shdFootAz = peak.az + peak.width * 0.95;
        const sunFoot = projectSkyDir(cam, sunFootAz, layer.base - 0.01);
        const shdFoot = projectSkyDir(cam, shdFootAz, layer.base - 0.01);
        if (sunFoot.depth > 0.02) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sunFoot.x, sunFoot.y + 14);
          ctx.lineTo(px - (px - sunFoot.x) * 0.34, py + heightPx * 0.94);
          ctx.lineTo(px - 2, py + heightPx * 0.12);
          ctx.closePath();
          ctx.fillStyle = layer.sun;
          ctx.globalAlpha = 0.6;
          ctx.fill();
        }
        if (shdFoot.depth > 0.02) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(shdFoot.x, shdFoot.y + 14);
          ctx.lineTo(px + (shdFoot.x - px) * 0.4, py + heightPx * 0.98);
          ctx.lineTo(px + 2, py + heightPx * 0.16);
          ctx.closePath();
          ctx.fillStyle = layer.shade;
          ctx.globalAlpha = 0.52;
          ctx.fill();
        }
        if (peak.snow) {
          const spread = 16 + heightPx * 0.13;
          const capH = heightPx * 0.34;
          ctx.globalAlpha = 0.93;
          ctx.beginPath();
          ctx.moveTo(px, py - 0.5);
          ctx.lineTo(px + spread, py + capH * 0.68);
          ctx.lineTo(px + spread * 0.34, py + capH * 0.5);
          ctx.lineTo(px + spread * 0.05, py + capH * 0.86);
          ctx.lineTo(px - spread * 0.36, py + capH * 0.56);
          ctx.lineTo(px - spread * 0.9, py + capH * 0.86);
          ctx.closePath();
          ctx.fillStyle = PALETTE.snow;
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(px, py - 0.5);
          ctx.lineTo(px + spread, py + capH * 0.68);
          ctx.lineTo(px + spread * 0.34, py + capH * 0.5);
          ctx.lineTo(px, py + capH * 0.24);
          ctx.closePath();
          ctx.fillStyle = layer.shade;
          ctx.globalAlpha = 0.25;
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // crisp ridge rim light
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 1; i <= columns; i += 1) ctx.lineTo(xs[i], ys[i]);
    ctx.strokeStyle = layer.rim;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // haze veil pooling at the range foot
    const veil = ctx.createLinearGradient(0, horizon - 96, 0, horizon + 50);
    veil.addColorStop(0, 'rgba(244, 236, 215, 0)');
    veil.addColorStop(0.5, `rgba(244, 236, 215, ${layer.haze})`);
    veil.addColorStop(1, 'rgba(244, 236, 215, 0.14)');
    ctx.fillStyle = veil;
    ctx.fillRect(x0, horizon - 96, x1 - x0, 146);
  }

  // low horizon glow band
  const glowBand = ctx.createLinearGradient(0, horizon - 50, 0, horizon + 50);
  glowBand.addColorStop(0, 'rgba(248, 240, 220, 0)');
  glowBand.addColorStop(0.55, `rgba(248, 240, 220, ${0.5 + mist * 0.3})`);
  glowBand.addColorStop(1, 'rgba(242, 234, 214, 0.2)');
  ctx.fillStyle = glowBand;
  ctx.fillRect(x0, horizon - 50, x1 - x0, 100);

  if (mist > 0.45) {
    const veil = ctx.createLinearGradient(0, horizon - 200, 0, horizon + 150);
    veil.addColorStop(0, 'rgba(238, 235, 222, 0)');
    veil.addColorStop(0.45, `rgba(238, 235, 222, ${(mist - 0.4) * 0.85})`);
    veil.addColorStop(1, 'rgba(238, 235, 222, 0.06)');
    ctx.fillStyle = veil;
    ctx.fillRect(x0, horizon - 200, x1 - x0, 350);
  }
}

const CLOUDS = [
  { az: -1.35, el: 0.3, len: 0.42, thick: 0.04, alpha: 0.55 },
  { az: -0.62, el: 0.4, len: 0.52, thick: 0.048, alpha: 0.52 },
  { az: -0.18, el: 0.28, len: 0.34, thick: 0.032, alpha: 0.48 },
  { az: 0.42, el: 0.39, len: 0.56, thick: 0.046, alpha: 0.5 },
  { az: 0.98, el: 0.29, len: 0.4, thick: 0.034, alpha: 0.48 },
  { az: -0.98, el: 0.52, len: 0.46, thick: 0.028, alpha: 0.42 },
  { az: 0.14, el: 0.52, len: 0.42, thick: 0.026, alpha: 0.42 },
  { az: 1.55, el: 0.45, len: 0.44, thick: 0.034, alpha: 0.44 },
];

function drawClouds(ctx, cam, env, horizon, mist, time, seed) {
  for (let i = 0; i < CLOUDS.length; i += 1) {
    const cloud = CLOUDS[i];
    const drift = time * 0.003 * (1 + (i % 3) * 0.3);
    const az = cloud.az + seed * 0.031 + drift;
    const el = cloud.el + mist * 0.04;
    const center = projectSkyDir(cam, az, el);
    if (center.depth < 0.14) continue;
    const left = projectSkyDir(cam, az - cloud.len * 0.5, el - cloud.thick * 0.3);
    const right = projectSkyDir(cam, az + cloud.len * 0.5, el + cloud.thick * 0.25);
    if (left.depth < 0.06 || right.depth < 0.06) continue;
    const dx = right.x - left.x;
    const dy = right.y - left.y;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const thick = Math.max(7, len * cloud.thick);
    const alpha = cloud.alpha * (1 - mist * 0.5);
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(len * 0.04, thick * 0.36, len * 0.48, thick * 0.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(160, 188, 198, ${alpha * 0.44})`;
    ctx.fill();
    const g = ctx.createLinearGradient(-len * 0.5, 0, len * 0.5, 0);
    g.addColorStop(0, `rgba(250, 246, 234, ${alpha * 0.22})`);
    g.addColorStop(0.28, `rgba(255, 251, 242, ${alpha * 0.95})`);
    g.addColorStop(0.72, `rgba(248, 243, 230, ${alpha * 0.7})`);
    g.addColorStop(1, `rgba(240, 234, 218, ${alpha * 0.1})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(-len * 0.05, -thick * 0.14, len * 0.42, thick * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(len * 0.18, -thick * 0.44, len * 0.22, thick * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-len * 0.22, -thick * 0.36, len * 0.18, thick * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
