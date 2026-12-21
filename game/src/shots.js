// Staged screenshot scenes behind ?shot=play|tension|barge|debrief|title. Every scene plays the
// real rules forward from a fresh sortie world with the deterministic autopilot (or the stress
// pilot for the overload beat) and freezes on the frame that best shows that part of the game:
// the chase-view line run, a redline overload, the glide onto the moving barge, and the debrief.

import { STEP, TENSION } from './config.js';
import { angleDelta, deg } from './math.js';
import { createWorld, stepWorld, collectResult, takeEvents, nextRing } from './world.js';
import { autopilot, stressTetherPilot } from './autopilot.js';
import { SORTIES } from './sorties.js';
import { WINDS, AIRFRAMES, LINE_SETTINGS, resolveSpec, flightKey, flightNumber } from './fleet.js';
import { summarizeRun, estimatePar } from './scoring.js';
import { createEmptyProfile, applyRun, unlockedRefitIds } from './campaign.js';
import { bargeLocal } from './barge.js';

function seedProfile(options = {}) {
  const profile = createEmptyProfile();
  const { logCount = 0, stages = {}, feats = {}, cleared = {}, sorties = {} } = options;
  for (let i = 0; i < logCount; i += 1) profile.log[`seed-flight-${i}`] = true;
  Object.assign(profile.stages, stages);
  Object.assign(profile.feats, feats);
  Object.assign(profile.cleared, cleared);
  Object.assign(profile.sorties, sorties);
  profile.totals.flights = logCount;
  return profile;
}

function makeSetup(si, wi, ai, li, profile, refitsOverride = null) {
  const sortie = SORTIES[si];
  const wind = WINDS[wi];
  const airframe = AIRFRAMES[ai];
  const line = LINE_SETTINGS[li];
  const refits = refitsOverride !== null ? refitsOverride : unlockedRefitIds(profile);
  return {
    sortie,
    wind,
    airframe,
    line,
    refits,
    flightKey: flightKey(sortie.id, wind.id, airframe.id, line.id),
    flightNumber: flightNumber(si, wi, ai, li),
  };
}

function makeGameView(profile, selection) {
  return {
    selection,
    titleFocus: 0,
    boardFocus: 'sortie',
    boardActionFocus: 0,
    pauseFocus: 0,
    debriefFocus: 0,
    touchMode: false,
    muted: false,
    profile,
  };
}

function runUntil(world, pilot, predicate, maxSeconds = 260) {
  let t = 0;
  while (t < maxSeconds && !world.finished) {
    if (predicate(world)) return true;
    const controls = pilot(world);
    stepWorld(world, STEP, controls);
    if (world.events.length > 0) world.events.length = 0;
    t += STEP;
  }
  return predicate(world);
}

function ringAhead(world) {
  const ring = nextRing(world);
  if (!ring) return -1;
  return ring.s - (world.truck.s - world.aircraft.alongBack);
}

function makeFrame(screen, profile, game, world, extra = {}) {
  return {
    screen,
    profile,
    game,
    world,
    debrief: extra.debrief || null,
    ui: { hotspots: [] },
    dt: 1 / 60,
    snapCamera: true,
    previewSpec: extra.previewSpec || null,
    previewPar: extra.previewPar || 0,
  };
}

function scenePlay() {
  const profile = seedProfile({
    logCount: 2,
    stages: { 's02-a': 1 },
    cleared: {},
  });
  const selection = { sortieIdx: 0, windIdx: 0, airframeIdx: 1, lineIdx: 4 };
  const setup = makeSetup(selection.sortieIdx, selection.windIdx, selection.airframeIdx, selection.lineIdx, profile, []);
  const world = createWorld(setup);
  const reached = runUntil(
    world,
    autopilot,
    (w) => {
      if (w.phase !== 'tether') return false;
      const ring = nextRing(w);
      if (!ring) return false;
      const ahead = ringAhead(w);
      return w.ringIndex === 0 && ahead >= 26 && ahead <= 42 && w.aircraft.bank > 0.3 && w.time > 0.7;
    },
    30,
  );
  // If that beat never arrives, fall back to the opening run toward ring one.
  if (!reached) {
    const world2 = createWorld(setup);
    runUntil(world2, autopilot, (w) => w.phase === 'tether' && ringAhead(w) > 26 && ringAhead(w) < 40, 20);
    return makeFrame('play', profile, makeGameView(profile, selection), world2);
  }
  return makeFrame('play', profile, makeGameView(profile, selection), world);
}

function sceneTension() {
  const profile = seedProfile({
    logCount: 4,
    stages: { 's01-a': 2, 's01-b': 2, 's02-a': 2, 's03-a': 2 },
    feats: { firstLine: true, threader: true, cleanRelease: true },
    cleared: { s01: true },
  });
  const selection = { sortieIdx: 6, windIdx: 3, airframeIdx: 0, lineIdx: 4 };
  const setup = makeSetup(selection.sortieIdx, selection.windIdx, selection.airframeIdx, selection.lineIdx, profile, ['ferrule', 'spars', 'sheave', 'repeater']);
  const world = createWorld(setup);
  const redline = world.spec.redline;
  let best = null;
  let bestScore = -Infinity;
  const pilot = (w) => stressTetherPilot(w, { targetTension: redline + 7, hold: 0.46 });
  let t = 0;
  let cloneAt = null;
  // Step until the needle sits deep in the red with the overload timer mid-way, near a ring.
  while (t < 60 && !world.finished) {
    const controls = pilot(world);
    stepWorld(world, STEP, controls);
    if (world.events.length > 0) world.events.length = 0;
    t += STEP;
    if (
      world.phase === 'tether' &&
      world.cable.tension > redline + 3 &&
      world.cable.overload > 0.34 &&
      world.cable.overload < world.spec.redlineGrace - 0.12
    ) {
      const ahead = ringAhead(world);
      const ring = nextRing(world);
      const score = (ring ? 10 : 0) + (ahead > 20 && ahead < 110 ? 14 : 0) + Math.abs(world.aircraft.bank) * 5 + Math.min(world.chain, 6) * 0.4;
      if (score > bestScore) {
        bestScore = score;
        best = { t, elapsed: world.tetherElapsed, ringIndex: world.ringIndex, chain: world.chain, ringsPassed: world.ringsPassed, events: world.events.slice(), time: world.time };
        cloneAt = t;
      }
    }
    if (best && bestScore > 22) break;
  }
  if (best) {
    // Re-simulate deterministically up to the chosen instant so the frozen frame is exact.
    const world2 = createWorld(setup);
    let t2 = 0;
    while (t2 < best.t - STEP * 0.5 && !world2.finished) {
      const controls = pilot(world2);
      stepWorld(world2, STEP, controls);
      if (world2.events.length > 0) world2.events.length = 0;
      t2 += STEP;
    }
    return makeFrame('play', profile, makeGameView(profile, selection), world2);
  }
  return makeFrame('play', profile, makeGameView(profile, selection), world);
}

function sceneBarge() {
  const profile = seedProfile({
    logCount: 4,
    stages: { 's01-a': 2, 's01-b': 2, 's02-a': 2, 's03-a': 1 },
    feats: { firstLine: true, threader: true, cleanRelease: true, tensionPilot: true },
    cleared: { s01: true },
  });
  const selection = { sortieIdx: 5, windIdx: 1, airframeIdx: 1, lineIdx: 1 };
  const setup = makeSetup(selection.sortieIdx, selection.windIdx, selection.airframeIdx, selection.lineIdx, profile, []);
  const world = createWorld(setup);
  runUntil(
    world,
    autopilot,
    (w) => {
      if (w.phase !== 'glide' || !w.barge.active) return false;
      const a = w.aircraft;
      const b = w.barge;
      if (!a.gearDown) return false;
      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      const track = Math.hypot(a.vx, a.vz) > 2 ? Math.atan2(a.vx, a.vz) : a.heading;
      const align = Math.abs(deg(angleDelta(track, b.heading)));
      const local = bargeLocal(b, a.x, a.z);
      return dist >= 105 && dist <= 165 && a.y >= 12 && a.y <= 30 && align < 7 && Math.abs(local.w) < 5;
    },
    180,
  );
  return makeFrame('play', profile, makeGameView(profile, selection), world);
}

function sceneDebrief() {
  const preProfile = seedProfile({
    logCount: 4,
    stages: { 's02-a': 2, 's02-b': 1 },
    feats: { firstLine: true, threader: true },
    cleared: { s02: false },
    sorties: { s02: { score: 3640, rating: 'B' } },
  });
  const selection = { sortieIdx: 0, windIdx: 0, airframeIdx: 1, lineIdx: 1 };
  const setup = makeSetup(selection.sortieIdx, selection.windIdx, selection.airframeIdx, selection.lineIdx, preProfile, []);
  const world = createWorld(setup);
  runUntil(world, autopilot, () => false, 200);
  const raw = collectResult(world);
  const summary = summarizeRun(raw, setup, world.spec);
  // Run the ledger update on a copy so the staged scene is repeatable, then keep the updated profile.
  const profile = JSON.parse(JSON.stringify(preProfile));
  const unlock = applyRun(profile, summary);
  const debrief = { summary, unlock, setup, spec: world.spec, raw };
  return makeFrame('debrief', profile, makeGameView(profile, selection), world, { debrief });
}

function sceneTitle() {
  const profile = seedProfile({
    logCount: 5,
    stages: { 's01-a': 2, 's01-b': 2, 's01-c': 2, 's02-a': 2, 's02-b': 2, 's03-a': 1 },
    feats: { firstLine: true, threader: true, cleanRelease: true, featherDeck: true },
    cleared: { s01: true, s02: true },
  });
  const selection = { sortieIdx: 0, windIdx: 0, airframeIdx: 1, lineIdx: 1 };
  const setup = makeSetup(0, 0, 1, 1, profile, []);
  const world = createWorld(setup);
  runUntil(world, autopilot, (w) => w.airframe && false, 0.001);
  runUntil(world, autopilot, (w) => w.phase === 'tether' && w.time > 2.0 && ringAhead(w) > 20 && ringAhead(w) < 46, 30);
  return makeFrame('title', profile, makeGameView(profile, selection), world);
}

function attractBackdrop(profile) {
  const setup = makeSetup(0, 0, 1, 1, profile, []);
  const world = createWorld(setup);
  runUntil(world, autopilot, (w) => w.time >= 3.2, 10);
  return world;
}

function sceneBoard() {
  const profile = seedProfile({
    logCount: 5,
    stages: { 's01-a': 2, 's01-b': 1, 's02-a': 2, 's02-b': 2, 's02-c': 1, 's03-a': 1 },
    feats: { firstLine: true, threader: true, cleanRelease: true },
    cleared: { s01: true, s02: true },
    sorties: { s01: { score: 5040, rating: 'S' }, s02: { score: 4010, rating: 'A' } },
  });
  const selection = { sortieIdx: 2, windIdx: 1, airframeIdx: 0, lineIdx: 4 };
  const previewSpec = resolveSpec(makeSetup(selection.sortieIdx, selection.windIdx, selection.airframeIdx, selection.lineIdx, profile));
  const previewPar = estimatePar(previewSpec);
  const game = makeGameView(profile, selection);
  game.boardFocus = 'wind';
  return makeFrame('board', profile, game, attractBackdrop(profile), { previewSpec, previewPar });
}

function sceneHangar() {
  const profile = seedProfile({
    logCount: 6,
    stages: { 's01-a': 2, 's01-b': 2, 's01-c': 2, 's02-a': 2, 's02-b': 1, 's03-a': 1 },
    feats: { firstLine: true, threader: true, cleanRelease: true, featherDeck: true },
    cleared: { s01: true },
  });
  return makeFrame('hangar', profile, makeGameView(profile, { sortieIdx: 0, windIdx: 0, airframeIdx: 1, lineIdx: 1 }), attractBackdrop(profile));
}

function sceneFeats() {
  const profile = seedProfile({
    logCount: 6,
    stages: { 's01-a': 2, 's01-b': 2, 's01-c': 2, 's02-a': 2, 's02-b': 1, 's03-a': 1 },
    feats: { firstLine: true, threader: true, cleanRelease: true, featherDeck: true, tensionPilot: true, deadCentre: true },
    cleared: { s01: true },
  });
  return makeFrame('feats', profile, makeGameView(profile, { sortieIdx: 0, windIdx: 0, airframeIdx: 1, lineIdx: 1 }), attractBackdrop(profile));
}

function scenePause() {
  const profile = seedProfile({ logCount: 2 });
  const selection = { sortieIdx: 0, windIdx: 0, airframeIdx: 1, lineIdx: 1 };
  const setup = makeSetup(0, 0, 1, 1, profile, []);
  const world = createWorld(setup);
  runUntil(world, autopilot, (w) => w.time >= 4.6, 12);
  return makeFrame('paused', profile, makeGameView(profile, selection), world);
}

export function createShotScene(name) {
  switch (name) {
    case 'play':
    case 'cover':
      return scenePlay();
    case 'tension':
      return sceneTension();
    case 'barge':
    case 'glide':
      return sceneBarge();
    case 'debrief':
    case 'end':
      return sceneDebrief();
    case 'title':
    case 'start':
      return sceneTitle();
    case 'board':
      return sceneBoard();
    case 'hangar':
      return sceneHangar();
    case 'feats':
      return sceneFeats();
    case 'pause':
      return scenePause();
    default:
      return scenePlay();
  }
}
