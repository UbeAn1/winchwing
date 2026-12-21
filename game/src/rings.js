// Salt rings: the glowing jade hoops threaded during the tethered line run. Rings are fixed in
// world space along the haul road, alternating sides and heights so the pilot must swing the
// line and pay it out or reel it in. Altitudes are mapped onto the reachable payout envelope of
// the chosen airframe and line setting, so every one of the 1,440 flights has a fair course.

import { altitudeForLength, elevationForLength } from './aircraft.js';
import { createRandom } from './random.js';
import { clamp, lerp } from './math.js';

export const LATERAL_PATTERN = [0.56, 0.66, 0.78, 0.66, 0.86, 0.68, 0.8, 0.58, 0.86, 0.7, 0.8, 0.62];
export const ALTITUDE_PATTERN = [0.22, 0.42, 0.68, 0.5, 0.82, 0.36, 0.6, 0.92, 0.44, 0.72, 0.55, 0.86];

export function buildRings(route, sortie, spec, startPlaneS) {
  const rng = createRandom(sortie.terrain.seed * 131 + Math.round(spec.startL * 7));
  const e0 = elevationForLength(spec.startL, spec);
  const latSpan = clamp(0.55 * spec.startL * Math.cos(e0), 32, 70) * sortie.lateralScale;

  const minReach = altitudeForLength(spec.minL, spec) + 2.5;
  const maxReach = altitudeForLength(spec.maxL, spec) - 2.5;
  const altStart = clamp(altitudeForLength(spec.startL, spec), minReach + 0.5, maxReach - 0.5);
  const lo = Math.max(Math.min(sortie.altLow, altStart), minReach);
  const hi = Math.max(lo + 3, Math.min(Math.max(sortie.altHigh, altStart), maxReach));

  const spacing = sortie.spacing * 1.16;
  const rings = [];
  let s = startPlaneS + 58;
  for (let i = 0; i < sortie.rings; i += 1) {
    const altFrac = ALTITUDE_PATTERN[i % ALTITUDE_PATTERN.length];
    const latFrac = LATERAL_PATTERN[i % LATERAL_PATTERN.length];
    const side = i % 2 === 0 ? 1 : -1;
    const lateral = side * latFrac * latSpan * (0.94 + rng() * 0.1);
    // The first ring sits at the starting line altitude so the opening run is fair for any
    // line setting; later rings sweep the sortie's altitude band.
    const alt = i === 0 ? altStart : lerp(lo, hi, clamp(altFrac + (rng() - 0.5) * 0.06, 0.04, 0.98));
    const radius = sortie.ringRadius * (0.94 + rng() * 0.1);
    const p = route.point(s, lateral);
    const h = route.heading(s);
    rings.push({
      index: i,
      s,
      lateral,
      alt,
      radius,
      passRadius: radius * 1.05,
      x: p.x,
      y: alt,
      z: p.z,
      rx: Math.cos(h),
      rz: -Math.sin(h),
      fx: Math.sin(h),
      fz: Math.cos(h),
      passed: false,
      missed: false,
      missS: s + 46,
      centerDist: 0,
      fade: 0,
      seed: rng() * Math.PI * 2,
    });
    s += spacing * (0.92 + rng() * 0.16);
  }
  return rings;
}

/** Which ring should be lit as the active target (-1 when the run is over). */
export function activeRingIndex(rings, current) {
  for (let i = current; i < rings.length; i += 1) {
    if (!rings[i].passed && !rings[i].missed) return i;
  }
  return -1;
}

export function countRingsPassed(rings) {
  let n = 0;
  for (const ring of rings) if (ring.passed) n += 1;
  return n;
}
