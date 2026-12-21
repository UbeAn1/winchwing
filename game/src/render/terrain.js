// The recognizable Saltfall terrain seen from the air: bone-white salt crust and shallow brine
// pools, the ochre haul road with marker posts, the jade brine canal that carries the recovery
// barge, stepped copper mine benches with leaching ponds and headframes, and spinning wind
// turbines on the pan. Everything is placed in route coordinates and projected each frame.

import { DECK, PALETTE, VIEW } from '../config.js';
import { clamp } from '../math.js';
import { hash2 } from '../random.js';
import { projectPoint } from './camera.js';

function projectSafe(cam, x, y, z) {
  return projectPoint(cam, x, y, z);
}

function fillPoly(ctx, cam, points, fill, alpha = 1, stroke = null, lineWidth = 1) {
  const projected = [];
  for (const p of points) {
    const q = projectPoint(cam, p.x, p.y, p.z);
    if (!q) return false;
    projected.push(q);
  }
  ctx.beginPath();
  ctx.moveTo(projected[0].x, projected[0].y);
  for (let i = 1; i < projected.length; i += 1) ctx.lineTo(projected[i].x, projected[i].y);
  ctx.closePath();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return true;
}

function strokeLine(ctx, cam, points, color, width, alpha = 1) {
  const projected = [];
  for (const p of points) {
    const q = projectPoint(cam, p.x, p.y, p.z);
    if (!q) return;
    projected.push(q);
  }
  ctx.beginPath();
  ctx.moveTo(projected[0].x, projected[0].y);
  for (let i = 1; i < projected.length; i += 1) ctx.lineTo(projected[i].x, projected[i].y);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function drawTerrain(ctx, cam, world) {
  const horizon = cam.horizonY;
  const time = world.time;
  const route = world.route;
  const terrain = world.sortie.terrain;
  const seed = terrain.seed;
  const canalLat = terrain.canalSide * DECK.lateral;
  const mineSide = terrain.mineSide;
  const camS = cam.s;

  // --- salt pan base ---
  const ground = ctx.createLinearGradient(0, horizon - 4, 0, horizon + 560);
  ground.addColorStop(0, '#f2ead6');
  ground.addColorStop(0.08, '#ebe2cc');
  ground.addColorStop(0.38, '#e3dac2');
  ground.addColorStop(0.72, '#dcd2b8');
  ground.addColorStop(1, '#d0c6ab');
  ctx.fillStyle = ground;
  ctx.fillRect(-160, horizon - 6, VIEW.width + 320, 940);
  // warm salt crust toward the benches, cool brine sheen toward the canal side
  const airTint = ctx.createLinearGradient(-120, 0, VIEW.width + 120, 0);
  airTint.addColorStop(0, 'rgba(246, 205, 148, 0.13)');
  airTint.addColorStop(0.45, 'rgba(236, 228, 208, 0)');
  airTint.addColorStop(1, 'rgba(120, 178, 176, 0.14)');
  ctx.fillStyle = airTint;
  ctx.fillRect(-160, horizon - 4, VIEW.width + 320, 940);

  const sStart = camS - 84;
  const sEnd = camS + 840;
  const step = 12;
  const samples = [];
  for (let s = sStart; s <= sEnd; s += step) {
    const p = route.pos(s);
    const h = route.heading(s);
    samples.push({
      s,
      x: p.x,
      z: p.z,
      h,
      fx: Math.sin(h),
      fz: Math.cos(h),
      rx: Math.cos(h),
      rz: -Math.sin(h),
      index: Math.round(s / step),
    });
  }

  function groundXY(sample, lateral, y = 0) {
    return { x: sample.x + sample.rx * lateral, y, z: sample.z + sample.rz * lateral };
  }

  // --- salt crust patches and shallow brine pools ---
  for (const sample of samples) {
    const k = sample.index;
    const dist = sample.s - camS;
    if (dist > 540) continue;
    const count = dist > 420 ? 1 : 3;
    for (let j = 0; j < count; j += 1) {
      const h1 = hash2(k, j * 2 + 1, seed);
      const h2 = hash2(k, j * 2 + 2, seed);
      const lateral = (h1 - 0.5) * (dist > 300 ? 400 : 310);
      if (Math.abs(lateral - canalLat) < 18) continue;
      const radius = (7 + h2 * 22) * (dist > 300 ? 1.5 : 1);
      const cx = sample.x + sample.rx * lateral + sample.fx * (h1 - 0.5) * 10;
      const cz = sample.z + sample.rz * lateral + sample.fz * (h1 - 0.5) * 10;
      const pts = [];
      const sides = 8;
      for (let n = 0; n < sides; n += 1) {
        const ang = (n / sides) * Math.PI * 2 + h1 * 3;
        const rr = radius * (0.72 + hash2(k * 17 + n, j + 5, seed) * 0.5);
        pts.push({ x: cx + Math.cos(ang) * rr, y: 0.03, z: cz + Math.sin(ang) * rr });
      }
      const which = Math.floor(h2 * 6) % 6;
      const color =
        which === 0 ? '#dcc7a2' : which === 1 ? '#bddacd' : which === 2 ? '#cfd9cc' : which === 3 ? '#e9dfc6' : which === 4 ? '#c9bda1' : '#e3dac4';
      fillPoly(ctx, cam, pts, color, 0.72, 'rgba(150, 148, 128, 0.28)', 1.2);
    }
    // scattered brine mirror pools
    const poolHash = hash2(k, 21, seed);
    if (poolHash < 0.27) {
      const lateral = (hash2(k, 22, seed) - 0.5) * 240;
      if (Math.abs(lateral - canalLat) > 20) {
        const cx = sample.x + sample.rx * lateral;
        const cz = sample.z + sample.rz * lateral;
        const rr = 3 + hash2(k, 23, seed) * 6;
        const pts = [];
        for (let n = 0; n < 9; n += 1) {
          const ang = (n / 9) * Math.PI * 2;
          pts.push({ x: cx + Math.cos(ang) * rr, y: 0.04, z: cz + Math.sin(ang) * rr * 0.8 });
        }
        fillPoly(ctx, cam, pts, hash2(k, 24, seed) > 0.5 ? '#68a999' : '#8ac4b4', 0.72, 'rgba(80, 128, 120, 0.35)', 1);
        // sky glint
        const glint = [];
        for (let n = 0; n < 9; n += 1) {
          const ang = (n / 9) * Math.PI * 2;
          glint.push({ x: cx + Math.cos(ang) * rr * 0.35 + rr * 0.15, y: 0.06, z: cz + Math.sin(ang) * rr * 0.28 });
        }
        fillPoly(ctx, cam, glint, PALETTE.brineGlint, 0.3);
      }
    }
  }

  // --- copper benches with stepped terraces ---
  const terraces = [];
  for (let k = 0; k < 26; k += 1) {
    const siteS = 70 + k * 195 + hash2(k, 31, seed) * 70;
    if (siteS < camS - 160 || siteS > camS + 900) continue;
    if (hash2(k, 32, seed) > 0.82) continue;
    const lateral = mineSide * (98 + hash2(k, 33, seed) * 92);
    const radius = 32 + hash2(k, 34, seed) * 30;
    const levels = 4 + Math.floor(hash2(k, 35, seed) * 3);
    const center = route.point(siteS, lateral);
    const h = route.heading(siteS);
    const depthTest = projectPoint(cam, center.x, 4, center.z);
    if (!depthTest) continue;
    if (depthTest.depth > 620) continue;
    terraces.push({ k, siteS, lateral, radius, levels, center, rx: Math.cos(h), rz: -Math.sin(h), fx: Math.sin(h), fz: Math.cos(h), depth: depthTest.depth });
  }
  terraces.sort((a, b) => b.depth - a.depth);
  for (const site of terraces) {
    const { center, rx, rz, fx, fz, radius, levels, k } = site;
    const levelH = 3.3;
    const sides = 14;
    // ground shadow skirt
    const skirt = [];
    for (let n = 0; n < sides; n += 1) {
      const ang = (n / sides) * Math.PI * 2;
      const rr = radius * 1.12;
      skirt.push({ x: center.x + rx * Math.cos(ang) * rr + fx * Math.sin(ang) * rr, y: 0.05, z: center.z + rz * Math.cos(ang) * rr + fz * Math.sin(ang) * rr });
    }
    fillPoly(ctx, cam, skirt, 'rgba(88, 76, 64, 0.28)', 0.7);
    const colors = [PALETTE.copperDark, PALETTE.copper, PALETTE.bench, PALETTE.copperLight, '#d7a469', '#dfb47c'];
    // build each terrace ring once, then paint walls (far to near) and its sunlit top
    const rings = [];
    for (let lv = 0; lv < levels; lv += 1) {
      const rr = radius * (1 - (lv / (levels + 0.6)) * 0.8);
      const y = lv * levelH;
      const ring = [];
      for (let n = 0; n < sides; n += 1) {
        const ang = (n / sides) * Math.PI * 2 + lv * 0.12;
        const wobble = 1 + (hash2(k * 13 + n, lv + 3, seed) - 0.5) * 0.12;
        const r2 = rr * wobble;
        ring.push({ x: center.x + rx * Math.cos(ang) * r2 + fx * Math.sin(ang) * r2, y: y + 0.05, z: center.z + rz * Math.cos(ang) * r2 + fz * Math.sin(ang) * r2 });
      }
      rings.push({ ring, y, rr });
    }
    const sunDir = { x: Math.sin(-0.1), z: Math.cos(-0.1) };
    const wallQuads = [];
    for (let lv = 0; lv < levels; lv += 1) {
      const { ring, y, rr } = rings[lv];
      const yBottom = lv === 0 ? 0.03 : rings[lv - 1].y + 0.03;
      for (let n = 0; n < sides; n += 1) {
        const p0 = ring[n];
        const p1 = ring[(n + 1) % sides];
        const mx = (p0.x + p1.x) / 2;
        const mz = (p0.z + p1.z) / 2;
        let nx = mx - center.x;
        let nz = mz - center.z;
        const nl = Math.hypot(nx, nz) || 1;
        nx /= nl;
        nz /= nl;
        const toCamX = cam.x - mx;
        const toCamZ = cam.z - mz;
        if (nx * toCamX + nz * toCamZ <= 0) continue;
        const lit = nx * sunDir.x + nz * sunDir.z;
        const wallColor = lit > 0.32 ? '#c98555' : lit > -0.25 ? '#a36340' : '#7d4c33';
        const depth = projectPoint(cam, mx, y, mz);
        if (!depth) continue;
        wallQuads.push({
          depth: depth.depth,
          pts: [
            { x: p0.x, y: y, z: p0.z },
            { x: p1.x, y: y, z: p1.z },
            { x: p1.x, y: yBottom, z: p1.z },
            { x: p0.x, y: yBottom, z: p0.z },
          ],
          color: wallColor,
        });
      }
      // top surface of this terrace step
      const topRing = rings[lv];
      const depthTop = projectPoint(cam, center.x, topRing.y, center.z);
      if (depthTop) {
        wallQuads.push({
          depth: Math.min(depthTop.depth - 0.4, depthTop.depth),
          pts: topRing.ring,
          color: colors[Math.min(lv, colors.length - 1)],
          top: true,
          rimR: topRing.rr,
          rimY: topRing.y,
        });
      }
    }
    wallQuads.sort((a, b) => b.depth - a.depth);
    for (const q of wallQuads) {
      if (q.top) {
        fillPoly(ctx, cam, q.pts, q.color, 0.97, 'rgba(70, 42, 26, 0.5)', 1.2);
      } else {
        fillPoly(ctx, cam, q.pts, q.color, 0.94, 'rgba(54, 30, 18, 0.35)', 1);
      }
    }
    // warm rim light along the upper left edge of the top step
    const topStep = rings[levels - 1];
    const rim = [];
    for (let n = 0; n < 5; n += 1) {
      const ang = Math.PI * 0.7 + (n / 4) * Math.PI * 0.45;
      rim.push({
        x: center.x + rx * Math.cos(ang) * topStep.rr * 1.01 + fx * Math.sin(ang) * topStep.rr * 1.01,
        y: topStep.y + 0.1,
        z: center.z + rz * Math.cos(ang) * topStep.rr * 1.01 + fz * Math.sin(ang) * topStep.rr * 1.01,
      });
    }
    strokeLine(ctx, cam, rim, 'rgba(248, 224, 180, 0.6)', 1.4, 0.85);
    // leaching pond on the top bench
    const topY = (levels - 1) * levelH + 0.08;
    const pondR = radius * 0.11;
    const pond = [];
    for (let n = 0; n < 10; n += 1) {
      const ang = (n / 10) * Math.PI * 2;
      pond.push({ x: center.x + rx * Math.cos(ang) * pondR + fx * Math.sin(ang) * pondR, y: topY, z: center.z + rz * Math.cos(ang) * pondR + fz * Math.sin(ang) * pondR });
    }
    fillPoly(ctx, cam, pond, '#6fb7a4', 0.95, 'rgba(30, 88, 78, 0.5)', 1);
    // haul ramp spiral
    const ramp = [];
    for (let n = 0; n < 7; n += 1) {
      const t = n / 6;
      const ang = 0.6 + t * Math.PI * 1.6;
      const rr = radius * (1.02 - t * 0.8);
      ramp.push({
        x: center.x + rx * Math.cos(ang) * rr + fx * Math.sin(ang) * rr,
        y: t * (levels - 1) * levelH + 0.12,
        z: center.z + rz * Math.cos(ang) * rr + fz * Math.sin(ang) * rr,
      });
    }
    strokeLine(ctx, cam, ramp, PALETTE.roadLight, 2.2, 0.8);
    // a copper headframe on some benches
    if (hash2(k, 36, seed) > 0.38) {
      const dx = center.x + rx * pondR * 2.4;
      const dz = center.z + rz * pondR * 2.4;
      const topY2 = topY + 15;
      const legs = [
        { x: dx - rx * 3 - fx * 2.5, y: topY, z: dz - rz * 3 - fz * 2.5 },
        { x: dx + rx * 3 + fx * 2.5, y: topY, z: dz + rz * 3 + fz * 2.5 },
        { x: dx + rx * 3 - fx * 2.5, y: topY, z: dz + rz * 3 - fz * 2.5 },
        { x: dx - rx * 3 + fx * 2.5, y: topY, z: dz - rz * 3 + fz * 2.5 },
      ];
      const apex = { x: dx, y: topY2, z: dz };
      for (const leg of legs) strokeLine(ctx, cam, [leg, apex], '#5b4030', 2.2, 0.9);
      strokeLine(ctx, cam, [legs[0], legs[1]], '#6b4a36', 1.6, 0.8);
      strokeLine(ctx, cam, [legs[2], legs[3]], '#6b4a36', 1.6, 0.8);
      strokeLine(ctx, cam, [{ x: dx - rx * 2, y: topY2 - 3, z: dz - rz * 2 }, { x: dx + rx * 2, y: topY2 - 3, z: dz + rz * 2 }], '#6b4a36', 1.6, 0.8);
      const wheelPts = [];
      for (let n = 0; n < 10; n += 1) {
        const ang = (n / 10) * Math.PI * 2;
        wheelPts.push({ x: dx + rx * Math.cos(ang) * 2.2, y: topY2 + 1.5 + Math.sin(ang) * 2.2, z: dz + rz * Math.cos(ang) * 2.2 });
      }
      strokeLine(ctx, cam, [...wheelPts, wheelPts[0]], '#3f3128', 2.4, 0.9);
    }
  }

  // --- brine canal ribbon ---
  for (let i = samples.length - 2; i >= 0; i -= 1) {
    const a = samples[i];
    const b = samples[i + 1];
    const dist = a.s - camS;
    if (dist > 680) continue;
    const fade = clamp(1.25 - dist / 640, 0.32, 1);
    const halfW = (DECK.canalWidth + 2) / 2;
    const aL = groundXY(a, canalLat - halfW, 0.06);
    const aR = groundXY(a, canalLat + halfW, 0.06);
    const bL = groundXY(b, canalLat - halfW, 0.06);
    const bR = groundXY(b, canalLat + halfW, 0.06);
    const baseColor = hash2(Math.round((a.s + 9999) / 12), 3, seed) > 0.5 ? '#4f988b' : '#458a80';
    fillPoly(ctx, cam, [aL, aR, bR, bL], baseColor, 0.96 * fade);
    // glint strip
    const gl = groundXY(a, canalLat - halfW * 0.45, 0.08);
    const gr = groundXY(a, canalLat - halfW * 0.05, 0.08);
    const bl = groundXY(b, canalLat - halfW * 0.45, 0.08);
    const br = groundXY(b, canalLat - halfW * 0.05, 0.08);
    const shimmer = 0.18 + 0.16 * Math.sin(time * 1.3 + a.s * 0.05);
    fillPoly(ctx, cam, [gl, gr, br, bl], PALETTE.brineGlint, shimmer * fade);
    // banks
    const edgeFill = PALETTE.brineEdge;
    const bankW = 1.7;
    fillPoly(ctx, cam, [groundXY(a, canalLat - halfW - bankW, 0.07), groundXY(a, canalLat - halfW, 0.07), groundXY(b, canalLat - halfW, 0.07), groundXY(b, canalLat - halfW - bankW, 0.07)], edgeFill, 0.85 * fade);
    fillPoly(ctx, cam, [groundXY(a, canalLat + halfW, 0.07), groundXY(a, canalLat + halfW + bankW, 0.07), groundXY(b, canalLat + halfW + bankW, 0.07), groundXY(b, canalLat + halfW, 0.07)], edgeFill, 0.85 * fade);
  }

  // --- haul road ribbon ---
  for (let i = samples.length - 2; i >= 0; i -= 1) {
    const a = samples[i];
    const b = samples[i + 1];
    const dist = a.s - camS;
    if (dist > 620) continue;
    const fade = clamp(1.2 - dist / 600, 0.3, 1);
    const halfW = 3.1;
    const pts = [groundXY(a, -halfW, 0.09), groundXY(a, halfW, 0.09), groundXY(b, halfW, 0.09), groundXY(b, -halfW, 0.09)];
    const tone = hash2(Math.round((a.s + 9999) / 12), 4, seed) > 0.5 ? '#b37e49' : '#a97543';
    fillPoly(ctx, cam, pts, tone, fade);
    // centre worn strip
    const cA = groundXY(a, -0.9, 0.1);
    const cB = groundXY(a, 0.9, 0.1);
    const cC = groundXY(b, 0.9, 0.1);
    const cD = groundXY(b, -0.9, 0.1);
    fillPoly(ctx, cam, [cA, cB, cC, cD], '#bd8c58', 0.55 * fade);
    // tire tracks
    for (const off of [-1.35, 1.25]) {
      const tA1 = groundXY(a, off - 0.32, 0.11);
      const tA2 = groundXY(a, off + 0.32, 0.11);
      const tB2 = groundXY(b, off + 0.32, 0.11);
      const tB1 = groundXY(b, off - 0.32, 0.11);
      fillPoly(ctx, cam, [tA1, tA2, tB2, tB1], PALETTE.roadDark, 0.42 * fade);
    }
    // bright sunlit shoulder line
    const sh = [groundXY(a, -halfW, 0.1), groundXY(a, -halfW - 0.8, 0.1), groundXY(b, -halfW - 0.8, 0.1), groundXY(b, -halfW, 0.1)];
    fillPoly(ctx, cam, sh, PALETTE.roadLight, 0.65 * fade);
  }

  // --- road posts with jade pennants, ore stacks, canal buoys ---
  const props = [];
  const firstPost = Math.ceil((camS - 30) / 42) * 42;
  for (let s = firstPost; s <= camS + 470; s += 42) {
    const k = Math.round(s / 42);
    for (const side of [-1, 1]) {
      const lat = side * 5.6;
      if (side === 1 && Math.abs(lat - canalLat) < 10 && Math.abs(canalLat) < 54) continue;
      const base = route.point(s, lat);
      const depthTest = projectPoint(cam, base.x, 1.2, base.z);
      if (!depthTest) continue;
      props.push({ kind: 'post', s, x: base.x, z: base.z, depth: depthTest.depth, k, side });
    }
  }
  const firstStack = Math.ceil((camS - 20) / 36) * 36;
  for (let s = firstStack; s <= camS + 440; s += 36) {
    const k = Math.round(s / 36);
    const hs = hash2(k, 51, seed);
    if (hs < 0.34) continue;
    const side = hash2(k, 52, seed) > 0.5 ? 1 : -1;
    const lat = side * (11 + hash2(k, 53, seed) * 10);
    if (Math.abs(lat - canalLat) < 13) continue;
    const base = route.point(s, lat);
    const depthTest = projectPoint(cam, base.x, 1, base.z);
    if (!depthTest) continue;
    const size = 1.6 + hash2(k, 54, seed) * 2.0;
    props.push({ kind: 'stack', s, x: base.x, z: base.z, depth: depthTest.depth, k, side, size });
  }
  const turbineStations = [];
  const firstT = Math.floor((camS - 140) / 265);
  const lastT = Math.ceil((camS + 820) / 265);
  for (let k = firstT; k <= lastT; k += 1) {
    const siteS = k * 265 + 70;
    if (hash2(k, 61, seed) > 0.72) continue;
    const side = hash2(k, 62, seed) > 0.5 ? 1 : -1;
    let lat = side * (116 + hash2(k, 63, seed) * 96);
    if (Math.abs(lat - canalLat) < 30) lat += (lat > canalLat ? 1 : -1) * 40;
    const base = route.point(siteS, lat);
    const hy = 33 + hash2(k, 64, seed) * 8;
    const depthTest = projectPoint(cam, base.x, hy * 0.5, base.z);
    if (!depthTest) continue;
    turbineStations.push({ kind: 'turbine', k, x: base.x, z: base.z, height: hy, depth: depthTest.depth, phase: hash2(k, 65, seed) * Math.PI * 2, spin: 0.55 + hash2(k, 66, seed) * 0.35 });
  }
  // canal bank markers
  for (let s = Math.ceil((camS - 40) / 58) * 58; s <= camS + 520; s += 58) {
    const k = Math.round(s / 58);
    if (hash2(k, 71, seed) < 0.35) continue;
    const side = k % 2 === 0 ? 1 : -1;
    const base = route.point(s, canalLat + side * (DECK.canalWidth / 2 + 2.4));
    const depthTest = projectPoint(cam, base.x, 1, base.z);
    if (!depthTest) continue;
    props.push({ kind: 'buoy', s, x: base.x, z: base.z, depth: depthTest.depth, k, side });
  }

  const drawList = [...props, ...turbineStations].sort((a, b) => b.depth - a.depth);
  for (const item of drawList) {
    if (item.kind === 'turbine') drawTurbine(ctx, cam, item, time);
    else if (item.kind === 'post') drawRoutePost(ctx, cam, item, time);
    else if (item.kind === 'stack') drawOreStack(ctx, cam, item, seed);
    else if (item.kind === 'buoy') drawBuoy(ctx, cam, item);
  }

  // horizon haze so the far pan melts into the range foot
  const haze = ctx.createLinearGradient(0, horizon - 2, 0, horizon + 82);
  haze.addColorStop(0, 'rgba(243, 235, 215, 0.85)');
  haze.addColorStop(0.45, 'rgba(240, 232, 213, 0.35)');
  haze.addColorStop(1, 'rgba(240, 232, 213, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(-160, horizon - 2, VIEW.width + 320, 86);
}

function drawRoutePost(ctx, cam, item, time) {
  const base = projectPoint(cam, item.x, 0.1, item.z);
  const top = projectPoint(cam, item.x, 2.7, item.z);
  if (!base || !top) return;
  const depth = item.depth;
  if (depth > 320) return;
  const w = clamp(base.scale * 0.28, 0.8, 3.2);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(top.x, top.y);
  ctx.strokeStyle = PALETTE.ochreDark;
  ctx.lineWidth = w;
  ctx.stroke();
  // jade pennant fluttering toward +x
  const flagLen = clamp(base.scale * 1.5, 4, 20);
  const wave = Math.sin(time * 5 + item.k * 1.3) * flagLen * 0.14;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(top.x + flagLen, top.y + flagLen * 0.28 + wave);
  ctx.lineTo(top.x, top.y + flagLen * 0.5);
  ctx.closePath();
  ctx.fillStyle = item.side > 0 ? PALETTE.jade : PALETTE.ochre;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(top.x, top.y, Math.max(1, w * 0.75), 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.cream;
  ctx.fill();
}

function drawOreStack(ctx, cam, item, seed) {
  const base = projectPoint(cam, item.x, 0, item.z);
  const apex = projectPoint(cam, item.x, item.size, item.z);
  if (!base || !apex) return;
  const r = item.size * base.scale * 1.15;
  const h = base.y - apex.y;
  // shadow
  ctx.beginPath();
  ctx.ellipse(base.x + r * 0.35, base.y + r * 0.05, r * 1.25, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(80, 70, 58, 0.22)';
  ctx.fill();
  // left sunlit face
  ctx.beginPath();
  ctx.moveTo(base.x - r, base.y);
  ctx.lineTo(apex.x, base.y - h);
  ctx.lineTo(apex.x + r * 0.12, base.y - h * 0.35);
  ctx.lineTo(base.x - r * 0.1, base.y);
  ctx.closePath();
  ctx.fillStyle = hash2(item.k, 55, seed) > 0.5 ? PALETTE.copperLight : PALETTE.bench;
  ctx.fill();
  // right shaded face
  ctx.beginPath();
  ctx.moveTo(base.x - r * 0.1, base.y);
  ctx.lineTo(apex.x + r * 0.12, base.y - h * 0.35);
  ctx.lineTo(apex.x, base.y - h);
  ctx.lineTo(base.x + r * 1.05, base.y);
  ctx.closePath();
  ctx.fillStyle = hash2(item.k, 56, seed) > 0.5 ? PALETTE.copper : PALETTE.copperDark;
  ctx.fill();
}

function drawBuoy(ctx, cam, item) {
  const base = projectPoint(cam, item.x, 0.2, item.z);
  const top = projectPoint(cam, item.x, 1.5, item.z);
  if (!base || !top || item.depth > 320) return;
  const w = clamp(base.scale * 0.45, 1, 5);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(top.x, top.y);
  ctx.strokeStyle = PALETTE.jadeDeep;
  ctx.lineWidth = w;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(top.x, top.y, w * 1.2, 0, Math.PI * 2);
  ctx.fillStyle = item.side > 0 ? PALETTE.ochreBright : PALETTE.hudJade;
  ctx.fill();
}

function drawTurbine(ctx, cam, item, time) {
  const hubY = item.height;
  const base = projectPoint(cam, item.x, 0.2, item.z);
  const hub = projectPoint(cam, item.x, hubY, item.z);
  if (!base || !hub) return;
  // ground shadow
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(base.x + base.scale * 6, base.y + base.scale * 0.6, base.scale * 13, base.scale * 2.4, 0.1, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(60, 58, 48, 0.18)';
  ctx.fill();
  ctx.restore();
  // tapered tower: sunlit cream face and slate shade face
  const dx = hub.x - base.x;
  const dy = hub.y - base.y;
  const tl = Math.hypot(dx, dy) || 1;
  const px = -dy / tl;
  const py = dx / tl;
  const wBase = clamp(base.scale * 1.35, 1.2, 6.5);
  const wTop = clamp(hub.scale * 0.72, 0.8, 3.4);
  ctx.beginPath();
  ctx.moveTo(base.x + px * wBase, base.y + py * wBase);
  ctx.lineTo(base.x - px * wBase, base.y - py * wBase);
  ctx.lineTo(hub.x - px * wTop, hub.y - py * wTop);
  ctx.lineTo(hub.x + px * wTop, hub.y + py * wTop);
  ctx.closePath();
  ctx.fillStyle = '#ece8da';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(base.x - px * wBase, base.y - py * wBase);
  ctx.lineTo(hub.x - px * wTop, hub.y - py * wTop);
  ctx.lineTo(hub.x, hub.y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(128, 150, 155, 0.62)';
  ctx.fill();
  // rotor plane facing along the road (right vector x up)
  const spin = time * item.spin + item.phase;
  const bladeLen = 13.5;
  const hubDepth = hub.depth;
  const pxPerM = hub.scale;
  for (let b = 0; b < 3; b += 1) {
    const ang = spin + (b * Math.PI * 2) / 3;
    const tipX = hub.x + Math.cos(ang) * bladeLen * pxPerM;
    const tipY = hub.y - Math.sin(ang) * bladeLen * pxPerM * 0.96;
    const rootX = hub.x + Math.cos(ang) * 1.6 * pxPerM;
    const rootY = hub.y - Math.sin(ang) * 1.6 * pxPerM * 0.96;
    ctx.beginPath();
    ctx.moveTo(hub.x, hub.y);
    ctx.lineTo(tipX, tipY);
    ctx.strokeStyle = 'rgba(248, 244, 232, 0.96)';
    ctx.lineWidth = clamp(pxPerM * 1.55, 1.3, 6.2);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rootX, rootY);
    ctx.lineTo(tipX, tipY);
    ctx.strokeStyle = 'rgba(60, 84, 92, 0.3)';
    ctx.lineWidth = clamp(pxPerM * 0.5, 0.8, 2.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tipX, tipY, Math.max(1, pxPerM * 0.72), 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.ochre;
    ctx.fill();
  }
  // nacelle
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, clamp(pxPerM * 1.7, 2, 8.5), 0, Math.PI * 2);
  ctx.fillStyle = '#f4f0e2';
  ctx.fill();
  ctx.strokeStyle = 'rgba(70, 90, 96, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, clamp(pxPerM * 0.65, 1, 3.2), 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.ochre;
  ctx.fill();
  // tiny red beacon when close
  if (hubDepth < 420) {
    const blink = Math.sin(time * 3.2 + item.k) > 0.4;
    if (blink) {
      ctx.beginPath();
      ctx.arc(hub.x, hub.y - clamp(pxPerM * 2.4, 3, 10), clamp(pxPerM * 0.55, 1.2, 3.2), 0, Math.PI * 2);
      ctx.fillStyle = '#ff7a58';
      ctx.fill();
    }
  }
}
