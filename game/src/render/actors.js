// World actors drawn with the 2.5D projector: glowing salt rings, the ochre winch truck with its
// jade drum and boom pulley, the moving recovery barge with its runway deck and approach masts,
// particles, the winch line (taut wire or sagging catenary) and the glide touchdown predictor.
// Drawables are depth-sorted every frame; the aircraft itself lives in aircraft.js.

import { DECK, PALETTE, TRUCK_SCALE } from '../config.js';
import { clamp, lerp } from '../math.js';
import { sampleCable } from '../cable.js';
import { projectPoint } from './camera.js';
import { drawAircraft } from './aircraft.js';

function makeFrame(ox, oy, oz, rx, ry, rz, ux, uy, uz, fx, fy, fz) {
  return {
    at(lx, ly, lz) {
      return {
        x: ox + rx * lx + ux * ly + fx * lz,
        y: oy + ry * lx + uy * ly + fy * lz,
        z: oz + rz * lx + uz * ly + fz * lz,
      };
    },
  };
}

function pushFace(faces, cam, pts, color, options = {}) {
  const { stroke = 'rgba(11, 24, 29, 0.32)', lineWidth = 1, bias = 0, alpha = 1 } = options;
  const proj = [];
  let depth = 0;
  for (const p of pts) {
    const q = projectPoint(cam, p.x, p.y, p.z);
    if (!q) return;
    proj.push(q);
    depth += q.depth;
  }
  faces.push({ depth: depth / proj.length + bias, proj, color, stroke, lineWidth, alpha });
}

function renderFaces(ctx, faces) {
  faces.sort((a, b) => b.depth - a.depth);
  for (const face of faces) {
    ctx.beginPath();
    ctx.moveTo(face.proj[0].x, face.proj[0].y);
    for (let i = 1; i < face.proj.length; i += 1) ctx.lineTo(face.proj[i].x, face.proj[i].y);
    ctx.closePath();
    ctx.globalAlpha = face.alpha;
    ctx.fillStyle = face.color;
    ctx.fill();
    if (face.stroke) {
      ctx.strokeStyle = face.stroke;
      ctx.lineWidth = face.lineWidth;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function addBox(faces, cam, frame, min, max, colors, options = {}) {
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  const P = (x, y, z) => frame.at(x, y, z);
  pushFace(faces, cam, [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], colors.top || '#999', options);
  pushFace(faces, cam, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], colors.front || colors.side || '#888', options);
  pushFace(faces, cam, [P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0)], colors.back || colors.side || '#777', options);
  pushFace(faces, cam, [P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1)], colors.right || colors.side || '#888', options);
  pushFace(faces, cam, [P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)], colors.left || colors.side || '#888', options);
  pushFace(faces, cam, [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], colors.bottom || '#666', options);
}

function stroke3D(ctx, cam, points, color, width, alpha = 1) {
  const proj = [];
  for (const p of points) {
    const q = projectPoint(cam, p.x, p.y, p.z);
    if (!q) return;
    proj.push(q);
  }
  ctx.beginPath();
  ctx.moveTo(proj[0].x, proj[0].y);
  for (let i = 1; i < proj.length; i += 1) ctx.lineTo(proj[i].x, proj[i].y);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Depth-sorted actors for one frame. */
export function drawActors(ctx, cam, world) {
  const items = [];
  const time = world.time;
  const aircraft = world.aircraft;

  for (const ring of world.rings) {
    if (ring.s < cam.s - 120 || ring.s > cam.s + 760) continue;
    const c = projectPoint(cam, ring.x, ring.y, ring.z);
    if (!c) continue;
    const isNext = ring === world.rings[world.ringIndex];
    if (ring.missed && ring.fade <= 0) continue;
    items.push({ depth: c.depth + 2, draw: () => drawRing(ctx, cam, ring, isNext, time, c) });
  }

  if (world.barge.active) {
    const c = projectPoint(cam, world.barge.x, world.barge.y + 2, world.barge.z);
    if (c && c.depth < 950) items.push({ depth: c.depth + 6, draw: () => drawBarge(ctx, cam, world, time) });
  }

  const truck = world.truck;
  const truckCenter = projectPoint(cam, truck.x, 2.4 * TRUCK_SCALE, truck.z);
  if (truckCenter && truckCenter.depth < 780) {
    items.push({ depth: truckCenter.depth, draw: () => drawTruck(ctx, cam, world, time, truckCenter.scale) });
  }

  for (const p of world.particles) {
    const q = projectPoint(cam, p.x, p.y, p.z);
    if (!q) continue;
    items.push({
      depth: q.depth - 0.2,
      draw: () => {
        const ratio = clamp(p.life / p.maxLife, 0, 1);
        const radius = Math.max(0.8, p.size * q.scale * 0.62);
        ctx.globalAlpha = clamp(p.alpha * ratio, 0, 1);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      },
    });
  }

  if (world.phase === 'tether' || (world.phase === 'glide' && !world.cable.snapped && world.phaseTime < 0.08)) {
    const mp = projectPoint(cam, (world.pulley.x + world.hook.x) / 2, (world.pulley.y + world.hook.y) / 2, (world.pulley.z + world.hook.z) / 2);
    if (mp) items.push({ depth: mp.depth - 1.5, draw: () => drawCable(ctx, cam, world, time) });
  }

  const planeCenter = projectPoint(cam, aircraft.x, aircraft.y, aircraft.z);
  if (planeCenter) items.push({ depth: planeCenter.depth - 3, draw: () => drawAircraft(ctx, cam, world, time) });

  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) item.draw();

  if (world.phase === 'glide' && world.barge.active) drawTouchdownMarker(ctx, cam, world);
}

function drawRing(ctx, cam, ring, isNext, time, centerProj) {
  const N = 36;
  const pts = [];
  for (let i = 0; i < N; i += 1) {
    const ang = (i / N) * Math.PI * 2;
    const x = ring.x + ring.rx * Math.cos(ang) * ring.radius;
    const y = ring.y + Math.sin(ang) * ring.radius;
    const z = ring.z + ring.rz * Math.cos(ang) * ring.radius;
    const q = projectPoint(cam, x, y, z);
    if (!q) return;
    pts.push(q);
  }
  const projCenter = centerProj;
  if (!projCenter) return;
  const scale = projCenter.scale;

  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < N; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  };

  if (ring.passed) {
    if (ring.fade > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      path();
      ctx.strokeStyle = `rgba(155, 255, 230, ${ring.fade * 0.7})`;
      ctx.lineWidth = 3 + (1 - ring.fade) * 7;
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    path();
    ctx.strokeStyle = 'rgba(242, 230, 189, 0.26)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (ring.missed) {
    if (ring.fade > 0) {
      ctx.save();
      path();
      ctx.strokeStyle = `rgba(255, 120, 92, ${ring.fade * 0.6})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  const pulse = isNext ? 1 + 0.03 * Math.sin(time * 4.6 + ring.seed) : 1;
  ctx.save();
  path();
  ctx.fillStyle = isNext ? 'rgba(70, 212, 180, 0.06)' : 'rgba(70, 212, 180, 0.035)';
  ctx.fill();

  ctx.globalCompositeOperation = 'lighter';
  path();
  ctx.strokeStyle = isNext ? 'rgba(80, 224, 190, 0.15)' : 'rgba(80, 224, 190, 0.08)';
  ctx.lineWidth = (isNext ? 11 : 7) * pulse;
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';

  path();
  ctx.strokeStyle = isNext ? 'rgba(8, 48, 46, 0.55)' : 'rgba(8, 48, 46, 0.32)';
  ctx.lineWidth = isNext ? 6.6 : 4.4;
  ctx.stroke();
  path();
  ctx.strokeStyle = isNext ? '#7df5dc' : 'rgba(104, 226, 200, 0.72)';
  ctx.lineWidth = isNext ? 3.4 : 2.2;
  ctx.stroke();
  path();
  ctx.strokeStyle = isNext ? 'rgba(230, 255, 248, 0.6)' : 'rgba(230, 255, 248, 0.22)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  if (isNext) {
    ctx.save();
    ctx.setLineDash([Math.max(4, 10 * scale * 0.9), Math.max(4, 10 * scale * 0.9)]);
    ctx.lineDashOffset = -time * 26;
    const inner = [];
    for (let i = 0; i < N; i += 1) {
      const ang = (i / N) * Math.PI * 2;
      const r = ring.radius * 0.8;
      const q = projectPoint(cam, ring.x + ring.rx * Math.cos(ang) * r, ring.y + Math.sin(ang) * r, ring.z + ring.rz * Math.cos(ang) * r);
      if (q) inner.push(q);
    }
    if (inner.length === N) {
      ctx.beginPath();
      ctx.moveTo(inner[0].x, inner[0].y);
      for (let i = 1; i < N; i += 1) ctx.lineTo(inner[i].x, inner[i].y);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(242, 190, 118, 0.62)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
    for (let k = 0; k < 8; k += 1) {
      const ang = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const r1 = ring.radius * 1.07;
      const r2 = ring.radius * 1.17;
      const a = projectPoint(cam, ring.x + ring.rx * Math.cos(ang) * r1, ring.y + Math.sin(ang) * r1, ring.z + ring.rz * Math.cos(ang) * r1);
      const b = projectPoint(cam, ring.x + ring.rx * Math.cos(ang) * r2, ring.y + Math.sin(ang) * r2, ring.z + ring.rz * Math.cos(ang) * r2);
      if (a && b) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = 'rgba(16, 42, 44, 0.5)';
        ctx.lineWidth = 4.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = k % 2 === 0 ? '#f2b05a' : '#fff0cf';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    }
    for (let sIdx = 0; sIdx < 5; sIdx += 1) {
      const t0 = sIdx / 5;
      const t1 = (sIdx + 1) / 5;
      const pA = projectPoint(cam, ring.x, lerp(ring.y, 0.1, t0), ring.z);
      const pB = projectPoint(cam, ring.x, lerp(ring.y, 0.1, t1), ring.z);
      if (!pA || !pB) continue;
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.strokeStyle = `rgba(70, 200, 172, ${0.3 * (1 - t0)})`;
      ctx.lineWidth = clamp(scale * 0.9, 1.2, 4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTruck(ctx, cam, world, time, centerScale) {
  const truck = world.truck;
  const S = TRUCK_SCALE;
  const frame = makeFrame(truck.x, 0, truck.z, truck.rx * S, 0, truck.rz * S, 0, S, 0, truck.fx * S, 0, truck.fz * S);
  const faces = [];
  const lines = [];
  const pxScale = centerScale || 5;

  const shadow = projectPoint(cam, truck.x, 0.08, truck.z);
  if (shadow) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = '#3c4845';
    ctx.beginPath();
    ctx.ellipse(shadow.x + shadow.scale * 0.7, shadow.y + shadow.scale * 0.2, shadow.scale * 7.6, shadow.scale * 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const camRightDot = cam.rx * truck.rx + cam.rz * truck.rz;
  const nearSide = camRightDot >= 0 ? 1 : -1;
  const wheelOrder = nearSide === 1 ? [-1, 1] : [1, -1];
  for (const side of wheelOrder) {
    for (const wz of [2.72, -0.45, -3.12]) {
      const cx = side * 1.84;
      addBox(faces, cam, frame, [cx - 0.3, 0.06, wz - 0.76], [cx + 0.3, 1.52, wz + 0.76], {
        top: '#2c373b',
        bottom: '#141d20',
        left: '#222c30',
        right: '#263135',
        front: '#1e282c',
        back: '#1a2428',
      });
      const xo = cx + side * 0.32;
      const rim = [];
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        rim.push(frame.at(xo, 0.8 + Math.cos(a) * 0.52, wz + Math.sin(a) * 0.52));
      }
      pushFace(faces, cam, rim, '#44545a', { stroke: 'rgba(10,18,22,0.5)' });
      const hub = [];
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2 + truck.wheelSpin;
        hub.push(frame.at(xo + side * 0.02, 0.8 + Math.cos(a) * 0.24, wz + Math.sin(a) * 0.24));
      }
      pushFace(faces, cam, hub, PALETTE.ochreBright, { stroke: 'rgba(46,28,12,0.5)' });
    }
  }

  addBox(faces, cam, frame, [-1.5, 0.55, -4.5], [1.5, 1.55, 4.25], {
    top: '#44565c',
    bottom: '#182327',
    left: '#2c3c42',
    right: '#314148',
    front: '#28383e',
    back: '#243338',
  });

  addBox(faces, cam, frame, [-1.64, 1.55, 1.55], [1.64, 3.35, 4.15], {
    top: '#f0b66b',
    bottom: '#6a4629',
    left: '#d98f42',
    right: '#c27632',
    front: '#e09a4c',
    back: '#b06e33',
  });
  addBox(faces, cam, frame, [-1.32, 3.35, 2.05], [1.32, 3.72, 3.55], {
    top: '#f6cf8c',
    bottom: '#6a4629',
    left: '#e6a659',
    right: '#cf8740',
    front: '#eab066',
    back: '#b8783a',
  });
  pushFace(faces, cam, [frame.at(-1.12, 2.36, 1.53), frame.at(1.12, 2.36, 1.53), frame.at(1.12, 3.12, 1.53), frame.at(-1.12, 3.12, 1.53)], '#1b343d', { stroke: 'rgba(130,206,200,0.35)', bias: -0.18 });
  pushFace(faces, cam, [frame.at(-0.95, 2.92, 1.52), frame.at(-0.5, 3.02, 1.52), frame.at(-0.72, 2.44, 1.52), frame.at(-1.08, 2.42, 1.52)], 'rgba(140, 214, 208, 0.28)', { stroke: null, bias: -0.22 });
  pushFace(faces, cam, [frame.at(-1.34, 2.24, 4.17), frame.at(1.34, 2.24, 4.17), frame.at(1.22, 3.12, 4.17), frame.at(-1.22, 3.12, 4.17)], '#18313a', { stroke: 'rgba(120,200,196,0.35)', bias: -0.15 });
  for (const side of [-1, 1]) {
    const x = side * 1.655;
    pushFace(faces, cam, [frame.at(x, 2.24, 2.5), frame.at(x, 2.24, 3.86), frame.at(x, 3.1, 3.74), frame.at(x, 3.1, 2.58)], '#1a333c', { stroke: 'rgba(120,200,196,0.25)', bias: -0.12 });
    pushFace(faces, cam, [frame.at(x, 1.78, 1.6), frame.at(x, 1.78, 4.12), frame.at(x, 2.2, 4.12), frame.at(x, 2.2, 1.6)], PALETTE.jade, { stroke: null, bias: -0.1 });
  }
  addBox(faces, cam, frame, [-1.58, 0.86, 4.05], [1.58, 1.66, 4.46], {
    top: '#5c6e75',
    bottom: '#1b272b',
    left: '#3d4d53',
    right: '#42535a',
    front: '#4f6168',
    back: '#2c3b40',
  });
  for (const side of [-1, 1]) {
    pushFace(faces, cam, [frame.at(side * 1.42 - 0.26, 1.28, 4.47), frame.at(side * 1.42 + 0.26, 1.28, 4.47), frame.at(side * 1.42 + 0.26, 1.6, 4.47), frame.at(side * 1.42 - 0.26, 1.6, 4.47)], '#fff0c4', { stroke: 'rgba(210,150,60,0.6)', bias: -0.2 });
  }

  addBox(faces, cam, frame, [-1.62, 0.55, -4.5], [1.62, 1.78, -0.85], {
    top: '#8b6b49',
    bottom: '#3f3024',
    left: '#a07a4f',
    right: '#8c693f',
    front: '#96724a',
    back: '#7b5b3a',
  });
  for (const side of [-1, 1]) {
    addBox(faces, cam, frame, [Math.min(side * 1.5, side * 1.64), 1.78, -4.42], [Math.max(side * 1.5, side * 1.64), 2.35, -0.95], {
      top: '#f0c47e',
      bottom: '#6a4a2e',
      left: '#d99a50',
      right: '#c4863f',
      front: '#d99a50',
      back: '#b57639',
    });
    pushFace(faces, cam, [frame.at(side * 1.65, 1.95, -4.25), frame.at(side * 1.65, 1.95, -1.15), frame.at(side * 1.65, 2.16, -1.15), frame.at(side * 1.65, 2.16, -4.25)], PALETTE.jade, { stroke: null, bias: -0.1 });
  }

  const drum = { y: 2.62, z: -2.3, r: 1.34, hw: 1.4, seg: 14 };
  for (let i = 0; i < drum.seg; i += 1) {
    const a0 = (i / drum.seg) * Math.PI * 2;
    const a1 = ((i + 1) / drum.seg) * Math.PI * 2;
    const p1 = frame.at(-drum.hw, drum.y + Math.cos(a0) * drum.r, drum.z + Math.sin(a0) * drum.r);
    const p2 = frame.at(drum.hw, drum.y + Math.cos(a0) * drum.r, drum.z + Math.sin(a0) * drum.r);
    const p3 = frame.at(drum.hw, drum.y + Math.cos(a1) * drum.r, drum.z + Math.sin(a1) * drum.r);
    const p4 = frame.at(-drum.hw, drum.y + Math.cos(a1) * drum.r, drum.z + Math.sin(a1) * drum.r);
    const striped = Math.sin(i * 1.9 + truck.drumSpin * 5) > 0.2;
    pushFace(faces, cam, [p1, p2, p3, p4], striped ? '#3aa28f' : '#267a6e', { stroke: 'rgba(10,26,26,0.45)' });
  }
  for (const side of [-1, 1]) {
    const x = side * (drum.hw + 0.14);
    const cap = [];
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      cap.push(frame.at(x, drum.y + Math.cos(a) * (drum.r + 0.12), drum.z + Math.sin(a) * (drum.r + 0.12)));
    }
    pushFace(faces, cam, cap, '#4a5d63', { stroke: 'rgba(10,20,24,0.55)' });
    const inner = [];
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      inner.push(frame.at(x + side * 0.02, drum.y + Math.cos(a) * 1.02, drum.z + Math.sin(a) * 1.02));
    }
    pushFace(faces, cam, inner, '#c9d2cf', { stroke: 'rgba(40,54,58,0.5)' });
    const boss = [];
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      boss.push(frame.at(x + side * 0.05, drum.y + Math.cos(a) * 0.42, drum.z + Math.sin(a) * 0.42));
    }
    pushFace(faces, cam, boss, PALETTE.ochreBright, { stroke: 'rgba(70,40,10,0.55)' });
  }

  for (const side of [-1, 1]) {
    lines.push({ pts: [frame.at(side * 1.2, 1.78, -1.05), frame.at(side * 0.36, 5.35, -3.15)], color: '#62767d', width: 5.2 });
    lines.push({ pts: [frame.at(side * 1.36, 1.78, 0.15), frame.at(side * 0.32, 5.02, -2.55)], color: '#4f6269', width: 3.4 });
    lines.push({ pts: [frame.at(side * 1.6, 1.3, -1.5), frame.at(side * 2.2, 0.1, -1.95)], color: '#4f6269', width: 3.6 });
    lines.push({ pts: [frame.at(side * 1.6, 1.3, 0.55), frame.at(side * 2.15, 0.1, 0.35)], color: '#4f6269', width: 3.2 });
    lines.push({ pts: [frame.at(side * 1.42, 3.3, 1.35), frame.at(side * 1.42, 4.55, 1.25)], color: '#3c4d53', width: 3.2 });
  }
  lines.push({ pts: [frame.at(-0.36, 5.35, -3.15), frame.at(0.36, 5.35, -3.15)], color: '#4f6269', width: 4.6 });
  lines.push({ pts: [frame.at(0, 3.72, 2.85), frame.at(0, 5.35, 2.85)], color: '#3c4d53', width: 2 });

  const tailProj = [-1.2, 1.2].map((lx) => projectPoint(cam, ...Object.values(frame.at(lx, 1.62, -4.52))));
  const beacon = projectPoint(cam, ...Object.values(frame.at(0, 4.02, 2.82)));
  const flagA = projectPoint(cam, ...Object.values(frame.at(0, 5.33, 2.85)));
  const flagB = projectPoint(cam, ...Object.values(frame.at(0.95, 5.12 + Math.sin(time * 6) * 0.12, 2.8)));
  const flagC = projectPoint(cam, ...Object.values(frame.at(0, 4.98, 2.87)));

  renderFaces(ctx, faces);

  const lineWidthFactor = clamp(pxScale * 0.16, 0.7, 2.2);
  for (const line of lines) {
    stroke3D(ctx, cam, line.pts, 'rgba(12, 24, 28, 0.35)', clamp(line.width * lineWidthFactor + 2.2, 2.4, 9), 0.8);
    stroke3D(ctx, cam, line.pts, line.color, clamp(line.width * lineWidthFactor, 1.6, 7), 0.96);
  }
  const pulley = world.pulley;
  const sheavePts = [];
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    sheavePts.push(projectPoint(cam, pulley.x, pulley.y + Math.cos(a) * 0.66, pulley.z + Math.sin(a) * 0.66));
  }
  if (sheavePts.every(Boolean)) {
    ctx.beginPath();
    ctx.moveTo(sheavePts[0].x, sheavePts[0].y);
    for (let i = 1; i < 14; i += 1) ctx.lineTo(sheavePts[i].x, sheavePts[i].y);
    ctx.closePath();
    const hub = projectPoint(cam, pulley.x, pulley.y, pulley.z);
    if (hub) {
      ctx.fillStyle = 'rgba(18, 32, 37, 0.8)';
      ctx.fill();
      ctx.strokeStyle = PALETTE.ochreBright;
      ctx.lineWidth = clamp(hub.scale * 1.1, 1.8, 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, clamp(hub.scale * 0.62, 1.4, 5), 0, Math.PI * 2);
      ctx.fillStyle = '#42555b';
      ctx.fill();
      if (world.cable.status === 'overload' && world.phase === 'tether') {
        const glow = 0.5 + 0.4 * Math.sin(time * 22);
        ctx.beginPath();
        ctx.arc(hub.x, hub.y, clamp(hub.scale * 3.6, 7, 30), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 128, 84, ${0.2 + glow * 0.22})`;
        ctx.fill();
      }
    }
  }
  for (const tl of tailProj) {
    if (!tl) continue;
    ctx.beginPath();
    ctx.arc(tl.x, tl.y, clamp(tl.scale * 0.24, 1.3, 4.5), 0, Math.PI * 2);
    ctx.fillStyle = '#ff7458';
    ctx.fill();
  }
  if (beacon && Math.sin(time * 5.4) > 0.2) {
    ctx.beginPath();
    ctx.arc(beacon.x, beacon.y, clamp(beacon.scale * 0.5, 1.6, 5.5), 0, Math.PI * 2);
    ctx.fillStyle = '#ff9a68';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(beacon.x, beacon.y, clamp(beacon.scale * 1.5, 3, 15), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 150, 100, 0.22)';
    ctx.fill();
  }
  if (flagA && flagB && flagC) {
    ctx.beginPath();
    ctx.moveTo(flagA.x, flagA.y);
    ctx.lineTo(flagB.x, flagB.y);
    ctx.lineTo(flagC.x, flagC.y);
    ctx.closePath();
    ctx.fillStyle = PALETTE.hudJade;
    ctx.fill();
  }
}

function drawBarge(ctx, cam, world, time) {
  const barge = world.barge;
  const deckY = barge.y;
  const halfL = DECK.halfLength + 4;
  const halfW = DECK.halfWidth + 3.6;
  const frame = makeFrame(barge.x, 0, barge.z, barge.rx, 0, barge.rz, 0, 1, 0, barge.fx, 0, barge.fz);
  const faces = [];

  // long foam wake on the brine behind the stern
  for (let k = 0; k < 10; k += 1) {
    const u0 = -halfL - k * 8.5;
    const u1 = -halfL - (k + 1) * 8.5 - 1;
    const w0 = halfW * (0.86 + k * 0.075);
    const w1 = halfW * (0.86 + (k + 1) * 0.075);
    const pts = [frame.at(-w0, 0.18, u0), frame.at(w0, 0.18, u0), frame.at(w1, 0.18, u1), frame.at(-w1, 0.18, u1)];
    pushFace(faces, cam, pts, k % 3 === 0 ? '#eaf6ef' : k % 3 === 1 ? '#b7e4d8' : '#7cc0b0', { stroke: null, alpha: 0.58 - k * 0.048 });
  }
  for (const side of [-1, 1]) {
    const pts = [
      frame.at(side * halfW * 0.95, 0.2, -halfL + 2),
      frame.at(side * (halfW + 3.2), 0.2, -halfL - 22),
      frame.at(side * (halfW + 7.5), 0.2, -halfL - 72),
      frame.at(side * (halfW + 1.2), 0.2, -halfL - 76),
    ];
    pushFace(faces, cam, pts, '#e3f3ec', { stroke: null, alpha: 0.36 });
  }

  // hull (ochre barge with a dark waterline band)
  addBox(faces, cam, frame, [-halfW, 0.25, -halfL], [halfW, deckY, halfL], {
    top: '#bdb6a1',
    bottom: '#3f2a1d',
    left: '#9c643f',
    right: '#885534',
    front: '#a86b45',
    back: '#7f4e32',
  });
  // hull shadow skirt & waterline
  const camRightDot = cam.rx * barge.rx + cam.rz * barge.rz;
  const sideSign = camRightDot >= 0 ? 1 : -1;
  const xs = sideSign * (halfW + 0.04);
  pushFace(faces, cam, [frame.at(xs, 0.3, -halfL + 1), frame.at(xs, 0.3, halfL - 1), frame.at(xs, 0.95, halfL - 1), frame.at(xs, 0.95, -halfL + 1)], '#4d3828', { stroke: null, bias: -0.16 });
  pushFace(faces, cam, [frame.at(xs, deckY - 1.5, -halfL + 2), frame.at(xs, deckY - 1.5, halfL - 2), frame.at(xs, deckY - 0.95, halfL - 2), frame.at(xs, deckY - 0.95, -halfL + 2)], PALETTE.jade, { stroke: null, bias: -0.2 });
  pushFace(faces, cam, [frame.at(xs, deckY - 0.82, -halfL + 2), frame.at(xs, deckY - 0.82, halfL - 2), frame.at(xs, deckY - 0.5, halfL - 2), frame.at(xs, deckY - 0.5, -halfL + 2)], PALETTE.ochreBright, { stroke: null, bias: -0.21 });
  // deck number blocks on the hull side
  for (let u = -36; u <= 36; u += 24) {
    pushFace(faces, cam, [frame.at(xs, deckY - 1.28, u), frame.at(xs, deckY - 1.28, u + 12), frame.at(xs, deckY - 0.14, u + 12), frame.at(xs, deckY - 0.14, u)], '#efe4c8', { stroke: null, bias: -0.22, alpha: 0.9 });
  }

  // deck surface overlay
  const deckBias = -0.35;
  const deckQuad = (x0, x1, u0, u1, color, alpha = 1) =>
    pushFace(faces, cam, [frame.at(x0, deckY + 0.04, u0), frame.at(x1, deckY + 0.04, u0), frame.at(x1, deckY + 0.04, u1), frame.at(x0, deckY + 0.04, u1)], color, { stroke: null, bias: deckBias, alpha });
  deckQuad(-halfW + 0.7, halfW - 0.7, -halfL + 0.8, halfL - 0.8, '#ada691');
  deckQuad(-halfW + 1.1, -halfW + 2.3, -halfL + 3, halfL - 3, PALETTE.jade);
  deckQuad(halfW - 2.3, halfW - 1.1, -halfL + 3, halfL - 3, PALETTE.jade);
  deckQuad(-halfW + 2.3, -halfW + 2.75, -halfL + 3, halfL - 3, '#f3ecd7');
  deckQuad(halfW - 2.75, halfW - 2.3, -halfL + 3, halfL - 3, '#f3ecd7');
  const runwayHalf = DECK.halfWidth * world.spec.deckWidthFactor * 0.84;
  for (const side of [-1, 1]) {
    deckQuad(side * runwayHalf - 0.26, side * runwayHalf + 0.26, -halfL + 9, halfL - 16, '#f8f2df');
  }
  // centreline dashes
  for (let u = -halfL + 16; u < halfL - 24; u += 16) {
    if (Math.abs(u + 4) < 16) continue;
    deckQuad(-0.7, 0.7, u, u + 8.5, '#f8f2df');
  }
  // threshold piano keys at the stern
  for (let i = -3; i <= 3; i += 1) {
    const x = i * (runwayHalf / 3.7);
    deckQuad(x - 0.58, x + 0.58, -halfL + 6.5, -halfL + 13.5, '#f8f2df');
  }
  // touchdown zone chevrons & final target box
  for (const uc of [-46, -32, -20]) {
    deckQuad(-5.2, -3.5, uc, uc + 6.5, '#f2b05a');
    deckQuad(3.5, 5.2, uc, uc + 6.5, '#f2b05a');
    deckQuad(-1.7, -0.35, uc + 2.2, uc + 7.8, 'rgba(242,176,90,0.8)');
    deckQuad(0.35, 1.7, uc + 2.2, uc + 7.8, 'rgba(242,176,90,0.8)');
  }
  // big ochre target box around the touchdown point
  deckQuad(-runwayHalf + 1.4, runwayHalf - 1.4, -3.4, -2.5, '#f2b05a');
  deckQuad(-runwayHalf + 1.4, runwayHalf - 1.4, 2.5, 3.4, '#f2b05a');
  deckQuad(-runwayHalf + 1.4, -runwayHalf + 2.3, -3.4, 3.4, '#f2b05a');
  deckQuad(runwayHalf - 2.3, runwayHalf - 1.4, -3.4, 3.4, '#f2b05a');

  // arrestor posts along the runway edge
  for (const u of [-56, -30, -4, 22, 48]) {
    for (const side of [-1, 1]) {
      const x = side * (runwayHalf + 1.5);
      addBox(faces, cam, frame, [x - 0.3, deckY, u - 0.3], [x + 0.3, deckY + 2.3, u + 0.3], {
        top: PALETTE.hudJade,
        bottom: '#5a3a26',
        left: PALETTE.ochre,
        right: '#b87434',
        front: PALETTE.ochre,
        back: '#9c6330',
      });
    }
  }
  // bow cabin on the port side
  const cabX0 = -halfW + 1.4;
  const cabX1 = -halfW + 10.4;
  const cabZ0 = halfL - 27;
  const cabZ1 = halfL - 2.5;
  addBox(faces, cam, frame, [cabX0, deckY, cabZ0], [cabX1, deckY + 5.6, cabZ1], {
    top: '#f4d08c',
    bottom: '#6c492c',
    left: '#e0aa62',
    right: '#cf9650',
    front: '#e7b46c',
    back: '#a36b36',
  });
  // cabin windows (side facing camera and stern-facing front)
  pushFace(faces, cam, [frame.at(cabX0 - 0.04, deckY + 2.7, cabZ0 + 3), frame.at(cabX0 - 0.04, deckY + 2.7, cabZ1 - 3), frame.at(cabX0 - 0.04, deckY + 4.2, cabZ1 - 3.6), frame.at(cabX0 - 0.04, deckY + 4.2, cabZ0 + 3.6)], '#18323b', { stroke: 'rgba(130,206,200,0.4)', bias: -0.25 });
  pushFace(faces, cam, [frame.at(cabX0 + 1.2, deckY + 2.9, cabZ0 - 0.04), frame.at(cabX1 - 1.2, deckY + 2.9, cabZ0 - 0.04), frame.at(cabX1 - 1.2, deckY + 4.4, cabZ0 - 0.04), frame.at(cabX0 + 1.2, deckY + 4.4, cabZ0 - 0.04)], '#18323b', { stroke: 'rgba(130,206,200,0.4)', bias: -0.25 });
  pushFace(faces, cam, [frame.at(cabX0 - 0.05, deckY + 0.7, cabZ0 + 1.5), frame.at(cabX0 - 0.05, deckY + 0.7, cabZ1 - 1.5), frame.at(cabX0 - 0.05, deckY + 1.25, cabZ1 - 1.5), frame.at(cabX0 - 0.05, deckY + 1.25, cabZ0 + 1.5)], PALETTE.jade, { stroke: null, bias: -0.22 });
  // stern approach light masts (tall jade lanterns that read from far out on the glide)
  for (const side of [-1, 1]) {
    const mx = side * (halfW - 2.4);
    const mzBase = -halfL + 4;
    const base = frame.at(mx, deckY, mzBase);
    const top = frame.at(mx, deckY + 8.2, mzBase);
    stroke3D(ctx, cam, [base, top], '#7b8f94', 2.2, 0.95);
    stroke3D(ctx, cam, [frame.at(mx - side * 1.6, deckY + 7.4, mzBase), frame.at(mx + side * 1.6, deckY + 7.4, mzBase)], '#7b8f94', 1.8, 0.95);
    const lampA = projectPoint(cam, ...Object.values(frame.at(mx, deckY + 8.4, mzBase)));
    const lampB = projectPoint(cam, ...Object.values(frame.at(mx - side * 1.6, deckY + 7.6, mzBase)));
    const lampC = projectPoint(cam, ...Object.values(frame.at(mx + side * 1.6, deckY + 7.6, mzBase)));
    const blink = 0.55 + 0.45 * Math.sin(time * 5.2 + (side > 0 ? 0 : 1.4));
    for (const [lamp, color] of [[lampA, `rgba(120, 245, 214, ${0.55 + blink * 0.4})`], [lampB, 'rgba(255, 240, 210, 0.85)'], [lampC, 'rgba(255, 240, 210, 0.85)']]) {
      if (!lamp) continue;
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, clamp(lamp.scale * 0.62, 1.6, 5.2), 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (color.startsWith('rgba(120')) {
        ctx.beginPath();
        ctx.arc(lamp.x, lamp.y, clamp(lamp.scale * 2.2, 4, 16), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(110, 240, 210, ${0.18 * blink})`;
        ctx.fill();
      }
    }
  }

  renderFaces(ctx, faces);

  // deck edge landing lights
  for (let u = -halfL + 10; u <= halfL - 16; u += 18) {
    for (const side of [-1, 1]) {
      const lamp = frame.at(side * (halfW - 3.1), deckY + 0.3, u);
      const q = projectPoint(cam, lamp.x, lamp.y, lamp.z);
      if (!q) continue;
      const pulse = 0.6 + 0.4 * Math.sin(time * 4 + u * 0.08);
      ctx.beginPath();
      ctx.arc(q.x, q.y, clamp(q.scale * 0.55, 1.4, 4.6), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(120, 240, 212, ${0.55 + pulse * 0.35})`;
      ctx.fill();
    }
  }
  // mast, radar and beacon above the cabin
  const mastBase = frame.at((cabX0 + cabX1) / 2, deckY + 5.6, (cabZ0 + cabZ1) / 2);
  const mastTop = frame.at((cabX0 + cabX1) / 2, deckY + 10.4, (cabZ0 + cabZ1) / 2);
  stroke3D(ctx, cam, [mastBase, mastTop], '#3a4a50', 2.6, 0.95);
  stroke3D(ctx, cam, [frame.at((cabX0 + cabX1) / 2 - 2, deckY + 8.8, (cabZ0 + cabZ1) / 2), frame.at((cabX0 + cabX1) / 2 + 2, deckY + 8.8, (cabZ0 + cabZ1) / 2)], '#3a4a50', 2.2, 0.95);
  const topProj = projectPoint(cam, mastTop.x, mastTop.y, mastTop.z);
  if (topProj) {
    ctx.beginPath();
    ctx.arc(topProj.x, topProj.y, clamp(topProj.scale * 0.5, 1.5, 5), 0, Math.PI * 2);
    ctx.fillStyle = Math.sin(time * 4.2) > 0 ? '#ff8b62' : 'rgba(255,139,98,0.3)';
    ctx.fill();
  }
  // bow flag & foam
  const flagTop = projectPoint(cam, ...Object.values(frame.at(cabX1 - 1.5, deckY + 7.4, cabZ0 + 2)));
  const flagMid = projectPoint(cam, ...Object.values(frame.at(cabX1 - 0.3, deckY + 6.95 + Math.sin(time * 5.5) * 0.15, cabZ0 + 2)));
  const flagBot = projectPoint(cam, ...Object.values(frame.at(cabX1 - 1.5, deckY + 6.5, cabZ0 + 2)));
  if (flagTop && flagMid && flagBot) {
    ctx.beginPath();
    ctx.moveTo(flagTop.x, flagTop.y);
    ctx.lineTo(flagMid.x, flagMid.y);
    ctx.lineTo(flagBot.x, flagBot.y);
    ctx.closePath();
    ctx.fillStyle = PALETTE.jade;
    ctx.fill();
  }
  const bowA = projectPoint(cam, ...Object.values(frame.at(-halfW, 0.2, halfL + 2)));
  const bowB = projectPoint(cam, ...Object.values(frame.at(halfW, 0.2, halfL + 2)));
  const bowC = projectPoint(cam, ...Object.values(frame.at(halfW + 4.5, 0.16, halfL + 17)));
  const bowD = projectPoint(cam, ...Object.values(frame.at(-halfW - 4.5, 0.16, halfL + 17)));
  if (bowA && bowB && bowC && bowD) {
    ctx.beginPath();
    ctx.moveTo(bowA.x, bowA.y);
    ctx.lineTo(bowB.x, bowB.y);
    ctx.lineTo(bowC.x, bowC.y);
    ctx.lineTo(bowD.x, bowD.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(232, 246, 238, 0.5)';
    ctx.fill();
  }
}

function drawCable(ctx, cam, world, time) {
  const pts = sampleCable(world.pulley, world.hook, world.cable.tension, world.spec, time, []);
  const proj = [];
  for (const p of pts) {
    const q = projectPoint(cam, p.x, p.y, p.z);
    if (!q) continue;
    proj.push(q);
  }
  if (proj.length < 2) return;
  const status = world.cable.status;
  let core = world.line.tint || '#e9e6d4';
  let glow = 'rgba(95, 224, 192, 0.38)';
  if (status === 'overload') {
    core = '#ffb08a';
    glow = 'rgba(255, 110, 76, 0.55)';
  } else if (status === 'caution') {
    core = '#ffe1b0';
    glow = 'rgba(242, 176, 90, 0.42)';
  } else if (status === 'slack') {
    core = '#cfd8cf';
    glow = 'rgba(200, 220, 214, 0.16)';
  }
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(proj[0].x, proj[0].y);
    for (let i = 1; i < proj.length; i += 1) ctx.lineTo(proj[i].x, proj[i].y);
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  trace();
  ctx.strokeStyle = glow;
  ctx.lineWidth = status === 'overload' ? 15 : 10;
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  trace();
  ctx.strokeStyle = status === 'overload' ? 'rgba(58, 16, 10, 0.72)' : 'rgba(10, 28, 32, 0.62)';
  ctx.lineWidth = status === 'overload' ? 6.2 : 5.2;
  ctx.stroke();
  trace();
  ctx.strokeStyle = core;
  ctx.lineWidth = status === 'overload' ? 3.6 : 3.1;
  ctx.stroke();
  trace();
  ctx.strokeStyle = 'rgba(255, 255, 245, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (status === 'overload') {
    for (let i = 2; i < proj.length - 1; i += 2) {
      const p = proj[i];
      ctx.beginPath();
      ctx.moveTo(p.x - 5, p.y + Math.sin(time * 60 + i) * 3);
      ctx.lineTo(p.x + 5, p.y - Math.sin(time * 60 + i) * 3);
      ctx.strokeStyle = 'rgba(255, 190, 150, 0.68)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTouchdownMarker(ctx, cam, world) {
  const a = world.aircraft;
  const barge = world.barge;
  const t = Math.max(0.1, (a.y - (barge.y + 1.1)) / Math.max(a.descentRate, 0.4));
  const px = a.x + a.vx * t;
  const pz = a.z + a.vz * t;
  const dx = px - barge.x;
  const dz = pz - barge.z;
  const u = dx * barge.fx + dz * barge.fz;
  const w = dx * barge.rx + dz * barge.rz;
  const halfLen = DECK.halfLength;
  const halfWid = DECK.halfWidth * world.spec.deckWidthFactor;
  const onDeck = u >= -halfLen - 4 && u <= halfLen + 6 && Math.abs(w) <= halfWid + 1;
  const color = onDeck ? '#7ef5d7' : '#ffab66';
  const q = projectPoint(cam, px, 0.4, pz);
  if (q) {
    const r = clamp(q.scale * 2.4, 6, 26);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y - r);
    ctx.lineTo(q.x + r, q.y);
    ctx.lineTo(q.x, q.y + r);
    ctx.lineTo(q.x - r, q.y);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(q.x - r * 0.55, q.y);
    ctx.lineTo(q.x + r * 0.55, q.y);
    ctx.moveTo(q.x, q.y - r * 0.55);
    ctx.lineTo(q.x, q.y + r * 0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(q.x, q.y, r * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }
  const shadow = projectPoint(cam, a.x, 0.3, a.z);
  if (shadow && q) {
    ctx.save();
    ctx.setLineDash([6, 7]);
    ctx.strokeStyle = onDeck ? 'rgba(126, 245, 215, 0.45)' : 'rgba(255, 171, 102, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(shadow.x, shadow.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
    ctx.restore();
  }
}
