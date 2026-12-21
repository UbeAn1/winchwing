// The recovery barge: a long flat-decked brine carrier that runs the jade canal beside the haul
// road. When the line parts, the barge is launched ahead of the aircraft at a lead that suits the
// current altitude and glide ratio, then steams on while the pilot lines up the deck.

import { DECK } from './config.js';
import { LINE_ARC } from './config.js';
import { clamp } from './math.js';

export function createBarge(route, spec) {
  return {
    active: false,
    s: 0,
    lateral: 0,
    speed: spec.bargeSpeed,
    x: 0,
    z: 0,
    heading: 0,
    y: DECK.height,
    bob: 0,
    fx: 0,
    fz: 0,
    rx: 1,
    rz: 0,
    wakeTime: 0,
    launchTime: 0,
    lead: 0,
    route,
  };
}

/** Launch the barge ahead of the aircraft so a neutral gear-down glide reaches the deck. */
export function launchBarge(barge, route, spec, sortie, planeS, alt, time) {
  const deckH = DECK.height;
  const glideSpeed = spec.cruise * LINE_ARC.glideSpeedFactor;
  const reachPerMetre = spec.glideRatio * spec.gearFactor * clamp((glideSpeed - spec.bargeSpeed) / glideSpeed, 0.45, 0.95);
  const lead = clamp((Math.max(alt, 14) - deckH) * reachPerMetre * 0.9, 55, 640);
  barge.active = true;
  barge.s = planeS + lead;
  barge.lateral = sortie.terrain.canalSide * DECK.lateral;
  barge.speed = spec.bargeSpeed;
  barge.launchTime = time;
  barge.lead = lead;
  updateBarge(barge, route, 0, time);
  return barge;
}

export function updateBarge(barge, route, dt, time) {
  if (!barge.active) return;
  barge.s += barge.speed * dt;
  const p = route.point(barge.s, barge.lateral);
  barge.x = p.x;
  barge.z = p.z;
  barge.heading = route.heading(barge.s);
  barge.fx = Math.sin(barge.heading);
  barge.fz = Math.cos(barge.heading);
  barge.rx = Math.cos(barge.heading);
  barge.rz = -Math.sin(barge.heading);
  barge.bob = Math.sin(time * 1.35 + 0.7) * 0.12;
  barge.y = DECK.height + barge.bob;
  barge.wakeTime += dt;
}

/** Aircraft position in barge coordinates: u forward along deck, w to the right of centreline. */
export function bargeLocal(barge, x, z) {
  const dx = x - barge.x;
  const dz = z - barge.z;
  return {
    u: dx * barge.fx + dz * barge.fz,
    w: dx * barge.rx + dz * barge.rz,
  };
}

/** World point at deck coordinates u, w and height offset. */
export function bargePoint(barge, u, w, lift = 0, out = {}) {
  out.x = barge.x + barge.fx * u + barge.rx * w;
  out.y = barge.y + lift;
  out.z = barge.z + barge.fz * u + barge.rz * w;
  return out;
}
