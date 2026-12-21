// Aircraft kinematics for both flight phases.
// TETHERED: the airframe is a captive winchwing behind the truck — line length L, swing azimuth
// `az` and the elevation curve together place it in the truck's local frame. Reeling in shrinks
// the arc, speeds the airframe and loads the line; paying out climbs and widens it.
// GLIDE: after the line parts, free unpowered flight with bank-to-turn steering, elevator trim
// (W/S), airbrake (Shift) and landing gear (G).

import { LINE_ARC } from './config.js';
import { clamp, damp, lerp, wrapAngle } from './math.js';

export function createAircraftState(spec) {
  return {
    mode: 'tether',
    L: spec.startL,
    az: 0,
    elevation: 0.3,
    alongBack: 0,
    lateralOffset: 0,
    alt: 0,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    heading: 0,
    speed: 0,
    airspeed: 0,
    groundSpeed: 0,
    verticalSpeed: 0,
    vLat: 0,
    bank: 0,
    pitch: 0,
    steerVis: 0,
    reelEff: 0,
    propSpin: 0,
    gearDown: false,
    trim: 0,
    brake: false,
    descentRate: 0,
    paintedSeed: 0,
  };
}

/** Elevation angle of the line for a given payout, in radians. */
export function elevationForLength(L, spec) {
  const t = clamp((L - spec.minL) / Math.max(spec.maxL - spec.minL, 1), 0, 1);
  return lerp(LINE_ARC.elevLow, LINE_ARC.elevHigh, t);
}

/** Height of the airframe above the pan for a given payout (monotonic in L). */
export function altitudeForLength(L, spec) {
  return L * Math.sin(elevationForLength(L, spec)) * spec.climbFactor;
}

/** Find the payout that puts the airframe at `alt` metres; binary search over [minL, maxL]. */
export function lengthForAltitude(alt, spec) {
  let lo = spec.minL;
  let hi = spec.maxL;
  const target = clamp(alt, altitudeForLength(lo, spec), altitudeForLength(hi, spec));
  for (let i = 0; i < 26; i += 1) {
    const mid = (lo + hi) / 2;
    if (altitudeForLength(mid, spec) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Place the aircraft from (L, az) around the truck in its local frame. */
export function placeAircraftOnLine(aircraft, spec, truck) {
  const e = elevationForLength(aircraft.L, spec);
  aircraft.elevation = e;
  aircraft.alt = altitudeForLength(aircraft.L, spec);
  const horiz = aircraft.L * Math.cos(e);
  const az = clamp(aircraft.az, -LINE_ARC.azLimit, LINE_ARC.azLimit);
  const alongBack = horiz * Math.cos(az);
  const lateral = horiz * Math.sin(az);
  const h = truck.heading;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  const rx = Math.cos(h);
  const rz = -Math.sin(h);
  aircraft.x = truck.x - fx * alongBack + rx * lateral;
  aircraft.z = truck.z - fz * alongBack + rz * lateral;
  aircraft.y = aircraft.alt;
  aircraft.alongBack = alongBack;
  aircraft.lateralOffset = lateral;
  return aircraft;
}

/** Initial placement behind the truck, flying the truck's heading. */
export function launchAircraft(aircraft, spec, truck) {
  aircraft.mode = 'tether';
  aircraft.L = spec.startL;
  aircraft.az = 0;
  aircraft.bank = 0;
  aircraft.pitch = 0;
  aircraft.gearDown = false;
  aircraft.trim = 0;
  aircraft.brake = false;
  aircraft.propSpin = 0;
  placeAircraftOnLine(aircraft, spec, truck);
  aircraft.heading = truck.heading;
  aircraft.vx = Math.sin(truck.heading) * spec.truckSpeed;
  aircraft.vz = Math.cos(truck.heading) * spec.truckSpeed;
  aircraft.vy = 0;
  aircraft.groundSpeed = spec.truckSpeed;
  aircraft.airspeed = spec.truckSpeed;
  aircraft.speed = spec.truckSpeed;
  aircraft.verticalSpeed = 0;
  aircraft.vLat = 0;
  return aircraft;
}

/** One fixed step while the winch line is attached. */
export function stepTetherFlight(aircraft, spec, truck, controls, dt) {
  const steer = clamp(controls.steer, -1, 1);
  const reelInput = clamp(controls.reel, -1, 1);
  let reelEff = reelInput;
  if (controls.surge) reelEff = reelInput !== 0 ? reelInput * spec.surgeMult : 0.7 * spec.surgeMult;
  aircraft.reelEff = reelEff;

  aircraft.L = clamp(aircraft.L - reelEff * spec.reelRate * dt, spec.minL, spec.maxL);

  const e = elevationForLength(aircraft.L, spec);
  const horiz = aircraft.L * Math.cos(e);
  const swingSpeed =
    spec.cruise * LINE_ARC.swingFactor * spec.turn * (1 + LINE_ARC.swingShortBonus * (clamp(120 / Math.max(aircraft.L, 40), 0.6, 1.8) - 1));
  const azRate = swingSpeed / Math.max(horiz, 28);
  aircraft.az = clamp(aircraft.az + steer * azRate * dt, -LINE_ARC.azLimit, LINE_ARC.azLimit);

  const prevX = aircraft.x;
  const prevZ = aircraft.z;
  const prevY = aircraft.y;
  placeAircraftOnLine(aircraft, spec, truck);

  const invDt = dt > 0 ? 1 / dt : 0;
  let rawVx = (aircraft.x - prevX) * invDt;
  let rawVz = (aircraft.z - prevZ) * invDt;
  let rawVy = (aircraft.y - prevY) * invDt;
  if (!Number.isFinite(rawVx) || Math.abs(rawVx) > 140 || Math.abs(rawVz) > 140) {
    rawVx = Math.sin(truck.heading) * spec.truckSpeed;
    rawVz = Math.cos(truck.heading) * spec.truckSpeed;
    rawVy = 0;
  }
  aircraft.vx = damp(aircraft.vx, rawVx, 34, dt);
  aircraft.vz = damp(aircraft.vz, rawVz, 34, dt);
  aircraft.vy = damp(aircraft.vy, rawVy, 22, dt);

  aircraft.groundSpeed = Math.hypot(aircraft.vx, aircraft.vz);
  if (aircraft.groundSpeed > 1.2) aircraft.heading = Math.atan2(aircraft.vx, aircraft.vz);
  aircraft.airspeed = Math.hypot(aircraft.vx - spec.windVec.x, aircraft.vz - spec.windVec.z);
  aircraft.speed = aircraft.groundSpeed;
  aircraft.verticalSpeed = aircraft.vy;

  const rightX = Math.cos(aircraft.heading);
  const rightZ = -Math.sin(aircraft.heading);
  aircraft.vLat = aircraft.vx * rightX + aircraft.vz * rightZ;

  const bankTarget = clamp(aircraft.vLat / (spec.cruise * 0.5), -1, 1) * 0.94;
  aircraft.bank = damp(aircraft.bank, bankTarget, 6.2, dt);
  const pitchTarget = clamp(aircraft.vy / 22, -0.26, 0.3);
  aircraft.pitch = damp(aircraft.pitch, pitchTarget, 4.0, dt);
  aircraft.steerVis = damp(aircraft.steerVis, steer, 8, dt);
  aircraft.propSpin += (0.7 + aircraft.airspeed * 0.24) * dt;

  return aircraft;
}

/** Cut the line and hand the airframe to the glide model with its current motion. */
export function enterGlide(aircraft, spec) {
  aircraft.mode = 'glide';
  aircraft.airspeed = clamp(aircraft.airspeed, 30, 44);
  aircraft.descentRate = clamp(aircraft.airspeed / spec.glideRatio / (aircraft.gearDown ? spec.gearFactor : 1), 1.4, 7);
  aircraft.trim = 0;
  aircraft.brake = false;
  return aircraft;
}

/** One fixed step of unpowered glide flight. */
export function stepGlideFlight(aircraft, spec, controls, dt) {
  const steer = clamp(controls.steer, -1, 1);
  const trim = clamp(controls.reel, -1, 1);
  const brake = Boolean(controls.surge);
  aircraft.trim = trim;
  aircraft.brake = brake;
  aircraft.reelEff = 0;

  aircraft.bank = damp(aircraft.bank, steer * 0.86, 4.6, dt);
  const turnRate = spec.glideTurn * (0.86 + (0.12 * aircraft.airspeed) / 40);
  aircraft.heading = wrapAngle(aircraft.heading + steer * turnRate * dt);

  const baseGlide = spec.cruise * LINE_ARC.glideSpeedFactor;
  let speedTarget = baseGlide;
  if (trim > 0) speedTarget *= lerp(1, LINE_ARC.trimSlow, trim);
  else if (trim < 0) speedTarget *= lerp(1, LINE_ARC.trimFast, -trim);
  if (brake) speedTarget *= LINE_ARC.brakeSpeed;
  if (aircraft.gearDown) speedTarget *= LINE_ARC.gearSpeed;
  aircraft.airspeed = damp(aircraft.airspeed, speedTarget, 1.25, dt);

  let sinkFactor = 1;
  if (trim > 0) sinkFactor = lerp(1, 0.6, trim);
  else if (trim < 0) sinkFactor = lerp(1, 1.42, -trim);
  if (brake) sinkFactor *= 1.32;
  const sinkTarget = clamp(
    (aircraft.airspeed / spec.glideRatio) * sinkFactor / (aircraft.gearDown ? spec.gearFactor : 1),
    0.8,
    13,
  );
  aircraft.descentRate = damp(aircraft.descentRate, sinkTarget, 3.2, dt);

  const fx = Math.sin(aircraft.heading);
  const fz = Math.cos(aircraft.heading);
  aircraft.vx = fx * aircraft.airspeed + spec.windVec.x * 0.7;
  aircraft.vz = fz * aircraft.airspeed + spec.windVec.z * 0.7;
  aircraft.x += aircraft.vx * dt;
  aircraft.z += aircraft.vz * dt;
  aircraft.y = Math.max(0, aircraft.y - aircraft.descentRate * dt);
  aircraft.vy = -aircraft.descentRate;
  aircraft.groundSpeed = Math.hypot(aircraft.vx, aircraft.vz);
  aircraft.speed = aircraft.groundSpeed;
  aircraft.verticalSpeed = -aircraft.descentRate;

  const rightX = Math.cos(aircraft.heading);
  const rightZ = -Math.sin(aircraft.heading);
  aircraft.vLat = aircraft.vx * rightX + aircraft.vz * rightZ;
  aircraft.pitch = damp(aircraft.pitch, trim * 0.16 - (brake ? 0.12 : 0), 3.2, dt);
  aircraft.steerVis = damp(aircraft.steerVis, steer, 8, dt);
  aircraft.propSpin += (0.22 + aircraft.airspeed * 0.05) * dt;
  return aircraft;
}
