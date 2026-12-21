// A deterministic autopilot used to stage screenshot scenes and keep the title card alive. It
// flies the real rules: swings toward the next salt ring with W/S payout for altitude, vents
// line load before the redline, then lines up the gliding aircraft with the moving barge deck.

import { clamp, angleDelta } from './math.js';
import { lengthForAltitude, elevationForLength } from './aircraft.js';
import { nextRing } from './world.js';
import { bargeLocal, bargePoint } from './barge.js';
import { LINE_ARC } from './config.js';

function swingSpeedFor(spec, L) {
  return (
    spec.cruise * LINE_ARC.swingFactor * spec.turn * (1 + LINE_ARC.swingShortBonus * (clamp(120 / Math.max(L, 40), 0.6, 1.8) - 1))
  );
}

function tetherPilot(world, controls) {
  const aircraft = world.aircraft;
  const spec = world.spec;
  const truck = world.truck;
  const ring = nextRing(world);
  if (!ring) return;

  const L = aircraft.L;
  const planeS = truck.s - aircraft.alongBack;
  const route = world.route;
  const routeP = route.pos(planeS);
  const routeR = route.right(planeS);
  const planeLat = (aircraft.x - routeP.x) * routeR.x + (aircraft.z - routeP.z) * routeR.z;
  const distS = Math.max(0, ring.s - planeS);
  const timeToRing = Math.max(0.25, distS / Math.max(truck.speed, 6));

  // --- lateral steering: drive the line offset to the ring's lateral offset ---
  const swingSpeed = swingSpeedFor(spec, L);
  const latRate = aircraft.vx * routeR.x + aircraft.vz * routeR.z;
  const latErr = ring.lateral - planeLat;
  const desiredLatRate = clamp(latErr / Math.max(0.35, timeToRing - 0.25), -swingSpeed * 0.92, swingSpeed * 0.92);
  let steer = clamp((desiredLatRate - latRate) / (swingSpeed * 0.42), -1, 1);
  if (aircraft.az >= LINE_ARC.azLimit - 0.01 && steer > 0) steer = 0;
  if (aircraft.az <= -LINE_ARC.azLimit + 0.01 && steer < 0) steer = 0;
  controls.steer = steer;

  // --- payout: pick the line length that lifts the airframe to the ring altitude and reaches
  // its lateral offset, blended slightly toward the following ring ---
  let targetL = Math.max(lengthForAltitude(ring.alt, spec), Math.abs(ring.lateral) / 0.7);
  const following = world.rings[world.ringIndex + 1];
  if (following) {
    const nextL = Math.max(lengthForAltitude(following.alt, spec), Math.abs(following.lateral) / 0.7);
    targetL = targetL * 0.8 + nextL * 0.2;
  }
  targetL = clamp(targetL, spec.minL + 2, spec.maxL - 2);
  const errL = targetL - L;
  let reel = -clamp(errL * 0.55, -1, 1);
  let surge = false;

  const tension = world.cable.tension;
  const margin = spec.redline - tension;
  const urgent = Math.abs(errL) > 8 && timeToRing < 3.2;
  if (urgent && margin > 16) surge = true;

  // Never let the drum overload: vent line before the redline pulls it over.
  if (margin < 10) surge = false;
  if (margin < 2) reel = -1;
  else if (margin < 7) reel = Math.min(reel, -0.5);
  else if (margin < 14 && reel > 0) reel = Math.min(reel, 0.3);
  if (urgent && errL > 6 && margin > 10) surge = true;

  controls.reel = reel;
  controls.surge = surge;

  // Hide a tiny dead-zone wobble: if ring is right ahead and only steering is needed, rest the drum.
  if (Math.abs(errL) < 1.2 && Math.abs(latErr) < 1.2) {
    controls.reel = 0;
    controls.surge = false;
  }
}

function glidePilot(world, controls) {
  const aircraft = world.aircraft;
  const spec = world.spec;
  const barge = world.barge;
  if (!barge.active) return;

  // Drop gear as soon as the line parts.
  if (!aircraft.gearDown) controls.gearToggle = true;

  const local = bargeLocal(barge, aircraft.x, aircraft.z);
  // Aim at a point on the deck centreline ahead of the aircraft's projection: far enough that
  // the aircraft rolls out aligned with the barge, and self-correcting for crosswind crab.
  const aimU = local.u + 95 + barge.speed * 1.6;
  const aim = bargePoint(barge, aimU, 0, 0, {});
  const dx = aim.x - aircraft.x;
  const dz = aim.z - aircraft.z;
  const dist = Math.hypot(barge.x - aircraft.x, barge.z - aircraft.z);
  // Compensate crosswind crab so pure pursuit does not settle downwind of the centreline.
  const windLat = spec.windVec.x * barge.rx + spec.windVec.z * barge.rz;
  const crab = Math.atan2(windLat * 0.7, Math.max(10, aircraft.airspeed));
  const desiredHeading = Math.atan2(dx, dz) - crab;
  const headingErr = angleDelta(aircraft.heading, desiredHeading);
  controls.steer = clamp(headingErr * 1.75 - aircraft.bank * 0.28, -1, 1);

  // Energy management: predict the altitude we will have when we reach the deck.
  const glideSpeed = spec.cruise * LINE_ARC.glideSpeedFactor;
  const closing = Math.max(6, aircraft.airspeed - barge.speed);
  const gearSink = glideSpeed / spec.glideRatio / (aircraft.gearDown ? spec.gearFactor : 1);
  const timeToDeck = dist / closing;
  const predictedAlt = aircraft.y - gearSink * timeToDeck;
  const wantAlt = barge.y + 1.3;
  const err = predictedAlt - wantAlt;

  if (err > 12) {
    controls.reel = -1;
    controls.surge = true;
  } else if (err > 3) {
    controls.reel = -1;
    controls.surge = false;
  } else if (err > 0.4) {
    controls.reel = -0.45;
    controls.surge = false;
  } else if (err < -2) {
    controls.reel = 1;
    controls.surge = false;
  } else if (err < -0.2) {
    controls.reel = 0.35;
    controls.surge = false;
  } else {
    controls.reel = 0;
    controls.surge = false;
  }
  // Do not dive straight into the deck while still close and high: brake chases the error.
  if (dist < 45 && err > 1.5 && err <= 3) {
    controls.surge = true;
    controls.reel = -1;
  }
}

export function autopilot(world) {
  const controls = { steer: 0, reel: 0, surge: false, gearToggle: false };
  if (world.phase === 'tether') tetherPilot(world, controls);
  else if (world.phase === 'glide') glidePilot(world, controls);
  return controls;
}

/** Tension-stress autopilot for the overload screenshot: keeps swinging and surges the drum. */
export function stressTetherPilot(world, options = {}) {
  const controls = autopilot(world);
  const spec = world.spec;
  const aircraft = world.aircraft;
  if (world.phase !== 'tether') return controls;
  const ring = nextRing(world);
  const timeToRing = ring ? Math.max(0.25, (ring.s - (world.truck.s - aircraft.alongBack)) / world.truck.speed) : 2;
  // Reel in and surge toward the ring until the needle is deep in the red for the staged beat.
  if (world.cable.tension < (options.targetTension ?? spec.redline + 6) && timeToRing > 0.4) {
    controls.reel = 1;
    controls.surge = true;
  } else if (world.cable.overload > (options.hold ?? 0.42)) {
    controls.reel = -1;
    controls.surge = false;
  }
  return controls;
}
