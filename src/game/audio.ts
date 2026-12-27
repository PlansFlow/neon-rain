import { WEAPONS } from './weapons';

type Cue = 'shot' | 'kill' | 'hurt' | 'boom' | 'unlock' | 'wave' | 'spit' | 'arc' | 'plane' | 'alien' | 'crit' | 'paper' | 'tear' | 'jet'
  | 'death' | 'ui' | 'cash' | 'checkpoint';

/**
 * Everything you hear is synthesized here; no audio files ship with the game.
 *
 * Mix: three buses (sound effects, music, ambience) into a master gain. Effects go through a compressor, a per-cue
 * rate limit and a voice budget, so 35 guns firing at once stay readable. Music is a small step sequencer (pad, bass,
 * arpeggio, hats, kick) whose layers follow `setIntensity`; ambience is a filtered rain loop. Volumes are 0..1 and
 * persisted by the caller. The context is suspended while the tab is hidden.
 */
export class Sound {
  enabled = true;
  private ctx: AudioContext | null = null; private noise: AudioBuffer | null = null;
  private sfxBus: GainNode | null = null; private musicBus: GainNode | null = null; private ambBus: GainNode | null = null; private master: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null; private rainGain: GainNode | null = null;
  private last: Record<string, number> = {}; private voices = 0;
  private vol = { master: .8, music: .55, sfx: .9 };
  private intensity = 0; private targetIntensity = 0; private paused = false; private mood: 'night' | 'dawn' = 'night'; private rain = 1;
  private step = 0; private nextNote = 0; private timer = 0;

  unlock() {
    if (!this.ctx) {
      let c: AudioContext;
      try { c = this.ctx = new AudioContext(); } catch { this.enabled = false; return; }
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.master = c.createGain(); this.master.connect(c.destination);
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .18;
      this.sfxBus = c.createGain(); this.sfxBus.connect(comp); comp.connect(this.master);
      this.musicFilter = c.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 1400; this.musicFilter.Q.value = .6;
      this.musicBus = c.createGain(); this.musicFilter.connect(this.musicBus); this.musicBus.connect(this.master);
      this.ambBus = c.createGain(); this.ambBus.connect(this.master);
      this.startRain(); this.applyVolumes();
      this.nextNote = c.currentTime + .1;
      this.timer = window.setInterval(() => this.schedule(), 50);
      document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) void this.ctx.suspend(); else void this.ctx.resume(); });
    }
    // 'suspended' after autoplay rules / tab switch, 'interrupted' after an iOS phone call or Siri
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed' && !document.hidden) void this.ctx.resume();
  }

  setVolumes(v: { master: number; music: number; sfx: number }) { this.vol = { ...v }; this.applyVolumes(); }
  setEnabled(on: boolean) { this.enabled = on; this.applyVolumes(); }
  /** 0 = calm (menus, breathers), ~.5 = combat, 1 = boss. Smoothed. */
  setIntensity(v: number) { this.targetIntensity = Math.max(0, Math.min(1, v)); }
  /** Pause ducks and darkens the music instead of cutting it. */
  setPaused(p: boolean) { if (p === this.paused) return; this.paused = p; this.applyVolumes(); }
  /** Night (minor, rain) or dawn (the ending: brighter chords, the rain stops). */
  setMood(m: 'night' | 'dawn') { this.mood = m; this.rain = m === 'dawn' ? 0 : 1; this.applyVolumes(); }

  private applyVolumes() {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime, on = this.enabled ? 1 : 0;
    this.master.gain.setTargetAtTime(this.vol.master * on, t, .05);
    this.sfxBus!.gain.setTargetAtTime(this.vol.sfx, t, .05);
    this.musicBus!.gain.setTargetAtTime(this.vol.music * .5 * (this.paused ? .55 : 1), t, .2);
    this.ambBus!.gain.setTargetAtTime(Math.max(this.vol.sfx, this.vol.music) * .9, t, .2);
    this.rainGain?.gain.setTargetAtTime(.16 * this.rain, t, 1.5);
  }

  private startRain() {
    const c = this.ctx!, src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
    // a slow swell so the rain breathes instead of hissing at one level
    const lfo = c.createOscillator(), depth = c.createGain(); lfo.frequency.value = .07; depth.gain.value = 900; lfo.connect(depth); depth.connect(lp.frequency); lfo.start();
    this.rainGain = c.createGain(); this.rainGain.gain.value = 0;
    src.connect(hp); hp.connect(lp); lp.connect(this.rainGain); this.rainGain.connect(this.ambBus!); src.start();
  }

  // ── Music ─────────────────────────────────────────────────────────
  private static readonly BPM = 92;
  private static readonly NIGHT = [[220, 261.6, 329.6], [174.6, 220, 261.6], [130.8, 164.8, 196], [196, 246.9, 293.7]]; // Am F C G
  private static readonly DAWN = [[261.6, 329.6, 392], [196, 246.9, 293.7], [220, 261.6, 329.6], [174.6, 220, 261.6]]; // C G Am F

  private schedule() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    this.intensity += (this.targetIntensity - this.intensity) * .04;
    const sixteenth = 60 / Sound.BPM / 4;
    if (this.nextNote < c.currentTime - .5) this.nextNote = c.currentTime + .05; // after a suspend: skip ahead, don't burst
    const cutoff = (this.paused ? 500 : 700) + this.intensity * 2200 + (this.mood === 'dawn' ? 900 : 0);
    this.musicFilter!.frequency.setTargetAtTime(cutoff, c.currentTime, .5);
    while (this.nextNote < c.currentTime + .2) { this.note(this.step, this.nextNote, sixteenth); this.nextNote += sixteenth; this.step = (this.step + 1) % 64; }
  }

  private note(step: number, t: number, len: number) {
    const chords = this.mood === 'dawn' ? Sound.DAWN : Sound.NIGHT, chord = chords[Math.floor(step / 16) % 4], s = step % 16, k = this.intensity;
    if (s === 0) for (const hz of chord) this.pad(t, hz, len * 16);
    if (k > .22 && s % 2 === 0) this.bass(t, chord[0] / 2, len * 1.6, s % 4 === 0 ? 1 : .6);
    if (k > .5 && !this.paused) this.arp(t, chord[(s * 3 + (s >> 2)) % 3] * 2 * (s % 8 === 7 ? 2 : 1), len * .9);
    if (k > .38 && s % 4 === 2) this.hat(t, .5);
    if (k > .38 && s % 2 === 1 && k > .6) this.hat(t, .25);
    if (k > .72 && s % 4 === 0) this.kick(t);
  }
  private pad(t: number, hz: number, d: number) {
    const c = this.ctx!, g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + d * .25); g.gain.linearRampToValueAtTime(.035, t + d * .7); g.gain.linearRampToValueAtTime(0, t + d);
    for (const det of [-7, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.detune.value = det; o.connect(g); o.start(t); o.stop(t + d + .05); }
    g.connect(this.musicFilter!);
  }
  private bass(t: number, hz: number, d: number, accent: number) {
    const c = this.ctx!, g = c.createGain(), o = c.createOscillator();
    o.type = 'square'; o.frequency.value = hz; g.gain.setValueAtTime(.11 * accent, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g); g.connect(this.musicFilter!); o.start(t); o.stop(t + d + .02);
  }
  private arp(t: number, hz: number, d: number) {
    const c = this.ctx!, g = c.createGain(), o = c.createOscillator();
    o.type = 'triangle'; o.frequency.value = hz; g.gain.setValueAtTime(.045, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g); g.connect(this.musicBus!); o.start(t); o.stop(t + d + .02);
  }
  private hat(t: number, v: number) {
    const c = this.ctx!, g = c.createGain(), n = c.createBufferSource(), f = c.createBiquadFilter();
    n.buffer = this.noise; f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(.05 * v, t); g.gain.exponentialRampToValueAtTime(.001, t + .05);
    n.connect(f); f.connect(g); g.connect(this.musicBus!); n.start(t, Math.random()); n.stop(t + .06);
  }
  private kick(t: number) {
    const c = this.ctx!, g = c.createGain(), o = c.createOscillator();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); g.gain.setValueAtTime(.32, t); g.gain.exponentialRampToValueAtTime(.001, t + .22);
    o.connect(g); g.connect(this.musicBus!); o.start(t); o.stop(t + .25);
  }

  // ── Effects ───────────────────────────────────────────────────────
  play(cue: Cue, weapon = 0, stack = 1, power = 1) {
    if (!this.enabled || !this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const c = this.ctx, t = c.currentTime;
    const key = cue === 'shot' ? 'shot' + weapon : cue;
    const gap = cue === 'shot' ? .055 : cue === 'crit' ? .06 : cue === 'tear' ? .05 : cue === 'jet' ? .09 : cue === 'kill' ? .03 : cue === 'boom' ? .06 : cue === 'arc' ? .05 : cue === 'ui' ? .04 : cue === 'hurt' ? .08 : 0;
    if (gap && t - (this.last[key] ?? -1) < gap) return;
    if (this.voices > 28 && cue !== 'death' && cue !== 'ui') return;
    this.last[key] = t;
    const vary = 1 + (Math.random() - .5) * .08; // small pitch variation: repeated sounds don't machine-gun the ear
    if (cue === 'unlock') return this.jingle(t, [523, 659, 784, 1047]);
    if (cue === 'checkpoint') return this.jingle(t, [392, 523, 659]);
    if (cue === 'cash') return this.jingle(t, [988, 1319], .05);
    if (cue === 'ui') return this.tone(t, 1250 * vary, .035, 'triangle', .03, .8);
    if (cue === 'crit') return this.tone(t, 1480 * vary, .07, 'square', .035, .55);
    if (cue === 'jet') return this.sweep(t, 380, 220, .16, .028);
    if (cue === 'paper') return this.sweep(t, 900, 2600, .28, .06);
    if (cue === 'tear') return this.sweep(t, 2400 * vary, 700, .12, .05);
    if (cue === 'plane') return this.sweep(t, 220, 1800, 1.1, .1);
    if (cue === 'alien') return this.tone(t, 90, .9, 'sawtooth', .14, .4, 700);
    if (cue === 'wave') return this.tone(t, 70, .6, 'sawtooth', .12, 0.25, 900);
    if (cue === 'death') { this.tone(t, 160, 1.4, 'sawtooth', .16, .18, 600); this.sweep(t, 1800, 120, 1.2, .08); return; }

    const g = c.createGain(); g.connect(this.sfxBus);
    const track = (n: AudioScheduledSourceNode, end: number) => { this.voices++; n.onended = () => { this.voices--; }; n.start(t); n.stop(end); };
    if (cue === 'shot') {
      const s = WEAPONS[weapon].sfx; if (s.v <= 0) return;
      const vol = .075 * s.v / Math.sqrt(Math.max(1, stack * .6));
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + s.d);
      if (s.n) { const n = c.createBufferSource(); n.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = s.n * vary; n.connect(f); f.connect(g); track(n, t + s.d + .05); }
      const o = c.createOscillator(); o.type = s.t; o.frequency.setValueAtTime(s.hz * vary, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, s.hz * .35), t + s.d); o.connect(g); track(o, t + s.d + .03);
    } else if (cue === 'boom') {
      const d = .18 + Math.min(.5, power / 600);
      g.gain.setValueAtTime(.16 * Math.min(1.6, .5 + power / 200), t); g.gain.exponentialRampToValueAtTime(.001, t + d);
      const n = c.createBufferSource(); n.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1400 * vary, t); f.frequency.exponentialRampToValueAtTime(120, t + d); n.connect(f); f.connect(g); track(n, t + d + .05);
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(95 * vary, t); o.frequency.exponentialRampToValueAtTime(34, t + d); o.connect(g); track(o, t + d + .03);
    } else {
      const vol = cue === 'hurt' ? .1 : cue === 'arc' ? .03 : .035, hz = (cue === 'kill' ? 640 : cue === 'hurt' ? 80 : cue === 'arc' ? 1200 : 220) * vary;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .09);
      const o = c.createOscillator(); o.type = cue === 'arc' ? 'sawtooth' : 'triangle'; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz * .35, t + .09); o.connect(g); track(o, t + .12);
    }
  }

  private tone(t: number, hz: number, d: number, type: OscillatorType, vol: number, endRatio: number, lp?: number) {
    const c = this.ctx!, g = c.createGain(), o = c.createOscillator();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.type = type; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, hz * endRatio), t + d);
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); f.connect(g); } else o.connect(g);
    g.connect(this.sfxBus!); o.start(t); o.stop(t + d + .02);
  }

  private sweep(t: number, from: number, to: number, d: number, vol: number) {
    const c = this.ctx!, g = c.createGain(), n = c.createBufferSource(), f = c.createBiquadFilter();
    n.buffer = this.noise; n.loop = true; f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(vol, t + d * .35); g.gain.exponentialRampToValueAtTime(.001, t + d);
    n.connect(f); f.connect(g); g.connect(this.sfxBus!); n.start(t, Math.random()); n.stop(t + d + .05);
  }

  private jingle(t: number, notes: number[], gap = .07) {
    notes.forEach((hz, i) => this.tone(t + i * gap, hz, .22, 'triangle', .09, .98));
  }
}
