// Entry point: boot the renderer and either run the interactive game loop or stage one of the
// deterministic ?shot= scenes for screenshot capture. Interactive play starts on the title card
// with the live attract world behind it; the controller drives everything else.

import { createRenderer } from './render/renderer.js';
import { createGame } from './game.js';
import { createShotScene } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

if (shotName) {
  const frame = createShotScene(shotName);
  let painted = 0;
  function paintShot() {
    renderer.draw(frame);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paintShot);
    else {
      window.__shotReady = true;
      if (status) status.textContent = `Screenshot scene: ${shotName}`;
    }
  }
  requestAnimationFrame(paintShot);
} else {
  const game = createGame(canvas, {
    statusElement: status,
    touchForce: params.get('touch') === '1',
  });
  window.__WINCHWING__ = game;
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = (now - last) / 1000;
    last = now;
    game.update(dt, now);
    renderer.draw(game.frame(dt, false));
  }
  requestAnimationFrame(loop);
  window.addEventListener('keydown', () => game.audio.unlock(), { once: true });
  window.addEventListener('pointerdown', () => game.audio.unlock(), { once: true });
}
