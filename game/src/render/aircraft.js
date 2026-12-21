// The winchwing aircraft, modelled in 3D and painted with the scene projector: a low-wing, twin-fin
// salt-pan racer with a lofted fuselage, glass canopy, jade wingtip bands, ochre winglets and
// twin canted tail fins, plus landing gear, a windmilling propeller and the tail hook that carries
// the winch line. Faces are depth-sorted per frame so the airframe reads from every bank angle.

import { PALETTE } from '../config.js';
import { clamp, lerp } from '../math.js';
import { projectPoint } from './camera.js';

const SHAPES = {
  slim: { len: 7.9, span: 5.05, chord: 2.3, tailSpan: 1.78, tailChord: 1.0, bodyW: 0.9, bodyH: 1.0, cowlW: 0.62, cowlH: 0.68, wingY: -0.22, wingZ: -0.3, tipBand: 0.8, finH: 0.94, finCant: 0.3, propR: 1.5 },
  standard: { len: 8.5, span: 5.8, chord: 2.6, tailSpan: 2.04, tailChord: 1.1, bodyW: 1.02, bodyH: 1.12, cowlW: 0.72, cowlH: 0.8, wingY: -0.24, wingZ: -0.26, tipBand: 0.94, finH: 1.08, finCant: 0.36, propR: 1.68 },
  broad: { len: 8.9, span: 6.5, chord: 2.86, tailSpan: 2.3, tailChord: 1.2, bodyW: 1.12, bodyH: 1.2, cowlW: 0.82, cowlH: 0.9, wingY: -0.26, wingZ: -0.22, tipBand: 1.06, finH: 1.2, finCant: 0.4, propR: 1.86 },
};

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
  const { stroke = 'rgba(14, 32, 36, 0.34)', lineWidth = 1, bias = 0 } = options;
  const proj = [];
  let depth = 0;
  for (const p of pts) {
    const q = projectPoint(cam, p.x, p.y, p.z);
    if (!q) return;
    proj.push(q);
    depth += q.depth;
  }
  faces.push({ depth: depth / proj.length + bias, proj, color, stroke, lineWidth });
}

function renderFaces(ctx, faces) {
  faces.sort((a, b) => b.depth - a.depth);
  for (const face of faces) {
    ctx.beginPath();
    ctx.moveTo(face.proj[0].x, face.proj[0].y);
    for (let i = 1; i < face.proj.length; i += 1) ctx.lineTo(face.proj[i].x, face.proj[i].y);
    ctx.closePath();
    ctx.fillStyle = face.color;
    ctx.fill();
    if (face.stroke) {
      ctx.strokeStyle = face.stroke;
      ctx.lineWidth = face.lineWidth;
      ctx.stroke();
    }
  }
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

function sectionPoints(frame, z, yc, w, h) {
  const hw = w / 2;
  const hh = h / 2;
  return [
    frame.at(0, yc + hh, z),
    frame.at(hw * 0.86, yc + hh * 0.52, z),
    frame.at(hw, yc - hh * 0.4, z),
    frame.at(0, yc - hh, z),
    frame.at(-hw, yc - hh * 0.4, z),
    frame.at(-hw * 0.86, yc + hh * 0.52, z),
  ];
}

/** Draw the aircraft, its ground shadow and any snapped line stub. */
export function drawAircraft(ctx, cam, world, time) {
  const a = world.aircraft;
  const colors = world.airframe.colors;
  const dims = SHAPES[world.airframe.shape] || SHAPES.standard;
  const h = a.heading;
  const len = dims.len;

  // ground shadow
  const shadow = projectPoint(cam, a.x, 0.1, a.z);
  if (shadow) {
    const shade = clamp(0.27 - a.y * 0.0023, 0.05, 0.27);
    ctx.save();
    ctx.globalAlpha = shade;
    ctx.fillStyle = '#36423f';
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, Math.max(8, dims.span * 0.86 * shadow.scale), Math.max(2.5, dims.span * 0.26 * shadow.scale), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // orientation frame: yaw, pitch, bank
  const r0 = { x: Math.cos(h), y: 0, z: -Math.sin(h) };
  const u0 = { x: 0, y: 1, z: 0 };
  const f0 = { x: Math.sin(h), y: 0, z: Math.cos(h) };
  const cp = Math.cos(a.pitch);
  const sp = Math.sin(a.pitch);
  const fP = { x: f0.x * cp + u0.x * sp, y: f0.y * cp + u0.y * sp, z: f0.z * cp + u0.z * sp };
  const uP = { x: u0.x * cp - f0.x * sp, y: u0.y * cp - f0.y * sp, z: u0.z * cp - f0.z * sp };
  const cb = Math.cos(a.bank);
  const sb = Math.sin(a.bank);
  const rB = { x: r0.x * cb - uP.x * sb, y: r0.y * cb - uP.y * sb, z: r0.z * cb - uP.z * sb };
  const uB = { x: uP.x * cb + r0.x * sb, y: uP.y * cb + r0.y * sb, z: uP.z * cb + r0.z * sb };
  const frame = makeFrame(a.x, a.y, a.z, rB.x, rB.y, rB.z, uB.x, uB.y, uB.z, fP.x, fP.y, fP.z);
  const P = (x, y, z) => frame.at(x, y, z);
  const faces = [];
  const lines = [];
  const dark = colors.ink || '#1d2f36';

  // --- lofted fuselage (six-sided sections) ---
  const stations = [
    { z: -len * 0.5, w: dims.bodyW * 0.3, h: dims.bodyH * 0.44, y: 0.26 },
    { z: -len * 0.3, w: dims.bodyW * 0.66, h: dims.bodyH * 0.68, y: 0.18 },
    { z: -len * 0.08, w: dims.bodyW * 0.92, h: dims.bodyH * 0.94, y: 0.12 },
    { z: len * 0.12, w: dims.bodyW, h: dims.bodyH, y: 0.08 },
    { z: len * 0.32, w: dims.bodyW * 0.84, h: dims.bodyH * 0.82, y: 0.02 },
    { z: len * 0.47, w: dims.cowlW, h: dims.cowlH, y: -0.04 },
  ];
  const sections = stations.map((st) => sectionPoints(frame, st.z, st.y, st.w, st.h));
  const faceColors = [colors.body, colors.body, colors.shade, '#b9bfb4', colors.shade, colors.body];
  for (let s = 0; s < sections.length - 1; s += 1) {
    const A = sections[s];
    const B = sections[s + 1];
    for (let k = 0; k < 6; k += 1) {
      const k2 = (k + 1) % 6;
      pushFace(faces, cam, [A[k], A[k2], B[k2], B[k]], faceColors[k]);
    }
    // jade cheat stripe on the upper flanks with a thin ochre pinstripe below it
    if (s >= 1) {
      for (const side of [-1, 1]) {
        const s0 = stations[s];
        const s1 = stations[s + 1];
        const x0 = side * (s0.w * 0.455 + 0.02);
        const x1 = side * (s1.w * 0.455 + 0.02);
        pushFace(
          faces,
          cam,
          [P(x0, s0.y + s0.h * 0.1, s0.z), P(x1, s1.y + s1.h * 0.1, s1.z), P(x1, s1.y + s1.h * 0.34, s1.z), P(x0, s0.y + s0.h * 0.34, s0.z)],
          colors.stripe,
          { stroke: null, bias: -0.04 },
        );
        pushFace(
          faces,
          cam,
          [P(x0, s0.y + s0.h * 0.02, s0.z), P(x1, s1.y + s1.h * 0.02, s1.z), P(x1, s1.y + s1.h * 0.08, s1.z), P(x0, s0.y + s0.h * 0.08, s0.z)],
          colors.accent,
          { stroke: null, bias: -0.04 },
        );
      }
    }
  }
  // tail cap
  pushFace(faces, cam, sections[0], colors.shade, { stroke: 'rgba(14,32,36,0.28)' });

  // --- glass canopy lofted on the spine, ahead of the wing ---
  const canBase = 0.08 + dims.bodyH * 0.44;
  const canopy = [
    { z: len * 0.0, w: dims.bodyW * 0.48, h: 0.24, y: canBase + 0.06 },
    { z: len * 0.09, w: dims.bodyW * 0.78, h: 0.62, y: canBase + 0.12 },
    { z: len * 0.22, w: dims.bodyW * 0.72, h: 0.56, y: canBase + 0.1 },
    { z: len * 0.3, w: dims.bodyW * 0.38, h: 0.18, y: canBase + 0.02 },
  ];
  const canSections = canopy.map((c) => {
    const z = c.z;
    const hw = c.w / 2;
    const hh = c.h;
    return [
      P(0, c.y + hh, z),
      P(hw * 0.82, c.y + hh * 0.4, z),
      P(hw, c.y - 0.02, z),
      P(-hw, c.y - 0.02, z),
      P(-hw * 0.82, c.y + hh * 0.4, z),
    ];
  });
  const glassTop = '#ace4dc';
  const glassSide = '#3a7e83';
  const glassDark = '#245055';
  const canCols = [glassTop, glassSide, glassDark, glassDark, glassDark];
  for (let s = 0; s < canSections.length - 1; s += 1) {
    const A = canSections[s];
    const B = canSections[s + 1];
    for (let k = 0; k < 5; k += 1) {
      const k2 = (k + 1) % 5;
      pushFace(faces, cam, [A[k], A[k2], B[k2], B[k]], canCols[k], { stroke: 'rgba(16, 44, 48, 0.4)', bias: -0.05 });
      if (s === 0) pushFace(faces, cam, [A[k2], A[k], B[k], B[k2]], canCols[k], { stroke: 'rgba(16, 44, 48, 0.3)', bias: -0.02 });
    }
  }
  // canopy glint
  pushFace(
    faces,
    cam,
    [P(-dims.bodyW * 0.2, canBase + 0.42, len * 0.13), P(-dims.bodyW * 0.04, canBase + 0.5, len * 0.13), P(-dims.bodyW * 0.02, canBase + 0.46, len * 0.24), P(-dims.bodyW * 0.18, canBase + 0.38, len * 0.24)],
    'rgba(236, 252, 248, 0.55)',
    { stroke: null, bias: -0.08 },
  );

  // --- nose cowl, spinner and propeller ---
  const cowl = stations[stations.length - 1];
  const cowlPts = sectionPoints(frame, cowl.z + 0.02, cowl.y, cowl.w, cowl.h);
  pushFace(faces, cam, cowlPts, colors.accent, { bias: -0.12 });
  const propZ = len * 0.47 + 0.36;
  const propR = dims.propR;
  const propPts = [];
  for (let i = 0; i < 18; i += 1) {
    const ang = (i / 18) * Math.PI * 2;
    propPts.push(projectPoint(cam, ...Object.values(P(Math.cos(ang) * propR, -0.04 + Math.sin(ang) * propR, propZ))));
  }
  const propValid = propPts.every(Boolean);
  const propAng = a.propSpin * 16;

  // --- low tapered wing: inboard, mid, jade tip band, ochre winglet ---
  const wSpan = dims.span;
  const chord = dims.chord;
  const wingZ = dims.wingZ;
  for (const side of [-1, 1]) {
    const rootX = side * dims.bodyW * 0.36;
    const midX = side * wSpan * 0.62;
    const tipStart = side * (wSpan - dims.tipBand);
    const tipX = side * wSpan;
    const yRoot = dims.wingY;
    const yMid = yRoot + 0.22;
    const yTip = yRoot + 0.42;
    const c0 = chord;
    const c1 = chord * 0.86;
    const c2 = chord * 0.7;
    const sweep = 0.16;
    const overlap = side * 0.12;
    // inboard panel
    addBox(
      faces,
      cam,
      frame,
      [Math.min(rootX, midX + overlap), yRoot - 0.11, wingZ - c0 * 0.42],
      [Math.max(rootX, midX + overlap), yMid + 0.08, wingZ + c0 * 0.58],
      { top: colors.body, bottom: colors.shade, left: colors.body, right: colors.body, front: colors.accent, back: colors.shade },
    );
    // jade shoulder band and ochre leading-edge flash on the inboard top
    pushFace(
      faces,
      cam,
      [
        P(Math.min(side * dims.bodyW * 0.56, midX * 0.34), yRoot + 0.16, wingZ - c0 * 0.3),
        P(Math.max(side * dims.bodyW * 0.56, midX * 0.34), yRoot + 0.23, wingZ - c0 * 0.3),
        P(Math.max(side * dims.bodyW * 0.56, midX * 0.34), yRoot + 0.23, wingZ - c0 * 0.02),
        P(Math.min(side * dims.bodyW * 0.56, midX * 0.34), yRoot + 0.16, wingZ - c0 * 0.02),
      ],
      colors.stripe,
      { stroke: null, bias: -0.07 },
    );
    pushFace(
      faces,
      cam,
      [
        P(Math.min(side * dims.bodyW * 0.5, midX * 0.92), yRoot + 0.22, wingZ + c0 * 0.38),
        P(Math.max(side * dims.bodyW * 0.5, midX * 0.92), yRoot + 0.25, wingZ + c0 * 0.38),
        P(Math.max(side * dims.bodyW * 0.5, midX * 0.92), yRoot + 0.25, wingZ + c0 * 0.58),
        P(Math.min(side * dims.bodyW * 0.5, midX * 0.92), yRoot + 0.22, wingZ + c0 * 0.58),
      ],
      colors.accent,
      { stroke: null, bias: -0.07 },
    );
    // mid panel
    addBox(
      faces,
      cam,
      frame,
      [Math.min(midX - overlap * 0.2, tipStart + overlap), yMid - 0.09, wingZ + sweep - c1 * 0.42],
      [Math.max(midX - overlap * 0.2, tipStart + overlap), yTip - 0.02, wingZ + sweep + c1 * 0.58],
      { top: colors.body, bottom: colors.shade, left: colors.body, right: colors.body, front: colors.body, back: colors.shade },
    );
    // jade inboard stripe sweeping across the mid panel's trailing half
    pushFace(
      faces,
      cam,
      [
        P(Math.min(midX, tipStart * 0.86), yMid + 0.085, wingZ + sweep - c1 * 0.34),
        P(Math.max(midX, tipStart * 0.86), yTip - 0.03, wingZ + sweep - c1 * 0.34),
        P(Math.max(midX, tipStart * 0.86), yTip - 0.03, wingZ + sweep - c1 * 0.12),
        P(Math.min(midX, tipStart * 0.86), yMid + 0.085, wingZ + sweep - c1 * 0.12),
      ],
      colors.stripe,
      { stroke: null, bias: -0.07 },
    );
    // jade tip band
    addBox(
      faces,
      cam,
      frame,
      [Math.min(tipStart - overlap * 0.2, tipX), yTip - 0.1, wingZ + sweep * 1.9 - c2 * 0.42],
      [Math.max(tipStart - overlap * 0.2, tipX), yTip + 0.07, wingZ + sweep * 1.9 + c2 * 0.58],
      { top: colors.stripe, bottom: colors.stripe, left: colors.stripe, right: colors.stripe, front: colors.accent, back: colors.stripe },
    );
    // ochre winglet fence
    addBox(
      faces,
      cam,
      frame,
      [Math.min(tipX - side * 0.02, tipX + side * 0.12), yTip, wingZ + sweep * 1.9 + c2 * 0.08],
      [Math.max(tipX - side * 0.02, tipX + side * 0.12), yTip + 0.68, wingZ + sweep * 1.9 + c2 * 0.92],
      { top: colors.accent, bottom: colors.accent, left: colors.accent, right: colors.accent, front: colors.accent, back: colors.accent },
    );
  }

  // --- tailplane with twin canted ochre fins ---
  const tailZ = -len * 0.425;
  const tailY = 0.36;
  addBox(
    faces,
    cam,
    frame,
    [-dims.tailSpan, tailY, tailZ - dims.tailChord * 0.5],
    [dims.tailSpan, tailY + 0.14, tailZ + dims.tailChord * 0.5],
    { top: colors.body, bottom: colors.shade, left: colors.body, right: colors.body, front: colors.body, back: colors.shade },
  );
  for (const side of [-1, 1]) {
    // jade tip band on tailplane
    addBox(
      faces,
      cam,
      frame,
      [Math.min(side * dims.tailSpan * 0.78, side * dims.tailSpan), tailY - 0.01, tailZ - dims.tailChord * 0.35],
      [Math.max(side * dims.tailSpan * 0.78, side * dims.tailSpan), tailY + 0.16, tailZ + dims.tailChord * 0.35],
      { top: colors.stripe, bottom: colors.stripe, left: colors.stripe, right: colors.stripe, front: colors.stripe, back: colors.stripe },
    );
    // canted fin: a slanted thin slab whose top leans outward
    const xBase = side * dims.tailSpan * 0.74;
    const xTop = xBase + side * dims.finCant;
    const t = 0.085;
    const hFin = dims.finH;
    const yBase = tailY + 0.1;
    const yTop = yBase + hFin;
    const zBaseFront = tailZ + dims.tailChord * 0.42;
    const zBaseBack = tailZ - dims.tailChord * 0.72;
    const zTopFront = zBaseFront - 0.62;
    const zTopBack = zBaseBack + 0.42;
    const B = (dx, z) => P(xBase + dx, yBase, z);
    const T = (dx, z) => P(xTop + dx, yTop, z);
    // slab faces: inner (-side), outer (+side), front, back, top
    pushFace(faces, cam, [B(-side * t, zBaseBack), B(-side * t, zBaseFront), T(-side * t, zTopFront), T(-side * t, zTopBack)], colors.accent);
    pushFace(faces, cam, [B(side * t, zBaseFront), B(side * t, zBaseBack), T(side * t, zTopBack), T(side * t, zTopFront)], '#c07c36');
    pushFace(faces, cam, [B(-side * t, zBaseFront), B(side * t, zBaseFront), T(side * t, zTopFront), T(-side * t, zTopFront)], colors.accent);
    pushFace(faces, cam, [B(side * t, zBaseBack), B(-side * t, zBaseBack), T(-side * t, zTopBack), T(side * t, zTopBack)], '#9c622e');
    pushFace(faces, cam, [T(-side * t, zTopBack), T(-side * t, zTopFront), T(side * t, zTopFront), T(side * t, zTopBack)], colors.stripe, { bias: -0.15 });
    // jade band at 55-78% height on both faces
    const mixB = (dx, z, f) => P(lerp(xBase, xTop, f) + dx, lerp(yBase, yTop, f), lerp(zBaseBack, zTopBack, f));
    const mixF = (dx, z, f) => P(lerp(xBase, xTop, f) + dx, lerp(yBase, yTop, f), lerp(zBaseFront, zTopFront, f));
    for (const faceSide of [-1, 1]) {
      pushFace(
        faces,
        cam,
        [mixB(faceSide * side * t, 0, 0.56), mixF(faceSide * side * t, 0, 0.56), mixF(faceSide * side * t, 0, 0.76), mixB(faceSide * side * t, 0, 0.76)],
        colors.stripe,
        { stroke: null, bias: -0.08 },
      );
    }
  }

  // --- landing gear ---
  if (a.gearDown) {
    for (const side of [-1, 1]) {
      lines.push({ pts: [P(side * dims.bodyW * 0.34, -0.28, 0.55), P(side * 1.05, -1.02, 0.42)], color: '#2f4248', width: 2.8 });
      const wheel = [];
      for (let i = 0; i < 10; i += 1) {
        const ang = (i / 10) * Math.PI * 2;
        wheel.push(P(side * 1.14, -1.1 + Math.cos(ang) * 0.32, 0.42 + Math.sin(ang) * 0.32));
      }
      pushFace(faces, cam, wheel, '#1c2629', { stroke: 'rgba(8,14,16,0.6)', bias: -0.4 });
      const hub = [];
      for (let i = 0; i < 8; i += 1) {
        const ang = (i / 8) * Math.PI * 2;
        hub.push(P(side * 1.18, -1.1 + Math.cos(ang) * 0.13, 0.42 + Math.sin(ang) * 0.13));
      }
      pushFace(faces, cam, hub, PALETTE.ochreBright, { stroke: null, bias: -0.45 });
    }
  }
  // antenna whip & tail hook
  lines.push({ pts: [P(0, canBase + 0.42, len * 0.06), P(0, canBase + 1.15, -len * 0.05)], color: dark, width: 1.5 });
  lines.push({ pts: [P(0, -dims.bodyH * 0.2, -len * 0.5 + 0.25), P(0, -dims.bodyH * 0.62, -len * 0.5 - 0.34)], color: '#4a5f66', width: 1.6 });

  renderFaces(ctx, faces);

  // propeller blur disc, blades and spinner
  if (propValid) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(propPts[0].x, propPts[0].y);
    for (let i = 1; i < propPts.length; i += 1) ctx.lineTo(propPts[i].x, propPts[i].y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(250, 246, 232, 0.055)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 246, 232, 0.16)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }
  const planeProj = projectPoint(cam, a.x, a.y, a.z);
  const planeScale = planeProj ? planeProj.scale : 6;
  for (let b = 0; b < 2; b += 1) {
    const ang = propAng + b * Math.PI;
    stroke3D(ctx, cam, [P(0, -0.04, propZ + 0.03), P(Math.cos(ang) * propR, -0.04 + Math.sin(ang) * propR, propZ + 0.03)], 'rgba(48, 64, 70, 0.32)', clamp(planeScale * 0.55, 1.1, 3.0), 0.6);
  }
  const spinner = projectPoint(cam, ...Object.values(P(0, -0.04, propZ + 0.16)));
  if (spinner) {
    ctx.beginPath();
    ctx.arc(spinner.x, spinner.y, clamp(spinner.scale * 0.24, 1.2, 5), 0, Math.PI * 2);
    ctx.fillStyle = '#c8823a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 36, 14, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(spinner.x - clamp(spinner.scale * 0.07, 0.4, 1.6), spinner.y - clamp(spinner.scale * 0.07, 0.4, 1.6), clamp(spinner.scale * 0.09, 0.6, 2), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 240, 208, 0.82)';
    ctx.fill();
  }
  for (const line of lines) {
    const width = clamp(planeScale * line.width * 0.2, 1.1, 4.2);
    stroke3D(ctx, cam, line.pts, 'rgba(10, 22, 26, 0.35)', width + 1.5, 0.7);
    stroke3D(ctx, cam, line.pts, line.color, width, 0.95);
  }

  // snapped line stub trailing from the tail hook
  if ((a.mode === 'glide' || world.phase === 'landed' || world.phase === 'ditched') && world.releaseCause === 'snap') {
    const stub = [];
    for (let i = 0; i <= 6; i += 1) {
      const t = i / 6;
      stub.push(P(Math.sin(time * 9 + t * 5) * 0.35 * t, -dims.bodyH * 0.66 + Math.sin(time * 7 + t * 4) * 0.28 * t, -len * 0.5 - 0.38 - t * 3.6));
    }
    stroke3D(ctx, cam, stub, '#ffd0b0', 2.4, 0.9);
  }
}
