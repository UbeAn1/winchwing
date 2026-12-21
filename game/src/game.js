// Game controller: owns the screen state machine (title → board → play ↔ paused → debrief →
// hangar / feats), the persistent campaign profile, the attract-mode world behind the menus, and
// the bridge between input events, the fixed-step simulation, WebAudio triggers and the frame
// handed to the renderer. Mouse clicks work through the hotspot list the renderer writes each frame.

import { SCORING, STEP, VIEW } from './config.js';
import { clamp } from './math.js';
import { createWorld, stepWorld, takeEvents, collectResult } from './world.js';
import { autopilot } from './autopilot.js';
import { SORTIES } from './sorties.js';
import { WINDS, AIRFRAMES, LINE_SETTINGS, resolveSpec, flightNumber, flightKey } from './fleet.js';
import { summarizeRun, estimatePar } from './scoring.js';
import { loadProfile, saveProfile, applyRun, unlockedRefitIds } from './campaign.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

export function buildSetup(selection, profile) {
  const sortie = SORTIES[selection.sortieIdx];
  const wind = WINDS[selection.windIdx];
  const airframe = AIRFRAMES[selection.airframeIdx];
  const line = LINE_SETTINGS[selection.lineIdx];
  const refits = profile ? unlockedRefitIds(profile) : [];
  return {
    sortie,
    wind,
    airframe,
    line,
    refits,
    flightKey: flightKey(sortie.id, wind.id, airframe.id, line.id),
    flightNumber: flightNumber(selection.sortieIdx, selection.windIdx, selection.airframeIdx, selection.lineIdx),
  };
}

export function createGame(canvas, options = {}) {
  const profile = loadProfile();
  const audio = createAudio();
  audio.setMuted(profile.mute);
  const input = createInput(canvas);
  const ui = { hotspots: [] };
  const status = options.statusElement || null;

  const state = {
    screen: 'title',
    selection: { sortieIdx: 0, windIdx: 0, airframeIdx: 0, lineIdx: 0 },
    titleFocus: 0,
    boardFocus: 'sortie',
    boardActionFocus: 0,
    pauseFocus: 0,
    debriefFocus: 0,
    touchMode: Boolean(options.touchForce || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)),
    muted: profile.mute,
    profile,
  };

  let world = null;
  let setup = null;
  let debrief = null;
  let attractWorld = null;
  let accumulator = 0;
  let pendingGear = false;
  let lastCableStatus = 'taut';
  let lastFrame = 0;
  let dtSmooth = 1 / 60;

  function announce(message) {
    if (status) status.textContent = message;
  }

  function makeAttractWorld() {
    const selection = { sortieIdx: 0, windIdx: 0, airframeIdx: 1, lineIdx: 1 };
    const attractSetup = buildSetup(selection, null);
    attractSetup.refits = [];
    return createWorld(attractSetup);
  }
  attractWorld = makeAttractWorld();

  function buildFrame(dt, snapCamera = false) {
    const sel = state.selection;
    let previewSpec = null;
    let previewPar = 0;
    if (state.screen === 'board') {
      previewSpec = resolveSpec(buildSetup(sel, profile));
      previewPar = estimatePar(previewSpec);
    }
    return {
      screen: state.screen,
      profile,
      game: state,
      world: state.screen === 'play' || state.screen === 'paused' || state.screen === 'debrief' ? world : attractWorld,
      debrief,
      ui,
      dt,
      snapCamera,
      previewSpec,
      previewPar,
    };
  }

  function toggleMute() {
    profile.mute = !profile.mute;
    state.muted = profile.mute;
    audio.setMuted(profile.mute);
    saveProfile(profile);
    audio.trigger('ui');
  }

  function startSortie(selection = state.selection) {
    setup = buildSetup(selection, profile);
    world = createWorld(setup);
    debrief = null;
    accumulator = 0;
    pendingGear = false;
    lastCableStatus = world.cable.status;
    state.screen = 'play';
    input.clearPointers();
    audio.unlock();
    announce(`Sortie ${setup.sortie.index} ${setup.sortie.name}. Thread the rings, then glide to the barge.`);
  }

  function restartSortie() {
    if (!setup) return;
    setup = buildSetup(state.selection, profile);
    world = createWorld(setup);
    debrief = null;
    accumulator = 0;
    pendingGear = false;
    lastCableStatus = world.cable.status;
    state.screen = 'play';
    input.clearPointers();
    audio.unlock();
  }

  function pauseGame() {
    if (state.screen !== 'play') return;
    state.screen = 'paused';
    state.pauseFocus = 0;
    input.clearPointers();
    audio.trigger('pause');
    announce('Paused.');
  }

  function resumeGame() {
    if (state.screen !== 'paused') return;
    state.screen = 'play';
    accumulator = 0;
    input.clearPointers();
    audio.trigger('ui');
    announce('Playing.');
  }

  function finishSortie() {
    const raw = collectResult(world);
    const summary = summarizeRun(raw, setup, world.spec);
    const unlock = applyRun(profile, summary);
    saveProfile(profile);
    debrief = { summary, unlock, setup, spec: world.spec, raw };
    state.screen = 'debrief';
    state.debriefFocus = 0;
    input.clearPointers();
    announce(`Debrief. Rating ${summary.rating}. Score ${summary.totalScore}.`);
  }

  function goTitle() {
    state.screen = 'title';
    state.titleFocus = 0;
    input.clearPointers();
  }

  function goBoard() {
    state.screen = 'board';
    state.boardFocus = 'sortie';
    state.boardActionFocus = 0;
    input.clearPointers();
  }

  function nextSortie() {
    const current = debrief ? debrief.summary.sortieIndex : state.selection.sortieIdx + 1;
    if (current >= SORTIES.length) {
      goBoard();
      return;
    }
    state.selection.sortieIdx = current;
    startSortie();
  }

  function executeAction(action, payload) {
    audio.unlock();
    switch (action) {
      case 'menu:fly':
        audio.trigger('confirm');
        goBoard();
        break;
      case 'menu:hangar':
        audio.trigger('ui');
        state.screen = 'hangar';
        input.clearPointers();
        break;
      case 'menu:feats':
        audio.trigger('ui');
        state.screen = 'feats';
        input.clearPointers();
        break;
      case 'menu:mute':
      case 'hud:mute':
      case 'pause:mute':
        toggleMute();
        break;
      case 'board:sortie':
        state.selection.sortieIdx = Number(payload) || 0;
        state.boardFocus = 'sortie';
        audio.trigger('ui');
        break;
      case 'board:wind':
        state.selection.windIdx = Number(payload) || 0;
        state.boardFocus = 'wind';
        audio.trigger('ui');
        break;
      case 'board:airframe':
        state.selection.airframeIdx = Number(payload) || 0;
        state.boardFocus = 'airframe';
        audio.trigger('ui');
        break;
      case 'board:line':
        state.selection.lineIdx = Number(payload) || 0;
        state.boardFocus = 'line';
        audio.trigger('ui');
        break;
      case 'board:launch':
        audio.trigger('confirm');
        startSortie();
        break;
      case 'board:back':
      case 'hangar:back':
      case 'feats:back':
      case 'debrief:board':
      case 'pause:quit':
        audio.trigger('ui');
        goBoard();
        break;
      case 'hud:pause':
        pauseGame();
        break;
      case 'hud:gear':
        if (state.screen === 'play') {
          pendingGear = !pendingGear;
          audio.trigger('gear');
        }
        break;
      case 'pause:resume':
        resumeGame();
        break;
      case 'pause:restart':
      case 'debrief:retry':
        audio.trigger('confirm');
        restartSortie();
        break;
      case 'pause:title':
      case 'debrief:title':
        audio.trigger('ui');
        goTitle();
        break;
      case 'debrief:next':
        audio.trigger('confirm');
        nextSortie();
        break;
      default:
        break;
    }
  }

  function processPresses() {
    const presses = input.takePresses();
    for (const action of presses) {
      audio.unlock();
      if (action === 'mute') {
        toggleMute();
        continue;
      }
      if (state.screen === 'title') {
        if (action === 'up' || action === 'left') state.titleFocus = (state.titleFocus + 2) % 3;
        else if (action === 'down' || action === 'right') state.titleFocus = (state.titleFocus + 1) % 3;
        else if (action === 'confirm') {
          if (state.titleFocus === 0) executeAction('menu:fly');
          else if (state.titleFocus === 1) executeAction('menu:hangar');
          else executeAction('menu:feats');
        }
      } else if (state.screen === 'board') {
        const rows = ['sortie', 'wind', 'airframe', 'line', 'actions'];
        const rowIdx = rows.indexOf(state.boardFocus);
        if (action === 'up') {
          state.boardFocus = rows[(rowIdx + rows.length - 1) % rows.length];
          audio.trigger('ui');
        } else if (action === 'down') {
          state.boardFocus = rows[(rowIdx + 1) % rows.length];
          audio.trigger('ui');
        } else if (action === 'left' || action === 'right') {
          const dir = action === 'right' ? 1 : -1;
          if (state.boardFocus === 'sortie') state.selection.sortieIdx = (state.selection.sortieIdx + dir + SORTIES.length) % SORTIES.length;
          else if (state.boardFocus === 'wind') state.selection.windIdx = (state.selection.windIdx + dir + WINDS.length) % WINDS.length;
          else if (state.boardFocus === 'airframe') state.selection.airframeIdx = (state.selection.airframeIdx + dir + AIRFRAMES.length) % AIRFRAMES.length;
          else if (state.boardFocus === 'line') state.selection.lineIdx = (state.selection.lineIdx + dir + LINE_SETTINGS.length) % LINE_SETTINGS.length;
          else if (state.boardFocus === 'actions') state.boardActionFocus = (state.boardActionFocus + dir + 2) % 2;
          audio.trigger('ui');
        } else if (action === 'confirm') {
          if (state.boardFocus === 'actions' && state.boardActionFocus === 1) executeAction('board:back');
          else executeAction('board:launch');
        } else if (action === 'pause') {
          executeAction('board:back');
        }
      } else if (state.screen === 'hangar' || state.screen === 'feats') {
        if (action === 'confirm' || action === 'pause') goTitle();
      } else if (state.screen === 'play') {
        if (action === 'pause') pauseGame();
        else if (action === 'restart') restartSortie();
        else if (action === 'gear') {
          pendingGear = !pendingGear;
          audio.trigger('gear');
        }
      } else if (state.screen === 'paused') {
        if (action === 'pause') resumeGame();
        else if (action === 'restart') restartSortie();
        else if (action === 'up' || action === 'left') state.pauseFocus = (state.pauseFocus + 4) % 5;
        else if (action === 'down' || action === 'right') state.pauseFocus = (state.pauseFocus + 1) % 5;
        else if (action === 'confirm') {
          const actions = ['pause:resume', 'pause:restart', 'pause:quit', 'pause:mute', 'pause:title'];
          executeAction(actions[state.pauseFocus]);
        }
      } else if (state.screen === 'debrief') {
        if (action === 'left' || action === 'up') state.debriefFocus = (state.debriefFocus + 3) % 4;
        else if (action === 'right' || action === 'down') state.debriefFocus = (state.debriefFocus + 1) % 4;
        else if (action === 'confirm') {
          const actions = ['debrief:next', 'debrief:retry', 'debrief:board', 'debrief:title'];
          executeAction(actions[state.debriefFocus]);
        } else if (action === 'pause') executeAction('debrief:board');
        else if (action === 'restart') executeAction('debrief:retry');
      }
    }
  }

  function findHotspot(x, y) {
    for (let i = ui.hotspots.length - 1; i >= 0; i -= 1) {
      const h = ui.hotspots[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  function processPointers() {
    const events = input.takePointerEvents();
    for (const event of events) {
      audio.unlock();
      if (event.type === 'down') {
        const hotspot = findHotspot(event.x, event.y);
        if (hotspot) {
          if (hotspot.hold) {
            input.beginHold(event.id, hotspot.action);
          } else {
            executeAction(hotspot.action, hotspot.payload);
          }
        } else if (state.screen === 'play') {
          input.beginDrag(event.id);
        }
      }
    }
  }

  function handleWorldEvents() {
    const events = takeEvents(world);
    for (const ev of events) {
      if (ev.type === 'ring') audio.trigger('ring', { chain: ev.chain, bullsEye: ev.bullsEye });
      else if (ev.type === 'miss') audio.trigger('miss');
      else if (ev.type === 'snap') audio.trigger('snap');
      else if (ev.type === 'release') audio.trigger('release');
      else if (ev.type === 'gear') audio.trigger('gear');
      else if (ev.type === 'landing') audio.trigger('landing', { quality: ev.quality });
      else if (ev.type === 'crash') audio.trigger('crash');
    }
    if (world.phase === 'tether' && world.cable.status === 'overload' && lastCableStatus !== 'overload') {
      audio.trigger('overload');
    }
    lastCableStatus = world.cable.status;
  }

  function update(dt, now) {
    let stepDt = dt;
    if (!Number.isFinite(stepDt) || stepDt <= 0) stepDt = 1 / 60;
    stepDt = Math.min(stepDt, 0.1);
    dtSmooth = stepDt;
    processPointers();
    processPresses();

    if (state.screen === 'play') {
      accumulator += stepDt;
      let guard = 0;
      while (accumulator >= STEP && state.screen === 'play' && guard < 8) {
        guard += 1;
        const axis = input.flightControls();
        const controls = {
          steer: axis.steer,
          reel: axis.reel,
          surge: axis.surge,
          gearToggle: pendingGear,
        };
        pendingGear = false;
        stepWorld(world, STEP, controls);
        handleWorldEvents();
        accumulator -= STEP;
        if (world.finished) {
          finishSortie();
          break;
        }
      }
      if (state.screen === 'play') {
        audio.update({
          active: true,
          phase: world.phase,
          airspeed: world.aircraft.airspeed,
          reel: world.phase === 'tether' ? world.aircraft.reelEff : 0,
          surge: Boolean(world.aircraft.reelEff > 1.02),
          tension: world.cable.tension,
          redline: world.spec.redline,
          windStrength: world.wind.streak,
        });
      }
    } else if (state.screen === 'paused' || state.screen === 'debrief') {
      audio.update({ active: false, phase: world ? world.phase : 'tether', airspeed: 0, reel: 0, tension: 0, redline: 100, windStrength: 0 });
    } else {
      // attract-mode backdrop: fly the demo world with the autopilot
      accumulator += stepDt;
      let guard = 0;
      while (accumulator >= STEP && guard < 6) {
        guard += 1;
        if (attractWorld.finished) attractWorld = makeAttractWorld();
        const controls = autopilot(attractWorld);
        stepWorld(attractWorld, STEP, controls);
        if (attractWorld.events.length > 0) attractWorld.events.length = 0;
        accumulator -= STEP;
      }
      audio.update({ active: false, phase: 'tether', airspeed: 0, reel: 0, tension: 0, redline: 100, windStrength: 0 });
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.screen === 'play') pauseGame();
  });

  return {
    state,
    profile,
    ui,
    audio,
    input,
    update,
    frame(dt, snapCamera = false) {
      return buildFrame(dt ?? dtSmooth, snapCamera);
    },
    // exported for shots/debrief helpers
    startSortie,
    finishSortie,
    getWorld: () => world,
    getSetup: () => setup,
  };
}
