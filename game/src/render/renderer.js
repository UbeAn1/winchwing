// Frame renderer: owns the 1280x720 canvas, the chase camera and the screen dispatch. World
// scenes are painted with subtle bank roll and impact shake; the play screen then receives the
// full HUD, pause dims the HUD and opens the pause panel, debrief freezes the landed world under
// its card, and title / board / hangar / feats share the live attract-mode world as a backdrop.

import { VIEW } from '../config.js';
import { createCameraState, updateCamera } from './camera.js';
import { drawSky } from './sky.js';
import { drawTerrain } from './terrain.js';
import { drawActors } from './actors.js';
import { drawHud } from './hud.js';
import {
  drawTitleScreen,
  drawBoardScreen,
  drawHangarScreen,
  drawFeatsScreen,
  drawPauseOverlay,
  drawDebriefScreen,
} from './screens.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const cam = createCameraState();

  function resize() {
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    const w = Math.max(320, Math.floor(VIEW.width * scale));
    const h = Math.max(180, Math.floor(VIEW.height * scale));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }
  window.addEventListener('resize', resize);
  resize();

  function drawWorldScene(world, dt, snap) {
    updateCamera(cam, world, dt, snap);
    ctx.save();
    const shake = world.shake || 0;
    if (shake > 0.01) {
      const t = world.time * 70;
      ctx.translate(Math.sin(t * 1.7) * shake * 7, Math.cos(t * 2.3) * shake * 5);
    }
    ctx.save();
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.rotate(cam.roll || 0);
    ctx.translate(-VIEW.width / 2, -VIEW.height / 2);
    drawSky(ctx, cam, {
      time: world.time,
      mist: world.sortie.mist,
      seed: world.sortie.terrain.seed,
      sunAz: 0.26,
      sunEl: 0.13,
    });
    drawTerrain(ctx, cam, world);
    drawActors(ctx, cam, world);
    ctx.restore();
    ctx.restore();
  }

  /** Paint one frame. Returns the camera so callers can project marker positions if needed. */
  function draw(frame) {
    const ui = frame.ui;
    ui.hotspots.length = 0;
    const dt = frame.dt ?? 1 / 60;
    const screen = frame.screen;
    const world = frame.world;
    const snap = Boolean(frame.snapCamera);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0a1a20';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    if (screen === 'play' || screen === 'paused' || screen === 'debrief') {
      drawWorldScene(world, dt, snap);
      if (screen === 'play') {
        drawHud(ctx, cam, world, ui, frame.game);
      } else if (screen === 'paused') {
        drawHud(ctx, cam, world, ui, frame.game);
        drawPauseOverlay(ctx, ui, frame);
      } else if (screen === 'debrief') {
        drawDebriefScreen(ctx, ui, frame);
      }
    } else {
      drawWorldScene(frame.world, dt, snap);
      if (screen === 'title') drawTitleScreen(ctx, ui, frame);
      else if (screen === 'board') drawBoardScreen(ctx, ui, frame);
      else if (screen === 'hangar') drawHangarScreen(ctx, ui, frame);
      else if (screen === 'feats') drawFeatsScreen(ctx, ui, frame);
    }
    return cam;
  }

  return { draw, resize, ctx, canvas, camera: cam };
}
