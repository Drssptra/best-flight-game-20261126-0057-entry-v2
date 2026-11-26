// Sound: every effect is synthesised with WebAudio — an engine hum that
// follows the throttle, wind that follows the speed, and chimes for rings,
// landings and crashes. No audio files, nothing fetched.
export function createAudio() {
  const audio = {
    ctx: null, engineOsc: null, engineGain: null, windSrc: null, windGain: null,
    muted: false, started: false,
    start() {
      if (audio.started) return;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audio.ctx = new Ctx();
        // Engine: two detuned saws through a lowpass, pitch follows throttle.
        audio.engineOsc = audio.ctx.createOscillator();
        audio.engineOsc.type = 'sawtooth';
        audio.engineOsc.frequency.value = 55;
        const osc2 = audio.ctx.createOscillator();
        osc2.type = 'sawtooth';
        osc2.frequency.value = 58;
        const filter = audio.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        audio.engineGain = audio.ctx.createGain();
        audio.engineGain.gain.value = 0.0;
        audio.engineOsc.connect(filter);
        osc2.connect(filter);
        filter.connect(audio.engineGain);
        audio.engineGain.connect(audio.ctx.destination);
        audio.engineOsc.start();
        osc2.start();
        audio.engineOsc2 = osc2;
        // Wind: looped noise through a bandpass, loudness follows airspeed.
        const len = audio.ctx.sampleRate * 2;
        const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
        audio.windSrc = audio.ctx.createBufferSource();
        audio.windSrc.buffer = buf;
        audio.windSrc.loop = true;
        const band = audio.ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = 900;
        band.Q.value = 0.6;
        audio.windGain = audio.ctx.createGain();
        audio.windGain.gain.value = 0.0;
        audio.windSrc.connect(band);
        band.connect(audio.windGain);
        audio.windGain.connect(audio.ctx.destination);
        audio.windSrc.start();
        audio.started = true;
      } catch {
        audio.ctx = null;
      }
    },
    /** Called every frame while flying: throttle 0..1, speed m/s. */
    update(throttle, speed, flying) {
      if (!audio.ctx || audio.muted) return;
      const t = audio.ctx.currentTime;
      const target = flying ? 0.045 + throttle * 0.05 : 0.0;
      audio.engineGain.gain.setTargetAtTime(target, t, 0.1);
      const freq = 48 + throttle * 65 + speed * 0.25;
      audio.engineOsc.frequency.setTargetAtTime(freq, t, 0.1);
      audio.engineOsc2.frequency.setTargetAtTime(freq * 1.03, t, 0.1);
      audio.windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed * 0.0011) : 0, t, 0.15);
    },
    blip(freq, dur, type, vol, when = 0) {
      if (!audio.ctx || audio.muted) return;
      try {
        const t = audio.ctx.currentTime + when;
        const osc = audio.ctx.createOscillator();
        osc.type = type || 'sine';
        osc.frequency.value = freq;
        const gain = audio.ctx.createGain();
        gain.gain.setValueAtTime(vol || 0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain);
        gain.connect(audio.ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      } catch { /* sound is optional */ }
    },
    ring() { audio.blip(880, 0.25, 'sine', 0.14); audio.blip(1318, 0.35, 'sine', 0.12, 0.09); },
    pickup() { audio.blip(1046, 0.15, 'triangle', 0.13); audio.blip(1568, 0.22, 'triangle', 0.11, 0.07); },
    land() { audio.blip(220, 0.3, 'triangle', 0.18); audio.blip(330, 0.4, 'triangle', 0.14, 0.1); },
    crash() {
      if (!audio.ctx || audio.muted) return;
      try {
        const t = audio.ctx.currentTime;
        const len = audio.ctx.sampleRate * 0.5;
        const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = audio.ctx.createBufferSource();
        src.buffer = buf;
        const g = audio.ctx.createGain();
        g.gain.value = 0.25;
        src.connect(g);
        g.connect(audio.ctx.destination);
        src.start(t);
      } catch { /* sound is optional */ }
    },
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.ctx) {
        audio.engineGain.gain.value = 0;
        audio.windGain.gain.value = 0;
      }
      return audio.muted;
    },
  };
  return audio;
}
