// Winch line tension: the heart of WINCHWING. Line load grows with airspeed, with shorter
// payout, with hard swings and with reeling in; paying line out vents it. Holding tension over
// the redline for longer than the aircraft's overload grace parts the cable.

import { TENSION } from './config.js';
import { clamp, damp } from './math.js';

export function createCableState(initial = 32) {
  return {
    tension: initial,
    target: initial,
    overload: 0,
    status: 'taut',
    snapped: false,
    snapFlash: 0,
    peak: initial,
    sweetSeconds: 0,
    surgeSeconds: 0,
    overloadSeconds: 0,
    ventFlash: 0,
  };
}

/** Which band of the gauge the needle is in. */
export function cableStatus(tension, spec) {
  if (tension >= spec.redline) return 'overload';
  if (tension >= TENSION.caution) return 'caution';
  if (tension >= TENSION.sweetLow) return 'sweet';
  if (tension < TENSION.slackBelow) return 'slack';
  return 'taut';
}

/**
 * Advance line tension for one step. Returns 'snap' on the step the line parts, else null.
 * `controls` carries the pilot's reel (-1 payout .. +1 reel in) and surge flag.
 */
export function updateCable(cable, spec, aircraft, controls, dt, time) {
  const reelInput = clamp(controls.reel, -1, 1);
  let reelEff = reelInput;
  if (controls.surge) reelEff = reelInput !== 0 ? reelInput * spec.surgeMult : 0.7 * spec.surgeMult;

  const speedLoad = clamp(aircraft.airspeed / TENSION.refSpeed, 0.22, 1.95);
  const lengthFactor = Math.pow(TENSION.refLength / Math.max(aircraft.L, 36), TENSION.lengthExponent);
  const coreLoad = TENSION.speedLoad * speedLoad * speedLoad * lengthFactor * spec.tensionScale;
  const gust = spec.gustAmp * (0.62 * Math.sin(time * 1.37 + spec.pulseSeed) + 0.38 * Math.sin(time * 2.9 + spec.pulseSeed * 1.7));
  const extras =
    reelEff * TENSION.reelLoad +
    (controls.surge ? TENSION.surgeLoad : 0) +
    Math.abs(clamp(controls.steer, -1, 1)) * TENSION.steerLoad * speedLoad;

  const rawTarget = TENSION.base + coreLoad + spec.windLoad + gust * spec.shock + extras * spec.shock;
  const target = Math.max(4, rawTarget);
  cable.target = target;
  cable.tension = damp(cable.tension, target, 4.6, dt);
  cable.peak = Math.max(cable.peak, cable.tension);

  if (cable.tension > spec.redline) {
    cable.overload += dt;
    cable.overloadSeconds += dt;
  } else {
    cable.overload = Math.max(0, cable.overload - dt * 2.1);
  }
  // A violent spike snaps the line almost at once.
  if (cable.tension > spec.redline * 1.16) {
    cable.overload = Math.max(cable.overload, spec.redlineGrace);
  }

  cable.status = cableStatus(cable.tension, spec);
  if (cable.status === 'sweet') cable.sweetSeconds += dt;
  if (controls.surge) cable.surgeSeconds += dt;
  if (cable.status === 'overload') cable.snapFlash = Math.min(1, cable.snapFlash + dt * 4);
  else cable.snapFlash = Math.max(0, cable.snapFlash - dt * 3);

  if (!cable.snapped && cable.overload >= spec.redlineGrace) return 'snap';
  return null;
}

/**
 * World-space points of the line from winch pulley to aircraft tail hook. High tension draws a
 * straight glowing wire; low tension lets it sag into a catenary with a lazy side sway.
 */
export function sampleCable(pulley, hook, tension, spec, time, out = []) {
  out.length = 0;
  const segments = 14;
  const slack = clamp((TENSION.sweetLow - tension) / TENSION.sweetLow, 0, 1);
  const sag = slack * 9 + slack * slack * 7;
  const overload = tension > spec.redline ? 1 : 0;
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const bell = 4 * t * (1 - t);
    const x = pulley.x + (hook.x - pulley.x) * t + Math.sin(time * 2.0 + t * 5.5) * slack * 1.6 * bell;
    const z = pulley.z + (hook.z - pulley.z) * t + Math.cos(time * 1.7 + t * 4.2) * slack * 1.2 * bell;
    const y = pulley.y + (hook.y - pulley.y) * t - sag * bell + (overload ? Math.sin(time * 58 + i * 2.1) * 0.12 * bell : 0);
    out.push({ x, y, z });
  }
  return out;
}
