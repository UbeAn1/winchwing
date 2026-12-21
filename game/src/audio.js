// WebAudio synthesised soundscape: no files, no network. A small graph makes an engine purr and
// salt-wind bed while flying, a winch motor when the drum turns, a rising creak as the line
// nears its redline, and one-shot bells, clunks, thumps and snaps triggered from sortie events.
// Everything is wrapped defensively so headless browsers or blocked audio never break the game.

export function createAudio() {
  let ctx = null;
  let master = null;
  let nodes = null;
  let muted = false;
  let ready = false;

  function makeNoiseBuffer(ac) {
    const length = ac.sampleRate * 2;
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.86 + white * 0.14;
      data[i] = last * 2.4;
    }
    return buffer;
  }

  function ensure() {
    if (ready) return ctx !== null;
    ready = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);

      const engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 68;
      const engineSub = ctx.createOscillator();
      engineSub.type = 'triangle';
      engineSub.frequency.value = 34;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 320;
      engineFilter.Q.value = 0.8;
      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.0001;
      engineOsc.connect(engineFilter);
      engineSub.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineSub.start();

      const noiseBuffer = makeNoiseBuffer(ctx);
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 520;
      windFilter.Q.value = 0.5;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.0001;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();

      const winchOsc = ctx.createOscillator();
      winchOsc.type = 'square';
      winchOsc.frequency.value = 120;
      const winchFilter = ctx.createBiquadFilter();
      winchFilter.type = 'lowpass';
      winchFilter.frequency.value = 900;
      const winchGain = ctx.createGain();
      winchGain.gain.value = 0.0001;
      winchOsc.connect(winchFilter);
      winchFilter.connect(winchGain);
      winchGain.connect(master);
      winchOsc.start();

      const creakOsc = ctx.createOscillator();
      creakOsc.type = 'triangle';
      creakOsc.frequency.value = 310;
      const creakGain = ctx.createGain();
      creakGain.gain.value = 0.0001;
      creakOsc.connect(creakGain);
      creakGain.connect(master);
      creakOsc.start();

      nodes = { engineOsc, engineSub, engineFilter, engineGain, windFilter, windGain, winchOsc, winchFilter, winchGain, creakOsc, creakGain };
      return true;
    } catch {
      ctx = null;
      nodes = null;
      return false;
    }
  }

  function unlock() {
    if (!ensure()) return;
    try {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      // Ignore resume refusals.
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (ctx && master) {
      try {
        master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.03);
      } catch {
        // Ignore.
      }
    }
  }

  function update(state) {
    if (!ctx || !nodes) return;
    try {
      const now = ctx.currentTime;
      const t = now;
      const airspeed = Math.max(0, state.airspeed || 0);
      const glide = state.phase === 'glide' || state.phase === 'landed' || state.phase === 'ditched';
      const engineLevel = state.active && !glide ? 0.055 + (airspeed / 60) * 0.03 : state.active ? 0.012 : 0.0;
      nodes.engineGain.gain.setTargetAtTime(engineLevel, t, 0.12);
      nodes.engineOsc.frequency.setTargetAtTime(52 + airspeed * 1.4, t, 0.15);
      nodes.engineSub.frequency.setTargetAtTime(26 + airspeed * 0.6, t, 0.15);
      nodes.engineFilter.frequency.setTargetAtTime(240 + airspeed * 9, t, 0.2);

      const windLevel = state.active ? 0.05 + (airspeed / 55) * 0.1 + (state.windStrength || 0) * 0.05 + (glide ? 0.05 : 0) : 0.0;
      nodes.windGain.gain.setTargetAtTime(windLevel, t, 0.2);
      nodes.windFilter.frequency.setTargetAtTime(380 + airspeed * 12, t, 0.2);

      const reelSpeed = state.active && !glide ? Math.abs(state.reel || 0) : 0;
      const winchLevel = reelSpeed > 0.05 ? 0.03 + reelSpeed * 0.04 : 0.0;
      nodes.winchGain.gain.setTargetAtTime(winchLevel, t, 0.06);
      nodes.winchOsc.frequency.setTargetAtTime(95 + reelSpeed * 95 + (state.surge ? 50 : 0), t, 0.08);

      const redline = state.redline || 100;
      const tension = state.tension || 0;
      const stress = state.active && !glide ? Math.max(0, (tension - (redline - 16)) / 16) : 0;
      nodes.creakGain.gain.setTargetAtTime(stress * 0.06, t, 0.05);
      nodes.creakOsc.frequency.setTargetAtTime(260 + stress * 190 + Math.sin(now * 24) * 14 * stress, t, 0.03);
    } catch {
      // Audio graph updates should never interrupt the frame.
    }
  }

  function tone(freq, duration, options = {}) {
    if (!ctx || !master) return;
    const { type = 'sine', gain = 0.18, delay = 0, slideTo = null } = options;
    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(gain, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(g);
      g.connect(master);
      osc.start(start);
      osc.stop(start + duration + 0.03);
    } catch {
      // Ignore transient node failures.
    }
  }

  function noiseBurst(duration, frequency, gainValue, delay = 0) {
    if (!ctx || !master) return;
    try {
      const start = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = makeNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(frequency, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, frequency * 0.35), start + duration);
      filter.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainValue, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(start);
      src.stop(start + duration + 0.05);
    } catch {
      // Ignore.
    }
  }

  function trigger(name, data = {}) {
    if (!ctx) return;
    switch (name) {
      case 'ring': {
        const chain = Math.max(1, data.chain || 1);
        const base = 620 * Math.pow(1.0595, Math.min(12, chain - 1) * 2);
        tone(base, 0.28, { type: 'sine', gain: 0.16 });
        tone(base * 1.5, 0.24, { type: 'sine', gain: 0.08, delay: 0.05 });
        if (data.bullsEye) tone(base * 2.0, 0.22, { type: 'triangle', gain: 0.07, delay: 0.1 });
        break;
      }
      case 'miss':
        tone(190, 0.2, { type: 'triangle', gain: 0.12, slideTo: 120 });
        break;
      case 'gear':
        tone(150, 0.08, { type: 'square', gain: 0.07 });
        tone(110, 0.1, { type: 'square', gain: 0.06, delay: 0.08 });
        break;
      case 'release':
        noiseBurst(0.45, 1400, 0.12);
        tone(520, 0.3, { type: 'sine', gain: 0.08, slideTo: 880 });
        break;
      case 'snap':
        noiseBurst(0.45, 2400, 0.32);
        tone(160, 0.45, { type: 'sawtooth', gain: 0.2, slideTo: 44 });
        tone(980, 0.18, { type: 'square', gain: 0.09, slideTo: 210 });
        break;
      case 'overload':
        tone(880, 0.09, { type: 'square', gain: 0.06 });
        break;
      case 'landing': {
        const feather = data.quality === 'feather';
        noiseBurst(feather ? 0.25 : 0.4, feather ? 700 : 420, feather ? 0.12 : 0.22);
        tone(feather ? 110 : 78, 0.28, { type: 'sine', gain: 0.22, slideTo: 48 });
        if (feather) {
          tone(660, 0.22, { type: 'sine', gain: 0.1, delay: 0.12 });
          tone(880, 0.28, { type: 'sine', gain: 0.1, delay: 0.22 });
        }
        break;
      }
      case 'crash':
        noiseBurst(0.8, 620, 0.36);
        tone(92, 0.7, { type: 'sawtooth', gain: 0.24, slideTo: 30 });
        break;
      case 'ui':
        tone(660, 0.06, { type: 'triangle', gain: 0.07 });
        break;
      case 'confirm':
        tone(520, 0.1, { type: 'triangle', gain: 0.1 });
        tone(780, 0.16, { type: 'triangle', gain: 0.1, delay: 0.07 });
        break;
      case 'pause':
        tone(420, 0.12, { type: 'sine', gain: 0.08 });
        break;
      default:
        break;
    }
  }

  return {
    unlock,
    ensure,
    setMuted,
    isMuted: () => muted,
    update,
    trigger,
  };
}
