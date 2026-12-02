// Coral Coast GP — sound: everything synthesized with WebAudio, no files.
// Engine hum follows speed, skid noise follows drift, chimes mark events.
// Audio starts only after a user gesture; shot mode runs silent.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidSrc = null;
    this.skidGain = null;
    this.muted = false;
    this.enabled = false;
  }

  unlock() {
    if (this.enabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.enabled = true;
      // Engine: two detuned sawtooths through a low-pass filter.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.value = 28;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass'; filt.frequency.value = 620;
      this.engineOsc.connect(filt); osc2.connect(filt);
      filt.connect(this.engineGain); this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start(); osc2.start();
      this.engineOsc2 = osc2;
      // Skid: looped filtered noise.
      const len = this.ctx.sampleRate * 1;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.skidSrc = this.ctx.createBufferSource();
      this.skidSrc.buffer = buf; this.skidSrc.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.2;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSrc.connect(bp); bp.connect(this.skidGain); this.skidGain.connect(this.ctx.destination);
      this.skidSrc.start();
    } catch (e) { this.enabled = false; }
  }

  // Called every frame while racing.
  update(speedFrac, drifting, racing) {
    if (!this.enabled || !this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const t = this.ctx.currentTime;
    const eng = (this.muted || !racing) ? 0 : 0.045 + speedFrac * 0.075;
    this.engineGain.gain.setTargetAtTime(eng, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(52 + speedFrac * 165, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(26 + speedFrac * 82, t, 0.06);
    const skid = (this.muted || !drifting) ? 0 : 0.05;
    this.skidGain.gain.setTargetAtTime(skid, t, 0.05);
  }

  beep(freq, dur, vol, when = 0) {
    if (!this.enabled || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    o.type = 'sine'; o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }

  countdownBeep(final) {
    if (final) { this.beep(880, 0.5, 0.22); this.beep(1320, 0.4, 0.12, 0.02); }
    else this.beep(440, 0.18, 0.18);
  }

  chime() { this.beep(660, 0.12, 0.14); this.beep(990, 0.2, 0.14, 0.09); }
  thud() { this.beep(90, 0.16, 0.25); }
  toggleMute() { this.muted = !this.muted; return this.muted; }
}
