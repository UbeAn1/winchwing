// One live sortie: the truck, the captive aircraft, the winch line, the salt rings, the recovery
// barge and every particle and event between them. step(dt, controls) advances fixed steps and
// never touches the DOM; the renderer, audio and debrief only read the state this world keeps.

import { DECK, SCORING } from './config.js';
import { clamp, deg, angleDelta, damp } from './math.js';
import { createRandom } from './random.js';
import { resolveSpec } from './fleet.js';
import { createRoute } from './route.js';
import { createTruck, updateTruck, pulleyPosition, wheelPosition, truckLocal } from './truck.js';
import {
  createAircraftState,
  launchAircraft,
  stepTetherFlight,
  enterGlide,
  stepGlideFlight,
  elevationForLength,
} from './aircraft.js';
import { createCableState, updateCable } from './cable.js';
import { createBarge, launchBarge, updateBarge, bargeLocal } from './barge.js';
import { buildRings, activeRingIndex, countRingsPassed } from './rings.js';

const MAX_PARTICLES = 180;
const START_PLANE_S = 34;

export function createWorld(setup) {
  const spec = resolveSpec(setup);
  const sortie = spec.sortie;
  const route = createRoute(sortie.terrain.seed, 5600);
  const aircraft = createAircraftState(spec);
  const e0 = elevationForLength(spec.startL, spec);
  const startBack = spec.startL * Math.cos(e0);
  const truck = createTruck(route, START_PLANE_S + startBack, spec);
  launchAircraft(aircraft, spec, truck);
  const cable = createCableState(34);
  const barge = createBarge(route, spec);
  const rings = buildRings(route, sortie, spec, START_PLANE_S);
  const rng = createRandom(sortie.terrain.seed * 977 + Math.round(spec.startL * 13) + 7);

  const world = {
    setup,
    spec,
    sortie,
    wind: spec.wind,
    airframe: spec.airframe,
    line: spec.line,
    route,
    truck,
    aircraft,
    cable,
    barge,
    rings,
    phase: 'tether',
    time: 0,
    phaseTime: 0,
    tetherElapsed: 0,
    glideElapsed: 0,
    ringIndex: 0,
    ringsPassed: 0,
    chain: 0,
    bestChain: 0,
    bullsEye: 0,
    maxAlt: aircraft.y,
    releaseCause: null,
    landingMetrics: null,
    landingQuality: null,
    landingLocal: null,
    landed: false,
    ditchReason: null,
    scoreParts: { rings: 0, bonus: 0, release: 0, landing: 0 },
    rawScore: 0,
    finished: false,
    finishDelay: 1.35,
    shake: 0,
    events: [],
    particles: [],
    dustTimer: 0.1,
    sparkTimer: 0,
    pulley: { x: 0, y: 0, z: 0 },
    hook: { x: 0, y: 0, z: 0 },
    toast: null,
    seed: sortie.terrain.seed,
    rng,
  };

  updatePulley(world);
  return world;
}

export function updatePulley(world) {
  pulleyPosition(world.truck, world.pulley);
  const a = world.aircraft;
  world.hook.x = a.x;
  world.hook.y = a.y - 0.55;
  world.hook.z = a.z;
}

function rand(world, a, b) {
  return a + (b - a) * world.rng();
}

function spawnParticle(world, particle) {
  if (world.particles.length >= MAX_PARTICLES) world.particles.shift();
  particle.life = particle.life || 1;
  particle.maxLife = particle.life;
  particle.alpha = particle.alpha ?? 0.5;
  particle.gravity = particle.gravity ?? 0;
  particle.drag = particle.drag ?? 0.6;
  particle.grow = particle.grow ?? 0;
  world.particles.push(particle);
}

function spawnDust(world) {
  const truck = world.truck;
  const wind = world.wind;
  const pos = wheelPosition(truck, rngSide(world), {});
  const p = {
    kind: 'dust',
    x: pos.x + rand(world, -0.6, 0.6),
    y: 0.3 + rand(world, 0, 0.4),
    z: pos.z + rand(world, -0.6, 0.6),
    vx: -truck.fx * rand(world, 1.5, 4.0) + rand(world, -1.2, 1.2) + wind.windX * 0.35,
    vy: rand(world, 0.5, 1.6),
    vz: -truck.fz * rand(world, 1.5, 4.0) + rand(world, -1.2, 1.2),
    size: rand(world, 1.7, 3.1),
    color: world.rng() > 0.35 ? '#f3ead6' : '#dfcba6',
    alpha: 0.4 + wind.dust * 0.16,
    life: rand(world, 1.0, 1.9),
    grow: 3.1,
  };
  spawnParticle(world, p);
}

function rngSide(world) {
  return world.rng() > 0.5 ? 1 : -1;
}

function spawnRingBurst(world, ring) {
  for (let i = 0; i < 14; i += 1) {
    const ang = (i / 14) * Math.PI * 2 + rand(world, -0.2, 0.2);
    const speed = rand(world, 2.5, 7.5);
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    spawnParticle(world, {
      kind: 'spark',
      x: ring.x + ring.rx * c * ring.radius,
      y: ring.y + s * ring.radius,
      z: ring.z + ring.rz * c * ring.radius,
      vx: ring.rx * c * speed + rand(world, -1, 1),
      vy: s * speed + rand(world, -0.5, 1.5),
      vz: ring.rz * c * speed + rand(world, -1, 1),
      size: rand(world, 0.35, 0.85),
      color: i % 3 === 0 ? '#f6efd9' : '#72efd2',
      alpha: 0.9,
      life: rand(world, 0.45, 0.9),
      gravity: 1.8,
      drag: 1.4,
      grow: -0.3,
    });
  }
}

function spawnSparks(world, count, x, y, z, hot = true) {
  for (let i = 0; i < count; i += 1) {
    spawnParticle(world, {
      kind: 'spark',
      x,
      y,
      z,
      vx: rand(world, -7, 7),
      vy: rand(world, 0.5, 7),
      vz: rand(world, -7, 7),
      size: rand(world, 0.3, 0.8),
      color: hot ? (i % 2 ? '#ffb45c' : '#ffe2a8') : '#ffe9c4',
      alpha: 1,
      life: rand(world, 0.35, 0.85),
      gravity: 7.5,
      drag: 0.7,
      grow: -0.4,
    });
  }
}

function spawnLandingDust(world, local) {
  const barge = world.barge;
  for (let i = 0; i < 16; i += 1) {
    const u = local.u + rand(world, -5, 5);
    const w = local.w + rand(world, -4, 4);
    const x = barge.x + barge.fx * u + barge.rx * w;
    const z = barge.z + barge.fz * u + barge.rz * w;
    spawnParticle(world, {
      kind: 'dust',
      x,
      y: barge.y + 0.4,
      z,
      vx: barge.rx * rand(world, -4, 4) + barge.fx * rand(world, -2, 2),
      vy: rand(world, 0.4, 1.8),
      vz: barge.rz * rand(world, -4, 4) + barge.fz * rand(world, -2, 2),
      size: rand(world, 1.0, 2.1),
      color: world.rng() > 0.4 ? '#f2ecd8' : '#d7cfb8',
      alpha: 0.5,
      life: rand(world, 0.7, 1.4),
      grow: 2.6,
    });
  }
}

function spawnCrashBurst(world, x, y, z) {
  for (let i = 0; i < 26; i += 1) {
    spawnParticle(world, {
      kind: i % 4 === 0 ? 'smoke' : 'dust',
      x: x + rand(world, -1.5, 1.5),
      y: y + rand(world, 0.2, 1.2),
      z: z + rand(world, -1.5, 1.5),
      vx: rand(world, -8, 8),
      vy: rand(world, 1.2, 6.5),
      vz: rand(world, -8, 8),
      size: rand(world, 1.0, 2.6),
      color: i % 4 === 0 ? '#5c564d' : i % 3 === 0 ? '#e6c48a' : '#f1ead8',
      alpha: i % 4 === 0 ? 0.55 : 0.6,
      life: rand(world, 0.8, 1.9),
      grow: i % 4 === 0 ? 3.0 : 2.2,
    });
  }
  spawnSparks(world, 12, x, y + 0.5, z, true);
}

function updateParticles(world, dt) {
  const list = world.particles;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    const drag = Math.exp(-p.drag * dt);
    p.vx *= drag;
    p.vz *= drag;
    p.vy = p.vy * drag - p.gravity * dt;
    p.x += p.vx * dt;
    p.y = Math.max(0.1, p.y + p.vy * dt);
    p.z += p.vz * dt;
    p.size = Math.max(0.12, p.size + p.grow * dt);
  }
}

function passRing(world, ring, dist) {
  const cable = world.cable;
  const sweet = cable.status === 'sweet';
  world.chain += 1;
  world.bestChain = Math.max(world.bestChain, world.chain);
  const ringPts = SCORING.ringBase * world.chain;
  let bonus = 0;
  const bullsEye = dist < SCORING.bullsEyeRadius;
  if (bullsEye) {
    bonus += SCORING.bullsEyeBonus;
    world.bullsEye += 1;
  }
  if (sweet) bonus += SCORING.sweetRingBonus;
  world.scoreParts.rings += ringPts;
  world.scoreParts.bonus += bonus;
  world.ringsPassed += 1;
  ring.passed = true;
  ring.centerDist = dist;
  ring.fade = 1;
  world.events.push({
    type: 'ring',
    index: ring.index,
    chain: world.chain,
    points: ringPts + bonus,
    bullsEye,
    sweet,
  });
  world.toast = {
    text: `RING ${ring.index + 1} · CHAIN x${world.chain}`,
    sub: `+${ringPts + bonus}${bullsEye ? ' · DEAD CENTRE' : ''}${sweet ? ' · JADE BAND' : ''}`,
    time: 1.7,
    tone: 'jade',
  };
  spawnRingBurst(world, ring);
  world.shake = Math.min(1, world.shake + 0.18);
}

function missRing(world, ring) {
  ring.missed = true;
  ring.fade = 1;
  world.chain = 0;
  world.events.push({ type: 'miss', index: ring.index });
  world.toast = { text: `RING ${ring.index + 1} MISSED`, sub: 'CHAIN BROKEN', time: 1.5, tone: 'ochre' };
}

function resolveRingTargets(world) {
  const rings = world.rings;
  const aircraft = world.aircraft;
  const route = world.route;
  const planeS = world.truck.s - aircraft.alongBack;
  const p = route.pos(planeS);
  const r = route.right(planeS);
  const latCoord = (aircraft.x - p.x) * r.x + (aircraft.z - p.z) * r.z;
  let guard = 0;
  // Rings are tubes aligned with the haul road: pass when crossing the ring's station within its
  // radius; miss once the aircraft is well past the station without threading it.
  while (world.ringIndex < rings.length && guard < 4) {
    guard += 1;
    const ring = rings[world.ringIndex];
    const alongDiff = planeS - ring.s;
    const radial = Math.hypot(latCoord - ring.lateral, aircraft.y - ring.y);
    if (Math.abs(alongDiff) <= 16 && radial <= ring.passRadius) {
      passRing(world, ring, radial);
      world.ringIndex += 1;
      continue;
    }
    if (alongDiff > 30) {
      missRing(world, ring);
      world.ringIndex += 1;
      continue;
    }
    break;
  }
}

function releaseLine(world, cause) {
  const aircraft = world.aircraft;
  const cable = world.cable;
  const spec = world.spec;
  world.releaseCause = cause;
  world.phase = 'glide';
  world.phaseTime = 0;
  const planeS = world.truck.s - aircraft.alongBack;
  if (cause === 'snap') {
    cable.snapped = true;
    cable.snapFlash = 1;
    world.events.push({ type: 'snap' });
    world.toast = { text: 'CABLE SNAP', sub: 'LINE PARTED — GLIDE TO THE BARGE', time: 2.2, tone: 'red' };
    spawnSparks(world, 26, world.pulley.x, world.pulley.y, world.pulley.z, true);
    world.shake = 1;
  } else {
    cable.snapped = false;
    world.events.push({ type: 'release', cause });
    if (cause === 'clean') {
      world.scoreParts.release = SCORING.cleanReleaseBonus;
      world.toast = { text: 'CLEAN RELEASE', sub: `+${SCORING.cleanReleaseBonus} · GLIDE TO THE BARGE`, time: 2.2, tone: 'jade' };
    } else if (cause === 'incomplete') {
      world.toast = { text: 'LINE RELEASED', sub: 'SOME RINGS MISSED — GLIDE TO THE BARGE', time: 2.0, tone: 'ochre' };
    } else {
      world.toast = { text: 'LINE SHEARED', sub: 'WINCH WINDOW CLOSED — GLIDE TO THE BARGE', time: 2.2, tone: 'ochre' };
    }
    spawnSparks(world, 8, world.hook.x, world.hook.y, world.hook.z, false);
    world.shake = Math.min(1, world.shake + 0.3);
  }
  enterGlide(aircraft, spec);
  launchBarge(world.barge, world.route, spec, world.sortie, planeS, aircraft.y, world.time);
}

function landOnBarge(world, metrics) {
  const aircraft = world.aircraft;
  const spec = world.spec;
  let quality = 'rough';
  if (metrics.alignDeg <= 7 && Math.abs(metrics.lateral) <= 3.8 && metrics.descent <= 4.3 && metrics.speed >= 28 && metrics.speed <= 44) {
    quality = 'feather';
  } else if (metrics.alignDeg <= 12 && Math.abs(metrics.lateral) <= 6.2 && metrics.descent <= 6.2) {
    quality = 'good';
  }
  world.phase = 'landed';
  world.phaseTime = 0;
  world.landed = true;
  world.landingQuality = quality;
  world.landingMetrics = metrics;
  world.scoreParts.landing =
    quality === 'feather' ? SCORING.landingFeather : quality === 'good' ? SCORING.landingGood : SCORING.landingRough;
  const local = bargeLocal(world.barge, aircraft.x, aircraft.z);
  world.landingLocal = { u: clamp(local.u, -DECK.halfLength, DECK.halfLength), w: clamp(local.w, -7, 7) };
  world.events.push({ type: 'landing', quality, metrics });
  world.toast = {
    text: quality === 'feather' ? 'FEATHER DECK' : quality === 'good' ? 'ON DECK' : 'HARD SETDOWN',
    sub: `+${world.scoreParts.landing} · BERTHED ON BARGE`,
    time: 2.0,
    tone: quality === 'feather' ? 'jade' : 'ochre',
  };
  spawnLandingDust(world, local);
  world.shake = quality === 'feather' ? 0.3 : 0.65;
  spec.lastLanding = quality;
}

function ditch(world, reason, metrics = null) {
  const aircraft = world.aircraft;
  world.phase = 'ditched';
  world.phaseTime = 0;
  world.landed = false;
  world.ditchReason = reason;
  world.landingQuality = 'ditch';
  world.landingMetrics = metrics;
  world.events.push({ type: 'crash', reason });
  world.toast = { text: 'DITCHED', sub: reason, time: 2.4, tone: 'red' };
  spawnCrashBurst(world, aircraft.x, Math.max(0.6, aircraft.y), aircraft.z);
  world.shake = 1;
  aircraft.descentRate = 0;
}

function checkDeck(world) {
  const aircraft = world.aircraft;
  const barge = world.barge;
  const spec = world.spec;
  if (!barge.active) return;
  const local = bargeLocal(barge, aircraft.x, aircraft.z);
  const halfLen = DECK.halfLength;
  const halfWid = DECK.halfWidth * spec.deckWidthFactor;
  const deckTop = barge.y;
  const overDeck = local.u >= -halfLen && local.u <= halfLen + 8 && Math.abs(local.w) <= halfWid + 2.5;
  if (aircraft.y <= deckTop + DECK.touchdownProbe && overDeck) {
    // Alignment is judged on the ground track, so a crosswind crab is not held against the pilot.
    const track = Math.hypot(aircraft.vx, aircraft.vz) > 2 ? Math.atan2(aircraft.vx, aircraft.vz) : aircraft.heading;
    const alignDeg = Math.abs(deg(angleDelta(track, barge.heading)));
    const metrics = {
      alignDeg,
      descent: aircraft.descentRate,
      lateral: local.w,
      speed: aircraft.airspeed,
      u: local.u,
      gearDown: aircraft.gearDown,
    };
    let fail = null;
    if (!aircraft.gearDown) fail = 'GEAR WAS UP — PRESS G';
    else if (alignDeg > spec.alignLimit) fail = 'MISALIGNED WITH THE DECK';
    else if (Math.abs(local.w) > halfWid) fail = 'OFF THE DECK EDGE';
    else if (aircraft.descentRate > spec.descentLimit) fail = 'HARD IMPACT ON DECK';
    else if (aircraft.airspeed > 54) fail = 'TOO FAST FOR THE DECK';
    else if (aircraft.airspeed < 20) fail = 'STALLED ONTO THE DECK';
    if (fail) ditch(world, fail, metrics);
    else landOnBarge(world, metrics);
    return;
  }
  if (aircraft.y <= DECK.crashAltitude) {
    ditch(world, 'TOUCHED THE SALT PAN SHORT OF THE BARGE');
  }
}

function updatePhaseEnd(world, dt) {
  world.phaseTime += dt;
  const aircraft = world.aircraft;
  const barge = world.barge;
  if (world.phase === 'landed' && world.landingLocal) {
    const u = world.landingLocal.u;
    const w = world.landingLocal.w;
    aircraft.x = barge.x + barge.fx * u + barge.rx * w;
    aircraft.z = barge.z + barge.fz * u + barge.rz * w;
    aircraft.y = barge.y;
    aircraft.heading = barge.heading;
    aircraft.bank = damp(aircraft.bank, 0, 6, dt);
    aircraft.pitch = damp(aircraft.pitch, 0.03, 4, dt);
    aircraft.airspeed = damp(aircraft.airspeed, barge.speed, 1.6, dt);
    aircraft.groundSpeed = barge.speed;
    aircraft.verticalSpeed = 0;
    aircraft.vx = barge.fx * barge.speed;
    aircraft.vz = barge.fz * barge.speed;
    aircraft.propSpin += aircraft.airspeed * 0.06 * dt;
  } else if (world.phase === 'ditched') {
    aircraft.bank = damp(aircraft.bank, 0, 5, dt);
    aircraft.pitch = damp(aircraft.pitch, -0.08, 4, dt);
    aircraft.airspeed = damp(aircraft.airspeed, 0, 3, dt);
    aircraft.y = Math.max(0.6, aircraft.y);
    aircraft.x += aircraft.vx * dt * Math.exp(-4 * dt);
    aircraft.z += aircraft.vz * dt * Math.exp(-4 * dt);
  }
  if (world.phaseTime >= world.finishDelay && !world.finished) {
    world.finished = true;
    world.events.push({ type: 'finish' });
  }
}

/** Advance the sortie by one fixed step. `controls` = { steer, reel, surge, gearToggle }. */
export function stepWorld(world, dt, controls = {}) {
  const spec = world.spec;
  const aircraft = world.aircraft;
  world.time += dt;
  world.phaseTime += 0;
  if (world.toast) {
    world.toast.time -= dt;
    if (world.toast.time <= 0) world.toast = null;
  }
  world.shake = Math.max(0, world.shake - dt * 2.4);

  if (controls.gearToggle) {
    aircraft.gearDown = !aircraft.gearDown;
    world.events.push({ type: 'gear', down: aircraft.gearDown });
  }

  let reelEff = clamp(controls.reel || 0, -1, 1);
  if (controls.surge) reelEff = reelEff !== 0 ? reelEff * spec.surgeMult : 0.7 * spec.surgeMult;
  updateTruck(world.truck, world.route, dt, { reelEff, surge: Boolean(controls.surge), time: world.time });

  if (world.phase === 'tether') {
    stepTetherFlight(aircraft, spec, world.truck, controls, dt);
    world.tetherElapsed += dt;
    world.maxAlt = Math.max(world.maxAlt, aircraft.y);
    const snap = updateCable(world.cable, spec, aircraft, controls, dt, world.time);
    if (snap) {
      releaseLine(world, 'snap');
    } else {
      resolveRingTargets(world);
      const allResolved = world.ringIndex >= world.rings.length;
      if (allResolved) {
        releaseLine(world, world.ringsPassed === world.rings.length ? 'clean' : 'incomplete');
      } else if (world.tetherElapsed >= world.sortie.tetherTime) {
        releaseLine(world, 'timeout');
      }
    }
    // Overload sparks at the pulley while the needle is in the red.
    if (world.cable.status === 'overload' && world.phase === 'tether') {
      world.sparkTimer -= dt;
      if (world.sparkTimer <= 0) {
        world.sparkTimer = 0.07;
        spawnSparks(world, 2, world.pulley.x, world.pulley.y, world.pulley.z, true);
      }
    }
  } else if (world.phase === 'glide') {
    stepGlideFlight(aircraft, spec, controls, dt);
    world.glideElapsed += dt;
    updateBarge(world.barge, world.route, dt, world.time);
    checkDeck(world);
  } else {
    updateBarge(world.barge, world.route, dt, world.time);
    updatePhaseEnd(world, dt);
  }

  if (world.phase !== 'tether') updatePhaseEndIfNeeded(world, dt);

  // Salt dust behind the truck while it is rolling.
  if (world.phase === 'tether' || world.phase === 'glide' || (world.phase === 'ditched' && world.phaseTime < 0.6)) {
    world.dustTimer -= dt;
    if (world.dustTimer <= 0) {
      spawnDust(world);
      world.dustTimer = 0.075 / (0.75 + world.wind.dust * 0.5);
    }
  }

  updatePulley(world);
  updateParticles(world, dt);
  updateRingsFade(world, dt);
  return world;
}

function updatePhaseEndIfNeeded(world, dt) {
  // phaseTime for glide is tracked so the freeze frame on touchdown reads naturally; the finish
  // timer only starts once the aircraft is landed or ditched.
  if (world.phase === 'glide') {
    world.phaseTime += dt;
  } else if (world.phase === 'tether') {
    world.phaseTime += dt;
  }
}

function updateRingsFade(world, dt) {
  for (const ring of world.rings) {
    if (ring.fade > 0) ring.fade = Math.max(0, ring.fade - dt * 0.9);
  }
}

export function takeEvents(world) {
  if (world.events.length === 0) return [];
  const events = world.events.slice();
  world.events.length = 0;
  return events;
}

/** Raw result record consumed by scoring.js. */
export function collectResult(world) {
  const parts = world.scoreParts;
  const rawScore = parts.rings + parts.bonus + parts.release + parts.landing;
  return {
    landed: world.landed,
    ditchReason: world.ditchReason,
    landingQuality: world.landingQuality,
    landingMetrics: world.landingMetrics,
    ringsPassed: world.ringsPassed,
    ringTotal: world.rings.length,
    bestChain: world.bestChain,
    bullsEye: world.bullsEye,
    sweetSeconds: world.cable.sweetSeconds,
    surgeSeconds: world.cable.surgeSeconds,
    overloadSeconds: world.cable.overloadSeconds,
    maxTension: world.cable.peak,
    maxAlt: world.maxAlt,
    releaseCause: world.releaseCause || 'timeout',
    scoreParts: { ...parts },
    rawScore,
    tetherElapsed: world.tetherElapsed,
    glideElapsed: world.glideElapsed,
    totalTime: world.time,
    flightKey: world.setup.flightKey || null,
    flightNumber: world.setup.flightNumber ?? 0,
  };
}

export function nextRing(world) {
  const idx = activeRingIndex(world.rings, world.ringIndex);
  return idx >= 0 ? world.rings[idx] : null;
}

export { countRingsPassed };
