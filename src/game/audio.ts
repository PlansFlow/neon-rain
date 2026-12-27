import { WEAPONS } from './weapons';

type Cue = 'shot' | 'kill' | 'hurt' | 'boom' | 'unlock' | 'wave' | 'spit' | 'arc' | 'plane' | 'alien' | 'crit' | 'paper' | 'tear' | 'jet'
  | 'death' | 'ui' | 'cash' | 'checkpoint';

/**
 * Everything you hear is synthesized here; no audio files ship with the game.
 *
 * Mix: two buses (sound effects, rain ambience) into a master gain. Effects go through a compressor, a per-cue
 * rate limit and a voice budget, so 35 guns firing at once stay readable. No music by design: the street, the rain
 * and the guns are the soundtrack. Volumes are 0..1 and persisted by the caller. The context is suspended while the
 * tab is hidden.
 */
export class Sound {
  enabled = true;
  private ctx: AudioContext | null = null; private noise: AudioBuffer | null = null;
  private sfxBus: GainNode | null = null; private ambBus: GainNode | null = null; private master: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private last: Record<string, number> = {}; private voices = 0;
  private vol = { master: .8, sfx: .9 };
  private rain = 1;

  unlock() {
    if (!this.ctx) {
      let c: AudioContext;
      try { c = this.ctx = new AudioContext(); } catch { this.enabled = false; return; }
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.master = c.createGain(); this.master.connect(c.destination);
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .18;
      this.sfxBus = c.createGain(); this.sfxBus.connect(comp); comp.connect(this.master);
      this.ambBus = c.createGain(); this.ambBus.connect(this.master);
      this.startRain(); this.applyVolumes();
      document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) void this.ctx.suspend(); else void this.ctx.resume(); });
    }
    // 'suspended' after autoplay rules / tab switch, 'interrupted' after an iOS phone call or Siri
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed' && !document.hidden) void this.ctx.resume();
  }

  setVolumes(v: { master: number; sfx: number }) { this.vol = { master: v.master, sfx: v.sfx }; this.applyVolumes(); }
  setEnabled(on: boolean) { this.enabled = on; this.applyVolumes(); }
  /** Night (rain) or dawn (the ending: the rain stops). */
  setMood(m: 'night' | 'dawn') { this.rain = m === 'dawn' ? 0 : 1; this.applyVolumes(); }

  private applyVolumes() {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime, on = this.enabled ? 1 : 0;
    this.master.gain.setTargetAtTime(this.vol.master * on, t, .05);
    this.sfxBus!.gain.setTargetAtTime(this.vol.sfx, t, .05);
    this.ambBus!.gain.setTargetAtTime(this.vol.sfx * .9, t, .2);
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
