/**
 * Cohesive realistic ODM procedural foley synthesizer.
 * Pure shaped noise bursts, metallic iron harmonics, taut steel winch whirr,
 * smooth low-fatigue gas hiss, altitude wind, FreeFall dive rush, slide scrape,
 * footsteps, Megadash sonic cannon, and pneumatic Dodge burst.
 */
export interface ContinuousAudioState {
  speed: number;
  gasBoosting: boolean;
  sliding: boolean;
  slideSpeed: number;
  wireExtending: boolean;
  reeling: boolean;
  reelSpeed: number;
  freeFalling: boolean;
  freeFallDive: number; // 0 = open limbs (slow/quiet), 1 = head-first tucked (fast/loud)
}

export class OdmAudio {
  private ctx: AudioContext | null = null;
  private whiteBuf: AudioBuffer | null = null;
  private pinkBuf: AudioBuffer | null = null;
  private brownBuf: AudioBuffer | null = null;
  private spearFireBuf: AudioBuffer | null = null;
  private spearLaunchBuf: AudioBuffer | null = null;
  private rpgBlastBuf: AudioBuffer | null = null;
  private thunderBuf: AudioBuffer | null = null;
  private electricArcBuf: AudioBuffer | null = null;

  // Continuous loop nodes
  private gasGain: GainNode | null = null;
  private gasLowGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private fallGain: GainNode | null = null;
  private fallFilter: BiquadFilterNode | null = null;

  // Continuous steel wire OUT (flying toward target)
  private wireOutGain: GainNode | null = null;
  private wireOutBp1: BiquadFilterNode | null = null;
  private wireOutBp2: BiquadFilterNode | null = null;
  private wireOutToneGain: GainNode | null = null;
  private wireOutRatchetOsc: OscillatorNode | null = null;

  // Continuous steel wire REEL/PULL (same metallic steel wire DNA, faster & speed-scaled!)
  private wireReelGain: GainNode | null = null;
  private wireReelBp1: BiquadFilterNode | null = null;
  private wireReelBp2: BiquadFilterNode | null = null;
  private wireReelToneOsc: OscillatorNode | null = null;
  private wireReelToneGain: GainNode | null = null;
  private wireReelRatchetOsc: OscillatorNode | null = null;

  private slideGain: GainNode | null = null;
  private slideMetalGain: GainNode | null = null;

  private masterGain: GainNode | null = null;
  private masterVolume = 0.85;
  private enabled = true;
  private initialized = false;
  private lastElectricTime = 0;

  private get out(): AudioNode {
    return this.masterGain ?? this.ctx!.destination;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? this.masterVolume : 0, this.ctx.currentTime, 0.02);
    }
    if (!enabled && this.ctx) {
      this.silenceAll();
    }
  }

  setVolume(volume: number) {
    const v = Math.max(0, Math.min(1, volume));
    this.masterVolume = v;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? v : 0, this.ctx.currentTime, 0.02);
    }
  }

  public silenceAll() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.gasGain?.gain.setTargetAtTime(0, t, 0.015);
    this.gasLowGain?.gain.setTargetAtTime(0, t, 0.015);
    this.windGain?.gain.setTargetAtTime(0, t, 0.03);
    this.fallGain?.gain.setTargetAtTime(0, t, 0.025);
    this.wireOutGain?.gain.setTargetAtTime(0, t, 0.015);
    this.wireOutToneGain?.gain.setTargetAtTime(0, t, 0.015);
    this.wireReelGain?.gain.setTargetAtTime(0, t, 0.02);
    this.wireReelToneGain?.gain.setTargetAtTime(0, t, 0.02);
    this.slideGain?.gain.setTargetAtTime(0, t, 0.02);
    this.slideMetalGain?.gain.setTargetAtTime(0, t, 0.02);
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.initialized = true;
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.masterVolume : 0;
      this.masterGain.connect(this.ctx.destination);

      const sr = this.ctx.sampleRate;
      const len = sr * 2;

      // White noise buffer (crisp metal transients, clicks, braided wire friction)
      this.whiteBuf = this.ctx.createBuffer(1, len, sr);
      const wd = this.whiteBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        wd[i] = Math.random() * 2 - 1;
      }

      // Soft pink noise buffer (silky smooth air, wind, turbine, slide grit)
      this.pinkBuf = this.ctx.createBuffer(1, len, sr);
      const pd = this.pinkBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        pd[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.14) * 1.35));
      }

      // Deep brown noise buffer (heavy concussion, rocket roar, shockwave mass)
      this.brownBuf = this.ctx.createBuffer(1, len, sr);
      const bd = this.brownBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.045 * white) / 1.045;
        bd[i] = Math.max(-1, Math.min(1, lastOut * 3.8));
      }

      // Pre-rendered physically modeled Thunder Spear SFX buffers (dry, no cave reverb)
      this.spearFireBuf = this.buildRocketFireBuffer(sr);
      this.spearLaunchBuf = this.buildRocketLaunchBuffer(sr);
      this.rpgBlastBuf = this.buildRpgBlastBuffer(sr);
      this.thunderBuf = this.buildThunderStrikeBuffer(sr);
      this.electricArcBuf = this.buildElectricArcBuffer(sr);

      // 1. Soft silky gas steam layer (softer & smoother, not harsh!)
      const gasSrc = this.ctx.createBufferSource();
      gasSrc.buffer = this.pinkBuf;
      gasSrc.loop = true;
      const gasBp = this.ctx.createBiquadFilter();
      gasBp.type = 'bandpass';
      gasBp.frequency.value = 1850;
      gasBp.Q.value = 0.6;
      this.gasGain = this.ctx.createGain();
      this.gasGain.gain.value = 0;
      gasSrc.connect(gasBp);
      gasBp.connect(this.gasGain);
      this.gasGain.connect(this.out);
      gasSrc.start();

      // 2. Subtle warm turbine bed under gas boost
      const gasLowSrc = this.ctx.createBufferSource();
      gasLowSrc.buffer = this.pinkBuf;
      gasLowSrc.loop = true;
      const gasLp = this.ctx.createBiquadFilter();
      gasLp.type = 'lowpass';
      gasLp.frequency.value = 260;
      gasLp.Q.value = 0.9;
      this.gasLowGain = this.ctx.createGain();
      this.gasLowGain.gain.value = 0;
      gasLowSrc.connect(gasLp);
      gasLp.connect(this.gasLowGain);
      this.gasLowGain.connect(this.out);
      gasLowSrc.start();

      // 3. Soft high-speed wind rush (ONLY audible at genuinely high speed!)
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.pinkBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 280;
      this.windFilter.Q.value = 0.5;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.out);
      windSrc.start();

      // 4. Dedicated FreeFall dive air rush (louder/sharper tucked, quieter/softer open!)
      const fallSrc = this.ctx.createBufferSource();
      fallSrc.buffer = this.pinkBuf;
      fallSrc.loop = true;
      this.fallFilter = this.ctx.createBiquadFilter();
      this.fallFilter.type = 'bandpass';
      this.fallFilter.frequency.value = 420;
      this.fallFilter.Q.value = 0.55;
      this.fallGain = this.ctx.createGain();
      this.fallGain.gain.value = 0;
      fallSrc.connect(this.fallFilter);
      this.fallFilter.connect(this.fallGain);
      this.fallGain.connect(this.out);
      fallSrc.start();

      // 5A. Continuous BRAIDED STEEL WIRE flying OUT (metallic hiss + ratchet modulation + wire whine)
      const wireOutSrc = this.ctx.createBufferSource();
      wireOutSrc.buffer = this.whiteBuf;
      wireOutSrc.loop = true;
      this.wireOutBp1 = this.ctx.createBiquadFilter();
      this.wireOutBp1.type = 'bandpass';
      this.wireOutBp1.frequency.value = 1750;
      this.wireOutBp1.Q.value = 5.2;
      this.wireOutBp2 = this.ctx.createBiquadFilter();
      this.wireOutBp2.type = 'bandpass';
      this.wireOutBp2.frequency.value = 3450;
      this.wireOutBp2.Q.value = 6.4;

      const wireOutSum = this.ctx.createGain();
      wireOutSum.gain.value = 0.72;
      const wireOutBp2Gain = this.ctx.createGain();
      wireOutBp2Gain.gain.value = 0.55;
      wireOutSrc.connect(this.wireOutBp1);
      wireOutSrc.connect(this.wireOutBp2);
      this.wireOutBp1.connect(wireOutSum);
      this.wireOutBp2.connect(wireOutBp2Gain);
      wireOutBp2Gain.connect(wireOutSum);

      // Spool-teeth ratchet modulation on wire pay-out
      const wireOutAm = this.ctx.createGain();
      wireOutAm.gain.value = 0.75;
      this.wireOutRatchetOsc = this.ctx.createOscillator();
      this.wireOutRatchetOsc.type = 'triangle';
      this.wireOutRatchetOsc.frequency.value = 46;
      const wireOutRatchetDepth = this.ctx.createGain();
      wireOutRatchetDepth.gain.value = 0.35;
      this.wireOutRatchetOsc.connect(wireOutRatchetDepth);
      wireOutRatchetDepth.connect(wireOutAm.gain);
      this.wireOutRatchetOsc.start();

      this.wireOutGain = this.ctx.createGain();
      this.wireOutGain.gain.value = 0;
      wireOutSum.connect(wireOutAm);
      wireOutAm.connect(this.wireOutGain);
      this.wireOutGain.connect(this.out);
      wireOutSrc.start();

      // Metallic singing steel-wire harmonic while firing out
      const wireOutTone = this.ctx.createOscillator();
      wireOutTone.type = 'sawtooth';
      wireOutTone.frequency.value = 640;
      const wireOutToneFilter = this.ctx.createBiquadFilter();
      wireOutToneFilter.type = 'bandpass';
      wireOutToneFilter.frequency.value = 1920;
      wireOutToneFilter.Q.value = 5.0;
      this.wireOutToneGain = this.ctx.createGain();
      this.wireOutToneGain.gain.value = 0;
      wireOutTone.connect(wireOutToneFilter);
      wireOutToneFilter.connect(this.wireOutToneGain);
      this.wireOutToneGain.connect(this.out);
      wireOutTone.start();

      // 5B. Continuous BRAIDED STEEL WIRE REELING/PULLING (same metallic steel wire timbre, faster & speed-scaled!)
      const wireReelSrc = this.ctx.createBufferSource();
      wireReelSrc.buffer = this.whiteBuf;
      wireReelSrc.loop = true;
      this.wireReelBp1 = this.ctx.createBiquadFilter();
      this.wireReelBp1.type = 'bandpass';
      this.wireReelBp1.frequency.value = 1550;
      this.wireReelBp1.Q.value = 5.5;
      this.wireReelBp2 = this.ctx.createBiquadFilter();
      this.wireReelBp2.type = 'bandpass';
      this.wireReelBp2.frequency.value = 3200;
      this.wireReelBp2.Q.value = 6.8;

      const wireReelSum = this.ctx.createGain();
      wireReelSum.gain.value = 0.7;
      const wireReelBp2Gain = this.ctx.createGain();
      wireReelBp2Gain.gain.value = 0.58;
      wireReelSrc.connect(this.wireReelBp1);
      wireReelSrc.connect(this.wireReelBp2);
      this.wireReelBp1.connect(wireReelSum);
      this.wireReelBp2.connect(wireReelBp2Gain);
      wireReelBp2Gain.connect(wireReelSum);

      // Faster speed-reactive ratchet modulation for steel cable spooling back
      const wireReelAm = this.ctx.createGain();
      wireReelAm.gain.value = 0.72;
      this.wireReelRatchetOsc = this.ctx.createOscillator();
      this.wireReelRatchetOsc.type = 'triangle';
      this.wireReelRatchetOsc.frequency.value = 65;
      const wireReelRatchetDepth = this.ctx.createGain();
      wireReelRatchetDepth.gain.value = 0.38;
      this.wireReelRatchetOsc.connect(wireReelRatchetDepth);
      wireReelRatchetDepth.connect(wireReelAm.gain);
      this.wireReelRatchetOsc.start();

      this.wireReelGain = this.ctx.createGain();
      this.wireReelGain.gain.value = 0;
      wireReelSum.connect(wireReelAm);
      wireReelAm.connect(this.wireReelGain);
      this.wireReelGain.connect(this.out);
      wireReelSrc.start();

      // Speed-scaled metallic steel-wire singing overtone while reeling
      this.wireReelToneOsc = this.ctx.createOscillator();
      this.wireReelToneOsc.type = 'sawtooth';
      this.wireReelToneOsc.frequency.value = 720;
      const wireReelToneFilter = this.ctx.createBiquadFilter();
      wireReelToneFilter.type = 'bandpass';
      wireReelToneFilter.frequency.value = 2250;
      wireReelToneFilter.Q.value = 4.6;
      this.wireReelToneGain = this.ctx.createGain();
      this.wireReelToneGain.gain.value = 0;
      this.wireReelToneOsc.connect(wireReelToneFilter);
      wireReelToneFilter.connect(this.wireReelToneGain);
      this.wireReelToneGain.connect(this.out);
      this.wireReelToneOsc.start();

      // 6. Layered ground slide foley: gritty friction + subtle metallic boot skim
      const slideSrc = this.ctx.createBufferSource();
      slideSrc.buffer = this.pinkBuf;
      slideSrc.loop = true;
      const slideBp = this.ctx.createBiquadFilter();
      slideBp.type = 'bandpass';
      slideBp.frequency.value = 1050;
      slideBp.Q.value = 0.7;
      this.slideGain = this.ctx.createGain();
      this.slideGain.gain.value = 0;
      slideSrc.connect(slideBp);
      slideBp.connect(this.slideGain);
      this.slideGain.connect(this.out);
      slideSrc.start();

      const slideMetalSrc = this.ctx.createBufferSource();
      slideMetalSrc.buffer = this.whiteBuf;
      slideMetalSrc.loop = true;
      const slideMetalBp = this.ctx.createBiquadFilter();
      slideMetalBp.type = 'bandpass';
      slideMetalBp.frequency.value = 2450;
      slideMetalBp.Q.value = 3.2;
      this.slideMetalGain = this.ctx.createGain();
      this.slideMetalGain.gain.value = 0;
      slideMetalSrc.connect(slideMetalBp);
      slideMetalBp.connect(this.slideMetalGain);
      this.slideMetalGain.connect(this.out);
      slideMetalSrc.start();
    } catch {
      // Ignore in headless environments
    }
  }

  updateContinuous(state: ContinuousAudioState) {
    if (!this.ctx || !this.gasGain || !this.gasLowGain || !this.windGain || !this.windFilter) {
      return;
    }
    if (!this.enabled) {
      this.silenceAll();
      return;
    }

    const t = this.ctx.currentTime;

    // Soft smooth gas boost hiss (gentle & snappy, cuts off instantly!)
    this.gasGain.gain.setTargetAtTime(state.gasBoosting ? 0.068 : 0, t, state.gasBoosting ? 0.02 : 0.012);
    this.gasLowGain.gain.setTargetAtTime(state.gasBoosting ? 0.095 : 0, t, state.gasBoosting ? 0.024 : 0.012);

    // 5A. Continuous BRAIDED STEEL WIRE flying OUT until latch or retract
    if (this.wireOutGain && this.wireOutToneGain) {
      this.wireOutGain.gain.setTargetAtTime(state.wireExtending ? 0.145 : 0, t, 0.012);
      this.wireOutToneGain.gain.setTargetAtTime(state.wireExtending ? 0.028 : 0, t, 0.014);
      if (state.wireExtending && this.wireOutRatchetOsc) {
        this.wireOutRatchetOsc.frequency.setTargetAtTime(52, t, 0.02);
      }
    }

    // 5B. Continuous BRAIDED STEEL WIRE REELING/PULLING (faster, pitch/ratchet scale with speed!)
    if (
      this.wireReelGain &&
      this.wireReelBp1 &&
      this.wireReelBp2 &&
      this.wireReelRatchetOsc &&
      this.wireReelToneOsc &&
      this.wireReelToneGain
    ) {
      const rn = state.reeling ? Math.max(0, Math.min(1, state.reelSpeed / 135)) : 0;
      const active = state.reeling && rn > 0.02;
      this.wireReelGain.gain.setTargetAtTime(active ? 0.06 + rn * 0.115 : 0, t, 0.026);
      this.wireReelToneGain.gain.setTargetAtTime(active ? 0.014 + rn * 0.03 : 0, t, 0.028);
      if (active) {
        this.wireReelBp1.frequency.setTargetAtTime(1400 + rn * 1800, t, 0.03);
        this.wireReelBp2.frequency.setTargetAtTime(2900 + rn * 2600, t, 0.03);
        this.wireReelRatchetOsc.frequency.setTargetAtTime(42 + rn * 118, t, 0.03);
        this.wireReelToneOsc.frequency.setTargetAtTime(600 + rn * 1150, t, 0.032);
      }
    }

    // Ground slide foley scaled cleanly to horizontal speed (grit + light spark/metal skim)
    if (this.slideGain && this.slideMetalGain) {
      const sl = state.sliding ? Math.max(0, Math.min(1, state.slideSpeed / 85)) : 0;
      this.slideGain.gain.setTargetAtTime(state.sliding ? 0.028 + sl * 0.065 : 0, t, state.sliding ? 0.03 : 0.015);
      this.slideMetalGain.gain.setTargetAtTime(state.sliding ? 0.008 + sl * 0.02 : 0, t, state.sliding ? 0.03 : 0.015);
    }

    // Wind rush: COMPLETELY OFF while walking, running, or slow moving (< 55 m/s)!
    const wn = state.freeFalling
      ? 0
      : Math.max(0, Math.min(1, (state.speed - 55) / 100));
    this.windGain.gain.setTargetAtTime(wn * wn * 0.068, t, 0.05);
    this.windFilter.frequency.setTargetAtTime(280 + wn * 820, t, 0.06);

    // FreeFall air rush: louder & sharper when diving head-first, instant quiet cutoff on landing!
    if (this.fallGain && this.fallFilter) {
      if (state.freeFalling) {
        const d = Math.max(0, Math.min(1, state.freeFallDive));
        const targetGain = 0.028 + d * 0.088;
        const targetFreq = 320 + d * 740;
        this.fallGain.gain.setTargetAtTime(targetGain, t, 0.045);
        this.fallFilter.frequency.setTargetAtTime(targetFreq, t, 0.05);
      } else {
        this.fallGain.gain.setTargetAtTime(0, t, 0.018);
      }
    }
  }

  /** Helper: short crisp damped iron/steel clink or clank */
  private playMetallicRing(
    time: number,
    freqA: number,
    freqB: number,
    q: number,
    volume: number,
    decay: number
  ) {
    if (!this.ctx || !this.whiteBuf) return;
    const freqs = [freqA, freqB];
    for (let i = 0; i < freqs.length; i++) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freqs[i];
      bp.Q.value = q;
      const g = this.ctx.createGain();
      const v = i === 0 ? volume : volume * 0.5;
      g.gain.setValueAtTime(v, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + decay);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.out);
      src.start(time);
      src.stop(time + decay + 0.01);
    }
  }

  /** Hook firing outward: crisp mechanical launch pin snap + tight pneumatic release */
  playHookFire() {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;

    // 1. Crisp iron latch pin click
    this.playMetallicRing(t, 2850, 4120, 9.0, 0.095, 0.045);

    // 2. Tight pneumatic release pop
    const air = this.ctx.createBufferSource();
    air.buffer = this.pinkBuf;
    const af = this.ctx.createBiquadFilter();
    af.type = 'bandpass';
    af.frequency.setValueAtTime(2250, t);
    af.frequency.exponentialRampToValueAtTime(920, t + 0.075);
    af.Q.value = 0.85;
    const ag = this.ctx.createGain();
    ag.gain.setValueAtTime(0.001, t);
    ag.gain.linearRampToValueAtTime(0.115, t + 0.006);
    ag.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    air.connect(af);
    af.connect(ag);
    ag.connect(this.out);
    air.start(t);
    air.stop(t + 0.09);
  }

  /** Hook iron anchor impact: solid thud + realistic metallic iron ring (triggered on exact hit!) */
  playHookLatch() {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;

    // Solid concrete/stone anchor bite thump
    const thud = this.ctx.createBufferSource();
    thud.buffer = this.pinkBuf;
    const lf = this.ctx.createBiquadFilter();
    lf.type = 'lowpass';
    lf.frequency.value = 240;
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0.22, t);
    lg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    thud.connect(lf);
    lf.connect(lg);
    lg.connect(this.out);
    thud.start(t);
    thud.stop(t + 0.1);

    // Sharp metallic iron piton clang + ringing overtone
    this.playMetallicRing(t, 2050, 3680, 11.5, 0.145, 0.11);
    this.playMetallicRing(t + 0.006, 1280, 2920, 7.5, 0.085, 0.08);
  }

  /** Hook retracting BACK: fast metallic steel-wire zip IN + iron housing CLANK on impact */
  playHookRelease() {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    const t = this.ctx.currentTime;

    // 1. Braided steel wire whipping rapidly back toward hip spool
    const zipBack = this.ctx.createBufferSource();
    zipBack.buffer = this.whiteBuf;
    const zf = this.ctx.createBiquadFilter();
    zf.type = 'bandpass';
    zf.frequency.setValueAtTime(1250, t);
    zf.frequency.exponentialRampToValueAtTime(3600, t + 0.068);
    zf.Q.value = 5.2;
    const zg = this.ctx.createGain();
    zg.gain.setValueAtTime(0.085, t);
    zg.gain.exponentialRampToValueAtTime(0.001, t + 0.078);
    zipBack.connect(zf);
    zf.connect(zg);
    zg.connect(this.out);
    zipBack.start(t);
    zipBack.stop(t + 0.085);

    // 2. Iron CLANK as the steel grapple snaps back into its metal housing!
    this.playMetallicRing(t + 0.064, 1620, 2940, 8.8, 0.115, 0.08);
  }

  /** Powerful Megadash: crisp air-cannon boom + smooth fast jet tear */
  playMegadash() {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;

    // Tight punchy sonic boom sub
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, t);
    sub.frequency.exponentialRampToValueAtTime(36, t + 0.2);
    sg.gain.setValueAtTime(0.28, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
    sub.connect(sg);
    sg.connect(this.out);
    sub.start(t);
    sub.stop(t + 0.24);

    // Smooth rapid pressurized gas blast
    const jet = this.ctx.createBufferSource();
    jet.buffer = this.pinkBuf;
    const jf = this.ctx.createBiquadFilter();
    jf.type = 'bandpass';
    jf.frequency.setValueAtTime(2050, t);
    jf.frequency.exponentialRampToValueAtTime(390, t + 0.28);
    jf.Q.value = 0.65;
    const jg = this.ctx.createGain();
    jg.gain.setValueAtTime(0.001, t);
    jg.gain.linearRampToValueAtTime(0.18, t + 0.012);
    jg.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    jet.connect(jf);
    jf.connect(jg);
    jg.connect(this.out);
    jet.start(t);
    jet.stop(t + 0.31);

    // Crisp pressure valve crack
    this.playMetallicRing(t, 2600, 1400, 3.0, 0.055, 0.045);
  }

  /** Snappy upward diagonal Dodge air burst */
  playDodge() {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;

    const punch = this.ctx.createBufferSource();
    punch.buffer = this.pinkBuf;
    const pf = this.ctx.createBiquadFilter();
    pf.type = 'bandpass';
    pf.frequency.setValueAtTime(680, t);
    pf.frequency.exponentialRampToValueAtTime(1450, t + 0.14);
    pf.Q.value = 0.75;
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.001, t);
    pg.gain.linearRampToValueAtTime(0.16, t + 0.01);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    punch.connect(pf);
    pf.connect(pg);
    pg.connect(this.out);
    punch.start(t);
    punch.stop(t + 0.2);

    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.whiteBuf;
    const hf = this.ctx.createBiquadFilter();
    hf.type = 'bandpass';
    hf.frequency.setValueAtTime(2200, t);
    hf.frequency.exponentialRampToValueAtTime(1050, t + 0.14);
    hf.Q.value = 0.85;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.075, t);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    hiss.connect(hf);
    hf.connect(hg);
    hg.connect(this.out);
    hiss.start(t);
    hiss.stop(t + 0.17);
  }

  /** Soft rhythmic grounded footstep tap/scuff */
  playFootstep(intensity: number) {
    if (!this.enabled || !this.ctx || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.08, Math.max(0.025, intensity * 0.075));
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 260 + Math.random() * 140;
    f.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    src.connect(f);
    f.connect(g);
    g.connect(this.out);
    src.start(t);
    src.stop(t + 0.07);
  }

  playLand(intensity: number) {
    if (!this.enabled || !this.ctx || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.2, Math.max(0.04, intensity * 0.19));
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 180;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    src.connect(f);
    f.connect(g);
    g.connect(this.out);
    src.start(t);
    src.stop(t + 0.14);
  }

  /** Tight, dry, serious steel blade air-cut slash */
  playSwordSlash(heavy = false) {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const dur = heavy ? 0.26 : 0.17;

    // Dense focused air slice (lower & tighter than before — no hollow sweep)
    const air = this.ctx.createBufferSource();
    air.buffer = this.pinkBuf;
    const af = this.ctx.createBiquadFilter();
    af.type = 'bandpass';
    af.frequency.setValueAtTime(heavy ? 1250 : 1650, t);
    af.frequency.exponentialRampToValueAtTime(heavy ? 260 : 380, t + dur);
    af.Q.value = 0.85;
    const ag = this.ctx.createGain();
    ag.gain.setValueAtTime(0.001, t);
    ag.gain.linearRampToValueAtTime(heavy ? 0.22 : 0.16, t + 0.014);
    ag.gain.exponentialRampToValueAtTime(0.001, t + dur);
    air.connect(af);
    af.connect(ag);
    ag.connect(this.out);
    air.start(t);
    air.stop(t + dur + 0.01);

    // Subtle crisp edge transient
    this.playMetallicRing(t, heavy ? 1750 : 2250, heavy ? 2900 : 3500, 4.5, heavy ? 0.055 : 0.04, 0.085);
  }

  /** Dry, tight rotary blade cuts for the 1.0s aerial spin attack */
  playSwordSpin() {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const st = t + i * 0.22;
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(1450 + i * 90, st);
      f.frequency.exponentialRampToValueAtTime(320, st + 0.16);
      f.Q.value = 0.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.135, st + 0.016);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.18);
      src.connect(f);
      f.connect(g);
      g.connect(this.out);
      src.start(st);
      src.stop(st + 0.19);
      this.playMetallicRing(st, 1900 + i * 80, 3100, 4.8, 0.032, 0.075);
    }
  }

  /** Solid grounded blade hit: tight low thud + short steel bite */
  playDummyHit() {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;

    const thud = this.ctx.createBufferSource();
    thud.buffer = this.pinkBuf;
    const lf = this.ctx.createBiquadFilter();
    lf.type = 'lowpass';
    lf.frequency.value = 260;
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0.24, t);
    lg.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    thud.connect(lf);
    lf.connect(lg);
    lg.connect(this.out);
    thud.start(t);
    thud.stop(t + 0.11);

    this.playMetallicRing(t, 1450, 2650, 5.2, 0.09, 0.065);
  }

  /** Dry sharp steel snap when a blade breaks */
  playBladeBreak() {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    const t = this.ctx.currentTime;

    // Short sharp fracture crack
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.whiteBuf;
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.value = 1850;
    cf.Q.value = 1.1;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.22, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    crack.connect(cf);
    cf.connect(cg);
    cg.connect(this.out);
    crack.start(t);
    crack.stop(t + 0.065);

    this.playMetallicRing(t, 2050, 3600, 6.5, 0.11, 0.1);
  }

  /** Grounded mechanical blade draw: low metallic slide + double lock click */
  playBladeReload() {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    const t = this.ctx.currentTime;

    const slide = this.ctx.createBufferSource();
    slide.buffer = this.whiteBuf;
    const sf = this.ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.setValueAtTime(950, t);
    sf.frequency.exponentialRampToValueAtTime(2600, t + 0.16);
    sf.Q.value = 3.2;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.095, t + 0.03);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    slide.connect(sf);
    sf.connect(sg);
    sg.connect(this.out);
    slide.start(t);
    slide.stop(t + 0.21);

    this.playMetallicRing(t + 0.18, 1450, 2550, 6.5, 0.09, 0.055);
    this.playMetallicRing(t + 0.28, 1250, 2200, 7.0, 0.105, 0.065);
  }

  /** Dry mechanical click when trying to slash with broken blades */
  playEmptyHiltClick() {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    this.playMetallicRing(this.ctx.currentTime, 900, 1600, 5.5, 0.06, 0.032);
  }

  /** Resupply station refill clicks */
  playResupply() {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    this.playMetallicRing(t, 1250, 2150, 7.0, 0.08, 0.065);
    this.playMetallicRing(t + 0.09, 1650, 2750, 7.5, 0.09, 0.08);
    this.playMetallicRing(t + 0.18, 2100, 3400, 8.0, 0.1, 0.11);
  }

  /** Tight dry mechanical lock click switching between Swords and Thunder Spears */
  playWeaponSwitch(toSpears: boolean) {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    if (toSpears) {
      this.playMetallicRing(t, 640, 1220, 4.8, 0.09, 0.05);
      this.playMetallicRing(t + 0.06, 860, 1650, 5.8, 0.105, 0.065);
    } else {
      this.playMetallicRing(t, 1400, 2500, 6.2, 0.08, 0.05);
      this.playMetallicRing(t + 0.055, 1750, 3050, 6.8, 0.085, 0.05);
    }
  }

  /** Dry mechanical blade release & flick */
  playBladeEject() {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    this.playMetallicRing(t, 1550, 2700, 6.0, 0.1, 0.065);

    const flick = this.ctx.createBufferSource();
    flick.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, t);
    bp.frequency.exponentialRampToValueAtTime(520, t + 0.16);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    flick.connect(bp);
    bp.connect(g);
    g.connect(this.out);
    flick.start(t);
    flick.stop(t + 0.19);
  }

  private normalizeBuffer(buf: AudioBuffer, targetPeak: number) {
    const data = buf.getChannelData(0);
    let max = 0;
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > max) max = a;
    }
    if (max > 0.0001) {
      const gain = targetPeak / max;
      for (let i = 0; i < data.length; i++) {
        data[i] *= gain;
      }
    }
  }

  /** Sample-level rocket/torch combustion fire with irregular turbulence & real flame crackle */
  private buildRocketFireBuffer(sr: number): AudioBuffer {
    const dur = 0.56;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);

    let turb = 0.5;
    let lpLow = 0;
    let lpMid = 0;
    let prevW = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const p = i / len;
      const w = Math.random() * 2 - 1;
      // Smooth envelope: quick ignition catch -> building flame roar -> brief tail
      const env = Math.min(1, t / 0.045) * (0.48 + 0.52 * p) * Math.min(1, (dur - t) / 0.055);
      // Organic random-walk flame turbulence (not a robotic sine/triangle LFO)
      turb += ((Math.random() * 2 - 1) * 0.045) - (turb - 0.55) * 0.0018;
      turb = Math.max(0.18, Math.min(1.0, turb));

      // Deep roaring combustion air
      const alphaLow = 0.025 + p * 0.045;
      lpLow += (w - lpLow) * alphaLow;
      // Hot rushing mid-band gas torch stream
      lpMid += (w - lpMid) * (0.12 + p * 0.14);
      const hp = w - prevW;
      prevW = w;

      const roar = lpLow * 2.9 * (0.6 + turb * 0.75);
      const hiss = (lpMid - lpLow) * 1.15 * (0.55 + p * 0.65);
      const sizzle = hp * 0.12 * turb;
      d[i] = Math.tanh((roar + hiss + sizzle) * env * 1.65);
    }

    // Add natural crackling fire pops across the burn
    const pops = 115;
    for (let k = 0; k < pops; k++) {
      const start = Math.floor(Math.random() * (len - 260));
      const popLen = 35 + Math.floor(Math.random() * 160);
      const amp = (0.12 + Math.random() * 0.34) * (0.5 + 0.5 * (start / len));
      const polarity = Math.random() < 0.5 ? 1 : -1;
      for (let j = 0; j < popLen && start + j < len; j++) {
        const dec = Math.exp(-j / (popLen * 0.28));
        d[start + j] += (Math.random() * 2 - 1) * dec * amp * polarity;
      }
    }

    this.normalizeBuffer(buf, 0.85);
    return buf;
  }

  /** Sample-level solid-rocket motor ignition & launch receding cleanly */
  private buildRocketLaunchBuffer(sr: number): AudioBuffer {
    const dur = 0.88;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);

    let lp1 = 0;
    let lp2 = 0;
    let rough = 0.6;
    let kickPhase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const w = Math.random() * 2 - 1;
      // Sharp ignition pressure burst clearing the launcher tube
      const initSnap = Math.exp(-t / 0.022) * (w * 0.95);
      // Irregular physical tube punch (noise-perturbed low wave, not a boopy sine)
      const kickFreq = 52 + 62 * Math.exp(-t / 0.042);
      kickPhase += (2 * Math.PI * kickFreq) / sr;
      const kick = Math.sin(kickPhase + w * 0.14) * Math.exp(-t / 0.072) * 0.72;

      // Chaotic propellant combustion roughness
      rough += ((Math.random() * 2 - 1) * 0.07) - (rough - 0.62) * 0.002;
      rough = Math.max(0.25, Math.min(1.05, rough));

      // Sweeping rocket motor roar (Doppler darkening as it accelerates away)
      const motorEnv = Math.min(1, t / 0.01) * Math.exp(-t / 0.34);
      const cutLow = 0.022 + 0.11 * Math.exp(-t / 0.24);
      const cutHigh = 0.09 + 0.34 * Math.exp(-t / 0.18);
      lp1 += (w - lp1) * cutLow;
      lp2 += (w - lp2) * cutHigh;

      const motor = (lp1 * 2.1 + (lp2 - lp1) * 1.45) * rough * motorEnv;
      d[i] = Math.tanh((initSnap + kick + motor) * 1.45);
    }

    // Scattered burning propellant crackles in the first 0.25s
    for (let k = 0; k < 55; k++) {
      const start = Math.floor(Math.random() * sr * 0.28);
      const popLen = 25 + Math.floor(Math.random() * 90);
      const amp = (0.14 + Math.random() * 0.25) * Math.exp(-(start / sr) / 0.16);
      for (let j = 0; j < popLen && start + j < len; j++) {
        d[start + j] += (Math.random() * 2 - 1) * Math.exp(-j / (popLen * 0.3)) * amp;
      }
    }

    this.normalizeBuffer(buf, 0.88);
    return buf;
  }

  /** Sample-level RPG detonation: hard shockwave slap + chaotic pressure boom + dry debris tail */
  private buildRpgBlastBuffer(sr: number): AudioBuffer {
    const dur = 1.65;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);

    let lpSub = 0;
    let lpBody = 0;
    let lpMid = 0;
    let pA = 0;
    let pB = 0;
    let billow = 0.7;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const w = Math.random() * 2 - 1;

      // Instantaneous hard shockwave front ("KRAK!" of a real RPG warhead)
      const shock = Math.exp(-t / 0.018) * (w * 1.6 + Math.sign(w) * 0.35);

      // Irregular low-frequency pressure waves (no clean cartoon sine drop!)
      pA += (2 * Math.PI * (34 + 34 * Math.exp(-t / 0.09) + lpSub * 8)) / sr;
      pB += (2 * Math.PI * (58 + 42 * Math.exp(-t / 0.06))) / sr;
      const pressure =
        (Math.sin(pA) * 0.55 + Math.sin(pB + w * 0.22) * 0.35) * Math.exp(-t / 0.22);

      // Rolling combustion billow turbulence
      billow += ((Math.random() * 2 - 1) * 0.055) - (billow - 0.65) * 0.0014;
      billow = Math.max(0.28, Math.min(1.05, billow));

      lpSub += (w - lpSub) * (0.012 + 0.024 * Math.exp(-t / 0.25));
      lpBody += (w - lpBody) * (0.032 + 0.14 * Math.exp(-t / 0.22));
      lpMid += (w - lpMid) * (0.14 + 0.38 * Math.exp(-t / 0.12));

      const blastEnv = Math.min(1, t / 0.004) * Math.exp(-t / 0.52);
      const body = (lpSub * 2.4 + (lpBody - lpSub) * 1.85 + (lpMid - lpBody) * 0.9) * billow * blastEnv;

      // Asymmetric microphone-like soft clipping on the initial blast front
      const raw = shock + pressure * 0.95 + body;
      d[i] = Math.tanh((raw + 0.18 * raw * Math.abs(raw)) * 1.55);
    }

    // Crisp dry gravel/shrapnel micro-impacts in the decay tail
    for (let k = 0; k < 48; k++) {
      const tt = 0.06 + Math.pow(Math.random(), 1.45) * 1.15;
      const start = Math.floor(tt * sr);
      const popLen = 30 + Math.floor(Math.random() * 140);
      const amp = (0.1 + Math.random() * 0.22) * Math.exp(-tt / 0.55);
      for (let j = 0; j < popLen && start + j < len; j++) {
        d[start + j] += (Math.random() * 2 - 1) * Math.exp(-j / (popLen * 0.24)) * amp;
      }
    }

    this.normalizeBuffer(buf, 0.9);
    return buf;
  }

  /** Play pre-rendered sample-level rocket flame ignition buffer */
  playSpearCharge() {
    if (!this.enabled || !this.ctx || !this.spearFireBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.spearFireBuf;
    src.playbackRate.value = 0.96 + Math.random() * 0.08;
    const g = this.ctx.createGain();
    g.gain.value = 0.29;
    src.connect(g);
    g.connect(this.out);
    src.start(t);
  }

  /** Play pre-rendered sample-level solid rocket launch buffer */
  playSpearLaunch() {
    if (!this.enabled || !this.ctx || !this.spearLaunchBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.spearLaunchBuf;
    src.playbackRate.value = 0.95 + Math.random() * 0.1;
    const g = this.ctx.createGain();
    g.gain.value = 0.34;
    src.connect(g);
    g.connect(this.out);
    src.start(t);
  }

  /** Dry heavy spear impact thud */
  playSpearStick() {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    const th = this.ctx.createBufferSource();
    th.buffer = this.brownBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0.2, t);
    lg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    th.connect(lp);
    lp.connect(lg);
    lg.connect(this.out);
    th.start(t);
    th.stop(t + 0.14);

    this.playMetallicRing(t, 980, 1800, 5.0, 0.052, 0.052);
  }

  /** Play pre-rendered sample-level RPG explosion buffer */
  playRpgExplosion() {
    if (!this.enabled || !this.ctx || !this.rpgBlastBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.rpgBlastBuf;
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    const g = this.ctx.createGain();
    g.gain.value = 0.39;
    src.connect(g);
    g.connect(this.out);
    src.start(t);
  }

  /** Crisp fleshy hand bite snap starting Shifter transformation */
  playFleshBite() {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    const bite = this.ctx.createBufferSource();
    bite.buffer = this.whiteBuf;
    const bf = this.ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.setValueAtTime(1450, t);
    bf.frequency.exponentialRampToValueAtTime(420, t + 0.085);
    bf.Q.value = 1.6;
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.001, t);
    bg.gain.linearRampToValueAtTime(0.18, t + 0.008);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    bite.connect(bf);
    bf.connect(bg);
    bg.connect(this.out);
    bite.start(t);
    bite.stop(t + 0.12);

    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.pinkBuf;
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'lowpass';
    cf.frequency.value = 480;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.14, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    crunch.connect(cf);
    cf.connect(cg);
    cg.connect(this.out);
    crunch.start(t);
    crunch.stop(t + 0.1);
  }

  /**
   * Sample-level realistic atmospheric lightning strike & rolling storm thunder (4.8s):
   * - Sharp violent sky-tearing electrical rip (0..0.18s)
   * - Deep irregular air-displacement pressure boom (no cartoon sine drop!)
   * - Multi-peak distant cloud/mountain rolling thunder echoes tapering smoothly over ~4.8s
   */
  private buildThunderStrikeBuffer(sr: number): AudioBuffer {
    const dur = 4.8;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);

    let lpSub = 0;
    let lpLow = 0;
    let lpMid = 0;
    let rollWalk = 0.65;
    let pA = 0;
    let pB = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const w = Math.random() * 2 - 1;

      // 1. Sharp sky-splitting crack front (brief asymmetric air tear)
      const crackEnv =
        Math.exp(-t / 0.028) +
        0.55 * Math.exp(-Math.pow((t - 0.065) / 0.022, 2)) +
        0.35 * Math.exp(-Math.pow((t - 0.135) / 0.032, 2));
      const crack = w * crackEnv * 0.78;

      // 2. Heavy physical pressure clap (irregular low-frequency compression waves)
      pA += (2 * Math.PI * (28 + 26 * Math.exp(-t / 0.16) + lpSub * 14)) / sr;
      pB += (2 * Math.PI * (44 + 22 * Math.exp(-t / 0.11))) / sr;
      const boomEnv = Math.min(1, t / 0.008) * Math.exp(-t / 0.52);
      const pressure = (Math.sin(pA) * 0.6 + Math.sin(pB + w * 0.3) * 0.35) * boomEnv * 0.85;

      // 3. Organic multi-peak rolling thunder swells across clouds/terrain
      rollWalk += (Math.random() * 2 - 1) * 0.028 - (rollWalk - 0.58) * 0.0009;
      rollWalk = Math.max(0.2, Math.min(1.15, rollWalk));
      const swell =
        0.9 * Math.exp(-t / 0.9) +
        0.65 * Math.exp(-Math.pow((t - 0.82) / 0.42, 2)) +
        0.55 * Math.exp(-Math.pow((t - 1.65) / 0.58, 2)) +
        0.38 * Math.exp(-Math.pow((t - 2.65) / 0.68, 2)) +
        0.2 * Math.exp(-Math.pow((t - 3.6) / 0.75, 2));

      // Progressively darken filter cutoff as distant thunder rolls away
      const distDark = Math.exp(-t / 1.85);
      lpSub += (w - lpSub) * (0.006 + 0.01 * distDark);
      lpLow += (w - lpLow) * (0.016 + 0.048 * distDark);
      lpMid += (w - lpMid) * (0.05 + 0.22 * distDark);

      const rumble = (lpSub * 2.9 + (lpLow - lpSub) * 2.3 + (lpMid - lpLow) * 1.1) * rollWalk * swell;
      const fadeEnd = Math.min(1, (dur - t) / 0.35);
      const raw = (crack + pressure + rumble) * fadeEnd;
      d[i] = Math.tanh((raw + 0.14 * raw * Math.abs(raw)) * 1.25);
    }

    // Scattered jagged high-frequency air-breakdown crackle bursts in the first 0.45s
    for (let k = 0; k < 18; k++) {
      const tt = Math.pow(Math.random(), 1.4) * 0.45;
      const start = Math.floor(tt * sr);
      const streakLen = Math.floor((0.008 + Math.random() * 0.028) * sr);
      const amp = (0.14 + Math.random() * 0.24) * Math.exp(-tt / 0.26);
      let prev = 0;
      for (let j = 0; j < streakLen && start + j < len; j++) {
        const u = j / streakLen;
        const env = (u < 0.08 ? u / 0.08 : Math.exp(-(u - 0.08) * 3.8));
        const w = Math.random() * 2 - 1;
        // High-pass differentiate to keep it dry, crisp, and sizzling (never melodic or clicky)
        const hp = w - prev * 0.82;
        prev = w;
        d[start + j] += hp * env * amp;
      }
    }

    this.normalizeBuffer(buf, 0.94);
    return buf;
  }

  /**
   * Realistic high-voltage plasma / electric arc buffer (1.6s):
   * Built purely from chaotic stochastic air-breakdown micro-sparks, jagged ozone
   * ionization hiss, and noise-modulated 120Hz arc flutter — ZERO musical oscillators!
   */
  private buildElectricArcBuffer(sr: number): AudioBuffer {
    const dur = 1.6;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);

    let hpIn = 0;
    let hpOut = 0;
    let midLp = 0;
    let midHpIn = 0;
    let midHpOut = 0;
    let gateTarget = 0.4;
    let gate = 0.4;
    let gateCount = 0;

    // 1. Continuous chaotic ionized plasma bed (high-passed & mid-grit filtered noise)
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const w = Math.random() * 2 - 1;

      // Erratic sputter envelope mimicking unstable air ionization jumping gaps
      gateCount--;
      if (gateCount <= 0) {
        gateCount = Math.floor((0.004 + Math.random() * 0.022) * sr);
        gateTarget = Math.random() < 0.34 ? 0.08 + Math.random() * 0.18 : 0.45 + Math.random() * 0.85;
      }
      gate += (gateTarget - gate) * 0.035;

      // Subtle rectified 120Hz AC power-line roughness modulating NOISE (no synth tone!)
      const mainsMod = 0.52 + 0.48 * Math.pow(Math.abs(Math.sin(Math.PI * 118 * t + w * 0.08)), 1.6);

      // High-passed air sizzle (> 2.8kHz)
      const hp = 0.84 * (hpOut + w - hpIn);
      hpIn = w;
      hpOut = hp;

      // Mid-band raspy arc body (~900Hz..2.6kHz)
      midLp += (w - midLp) * 0.31;
      const mid = 0.91 * (midHpOut + midLp - midHpIn);
      midHpIn = midLp;
      midHpOut = mid;

      const bed = (hp * 0.55 + mid * 0.95) * gate * mainsMod;
      d[i] = Math.tanh(bed * 1.45);
    }

    // 2. Dense stochastic micro-discharge snaps (real arc crackling = hundreds of tiny dry sparks)
    const numSparks = 260;
    for (let s = 0; s < numSparks; s++) {
      const start = Math.floor(Math.random() * (len - 220));
      const burstLen = Math.floor((0.0005 + Math.random() * 0.0032) * sr);
      const amp = (0.35 + Math.random() * 0.95) * (Math.random() < 0.25 ? 1.55 : 0.72);
      const pol = Math.random() < 0.5 ? 1 : -1;
      let lp = 0;
      for (let j = 0; j < burstLen && start + j < len; j++) {
        const u = j / burstLen;
        const env = (u < 0.12 ? u / 0.12 : Math.exp(-(u - 0.12) * 5.2));
        const grit = (Math.random() * 2 - 1) * 0.78 + pol * 0.22;
        lp += (grit - lp) * 0.65;
        d[start + j] += lp * env * amp;
      }
    }

    // Soft-clip and normalize for crisp, raw high-voltage realism
    for (let i = 0; i < len; i++) {
      d[i] = Math.tanh(d[i] * 1.3);
    }
    this.normalizeBuffer(buf, 0.92);
    return buf;
  }

  /** Realistic high-voltage electricity / lightning arc crackle (for BOTH Attack & Female Titans!) */
  playElectricCrackle(intensity = 0.7) {
    if (!this.enabled || !this.ctx || !this.electricArcBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    if (t - this.lastElectricTime < 0.042) return;
    this.lastElectricTime = t;

    const lvl = Math.min(0.32, Math.max(0.06, intensity * 0.24));
    const dur = 0.14 + Math.min(0.24, intensity * 0.16);

    // 1. Primary stochastic high-voltage plasma crackle slice
    const arc = this.ctx.createBufferSource();
    arc.buffer = this.electricArcBuf;
    const startOff = Math.random() * Math.max(0.08, this.electricArcBuf.duration - dur - 0.05);
    arc.playbackRate.value = 0.88 + Math.random() * 0.34;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(520 + Math.random() * 380, t);

    const peak = this.ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.setValueAtTime(2600 + Math.random() * 1800, t);
    peak.Q.value = 1.25;
    peak.gain.value = 6.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(lvl * 1.15, t + 0.006);
    g.gain.setValueAtTime(lvl * 0.92, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    arc.connect(hp);
    hp.connect(peak);
    peak.connect(g);
    g.connect(this.out);
    arc.start(t, startOff, dur + 0.03);

    // 2. Crisp short secondary snap-arc offset slightly (layered natural electricity texture)
    const snapOff = 0.02 + Math.random() * 0.055;
    const snapDur = 0.055 + Math.random() * 0.08;
    const arc2 = this.ctx.createBufferSource();
    arc2.buffer = this.electricArcBuf;
    const startOff2 = Math.random() * Math.max(0.08, this.electricArcBuf.duration - snapDur - 0.05);
    arc2.playbackRate.value = 1.08 + Math.random() * 0.4;

    const bp2 = this.ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.setValueAtTime(3400 + Math.random() * 2400, t + snapOff);
    bp2.Q.value = 1.1;

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.001, t + snapOff);
    g2.gain.linearRampToValueAtTime(lvl * 0.72, t + snapOff + 0.005);
    g2.gain.exponentialRampToValueAtTime(0.001, t + snapOff + snapDur);

    arc2.connect(bp2);
    bp2.connect(g2);
    g2.connect(this.out);
    arc2.start(t + snapOff, startOff2, snapDur + 0.02);

    // 3. Soft ionized ozone air hiss tail
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.pinkBuf;
    const hf = this.ctx.createBiquadFilter();
    hf.type = 'highpass';
    hf.frequency.setValueAtTime(3200 + Math.random() * 1400, t);
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.001, t);
    hg.gain.linearRampToValueAtTime(lvl * 0.28, t + 0.012);
    hg.gain.exponentialRampToValueAtTime(0.001, t + dur * 1.15);
    hiss.connect(hf);
    hf.connect(hg);
    hg.connect(this.out);
    hiss.start(t, Math.random() * 0.8, dur * 1.2);
  }

  /** Realistic solid ice & crystal shatter burst (dry brittle crack + tumbling ice clatter + crisp constant-pitch shard glints) */
  playCrystalShatter(intensity = 1.0) {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const lvl = Math.min(0.42, Math.max(0.1, intensity * 0.3));

    // 1. Solid brittle impact thud (mass of thick ice breaking apart)
    const thud = this.ctx.createBufferSource();
    thud.buffer = this.brownBuf;
    const thudLp = this.ctx.createBiquadFilter();
    thudLp.type = 'lowpass';
    thudLp.frequency.setValueAtTime(320, t);
    thudLp.frequency.exponentialRampToValueAtTime(95, t + 0.14);
    const thudG = this.ctx.createGain();
    thudG.gain.setValueAtTime(0.001, t);
    thudG.gain.linearRampToValueAtTime(lvl * 1.05, t + 0.004);
    thudG.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    thud.connect(thudLp);
    thudLp.connect(thudG);
    thudG.connect(this.out);
    thud.start(t, Math.random() * 0.4, 0.18);

    // 2. Sharp dry ice fracture crunch (broadband crisp snap, zero pitch bend!)
    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.whiteBuf;
    const crunchBp = this.ctx.createBiquadFilter();
    crunchBp.type = 'bandpass';
    crunchBp.frequency.setValueAtTime(2800 + Math.random() * 900, t);
    crunchBp.Q.value = 0.75;
    const crunchG = this.ctx.createGain();
    crunchG.gain.setValueAtTime(0.001, t);
    crunchG.gain.linearRampToValueAtTime(lvl * 1.25, t + 0.003);
    crunchG.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    crunch.connect(crunchBp);
    crunchBp.connect(crunchG);
    crunchG.connect(this.out);
    crunch.start(t, Math.random() * 0.5, 0.14);

    // 3. Cascading broken ice chunk clatter (short tight filtered noise ticks scattering outward)
    for (let i = 0; i < 10; i++) {
      const off = 0.015 + Math.pow(Math.random(), 1.2) * 0.34;
      const tickDur = 0.016 + Math.random() * 0.036;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1900 + Math.random() * 4400, t + off);
      bp.Q.value = 3.2 + Math.random() * 3.8;
      const tg = this.ctx.createGain();
      const tickAmp = lvl * (0.28 + Math.random() * 0.45) * Math.exp(-off * 3.2);
      tg.gain.setValueAtTime(0.001, t + off);
      tg.gain.linearRampToValueAtTime(tickAmp, t + off + 0.002);
      tg.gain.exponentialRampToValueAtTime(0.001, t + off + tickDur);
      src.connect(bp);
      bp.connect(tg);
      tg.connect(this.out);
      src.start(t + off, Math.random() * 0.7, tickDur + 0.01);
    }

    // 4. Ultra-brief CONSTANT-PITCH glassy ice shard glints (NO downward string-twang pitch sweep!)
    const shardFreqs = [3420, 4180, 4960, 5630, 6420, 7180, 8140, 8820];
    for (let i = 0; i < shardFreqs.length; i++) {
      const off = 0.008 + Math.random() * 0.24;
      const pingDur = 0.022 + Math.random() * 0.042;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(shardFreqs[i] * (0.94 + Math.random() * 0.14), t + off);
      const pg = this.ctx.createGain();
      const pingAmp = lvl * (0.12 + Math.random() * 0.12) * Math.exp(-off * 2.8);
      pg.gain.setValueAtTime(0.001, t + off);
      pg.gain.linearRampToValueAtTime(pingAmp, t + off + 0.0015);
      pg.gain.exponentialRampToValueAtTime(0.001, t + off + pingDur);
      osc.connect(pg);
      pg.connect(this.out);
      osc.start(t + off);
      osc.stop(t + off + pingDur + 0.008);
    }
  }

  /** Massive realistic sky-to-ground Titan thunderclap & rolling storm echo */
  playTitanLightningStrike() {
    if (!this.enabled || !this.ctx || !this.thunderBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.thunderBuf;
    src.playbackRate.value = 0.96 + Math.random() * 0.08;
    const g = this.ctx.createGain();
    g.gain.value = 0.62;
    src.connect(g);
    g.connect(this.out);
    src.start(t);
  }

  /** Rising bone/flesh organic formation swell + continuous thunder pillar hum */
  playTitanForming() {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const rumble = this.ctx.createBufferSource();
    rumble.buffer = this.brownBuf;
    const rf = this.ctx.createBiquadFilter();
    rf.type = 'lowpass';
    rf.frequency.setValueAtTime(140, t);
    rf.frequency.exponentialRampToValueAtTime(480, t + 1.5);
    rf.frequency.exponentialRampToValueAtTime(180, t + 2.6);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.001, t);
    rg.gain.linearRampToValueAtTime(0.32, t + 0.45);
    rg.gain.exponentialRampToValueAtTime(0.001, t + 2.7);
    rumble.connect(rf);
    rf.connect(rg);
    rg.connect(this.out);
    rumble.start(t);
    rumble.stop(t + 2.75);

    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.pinkBuf;
    const hf = this.ctx.createBiquadFilter();
    hf.type = 'bandpass';
    hf.frequency.setValueAtTime(520, t);
    hf.frequency.exponentialRampToValueAtTime(1650, t + 2.0);
    hf.Q.value = 0.65;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.001, t);
    hg.gain.linearRampToValueAtTime(0.14, t + 0.7);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 2.6);
    hiss.connect(hf);
    hf.connect(hg);
    hg.connect(this.out);
    hiss.start(t);
    hiss.stop(t + 2.65);
  }

  /** Long sustained monstrous Attack Titan scream/roar (customizable duration!) */
  playTitanRoar(dur = 2.25) {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const holdEnd = dur * 0.68;

    // Sustained layered vocal cord growl + shrieking formant scream
    const freqs = [62, 66.5, 126, 188];
    for (const freq of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 1.1, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.62, t + 0.28);
      osc.frequency.linearRampToValueAtTime(freq * 1.5, t + holdEnd);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.68, t + dur);

      const vib = this.ctx.createOscillator();
      vib.type = 'sine';
      vib.frequency.value = 18 + Math.random() * 6;
      const vibG = this.ctx.createGain();
      vibG.gain.value = freq * 0.04;
      vib.connect(vibG);
      vibG.connect(osc.frequency);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(340, t);
      bp.frequency.exponentialRampToValueAtTime(980, t + 0.3);
      bp.frequency.linearRampToValueAtTime(840, t + holdEnd);
      bp.frequency.exponentialRampToValueAtTime(240, t + dur);
      bp.Q.value = 2.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(freq > 140 ? 0.1 : freq > 100 ? 0.14 : 0.24, t + 0.18);
      g.gain.linearRampToValueAtTime(freq > 140 ? 0.08 : 0.2, t + holdEnd);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(bp);
      bp.connect(g);
      g.connect(this.out);
      osc.start(t);
      vib.start(t);
      osc.stop(t + dur + 0.06);
      vib.stop(t + dur + 0.06);
    }

    // Raw roaring air blast texture sustained across full roar duration
    // (pinkBuf is 2s long, so loop it so it doesn't abruptly cut off mid-roar!)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.pinkBuf;
    noise.loop = true;
    const nf = this.ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.setValueAtTime(640, t);
    nf.frequency.exponentialRampToValueAtTime(1320, t + 0.3);
    nf.frequency.linearRampToValueAtTime(1060, t + holdEnd);
    nf.frequency.exponentialRampToValueAtTime(320, t + dur);
    nf.Q.value = 0.8;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(0.32, t + 0.2);
    ng.gain.linearRampToValueAtTime(0.28, t + holdEnd);
    ng.gain.exponentialRampToValueAtTime(0.001, t + dur);
    noise.connect(nf);
    nf.connect(ng);
    ng.connect(this.out);
    noise.start(t);
    noise.stop(t + dur + 0.06);

    // Distant deep sub echo tail (brownBuf is 2s long, so loop it to fade cleanly with the roar!)
    const echo = this.ctx.createBufferSource();
    echo.buffer = this.brownBuf;
    echo.loop = true;
    const ef = this.ctx.createBiquadFilter();
    ef.type = 'lowpass';
    ef.frequency.value = 260;
    const eg = this.ctx.createGain();
    eg.gain.setValueAtTime(0.001, t + 0.2);
    eg.gain.linearRampToValueAtTime(0.22, t + 0.65);
    eg.gain.linearRampToValueAtTime(0.16, t + holdEnd);
    eg.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.45);
    echo.connect(ef);
    ef.connect(eg);
    eg.connect(this.out);
    echo.start(t + 0.2);
    echo.stop(t + dur + 0.5);
  }

  /** Piercing, ferocious beastly feminine scream/roar for the Female Titan */
  playFemaleTitanRoar(dur = 2.45, intense = false) {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const d = intense ? dur * 1.18 : dur;
    const holdEnd = d * (intense ? 0.7 : 0.64);
    const pMul = intense ? 1.24 : 1.0;
    const fMul = intense ? 1.22 : 1.0;
    const gMul = intense ? 1.32 : 1.0;
    const qMul = intense ? 1.32 : 1.0;

    // 1. High shrieking vocal cords (distinctly feminine pitch register + monstrous harmonic rasp)
    const voices = [
      { f0: 215 * pMul, peak: 495 * pMul, end: 235 * pMul, type: 'sawtooth' as OscillatorType, gain: 0.19 * gMul, q: 2.8 * qMul, bp0: 620 * fMul, bpPeak: 1920 * fMul, bpEnd: 680 * fMul },
      { f0: 222 * pMul, peak: 512 * pMul, end: 242 * pMul, type: 'sawtooth' as OscillatorType, gain: 0.15 * gMul, q: 3.1 * qMul, bp0: 780 * fMul, bpPeak: 2350 * fMul, bpEnd: 790 * fMul },
      { f0: 430 * pMul, peak: 980 * pMul, end: 410 * pMul, type: 'sawtooth' as OscillatorType, gain: 0.12 * gMul, q: 3.4 * qMul, bp0: 1120 * fMul, bpPeak: 2950 * fMul, bpEnd: 920 * fMul },
      { f0: 645 * pMul, peak: 1380 * pMul, end: 590 * pMul, type: 'triangle' as OscillatorType, gain: (intense ? 0.14 : 0.08) * gMul, q: 3.6 * qMul, bp0: 1650 * fMul, bpPeak: 3400 * fMul, bpEnd: 1200 * fMul },
      // Monstrous sub-throat growl underneath so it sounds savage & gigantic, not human
      { f0: 108 * (intense ? 1.08 : 1.0), peak: 198 * (intense ? 1.12 : 1.0), end: 88, type: 'sawtooth' as OscillatorType, gain: 0.16 * gMul, q: 1.8, bp0: 280, bpPeak: 720 * fMul, bpEnd: 220 },
    ];
    if (intense) {
      // Extra ear-splitting high overtone when her cheeks are ripped wide open!
      voices.push({
        f0: 960,
        peak: 2180,
        end: 820,
        type: 'sawtooth' as OscillatorType,
        gain: 0.11,
        q: 4.5,
        bp0: 2100,
        bpPeak: 4200,
        bpEnd: 1450,
      });
    }

    for (const v of voices) {
      const osc = this.ctx.createOscillator();
      osc.type = v.type;
      osc.frequency.setValueAtTime(v.f0, t);
      osc.frequency.exponentialRampToValueAtTime(v.peak, t + (intense ? 0.16 : 0.24));
      osc.frequency.linearRampToValueAtTime(v.peak * (intense ? 0.94 : 0.9), t + holdEnd);
      osc.frequency.exponentialRampToValueAtTime(v.end, t + d);

      // Fast feral scream vibrato / throat flutter
      const vib = this.ctx.createOscillator();
      vib.type = 'sine';
      vib.frequency.value = (intense ? 30 : 24) + Math.random() * 11;
      const vibG = this.ctx.createGain();
      vibG.gain.value = v.f0 * (intense ? 0.095 : 0.075);
      vib.connect(vibG);
      vibG.connect(osc.frequency);

      // Harsh vocal distortion rasp via soft FM
      const rasp = this.ctx.createOscillator();
      rasp.type = 'triangle';
      rasp.frequency.value = (intense ? 72 : 58) + Math.random() * 24;
      const raspG = this.ctx.createGain();
      raspG.gain.value = v.f0 * (intense ? 0.135 : 0.09);
      rasp.connect(raspG);
      raspG.connect(osc.frequency);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(v.bp0, t);
      bp.frequency.exponentialRampToValueAtTime(v.bpPeak, t + (intense ? 0.18 : 0.26));
      bp.frequency.linearRampToValueAtTime(v.bpPeak * 0.84, t + holdEnd);
      bp.frequency.exponentialRampToValueAtTime(v.bpEnd, t + d);
      bp.Q.value = v.q;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(v.gain, t + (intense ? 0.09 : 0.14));
      g.gain.linearRampToValueAtTime(v.gain * 0.86, t + holdEnd);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);

      osc.connect(bp);
      bp.connect(g);
      g.connect(this.out);

      osc.start(t);
      vib.start(t);
      rasp.start(t);
      osc.stop(t + d + 0.06);
      vib.stop(t + d + 0.06);
      rasp.stop(t + d + 0.06);
    }

    // 2. Shrill high-register tearing breath / shriek texture (looped so it never cuts early!)
    const shriekNoise = this.ctx.createBufferSource();
    shriekNoise.buffer = this.pinkBuf;
    shriekNoise.loop = true;
    const snf = this.ctx.createBiquadFilter();
    snf.type = 'bandpass';
    snf.frequency.setValueAtTime(1250 * fMul, t);
    snf.frequency.exponentialRampToValueAtTime(2850 * fMul, t + (intense ? 0.18 : 0.26));
    snf.frequency.linearRampToValueAtTime(2150 * fMul, t + holdEnd);
    snf.frequency.exponentialRampToValueAtTime(780 * fMul, t + d);
    snf.Q.value = intense ? 1.85 : 1.4;
    const sng = this.ctx.createGain();
    sng.gain.setValueAtTime(0.001, t);
    sng.gain.linearRampToValueAtTime(intense ? 0.36 : 0.28, t + (intense ? 0.1 : 0.15));
    sng.gain.linearRampToValueAtTime(intense ? 0.3 : 0.22, t + holdEnd);
    sng.gain.exponentialRampToValueAtTime(0.001, t + d);
    shriekNoise.connect(snf);
    snf.connect(sng);
    sng.connect(this.out);
    shriekNoise.start(t);
    shriekNoise.stop(t + d + 0.06);

    // 3. Reverberating cavernous roar echo tail (looped brown noise fading smoothly past roar end)
    const echo = this.ctx.createBufferSource();
    echo.buffer = this.brownBuf;
    echo.loop = true;
    const ef = this.ctx.createBiquadFilter();
    ef.type = 'bandpass';
    ef.frequency.setValueAtTime(520 * (intense ? 1.15 : 1.0), t + 0.18);
    ef.frequency.exponentialRampToValueAtTime(260, t + d + (intense ? 0.85 : 0.65));
    ef.Q.value = 0.7;
    const eg = this.ctx.createGain();
    eg.gain.setValueAtTime(0.001, t + 0.18);
    eg.gain.linearRampToValueAtTime(intense ? 0.24 : 0.18, t + 0.5);
    eg.gain.linearRampToValueAtTime(intense ? 0.17 : 0.13, t + holdEnd);
    eg.gain.exponentialRampToValueAtTime(0.001, t + d + (intense ? 0.85 : 0.65));
    echo.connect(ef);
    ef.connect(eg);
    eg.connect(this.out);
    echo.start(t + 0.18);
    echo.stop(t + d + (intense ? 0.9 : 0.7));
  }

  /** Deep, heavy, rumbling gravelly roar for the Armored Titan */
  playArmoredTitanRoar(dur = 2.95) {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const holdEnd = dur * 0.68;

    // 1. Massive low-register chest resonance & thick guttural brass growl
    const voices = [
      { f0: 66, peak: 112, end: 54, type: 'sawtooth' as OscillatorType, gain: 0.24, q: 1.9, bp0: 140, bpPeak: 310, bpEnd: 110 },
      { f0: 71, peak: 118, end: 58, type: 'sawtooth' as OscillatorType, gain: 0.19, q: 2.1, bp0: 180, bpPeak: 390, bpEnd: 140 },
      { f0: 132, peak: 224, end: 108, type: 'sawtooth' as OscillatorType, gain: 0.15, q: 2.5, bp0: 290, bpPeak: 680, bpEnd: 240 },
      { f0: 44, peak: 62, end: 36, type: 'triangle' as OscillatorType, gain: 0.22, q: 1.1, bp0: 85, bpPeak: 145, bpEnd: 70 },
    ];
    for (const v of voices) {
      const osc = this.ctx.createOscillator();
      osc.type = v.type;
      osc.frequency.setValueAtTime(v.f0, t);
      osc.frequency.exponentialRampToValueAtTime(v.peak, t + 0.34);
      osc.frequency.linearRampToValueAtTime(v.peak * 0.88, t + holdEnd);
      osc.frequency.exponentialRampToValueAtTime(v.end, t + dur);

      const rasp = this.ctx.createOscillator();
      rasp.type = 'sawtooth';
      rasp.frequency.value = 34 + Math.random() * 12;
      const raspG = this.ctx.createGain();
      raspG.gain.value = v.f0 * 0.16;
      rasp.connect(raspG);
      raspG.connect(osc.frequency);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(v.bp0, t);
      bp.frequency.exponentialRampToValueAtTime(v.bpPeak, t + 0.36);
      bp.frequency.linearRampToValueAtTime(v.bpPeak * 0.82, t + holdEnd);
      bp.frequency.exponentialRampToValueAtTime(v.bpEnd, t + dur);
      bp.Q.value = v.q;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(v.gain, t + 0.24);
      g.gain.linearRampToValueAtTime(v.gain * 0.88, t + holdEnd);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(bp);
      bp.connect(g);
      g.connect(this.out);
      osc.start(t);
      rasp.start(t);
      osc.stop(t + dur + 0.08);
      rasp.stop(t + dur + 0.08);
    }

    // 2. Heavy pressurized steam/smoke exhale hissing out of both sides of his jaw!
    const steam = this.ctx.createBufferSource();
    steam.buffer = this.brownBuf;
    steam.loop = true;
    const sf = this.ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.setValueAtTime(240, t);
    sf.frequency.exponentialRampToValueAtTime(620, t + 0.38);
    sf.frequency.exponentialRampToValueAtTime(190, t + dur + 0.4);
    sf.Q.value = 0.85;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.32, t + 0.25);
    sg.gain.linearRampToValueAtTime(0.24, t + holdEnd);
    sg.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.4);
    steam.connect(sf);
    sf.connect(sg);
    sg.connect(this.out);
    steam.start(t);
    steam.stop(t + dur + 0.45);
  }

  /** Heavy bony/stone armor plate shattering & cracking sound */
  playArmorShatter(intensity = 1.0) {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const v = Math.min(0.45, Math.max(0.14, intensity * 0.34));

    const crack = this.ctx.createBufferSource();
    crack.buffer = this.pinkBuf;
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.setValueAtTime(1150, t);
    cf.frequency.exponentialRampToValueAtTime(280, t + 0.28);
    cf.Q.value = 1.6;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(v, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    crack.connect(cf);
    cf.connect(cg);
    cg.connect(this.out);
    crack.start(t);
    crack.stop(t + 0.34);

    // Secondary cascading plate/stone debris clatter
    for (let i = 0; i < 4; i++) {
      const dt = 0.04 + i * 0.055 + Math.random() * 0.025;
      const cl = this.ctx.createOscillator();
      cl.type = 'triangle';
      const f = 220 + Math.random() * 340;
      cl.frequency.setValueAtTime(f, t + dt);
      cl.frequency.exponentialRampToValueAtTime(f * 0.45, t + dt + 0.11);
      const clg = this.ctx.createGain();
      clg.gain.setValueAtTime(v * (0.42 - i * 0.07), t + dt);
      clg.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.12);
      cl.connect(clg);
      clg.connect(this.out);
      cl.start(t + dt);
      cl.stop(t + dt + 0.14);
    }

    const boom = this.ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(96, t);
    boom.frequency.exponentialRampToValueAtTime(32, t + 0.28);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(v * 0.8, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    boom.connect(bg);
    bg.connect(this.out);
    boom.start(t);
    boom.stop(t + 0.32);
  }

  /** Massive seismic earth-shattering ground slam quake */
  playGroundSlamQuake() {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(84, t);
    sub.frequency.exponentialRampToValueAtTime(22, t + 0.55);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.46, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
    sub.connect(sg);
    sg.connect(this.out);
    sub.start(t);
    sub.stop(t + 0.65);

    const rumble = this.ctx.createBufferSource();
    rumble.buffer = this.brownBuf;
    const rf = this.ctx.createBiquadFilter();
    rf.type = 'lowpass';
    rf.frequency.setValueAtTime(320, t);
    rf.frequency.exponentialRampToValueAtTime(95, t + 0.72);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.42, t);
    rg.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
    rumble.connect(rf);
    rf.connect(rg);
    rg.connect(this.out);
    rumble.start(t);
    rumble.stop(t + 0.8);

    this.playArmorShatter(1.1);
  }

  /** Heavy earth-shaking Titan footstep thud */
  playTitanFootstep(intensity = 1.0) {
    if (!this.enabled || !this.ctx || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const v = Math.min(0.42, Math.max(0.12, intensity * 0.34));

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(68, t);
    sub.frequency.exponentialRampToValueAtTime(24, t + 0.32);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(v, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    sub.connect(sg);
    sg.connect(this.out);
    sub.start(t);
    sub.stop(t + 0.4);

    const thud = this.ctx.createBufferSource();
    thud.buffer = this.brownBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(v * 0.95, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    thud.connect(lp);
    lp.connect(tg);
    tg.connect(this.out);
    thud.start(t);
    thud.stop(t + 0.36);
  }

  /** Pressurized hot steam vent burst when exiting Titan nape */
  playTitanSteamBurst() {
    if (!this.enabled || !this.ctx || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const steam = this.ctx.createBufferSource();
    steam.buffer = this.pinkBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1650, t);
    f.frequency.exponentialRampToValueAtTime(680, t + 1.4);
    f.Q.value = 0.65;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    steam.connect(f);
    f.connect(g);
    g.connect(this.out);
    steam.start(t);
    steam.stop(t + 1.55);
  }

  /** Crisp uniform refresh sound at Clothing Station */
  playClothingChange() {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    const rustle = this.ctx.createBufferSource();
    rustle.buffer = this.pinkBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1100, t);
    f.frequency.exponentialRampToValueAtTime(2100, t + 0.18);
    f.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    rustle.connect(f);
    f.connect(g);
    g.connect(this.out);
    rustle.start(t);
    rustle.stop(t + 0.26);
    this.playMetallicRing(t + 0.14, 1750, 2600, 7.5, 0.055, 0.08);
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
