/**
 * Realistic cinematic procedural foley & ambient audio engine (Web Audio API).
 * Zero cartoon oscillators: built from physically inspired noise shaping,
 * waveshaped glottal formant synthesis, granular bone/stone debris,
 * inharmonic steel resonances, outdoor convolution slapback, and master compression.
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
  titanSteam?: number; // 0..1 continuous Titan steam hiss (forming, regenerating, carcass, nape open)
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
  private glottalBuf: AudioBuffer | null = null;

  // Outdoor convolution reverb send for massive open-air scale
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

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

  // Continuous steel wire REEL/PULL
  private wireReelGain: GainNode | null = null;
  private wireReelBp1: BiquadFilterNode | null = null;
  private wireReelBp2: BiquadFilterNode | null = null;
  private wireReelToneOsc: OscillatorNode | null = null;
  private wireReelToneGain: GainNode | null = null;
  private wireReelRatchetOsc: OscillatorNode | null = null;

  private slideGain: GainNode | null = null;
  private slideMetalGain: GainNode | null = null;

  // Continuous Titan steam hiss (forming, carcass dissolving, nape open, limb regeneration)
  private titanSteamGain: GainNode | null = null;
  private titanSteamHighGain: GainNode | null = null;
  private titanSteamFilter: BiquadFilterNode | null = null;

  private masterGain: GainNode | null = null;
  private masterVolume = 0.85;
  private enabled = true;
  private initialized = false;
  private lastElectricTime = 0;

  private get out(): AudioNode {
    return this.compressor ?? this.masterGain ?? this.ctx!.destination;
  }

  private get wetOut(): AudioNode {
    return this.reverbSend ?? this.out;
  }

  /** Connects a node dry AND optionally with a subtle open-air canyon/wall slapback send */
  private connectWithAir(node: AudioNode, airAmount = 0.22) {
    node.connect(this.out);
    if (this.reverbSend && airAmount > 0.01) {
      const send = this.ctx!.createGain();
      send.gain.value = airAmount;
      node.connect(send);
      send.connect(this.wetOut);
    }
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
    this.titanSteamGain?.gain.setTargetAtTime(0, t, 0.06);
    this.titanSteamHighGain?.gain.setTargetAtTime(0, t, 0.05);
  }

  /** Procedural open-air outdoor impulse response (subtle stone-wall early reflections + airy tail) */
  private buildOutdoorImpulseBuffer(sr: number): AudioBuffer {
    const dur = 1.45;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const w = Math.random() * 2 - 1;
        // Fast dark decay (open sky absorbs highs quickly)
        const env = Math.exp(-t * 3.1) * (t < 0.015 ? t / 0.015 : 1);
        lp += (w - lp) * (0.28 * Math.exp(-t * 1.4) + 0.05);
        d[i] = lp * env * 0.55;
      }
      // Subtle distant wall slapback echoes (realistic walled-city space!)
      const taps = [0.068, 0.145, 0.24, 0.39, 0.58];
      for (let k = 0; k < taps.length; k++) {
        const idx = Math.floor((taps[k] + ch * 0.008) * sr);
        if (idx < len - 120) {
          const amp = (0.34 - k * 0.055) * (ch === 0 ? 1 : 0.88);
          for (let j = 0; j < 110; j++) {
            d[idx + j] += (Math.random() * 2 - 1) * Math.exp(-j / 26) * amp;
          }
        }
      }
    }
    return buf;
  }

  /** Irregular organic glottal pulse train with jitter & shimmer for realistic monstrous vocal roars */
  private buildGlottalBuffer(sr: number): AudioBuffer {
    const dur = 2.0;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let phase = 0;
    let freqWalk = 0;
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      freqWalk += w * 0.003 - freqWalk * 0.004;
      const instFreq = 68 * (1 + freqWalk * 12 + w * 0.06);
      phase += instFreq / sr;
      if (phase >= 1) phase -= 1;
      // Rosenberg-inspired asymmetric glottal pulse + heavy aspiration noise
      const pulse =
        phase < 0.4
          ? 0.5 * (1 - Math.cos((Math.PI * phase) / 0.4))
          : phase < 0.62
            ? Math.cos((Math.PI * (phase - 0.4)) / 0.44)
            : -0.05;
      const breath = w * (0.28 + 0.32 * Math.max(0, pulse));
      const raw = Math.tanh((pulse * 1.4 + breath) * 1.35);
      lp += (raw - lp) * 0.45;
      d[i] = lp;
    }
    this.normalizeBuffer(buf, 0.9);
    return buf;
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

      // Subtle master dynamics limiter so loud explosions/roars stay massive and crisp
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -13;
      this.compressor.knee.value = 14;
      this.compressor.ratio.value = 4.5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      const sr = this.ctx.sampleRate;
      const len = sr * 2;

      // White noise buffer
      this.whiteBuf = this.ctx.createBuffer(1, len, sr);
      const wd = this.whiteBuf.getChannelData(0);
      for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;

      // Pink noise buffer (natural wind, steam, air turbulence)
      this.pinkBuf = this.ctx.createBuffer(1, len, sr);
      const pd = this.pinkBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        pd[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + white * 0.18) * 0.24));
      }

      // Deep brown noise buffer (seismic pressure, thunder, shockwaves)
      this.brownBuf = this.ctx.createBuffer(1, len, sr);
      const bd = this.brownBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.038 * white) / 1.038;
        bd[i] = Math.max(-1, Math.min(1, lastOut * 4.2));
      }

      // Pre-rendered physically modeled buffers
      this.spearFireBuf = this.buildRocketFireBuffer(sr);
      this.spearLaunchBuf = this.buildRocketLaunchBuffer(sr);
      this.rpgBlastBuf = this.buildRpgBlastBuffer(sr);
      this.thunderBuf = this.buildThunderStrikeBuffer(sr);
      this.electricArcBuf = this.buildElectricArcBuffer(sr);
      this.glottalBuf = this.buildGlottalBuffer(sr);

      // Subtle open-air convolution send
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.buildOutdoorImpulseBuffer(sr);
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.28;
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(this.compressor);

      // 1. Pressurized ODM gas boost jet
      const gasSrc = this.ctx.createBufferSource();
      gasSrc.buffer = this.pinkBuf;
      gasSrc.loop = true;
      const gasBp = this.ctx.createBiquadFilter();
      gasBp.type = 'bandpass';
      gasBp.frequency.value = 2150;
      gasBp.Q.value = 0.65;
      this.gasGain = this.ctx.createGain();
      this.gasGain.gain.value = 0;
      gasSrc.connect(gasBp);
      gasBp.connect(this.gasGain);
      this.gasGain.connect(this.out);
      gasSrc.start();

      // 2. Warm low pressurized turbine bed
      const gasLowSrc = this.ctx.createBufferSource();
      gasLowSrc.buffer = this.brownBuf;
      gasLowSrc.loop = true;
      const gasLp = this.ctx.createBiquadFilter();
      gasLp.type = 'lowpass';
      gasLp.frequency.value = 240;
      gasLp.Q.value = 0.85;
      this.gasLowGain = this.ctx.createGain();
      this.gasLowGain.gain.value = 0;
      gasLowSrc.connect(gasLp);
      gasLp.connect(this.gasLowGain);
      this.gasLowGain.connect(this.out);
      gasLowSrc.start();

      // 3. Altitude wind rush
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.pinkBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 300;
      this.windFilter.Q.value = 0.55;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.out);
      windSrc.start();

      // 4. FreeFall dive air rush
      const fallSrc = this.ctx.createBufferSource();
      fallSrc.buffer = this.pinkBuf;
      fallSrc.loop = true;
      this.fallFilter = this.ctx.createBiquadFilter();
      this.fallFilter.type = 'bandpass';
      this.fallFilter.frequency.value = 440;
      this.fallFilter.Q.value = 0.55;
      this.fallGain = this.ctx.createGain();
      this.fallGain.gain.value = 0;
      fallSrc.connect(this.fallFilter);
      this.fallFilter.connect(this.fallGain);
      this.fallGain.connect(this.out);
      fallSrc.start();

      // 5A. Braided steel cable OUT
      const wireOutSrc = this.ctx.createBufferSource();
      wireOutSrc.buffer = this.whiteBuf;
      wireOutSrc.loop = true;
      this.wireOutBp1 = this.ctx.createBiquadFilter();
      this.wireOutBp1.type = 'bandpass';
      this.wireOutBp1.frequency.value = 1850;
      this.wireOutBp1.Q.value = 5.4;
      this.wireOutBp2 = this.ctx.createBiquadFilter();
      this.wireOutBp2.type = 'bandpass';
      this.wireOutBp2.frequency.value = 3650;
      this.wireOutBp2.Q.value = 6.8;

      const wireOutSum = this.ctx.createGain();
      wireOutSum.gain.value = 0.72;
      const wireOutBp2Gain = this.ctx.createGain();
      wireOutBp2Gain.gain.value = 0.54;
      wireOutSrc.connect(this.wireOutBp1);
      wireOutSrc.connect(this.wireOutBp2);
      this.wireOutBp1.connect(wireOutSum);
      this.wireOutBp2.connect(wireOutBp2Gain);
      wireOutBp2Gain.connect(wireOutSum);

      const wireOutAm = this.ctx.createGain();
      wireOutAm.gain.value = 0.74;
      this.wireOutRatchetOsc = this.ctx.createOscillator();
      this.wireOutRatchetOsc.type = 'triangle';
      this.wireOutRatchetOsc.frequency.value = 54;
      const wireOutRatchetDepth = this.ctx.createGain();
      wireOutRatchetDepth.gain.value = 0.36;
      this.wireOutRatchetOsc.connect(wireOutRatchetDepth);
      wireOutRatchetDepth.connect(wireOutAm.gain);
      this.wireOutRatchetOsc.start();

      this.wireOutGain = this.ctx.createGain();
      this.wireOutGain.gain.value = 0;
      wireOutSum.connect(wireOutAm);
      wireOutAm.connect(this.wireOutGain);
      this.wireOutGain.connect(this.out);
      wireOutSrc.start();

      const wireOutTone = this.ctx.createBufferSource();
      wireOutTone.buffer = this.whiteBuf;
      wireOutTone.loop = true;
      const wireOutToneFilter = this.ctx.createBiquadFilter();
      wireOutToneFilter.type = 'bandpass';
      wireOutToneFilter.frequency.value = 2120;
      wireOutToneFilter.Q.value = 14.0;
      this.wireOutToneGain = this.ctx.createGain();
      this.wireOutToneGain.gain.value = 0;
      wireOutTone.connect(wireOutToneFilter);
      wireOutToneFilter.connect(this.wireOutToneGain);
      this.wireOutToneGain.connect(this.out);
      wireOutTone.start();

      // 5B. Braided steel cable REELING
      const wireReelSrc = this.ctx.createBufferSource();
      wireReelSrc.buffer = this.whiteBuf;
      wireReelSrc.loop = true;
      this.wireReelBp1 = this.ctx.createBiquadFilter();
      this.wireReelBp1.type = 'bandpass';
      this.wireReelBp1.frequency.value = 1600;
      this.wireReelBp1.Q.value = 5.6;
      this.wireReelBp2 = this.ctx.createBiquadFilter();
      this.wireReelBp2.type = 'bandpass';
      this.wireReelBp2.frequency.value = 3350;
      this.wireReelBp2.Q.value = 7.0;

      const wireReelSum = this.ctx.createGain();
      wireReelSum.gain.value = 0.7;
      const wireReelBp2Gain = this.ctx.createGain();
      wireReelBp2Gain.gain.value = 0.56;
      wireReelSrc.connect(this.wireReelBp1);
      wireReelSrc.connect(this.wireReelBp2);
      this.wireReelBp1.connect(wireReelSum);
      this.wireReelBp2.connect(wireReelBp2Gain);
      wireReelBp2Gain.connect(wireReelSum);

      const wireReelAm = this.ctx.createGain();
      wireReelAm.gain.value = 0.72;
      this.wireReelRatchetOsc = this.ctx.createOscillator();
      this.wireReelRatchetOsc.type = 'triangle';
      this.wireReelRatchetOsc.frequency.value = 68;
      const wireReelRatchetDepth = this.ctx.createGain();
      wireReelRatchetDepth.gain.value = 0.4;
      this.wireReelRatchetOsc.connect(wireReelRatchetDepth);
      wireReelRatchetDepth.connect(wireReelAm.gain);
      this.wireReelRatchetOsc.start();

      this.wireReelGain = this.ctx.createGain();
      this.wireReelGain.gain.value = 0;
      wireReelSum.connect(wireReelAm);
      wireReelAm.connect(this.wireReelGain);
      this.wireReelGain.connect(this.out);
      wireReelSrc.start();

      this.wireReelToneOsc = this.ctx.createOscillator();
      this.wireReelToneOsc.type = 'triangle';
      this.wireReelToneOsc.frequency.value = 680;
      const wireReelToneFilter = this.ctx.createBiquadFilter();
      wireReelToneFilter.type = 'bandpass';
      wireReelToneFilter.frequency.value = 2300;
      wireReelToneFilter.Q.value = 5.5;
      this.wireReelToneGain = this.ctx.createGain();
      this.wireReelToneGain.gain.value = 0;
      this.wireReelToneOsc.connect(wireReelToneFilter);
      wireReelToneFilter.connect(this.wireReelToneGain);
      this.wireReelToneGain.connect(this.out);
      this.wireReelToneOsc.start();

      // 6. Ground slide grit + metallic boot scrape
      const slideSrc = this.ctx.createBufferSource();
      slideSrc.buffer = this.pinkBuf;
      slideSrc.loop = true;
      const slideBp = this.ctx.createBiquadFilter();
      slideBp.type = 'bandpass';
      slideBp.frequency.value = 920;
      slideBp.Q.value = 0.75;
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
      slideMetalBp.frequency.value = 2650;
      slideMetalBp.Q.value = 3.6;
      this.slideMetalGain = this.ctx.createGain();
      this.slideMetalGain.gain.value = 0;
      slideMetalSrc.connect(slideMetalBp);
      slideMetalBp.connect(this.slideMetalGain);
      this.slideMetalGain.connect(this.out);
      slideMetalSrc.start();

      // 7. Continuous delicate Titan steam hiss (airy pressurized vapor — NO low waterfall rumble!)
      const steamBodySrc = this.ctx.createBufferSource();
      steamBodySrc.buffer = this.pinkBuf;
      steamBodySrc.loop = true;
      this.titanSteamFilter = this.ctx.createBiquadFilter();
      this.titanSteamFilter.type = 'bandpass';
      this.titanSteamFilter.frequency.value = 1650;
      this.titanSteamFilter.Q.value = 0.85;
      this.titanSteamGain = this.ctx.createGain();
      this.titanSteamGain.gain.value = 0;
      steamBodySrc.connect(this.titanSteamFilter);
      this.titanSteamFilter.connect(this.titanSteamGain);
      this.connectWithAir(this.titanSteamGain, 0.1);
      steamBodySrc.start();

      const steamHighSrc = this.ctx.createBufferSource();
      steamHighSrc.buffer = this.whiteBuf;
      steamHighSrc.loop = true;
      const steamHp = this.ctx.createBiquadFilter();
      steamHp.type = 'bandpass';
      steamHp.frequency.value = 3050;
      steamHp.Q.value = 0.9;
      this.titanSteamHighGain = this.ctx.createGain();
      this.titanSteamHighGain.gain.value = 0;
      steamHighSrc.connect(steamHp);
      steamHp.connect(this.titanSteamHighGain);
      this.titanSteamHighGain.connect(this.out);
      steamHighSrc.start();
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
    this.gasGain.gain.setTargetAtTime(state.gasBoosting ? 0.08 : 0, t, state.gasBoosting ? 0.018 : 0.012);
    this.gasLowGain.gain.setTargetAtTime(state.gasBoosting ? 0.13 : 0, t, state.gasBoosting ? 0.022 : 0.012);

    if (this.wireOutGain && this.wireOutToneGain) {
      this.wireOutGain.gain.setTargetAtTime(state.wireExtending ? 0.15 : 0, t, 0.012);
      this.wireOutToneGain.gain.setTargetAtTime(state.wireExtending ? 0.055 : 0, t, 0.014);
      if (state.wireExtending && this.wireOutRatchetOsc) {
        this.wireOutRatchetOsc.frequency.setTargetAtTime(56, t, 0.02);
      }
    }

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
      this.wireReelGain.gain.setTargetAtTime(active ? 0.065 + rn * 0.12 : 0, t, 0.024);
      this.wireReelToneGain.gain.setTargetAtTime(active ? 0.012 + rn * 0.028 : 0, t, 0.028);
      if (active) {
        this.wireReelBp1.frequency.setTargetAtTime(1400 + rn * 1850, t, 0.03);
        this.wireReelBp2.frequency.setTargetAtTime(2950 + rn * 2650, t, 0.03);
        this.wireReelRatchetOsc.frequency.setTargetAtTime(44 + rn * 124, t, 0.03);
        this.wireReelToneOsc.frequency.setTargetAtTime(580 + rn * 1180, t, 0.032);
      }
    }

    if (this.slideGain && this.slideMetalGain) {
      const sl = state.sliding ? Math.max(0, Math.min(1, state.slideSpeed / 85)) : 0;
      this.slideGain.gain.setTargetAtTime(state.sliding ? 0.034 + sl * 0.072 : 0, t, state.sliding ? 0.03 : 0.015);
      this.slideMetalGain.gain.setTargetAtTime(state.sliding ? 0.01 + sl * 0.022 : 0, t, state.sliding ? 0.03 : 0.015);
    }

    const wn = state.freeFalling ? 0 : Math.max(0, Math.min(1, (state.speed - 55) / 100));
    this.windGain.gain.setTargetAtTime(wn * wn * 0.075, t, 0.05);
    this.windFilter.frequency.setTargetAtTime(280 + wn * 880, t, 0.06);

    if (this.fallGain && this.fallFilter) {
      if (state.freeFalling) {
        const d = Math.max(0, Math.min(1, state.freeFallDive));
        this.fallGain.gain.setTargetAtTime(0.034 + d * 0.095, t, 0.045);
        this.fallFilter.frequency.setTargetAtTime(340 + d * 780, t, 0.05);
      } else {
        this.fallGain.gain.setTargetAtTime(0, t, 0.018);
      }
    }

    if (this.titanSteamGain && this.titanSteamHighGain && this.titanSteamFilter) {
      const ts = Math.max(0, Math.min(1, state.titanSteam ?? 0));
      const activeSteam = ts > 0.01;
      const tc = activeSteam ? 0.24 : 0.34;
      const breath = 1 + Math.sin(t * 2.1) * 0.12 + Math.sin(t * 5.3) * 0.05;
      this.titanSteamGain.gain.setTargetAtTime(activeSteam ? ts * 0.026 * breath : 0, t, tc);
      this.titanSteamHighGain.gain.setTargetAtTime(activeSteam ? ts * 0.0085 * breath : 0, t, tc);
      if (activeSteam) {
        this.titanSteamFilter.frequency.setTargetAtTime(1450 + ts * 580 + Math.sin(t * 3.1) * 140, t, 0.22);
      }
    }
  }

  /** Realistic damped high-carbon steel / iron resonance using filtered white noise bursts */
  private playMetallicRing(
    time: number,
    freqA: number,
    freqB: number,
    q: number,
    volume: number,
    decay: number,
    air = 0.14
  ) {
    if (!this.ctx || !this.whiteBuf) return;
    const freqs = [freqA, freqB, freqB * 1.47]; // Inharmonic steel partial!
    for (let i = 0; i < freqs.length; i++) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freqs[i];
      bp.Q.value = q * (i === 2 ? 1.4 : 1.0);
      const g = this.ctx.createGain();
      const v = i === 0 ? volume : i === 1 ? volume * 0.48 : volume * 0.24;
      g.gain.setValueAtTime(v, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + decay * (i === 2 ? 0.65 : 1.0));
      src.connect(bp);
      bp.connect(g);
      this.connectWithAir(g, air);
      src.start(time);
      src.stop(time + decay + 0.02);
    }
  }

  /** Noise-perturbed deep seismic pressure punch (NO clean cartoon sine drop!) */
  private playSeismicThump(time: number, startFreq: number, endFreq: number, dur: number, volume: number, air = 0.35) {
    if (!this.ctx || !this.brownBuf) return;
    const sub = this.ctx.createBufferSource();
    sub.buffer = this.brownBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(startFreq, time);
    lp.frequency.exponentialRampToValueAtTime(endFreq, time + dur);
    lp.Q.value = 1.6;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, time);
    sg.gain.linearRampToValueAtTime(volume, time + 0.012);
    sg.gain.exponentialRampToValueAtTime(0.001, time + dur);
    sub.connect(lp);
    lp.connect(sg);
    this.connectWithAir(sg, air);
    sub.start(time, Math.random() * 0.4, dur + 0.06);
  }

  /** Scattered granular dirt / stone / bone debris impact ticks */
  private playDebrisScatter(time: number, count: number, volume: number, dur: number, minF = 650, maxF = 3800) {
    if (!this.ctx || !this.whiteBuf) return;
    for (let i = 0; i < count; i++) {
      const off = Math.pow(Math.random(), 1.35) * dur;
      const tickDur = 0.014 + Math.random() * 0.042;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(minF + Math.random() * (maxF - minF), time + off);
      bp.Q.value = 1.8 + Math.random() * 3.6;
      const g = this.ctx.createGain();
      const amp = volume * (0.28 + Math.random() * 0.72) * Math.exp(-off / (dur * 0.68));
      g.gain.setValueAtTime(0.001, time + off);
      g.gain.linearRampToValueAtTime(amp, time + off + 0.002);
      g.gain.exponentialRampToValueAtTime(0.001, time + off + tickDur);
      src.connect(bp);
      bp.connect(g);
      this.connectWithAir(g, 0.16);
      src.start(time + off, Math.random() * 0.8, tickDur + 0.01);
    }
  }

  /** Hook firing outward: crisp mechanical launch pin snap + tight pneumatic release */
  playHookFire() {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    this.playMetallicRing(t, 2750, 4180, 9.5, 0.105, 0.048, 0.1);
    const air = this.ctx.createBufferSource();
    air.buffer = this.pinkBuf;
    const af = this.ctx.createBiquadFilter();
    af.type = 'bandpass';
    af.frequency.setValueAtTime(2400, t);
    af.frequency.exponentialRampToValueAtTime(840, t + 0.08);
    af.Q.value = 0.85;
    const ag = this.ctx.createGain();
    ag.gain.setValueAtTime(0.001, t);
    ag.gain.linearRampToValueAtTime(0.135, t + 0.006);
    ag.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    air.connect(af);
    af.connect(ag);
    this.connectWithAir(ag, 0.12);
    air.start(t);
    air.stop(t + 0.095);
  }

  /** Hook iron piton impact into masonry */
  playHookLatch() {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    this.playSeismicThump(t, 320, 85, 0.11, 0.28, 0.18);
    this.playDebrisScatter(t, 4, 0.09, 0.14, 1200, 3600);
    this.playMetallicRing(t, 1980, 3720, 12.0, 0.15, 0.12, 0.22);
    this.playMetallicRing(t + 0.006, 1220, 2860, 8.0, 0.09, 0.085, 0.16);
  }

  /** Hook retracting BACK: steel-wire zip IN + heavy housing CLANK */
  playHookRelease() {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    const zipBack = this.ctx.createBufferSource();
    zipBack.buffer = this.whiteBuf;
    const zf = this.ctx.createBiquadFilter();
    zf.type = 'bandpass';
    zf.frequency.setValueAtTime(1250, t);
    zf.frequency.exponentialRampToValueAtTime(3800, t + 0.068);
    zf.Q.value = 5.4;
    const zg = this.ctx.createGain();
    zg.gain.setValueAtTime(0.09, t);
    zg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    zipBack.connect(zf);
    zf.connect(zg);
    zg.connect(this.out);
    zipBack.start(t);
    zipBack.stop(t + 0.085);
    this.playMetallicRing(t + 0.064, 1580, 2980, 9.2, 0.12, 0.085, 0.1);
  }

  /** Powerful Megadash: crisp pressurized air-cannon concussion + jet tear */
  playMegadash() {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    this.playSeismicThump(t, 280, 52, 0.24, 0.44, 0.26);
    const jet = this.ctx.createBufferSource();
    jet.buffer = this.pinkBuf;
    const jf = this.ctx.createBiquadFilter();
    jf.type = 'bandpass';
    jf.frequency.setValueAtTime(2200, t);
    jf.frequency.exponentialRampToValueAtTime(360, t + 0.29);
    jf.Q.value = 0.65;
    const jg = this.ctx.createGain();
    jg.gain.setValueAtTime(0.001, t);
    jg.gain.linearRampToValueAtTime(0.22, t + 0.01);
    jg.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    jet.connect(jf);
    jf.connect(jg);
    this.connectWithAir(jg, 0.24);
    jet.start(t);
    jet.stop(t + 0.33);
    this.playMetallicRing(t, 2500, 1450, 3.2, 0.06, 0.045, 0.08);
  }

  /** Snappy upward diagonal Dodge pneumatic burst */
  playDodge() {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const punch = this.ctx.createBufferSource();
    punch.buffer = this.pinkBuf;
    const pf = this.ctx.createBiquadFilter();
    pf.type = 'bandpass';
    pf.frequency.setValueAtTime(640, t);
    pf.frequency.exponentialRampToValueAtTime(1550, t + 0.14);
    pf.Q.value = 0.72;
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.001, t);
    pg.gain.linearRampToValueAtTime(0.18, t + 0.01);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    punch.connect(pf);
    pf.connect(pg);
    this.connectWithAir(pg, 0.12);
    punch.start(t);
    punch.stop(t + 0.21);

    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.whiteBuf;
    const hf = this.ctx.createBiquadFilter();
    hf.type = 'bandpass';
    hf.frequency.setValueAtTime(2400, t);
    hf.frequency.exponentialRampToValueAtTime(1020, t + 0.15);
    hf.Q.value = 0.85;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.08, t);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    hiss.connect(hf);
    hf.connect(hg);
    hg.connect(this.out);
    hiss.start(t);
    hiss.stop(t + 0.17);
  }

  /** Realistic leather boot crunch on soil/stone */
  playFootstep(intensity: number) {
    if (!this.enabled || !this.ctx || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.095, Math.max(0.028, intensity * 0.085));
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 240 + Math.random() * 160;
    f.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.072);
    src.connect(f);
    f.connect(g);
    g.connect(this.out);
    src.start(t, Math.random() * 0.6, 0.08);
    this.playDebrisScatter(t, 2, vol * 0.45, 0.06, 900, 2600);
  }

  /** Solid grounded landing thud + gear rattle */
  playLand(intensity: number) {
    if (!this.enabled || !this.ctx || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.28, Math.max(0.05, intensity * 0.24));
    this.playSeismicThump(t, 220, 62, 0.16, vol, 0.15);
    this.playDebrisScatter(t, 4, vol * 0.35, 0.12, 800, 2900);
    if (intensity > 0.55) {
      this.playMetallicRing(t + 0.01, 1450, 2650, 7.0, vol * 0.18, 0.06, 0.08);
    }
  }

  /** Tight razor-steel air slice */
  playSwordSlash(heavy = false) {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const dur = heavy ? 0.26 : 0.17;
    const air = this.ctx.createBufferSource();
    air.buffer = this.pinkBuf;
    const af = this.ctx.createBiquadFilter();
    af.type = 'bandpass';
    af.frequency.setValueAtTime(heavy ? 1400 : 1850, t);
    af.frequency.exponentialRampToValueAtTime(heavy ? 240 : 350, t + dur);
    af.Q.value = 0.88;
    const ag = this.ctx.createGain();
    ag.gain.setValueAtTime(0.001, t);
    ag.gain.linearRampToValueAtTime(heavy ? 0.24 : 0.17, t + 0.014);
    ag.gain.exponentialRampToValueAtTime(0.001, t + dur);
    air.connect(af);
    af.connect(ag);
    this.connectWithAir(ag, 0.12);
    air.start(t);
    air.stop(t + dur + 0.01);
    this.playMetallicRing(t, heavy ? 1720 : 2280, heavy ? 3050 : 3720, 5.2, heavy ? 0.06 : 0.045, 0.09, 0.12);
  }

  /** Rotary aerial steel-blade vortex cuts */
  playSwordSpin() {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const st = t + i * 0.22;
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(1500 + i * 110, st);
      f.frequency.exponentialRampToValueAtTime(300, st + 0.16);
      f.Q.value = 0.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.15, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.18);
      src.connect(f);
      f.connect(g);
      this.connectWithAir(g, 0.14);
      src.start(st);
      src.stop(st + 0.19);
      this.playMetallicRing(st, 1950 + i * 95, 3250, 5.0, 0.036, 0.08, 0.1);
    }
  }

  /** Deep wet flesh-slice & steel bite impact */
  playDummyHit() {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    this.playSeismicThump(t, 280, 72, 0.12, 0.28, 0.12);
    const tear = this.ctx.createBufferSource();
    tear.buffer = this.pinkBuf;
    const tf = this.ctx.createBiquadFilter();
    tf.type = 'bandpass';
    tf.frequency.setValueAtTime(1450, t);
    tf.frequency.exponentialRampToValueAtTime(480, t + 0.09);
    tf.Q.value = 1.2;
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.18, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    tear.connect(tf);
    tf.connect(tg);
    tg.connect(this.out);
    tear.start(t);
    tear.stop(t + 0.11);
    this.playMetallicRing(t, 1480, 2720, 5.8, 0.105, 0.075, 0.15);
  }

  /** Sharp brittle ultrahard-steel snap */
  playBladeBreak() {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.whiteBuf;
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.value = 2150;
    cf.Q.value = 1.1;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.24, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    crack.connect(cf);
    cf.connect(cg);
    this.connectWithAir(cg, 0.16);
    crack.start(t);
    crack.stop(t + 0.07);
    this.playMetallicRing(t, 2150, 3920, 7.5, 0.13, 0.14, 0.22);
    this.playDebrisScatter(t + 0.02, 4, 0.08, 0.18, 2600, 6200);
  }

  /** Grounded mechanical steel blade slide & double lock click */
  playBladeReload() {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    const slide = this.ctx.createBufferSource();
    slide.buffer = this.whiteBuf;
    const sf = this.ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.setValueAtTime(980, t);
    sf.frequency.exponentialRampToValueAtTime(2800, t + 0.16);
    sf.Q.value = 3.5;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.11, t + 0.03);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    slide.connect(sf);
    sf.connect(sg);
    sg.connect(this.out);
    slide.start(t);
    slide.stop(t + 0.21);
    this.playMetallicRing(t + 0.18, 1480, 2620, 7.0, 0.1, 0.055, 0.08);
    this.playMetallicRing(t + 0.28, 1280, 2240, 7.5, 0.115, 0.068, 0.08);
  }

  playEmptyHiltClick() {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    this.playMetallicRing(this.ctx.currentTime, 920, 1680, 5.8, 0.068, 0.034, 0.06);
  }

  playResupply() {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    this.playMetallicRing(t, 1260, 2180, 7.2, 0.085, 0.065, 0.08);
    this.playMetallicRing(t + 0.09, 1680, 2820, 7.8, 0.095, 0.08, 0.08);
    this.playMetallicRing(t + 0.18, 2140, 3480, 8.2, 0.105, 0.11, 0.1);
  }

  playWeaponSwitch(toSpears: boolean) {
    if (!this.enabled || !this.ctx || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    if (toSpears) {
      this.playMetallicRing(t, 640, 1240, 5.0, 0.095, 0.052, 0.08);
      this.playMetallicRing(t + 0.06, 860, 1680, 6.0, 0.11, 0.068, 0.08);
    } else {
      this.playMetallicRing(t, 1420, 2540, 6.4, 0.085, 0.05, 0.08);
      this.playMetallicRing(t + 0.055, 1780, 3120, 7.0, 0.09, 0.055, 0.08);
    }
  }

  playBladeEject() {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    this.playMetallicRing(t, 1580, 2760, 6.2, 0.105, 0.068, 0.1);
    const flick = this.ctx.createBufferSource();
    flick.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, t);
    bp.frequency.exponentialRampToValueAtTime(510, t + 0.16);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.115, t + 0.015);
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
      for (let i = 0; i < data.length; i++) data[i] *= gain;
    }
  }

  private buildRocketFireBuffer(sr: number): AudioBuffer {
    const dur = 0.56;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let turb = 0.5, lpLow = 0, lpMid = 0, prevW = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const p = i / len;
      const w = Math.random() * 2 - 1;
      const env = Math.min(1, t / 0.045) * (0.48 + 0.52 * p) * Math.min(1, (dur - t) / 0.055);
      turb += (Math.random() * 2 - 1) * 0.045 - (turb - 0.55) * 0.0018;
      turb = Math.max(0.18, Math.min(1.0, turb));
      lpLow += (w - lpLow) * (0.025 + p * 0.045);
      lpMid += (w - lpMid) * (0.12 + p * 0.14);
      const hp = w - prevW;
      prevW = w;
      d[i] = Math.tanh((lpLow * 2.9 * (0.6 + turb * 0.75) + (lpMid - lpLow) * 1.15 * (0.55 + p * 0.65) + hp * 0.12 * turb) * env * 1.65);
    }
    for (let k = 0; k < 115; k++) {
      const start = Math.floor(Math.random() * (len - 260));
      const popLen = 35 + Math.floor(Math.random() * 160);
      const amp = (0.12 + Math.random() * 0.34) * (0.5 + 0.5 * (start / len));
      const polarity = Math.random() < 0.5 ? 1 : -1;
      for (let j = 0; j < popLen && start + j < len; j++) {
        d[start + j] += (Math.random() * 2 - 1) * Math.exp(-j / (popLen * 0.28)) * amp * polarity;
      }
    }
    this.normalizeBuffer(buf, 0.85);
    return buf;
  }

  private buildRocketLaunchBuffer(sr: number): AudioBuffer {
    const dur = 0.88;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let lp1 = 0, lp2 = 0, rough = 0.6, kickPhase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const w = Math.random() * 2 - 1;
      const initSnap = Math.exp(-t / 0.022) * (w * 0.95);
      kickPhase += (2 * Math.PI * (52 + 62 * Math.exp(-t / 0.042))) / sr;
      const kick = Math.sin(kickPhase + w * 0.14) * Math.exp(-t / 0.072) * 0.72;
      rough += (Math.random() * 2 - 1) * 0.07 - (rough - 0.62) * 0.002;
      rough = Math.max(0.25, Math.min(1.05, rough));
      const motorEnv = Math.min(1, t / 0.01) * Math.exp(-t / 0.34);
      lp1 += (w - lp1) * (0.022 + 0.11 * Math.exp(-t / 0.24));
      lp2 += (w - lp2) * (0.09 + 0.34 * Math.exp(-t / 0.18));
      d[i] = Math.tanh((initSnap + kick + (lp1 * 2.1 + (lp2 - lp1) * 1.45) * rough * motorEnv) * 1.45);
    }
    for (let k = 0; k < 55; k++) {
      const start = Math.floor(Math.random() * sr * 0.28);
      const popLen = 25 + Math.floor(Math.random() * 90);
      const amp = (0.14 + Math.random() * 0.25) * Math.exp(-start / sr / 0.16);
      for (let j = 0; j < popLen && start + j < len; j++) {
        d[start + j] += (Math.random() * 2 - 1) * Math.exp(-j / (popLen * 0.3)) * amp;
      }
    }
    this.normalizeBuffer(buf, 0.88);
    return buf;
  }

  private buildRpgBlastBuffer(sr: number): AudioBuffer {
    const dur = 1.75;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let lpSub = 0, lpBody = 0, lpMid = 0, pA = 0, pB = 0, billow = 0.7;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const w = Math.random() * 2 - 1;
      const shock = Math.exp(-t / 0.018) * (w * 1.65 + Math.sign(w) * 0.35);
      pA += (2 * Math.PI * (32 + 34 * Math.exp(-t / 0.09) + lpSub * 8)) / sr;
      pB += (2 * Math.PI * (56 + 42 * Math.exp(-t / 0.06))) / sr;
      const pressure = (Math.sin(pA) * 0.55 + Math.sin(pB + w * 0.22) * 0.35) * Math.exp(-t / 0.24);
      billow += (Math.random() * 2 - 1) * 0.055 - (billow - 0.65) * 0.0014;
      billow = Math.max(0.28, Math.min(1.05, billow));
      lpSub += (w - lpSub) * (0.012 + 0.024 * Math.exp(-t / 0.25));
      lpBody += (w - lpBody) * (0.032 + 0.14 * Math.exp(-t / 0.22));
      lpMid += (w - lpMid) * (0.14 + 0.38 * Math.exp(-t / 0.12));
      const blastEnv = Math.min(1, t / 0.004) * Math.exp(-t / 0.56);
      const raw = shock + pressure * 0.95 + (lpSub * 2.5 + (lpBody - lpSub) * 1.9 + (lpMid - lpBody) * 0.92) * billow * blastEnv;
      d[i] = Math.tanh((raw + 0.18 * raw * Math.abs(raw)) * 1.55);
    }
    for (let k = 0; k < 56; k++) {
      const tt = 0.06 + Math.pow(Math.random(), 1.45) * 1.25;
      const start = Math.floor(tt * sr);
      const popLen = 30 + Math.floor(Math.random() * 145);
      const amp = (0.1 + Math.random() * 0.24) * Math.exp(-tt / 0.55);
      for (let j = 0; j < popLen && start + j < len; j++) {
        d[start + j] += (Math.random() * 2 - 1) * Math.exp(-j / (popLen * 0.24)) * amp;
      }
    }
    this.normalizeBuffer(buf, 0.92);
    return buf;
  }

  playSpearCharge() {
    if (!this.enabled || !this.ctx || !this.spearFireBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.spearFireBuf;
    src.playbackRate.value = 0.95 + Math.random() * 0.1;
    const g = this.ctx.createGain();
    g.gain.value = 0.32;
    src.connect(g);
    this.connectWithAir(g, 0.18);
    src.start(this.ctx.currentTime);
  }

  playSpearLaunch() {
    if (!this.enabled || !this.ctx || !this.spearLaunchBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.spearLaunchBuf;
    src.playbackRate.value = 0.95 + Math.random() * 0.1;
    const g = this.ctx.createGain();
    g.gain.value = 0.38;
    src.connect(g);
    this.connectWithAir(g, 0.28);
    src.start(this.ctx.currentTime);
  }

  playSpearStick() {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    this.playSeismicThump(t, 360, 88, 0.15, 0.28, 0.16);
    this.playMetallicRing(t, 980, 1820, 5.2, 0.06, 0.055, 0.12);
  }

  playRpgExplosion() {
    if (!this.enabled || !this.ctx || !this.rpgBlastBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.rpgBlastBuf;
    src.playbackRate.value = 0.93 + Math.random() * 0.14;
    const g = this.ctx.createGain();
    g.gain.value = 0.48;
    src.connect(g);
    this.connectWithAir(g, 0.44);
    src.start(this.ctx.currentTime);
  }

  /** Crisp visceral flesh hand-bite snap */
  playFleshBite() {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    const bite = this.ctx.createBufferSource();
    bite.buffer = this.whiteBuf;
    const bf = this.ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.setValueAtTime(1520, t);
    bf.frequency.exponentialRampToValueAtTime(380, t + 0.09);
    bf.Q.value = 1.6;
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.001, t);
    bg.gain.linearRampToValueAtTime(0.22, t + 0.008);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    bite.connect(bf);
    bf.connect(bg);
    bg.connect(this.out);
    bite.start(t);
    bite.stop(t + 0.13);
    this.playSeismicThump(t, 440, 110, 0.1, 0.22, 0.1);
  }

  /** Visceral heavy Titan eating bite + bone/cartilage crunch */
  playTitanEatBite() {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.whiteBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    // Heavy jaw slam thud
    this.playSeismicThump(t, 280, 56, 0.24, 0.42, 0.3);
    // Dry bone snap + wet meat tear
    this.playDebrisScatter(t, 8, 0.24, 0.22, 700, 3200);
    const tear = this.ctx.createBufferSource();
    tear.buffer = this.pinkBuf;
    const tf = this.ctx.createBiquadFilter();
    tf.type = 'bandpass';
    tf.frequency.setValueAtTime(1180, t + 0.02);
    tf.frequency.exponentialRampToValueAtTime(280, t + 0.26);
    tf.Q.value = 1.1;
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.001, t + 0.01);
    tg.gain.linearRampToValueAtTime(0.3, t + 0.03);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    tear.connect(tf);
    tf.connect(tg);
    this.connectWithAir(tg, 0.22);
    tear.start(t + 0.01);
    tear.stop(t + 0.3);
  }

  private buildThunderStrikeBuffer(sr: number): AudioBuffer {
    const dur = 5.0;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let lpSub = 0, lpLow = 0, lpMid = 0, rollWalk = 0.65, pA = 0, pB = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const w = Math.random() * 2 - 1;
      const crackEnv =
        Math.exp(-t / 0.028) +
        0.58 * Math.exp(-Math.pow((t - 0.065) / 0.022, 2)) +
        0.38 * Math.exp(-Math.pow((t - 0.135) / 0.032, 2));
      const crack = w * crackEnv * 0.84;
      pA += (2 * Math.PI * (26 + 28 * Math.exp(-t / 0.16) + lpSub * 14)) / sr;
      pB += (2 * Math.PI * (42 + 24 * Math.exp(-t / 0.11))) / sr;
      const boomEnv = Math.min(1, t / 0.008) * Math.exp(-t / 0.56);
      const pressure = (Math.sin(pA) * 0.62 + Math.sin(pB + w * 0.3) * 0.36) * boomEnv * 0.9;
      rollWalk += (Math.random() * 2 - 1) * 0.028 - (rollWalk - 0.58) * 0.0009;
      rollWalk = Math.max(0.2, Math.min(1.15, rollWalk));
      const swell =
        0.92 * Math.exp(-t / 0.95) +
        0.68 * Math.exp(-Math.pow((t - 0.82) / 0.44, 2)) +
        0.56 * Math.exp(-Math.pow((t - 1.65) / 0.6, 2)) +
        0.38 * Math.exp(-Math.pow((t - 2.7) / 0.72, 2)) +
        0.22 * Math.exp(-Math.pow((t - 3.7) / 0.8, 2));
      const distDark = Math.exp(-t / 1.9);
      lpSub += (w - lpSub) * (0.006 + 0.01 * distDark);
      lpLow += (w - lpLow) * (0.016 + 0.048 * distDark);
      lpMid += (w - lpMid) * (0.05 + 0.22 * distDark);
      const rumble = (lpSub * 3.0 + (lpLow - lpSub) * 2.35 + (lpMid - lpLow) * 1.1) * rollWalk * swell;
      const raw = (crack + pressure + rumble) * Math.min(1, (dur - t) / 0.38);
      d[i] = Math.tanh((raw + 0.14 * raw * Math.abs(raw)) * 1.28);
    }
    for (let k = 0; k < 22; k++) {
      const tt = Math.pow(Math.random(), 1.4) * 0.48;
      const start = Math.floor(tt * sr);
      const streakLen = Math.floor((0.008 + Math.random() * 0.03) * sr);
      const amp = (0.14 + Math.random() * 0.26) * Math.exp(-tt / 0.28);
      let prev = 0;
      for (let j = 0; j < streakLen && start + j < len; j++) {
        const u = j / streakLen;
        const env = u < 0.08 ? u / 0.08 : Math.exp(-(u - 0.08) * 3.8);
        const w = Math.random() * 2 - 1;
        d[start + j] += (w - prev * 0.82) * env * amp;
        prev = w;
      }
    }
    this.normalizeBuffer(buf, 0.95);
    return buf;
  }

  private buildElectricArcBuffer(sr: number): AudioBuffer {
    const dur = 1.6;
    const len = Math.floor(sr * dur);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let hpIn = 0, hpOut = 0, midLp = 0, midHpIn = 0, midHpOut = 0;
    let gateTarget = 0.4, gate = 0.4, gateCount = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const w = Math.random() * 2 - 1;
      gateCount--;
      if (gateCount <= 0) {
        gateCount = Math.floor((0.004 + Math.random() * 0.022) * sr);
        gateTarget = Math.random() < 0.34 ? 0.08 + Math.random() * 0.18 : 0.45 + Math.random() * 0.85;
      }
      gate += (gateTarget - gate) * 0.035;
      const mainsMod = 0.52 + 0.48 * Math.pow(Math.abs(Math.sin(Math.PI * 118 * t + w * 0.08)), 1.6);
      const hp = 0.84 * (hpOut + w - hpIn);
      hpIn = w;
      hpOut = hp;
      midLp += (w - midLp) * 0.31;
      const mid = 0.91 * (midHpOut + midLp - midHpIn);
      midHpIn = midLp;
      midHpOut = mid;
      d[i] = Math.tanh((hp * 0.55 + mid * 0.95) * gate * mainsMod * 1.45);
    }
    for (let s = 0; s < 260; s++) {
      const start = Math.floor(Math.random() * (len - 220));
      const burstLen = Math.floor((0.0005 + Math.random() * 0.0032) * sr);
      const amp = (0.35 + Math.random() * 0.95) * (Math.random() < 0.25 ? 1.55 : 0.72);
      const pol = Math.random() < 0.5 ? 1 : -1;
      let lp = 0;
      for (let j = 0; j < burstLen && start + j < len; j++) {
        const u = j / burstLen;
        const env = u < 0.12 ? u / 0.12 : Math.exp(-(u - 0.12) * 5.2);
        lp += ((Math.random() * 2 - 1) * 0.78 + pol * 0.22 - lp) * 0.65;
        d[start + j] += lp * env * amp;
      }
    }
    for (let i = 0; i < len; i++) d[i] = Math.tanh(d[i] * 1.3);
    this.normalizeBuffer(buf, 0.92);
    return buf;
  }

  playElectricCrackle(intensity = 0.7) {
    if (!this.enabled || !this.ctx || !this.electricArcBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    if (t - this.lastElectricTime < 0.042) return;
    this.lastElectricTime = t;

    const lvl = Math.min(0.32, Math.max(0.06, intensity * 0.24));
    const dur = 0.14 + Math.min(0.24, intensity * 0.16);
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
    this.connectWithAir(g, 0.16);
    arc.start(t, startOff, dur + 0.03);
  }

  /** Realistic solid crystal/ice shatter */
  playCrystalShatter(intensity = 1.0) {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const lvl = Math.min(0.45, Math.max(0.1, intensity * 0.34));
    this.playSeismicThump(t, 340, 88, 0.16, lvl * 1.1, 0.25);
    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.whiteBuf;
    const crunchBp = this.ctx.createBiquadFilter();
    crunchBp.type = 'bandpass';
    crunchBp.frequency.setValueAtTime(2900 + Math.random() * 800, t);
    crunchBp.Q.value = 0.72;
    const crunchG = this.ctx.createGain();
    crunchG.gain.setValueAtTime(0.001, t);
    crunchG.gain.linearRampToValueAtTime(lvl * 1.28, t + 0.003);
    crunchG.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    crunch.connect(crunchBp);
    crunchBp.connect(crunchG);
    this.connectWithAir(crunchG, 0.28);
    crunch.start(t, Math.random() * 0.5, 0.15);
    this.playDebrisScatter(t + 0.01, 14, lvl * 0.58, 0.36, 2200, 7400);
  }

  /** Realistic crystalline ice/hardening formation (thermal groan + brittle crack snaps + glassy frost spread) */
  playIceForm(intensity = 1.0) {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const lvl = Math.min(0.46, Math.max(0.12, intensity * 0.34));

    // 1. Deep pressurized thermal contraction groan (sub-ice shifting)
    const groan = this.ctx.createBufferSource();
    groan.buffer = this.brownBuf;
    const groanBp = this.ctx.createBiquadFilter();
    groanBp.type = 'bandpass';
    groanBp.frequency.setValueAtTime(160, t);
    groanBp.frequency.exponentialRampToValueAtTime(420, t + 0.42);
    groanBp.frequency.exponentialRampToValueAtTime(190, t + 0.95);
    groanBp.Q.value = 1.9;
    const groanG = this.ctx.createGain();
    groanG.gain.setValueAtTime(0.001, t);
    groanG.gain.linearRampToValueAtTime(lvl * 0.72, t + 0.09);
    groanG.gain.exponentialRampToValueAtTime(0.001, t + 0.98);
    groan.connect(groanBp);
    groanBp.connect(groanG);
    this.connectWithAir(groanG, 0.3);
    groan.start(t);
    groan.stop(t + 1.02);

    // 2. Crisp rising crystalline freeze hiss (cold vapor crystallizing outward)
    const frost = this.ctx.createBufferSource();
    frost.buffer = this.whiteBuf;
    const frostBp = this.ctx.createBiquadFilter();
    frostBp.type = 'bandpass';
    frostBp.frequency.setValueAtTime(2400, t);
    frostBp.frequency.exponentialRampToValueAtTime(6200, t + 0.55);
    frostBp.frequency.exponentialRampToValueAtTime(3400, t + 1.05);
    frostBp.Q.value = 1.45;
    const frostG = this.ctx.createGain();
    frostG.gain.setValueAtTime(0.001, t);
    frostG.gain.linearRampToValueAtTime(lvl * 0.42, t + 0.14);
    frostG.gain.exponentialRampToValueAtTime(0.001, t + 1.12);
    frost.connect(frostBp);
    frostBp.connect(frostG);
    this.connectWithAir(frostG, 0.28);
    frost.start(t, Math.random() * 0.4, 1.15);

    // 3. Staggered razor-sharp ice locking cracks (organic noise micro-fractures)
    const crackTimes = [0.02, 0.11, 0.21, 0.33, 0.46, 0.62, 0.78];
    for (let i = 0; i < crackTimes.length; i++) {
      const ct = t + crackTimes[i] + Math.random() * 0.035;
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.whiteBuf;
      const sBp = this.ctx.createBiquadFilter();
      sBp.type = 'bandpass';
      sBp.frequency.setValueAtTime(2600 + i * 380 + Math.random() * 900, ct);
      sBp.Q.value = 3.2 + Math.random() * 2.4;
      const sG = this.ctx.createGain();
      const sAmp = lvl * (0.48 + (i / crackTimes.length) * 0.28) * (0.75 + Math.random() * 0.35);
      sG.gain.setValueAtTime(0.001, ct);
      sG.gain.linearRampToValueAtTime(sAmp, ct + 0.002);
      sG.gain.exponentialRampToValueAtTime(0.001, ct + 0.032 + Math.random() * 0.04);
      snap.connect(sBp);
      sBp.connect(sG);
      this.connectWithAir(sG, 0.22);
      snap.start(ct, Math.random() * 0.6, 0.09);
    }

    // 4. Subtle hard-ice crystal locking clinks (filtered noise scatter, zero cartoon sine tones)
    this.playDebrisScatter(t + 0.05, 11, lvl * 0.38, 0.72, 3200, 8200);
  }

  playTitanLightningStrike() {
    if (!this.enabled || !this.ctx || !this.thunderBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.thunderBuf;
    src.playbackRate.value = 0.96 + Math.random() * 0.08;
    const g = this.ctx.createGain();
    g.gain.value = 0.72;
    src.connect(g);
    this.connectWithAir(g, 0.42);
    src.start(this.ctx.currentTime);
  }

  /** Visceral rising bone/flesh growth + thunder-heat steam convection + plate-locking cracks */
  playTitanForming() {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const rumble = this.ctx.createBufferSource();
    rumble.buffer = this.brownBuf;
    rumble.loop = true;
    const rf = this.ctx.createBiquadFilter();
    rf.type = 'lowpass';
    rf.frequency.setValueAtTime(135, t);
    rf.frequency.exponentialRampToValueAtTime(520, t + 1.5);
    rf.frequency.exponentialRampToValueAtTime(165, t + 2.8);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.001, t);
    rg.gain.linearRampToValueAtTime(0.42, t + 0.42);
    rg.gain.exponentialRampToValueAtTime(0.001, t + 2.85);
    rumble.connect(rf);
    rf.connect(rg);
    this.connectWithAir(rg, 0.35);
    rumble.start(t);
    rumble.stop(t + 2.9);

    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.pinkBuf;
    hiss.loop = true;
    const hf = this.ctx.createBiquadFilter();
    hf.type = 'bandpass';
    hf.frequency.setValueAtTime(480, t);
    hf.frequency.exponentialRampToValueAtTime(1850, t + 2.1);
    hf.Q.value = 0.65;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.001, t);
    hg.gain.linearRampToValueAtTime(0.2, t + 0.65);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 2.75);
    hiss.connect(hf);
    hf.connect(hg);
    this.connectWithAir(hg, 0.28);
    hiss.start(t);
    hiss.stop(t + 2.8);

    // Organic bone-and-armor plate cracking/locking clicks during formation
    this.playDebrisScatter(t + 0.45, 16, 0.16, 2.1, 320, 1850);
  }

  /**
   * Realistic monstrous Titan roar using organic glottal pulse buffer through
   * multiple parallel moving vocal-tract formant resonators + roaring air blast.
   * ZERO cartoonish raw sawtooth synth oscillators!
   */
  private playOrganicFormantRoar(
    dur: number,
    playbackBase: number,
    playbackPeak: number,
    playbackEnd: number,
    formants: Array<{ f0: number; fp: number; fe: number; q: number; g: number }>,
    breathFreqs: [number, number, number],
    breathGain: number,
    subGain: number,
    airAmount = 0.48
  ) {
    if (!this.enabled || !this.ctx || !this.glottalBuf || !this.pinkBuf || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const holdEnd = dur * 0.68;

    // 1. Irregular organic glottal vocal cord source routed into multi-band vocal tract formants
    const src = this.ctx.createBufferSource();
    src.buffer = this.glottalBuf;
    src.loop = true;
    src.playbackRate.setValueAtTime(playbackBase, t);
    src.playbackRate.exponentialRampToValueAtTime(playbackPeak, t + Math.min(0.32, dur * 0.16));
    src.playbackRate.linearRampToValueAtTime(playbackPeak * 0.92, t + holdEnd);
    src.playbackRate.exponentialRampToValueAtTime(playbackEnd, t + dur);

    // Subtle soft saturation inside vocal tract for feral throat rasp
    const drive = this.ctx.createGain();
    drive.gain.value = 1.65;
    src.connect(drive);

    for (let i = 0; i < formants.length; i++) {
      const fm = formants[i];
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(fm.f0, t);
      bp.frequency.exponentialRampToValueAtTime(fm.fp, t + Math.min(0.3, dur * 0.16));
      bp.frequency.linearRampToValueAtTime(fm.fp * 0.88, t + holdEnd);
      bp.frequency.exponentialRampToValueAtTime(fm.fe, t + dur);
      bp.Q.value = fm.q;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(fm.g, t + Math.min(0.2, dur * 0.1));
      g.gain.linearRampToValueAtTime(fm.g * 0.86, t + holdEnd);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      drive.connect(bp);
      bp.connect(g);
      this.connectWithAir(g, airAmount);
    }
    src.start(t);
    src.stop(t + dur + 0.08);

    // 2. Massive torn-throat breath turbulence
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.pinkBuf;
    noise.loop = true;
    const nf = this.ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.setValueAtTime(breathFreqs[0], t);
    nf.frequency.exponentialRampToValueAtTime(breathFreqs[1], t + Math.min(0.28, dur * 0.15));
    nf.frequency.linearRampToValueAtTime(breathFreqs[1] * 0.82, t + holdEnd);
    nf.frequency.exponentialRampToValueAtTime(breathFreqs[2], t + dur);
    nf.Q.value = 0.72;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(breathGain, t + 0.18);
    ng.gain.linearRampToValueAtTime(breathGain * 0.82, t + holdEnd);
    ng.gain.exponentialRampToValueAtTime(0.001, t + dur);
    noise.connect(nf);
    nf.connect(ng);
    this.connectWithAir(ng, airAmount);
    noise.start(t);
    noise.stop(t + dur + 0.08);

    // 3. Giant ribcage sub-bass pressure wave echoing across the valley
    const sub = this.ctx.createBufferSource();
    sub.buffer = this.brownBuf;
    sub.loop = true;
    const sf = this.ctx.createBiquadFilter();
    sf.type = 'lowpass';
    sf.frequency.value = 210;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(subGain, t + 0.24);
    sg.gain.linearRampToValueAtTime(subGain * 0.75, t + holdEnd);
    sg.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.55);
    sub.connect(sf);
    sf.connect(sg);
    this.connectWithAir(sg, airAmount * 0.85);
    sub.start(t);
    sub.stop(t + dur + 0.6);
  }

  /** Savage, primal Attack Titan roar */
  playTitanRoar(dur = 2.25) {
    this.playOrganicFormantRoar(
      dur,
      0.88,
      1.38,
      0.66,
      [
        { f0: 240, fp: 680, fe: 210, q: 2.1, g: 0.42 },
        { f0: 540, fp: 1420, fe: 420, q: 2.8, g: 0.26 },
        { f0: 1080, fp: 2450, fe: 760, q: 3.4, g: 0.14 },
      ],
      [620, 1420, 320],
      0.34,
      0.36,
      0.48
    );
  }

  /** Iconic monstrous Female Titan scream — powerful organic female belt with throat grit, warm chest depth, & echoing open-air tail */
  playFemaleTitanRoar(dur = 2.45, intense = false) {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const d = intense ? dur * 1.24 : dur;
    const peakT = t + Math.min(0.24, d * 0.13);
    const holdEnd = Math.max(t + 0.35, t + d * 0.64);
    const atk = Math.min(0.14, d * 0.08);

    // Gentle organic vocal saturation (adds strained scream harmonics without harsh buzz!)
    const makeVocalShaper = (drive: number) => {
      const ws = this.ctx!.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i / 127.5) - 1;
        curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
      }
      ws.curve = curve;
      return ws;
    };

    // Organic strained female vocal pitch contour (rougher, fiercer monstrous female belt!)
    const f0Start = intense ? 305 : 258;
    const f0Peak = intense ? 535 : 422;
    const f0Hold = intense ? 488 : 388;
    const f0End = intense ? 268 : 224;

    // Vibrato LFO for passionate screaming wobble
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(intense ? 7.6 : 6.4, t);
    lfo.frequency.linearRampToValueAtTime(intense ? 9.2 : 7.2, t + d);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(8, t);
    lfoGain.gain.linearRampToValueAtTime(intense ? 22 : 14, holdEnd);
    lfo.connect(lfoGain);

    // Glottal core: rich sawtooth (cut gently with LP) + warm detuned triangle (human chest tone)
    const coreSaw = this.ctx.createOscillator();
    coreSaw.type = 'sawtooth';
    coreSaw.frequency.setValueAtTime(f0Start, t);
    coreSaw.frequency.exponentialRampToValueAtTime(f0Peak, peakT);
    coreSaw.frequency.linearRampToValueAtTime(f0Hold, holdEnd);
    coreSaw.frequency.exponentialRampToValueAtTime(f0End, t + d);

    const coreTri = this.ctx.createOscillator();
    coreTri.type = 'triangle';
    coreTri.detune.value = 14;
    coreTri.frequency.setValueAtTime(f0Start * 0.994, t);
    coreTri.frequency.exponentialRampToValueAtTime(f0Peak * 1.006, peakT);
    coreTri.frequency.linearRampToValueAtTime(f0Hold * 0.996, holdEnd);
    coreTri.frequency.exponentialRampToValueAtTime(f0End * 0.99, t + d);

    // Soft breathy head-voice harmonic (gentle 2x undertone for female timbre, NOT piercing whistle!)
    const headTone = this.ctx.createOscillator();
    headTone.type = 'sine';
    headTone.frequency.setValueAtTime(f0Start * 2.0, t);
    headTone.frequency.exponentialRampToValueAtTime(f0Peak * 2.0, peakT);
    headTone.frequency.linearRampToValueAtTime(f0Hold * 2.0, holdEnd);
    headTone.frequency.exponentialRampToValueAtTime(f0End * 1.98, t + d);

    lfoGain.connect(coreSaw.frequency);
    lfoGain.connect(coreTri.frequency);

    const voiceSum = this.ctx.createGain();
    voiceSum.gain.value = 0.54;
    const sawGain = this.ctx.createGain();
    sawGain.gain.value = intense ? 0.62 : 0.54;
    const triGain = this.ctx.createGain();
    triGain.gain.value = 0.52;
    const headGain = this.ctx.createGain();
    headGain.gain.value = intense ? 0.14 : 0.09;

    // Gentle pre-filter on sawtooth to remove synthetic metallic buzz while keeping bite
    const sawWarm = this.ctx.createBiquadFilter();
    sawWarm.type = 'lowpass';
    sawWarm.frequency.setValueAtTime(intense ? 2900 : 2350, t);
    sawWarm.Q.value = 0.75;

    coreSaw.connect(sawWarm);
    sawWarm.connect(sawGain);
    sawGain.connect(voiceSum);
    coreTri.connect(triGain);
    triGain.connect(voiceSum);
    headTone.connect(headGain);
    headGain.connect(voiceSum);

    // Monstrous throat grit / scream breakup: stronger low-frequency noise AM-modulating the voice!
    const gritNoise = this.ctx.createBufferSource();
    gritNoise.buffer = this.pinkBuf;
    gritNoise.loop = true;
    const gritLp = this.ctx.createBiquadFilter();
    gritLp.type = 'bandpass';
    gritLp.frequency.value = intense ? 74 : 54; // rougher guttural vocal-cord rasp!
    gritLp.Q.value = 0.85;
    const gritDepth = this.ctx.createGain();
    gritDepth.gain.value = intense ? 0.76 : 0.54;
    gritNoise.connect(gritLp);
    gritLp.connect(gritDepth);

    const vocalMod = this.ctx.createGain();
    vocalMod.gain.value = 0.82;
    gritDepth.connect(vocalMod.gain);
    voiceSum.connect(vocalMod);

    // Keep chest depth strong while trimming mud below 128Hz
    const hpCut = this.ctx.createBiquadFilter();
    hpCut.type = 'highpass';
    hpCut.frequency.value = 128;
    const shaper = makeVocalShaper(intense ? 2.75 : 2.25);
    vocalMod.connect(hpCut);
    hpCut.connect(shaper);

    // Wide, natural open-throat FEMALE vowel formants ("AAAHH" -> "EEYYHH", smooth Q so zero whistling!)
    const formants = [
      { f0: intense ? 680 : 620, fp: intense ? 960 : 840, fe: 540, q: 1.65, g: 0.62 },
      { f0: intense ? 1320 : 1220, fp: intense ? 1850 : 1620, fe: 1120, q: 1.9, g: 0.44 },
      { f0: intense ? 2450 : 2250, fp: intense ? 3050 : 2720, fe: 1950, q: 2.2, g: intense ? 0.24 : 0.16 },
    ];
    const formantOut = this.ctx.createGain();
    formantOut.gain.value = 0.78;
    for (let i = 0; i < formants.length; i++) {
      const fm = formants[i];
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(fm.f0, t);
      bp.frequency.exponentialRampToValueAtTime(fm.fp, peakT);
      bp.frequency.linearRampToValueAtTime(fm.fp * 0.94, holdEnd);
      bp.frequency.exponentialRampToValueAtTime(fm.fe, t + d);
      bp.Q.value = fm.q;

      const fg = this.ctx.createGain();
      fg.gain.setValueAtTime(0.001, t);
      fg.gain.linearRampToValueAtTime(fm.g * (intense ? 1.08 : 0.94), t + atk);
      fg.gain.linearRampToValueAtTime(fm.g * 0.86, holdEnd);
      fg.gain.exponentialRampToValueAtTime(0.001, t + d);
      shaper.connect(bp);
      bp.connect(fg);
      fg.connect(formantOut);
    }

    // Distant canyon echo tail (makes the scream feel HUGE & echoing across walls!)
    const echoDelay = this.ctx.createDelay(1.0);
    echoDelay.delayTime.value = 0.24;
    const echoFb = this.ctx.createGain();
    echoFb.gain.value = 0.34;
    const echoLp = this.ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.value = 1950;
    const echoWet = this.ctx.createGain();
    echoWet.gain.value = 0.32;
    formantOut.connect(echoDelay);
    echoDelay.connect(echoLp);
    echoLp.connect(echoFb);
    echoFb.connect(echoDelay);
    echoLp.connect(echoWet);
    this.connectWithAir(formantOut, 0.56);
    this.connectWithAir(echoWet, 0.42);

    // 2. Strained monstrous female exhale / throat air (rich mid-air rush, NOT tinny hiss!)
    const breath = this.ctx.createBufferSource();
    breath.buffer = this.pinkBuf;
    breath.loop = true;
    const bh = this.ctx.createBiquadFilter();
    bh.type = 'bandpass';
    bh.frequency.setValueAtTime(intense ? 1150 : 950, t);
    bh.frequency.exponentialRampToValueAtTime(intense ? 2150 : 1750, peakT);
    bh.frequency.exponentialRampToValueAtTime(780, t + d);
    bh.Q.value = 0.85;
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.001, t);
    bg.gain.linearRampToValueAtTime(intense ? 0.36 : 0.26, t + atk * 0.9);
    bg.gain.linearRampToValueAtTime(intense ? 0.28 : 0.2, holdEnd);
    bg.gain.exponentialRampToValueAtTime(0.001, t + d);
    breath.connect(bh);
    bh.connect(bg);
    this.connectWithAir(bg, 0.52);

    // 3. Subtle 14-meter titan air-displacement depth (gives real monster weight without male bass voice!)
    const titanAir = this.ctx.createBufferSource();
    titanAir.buffer = this.brownBuf;
    titanAir.loop = true;
    const slp = this.ctx.createBiquadFilter();
    slp.type = 'lowpass';
    slp.frequency.value = 140;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(intense ? 0.22 : 0.16, t + 0.18);
    sg.gain.linearRampToValueAtTime(intense ? 0.18 : 0.12, holdEnd);
    sg.gain.exponentialRampToValueAtTime(0.001, t + d + 0.55);
    titanAir.connect(slp);
    slp.connect(sg);
    this.connectWithAir(sg, 0.45);

    lfo.start(t);
    coreSaw.start(t);
    coreTri.start(t);
    headTone.start(t);
    gritNoise.start(t);
    breath.start(t);
    titanAir.start(t);
    lfo.stop(t + d + 0.08);
    coreSaw.stop(t + d + 0.08);
    coreTri.stop(t + d + 0.08);
    headTone.stop(t + d + 0.08);
    gritNoise.stop(t + d + 0.08);
    breath.stop(t + d + 0.65);
    titanAir.stop(t + d + 0.65);

    // Bio-electric lightning crackle bursts crackling around her voice & jaw
    if (this.electricArcBuf) {
      const bursts = intense ? 4 : 2;
      for (let i = 0; i < bursts; i++) {
        const bt = t + 0.06 + (i / bursts) * (d * 0.7) + Math.random() * 0.08;
        const bDur = 0.18 + Math.random() * 0.18;
        const arc = this.ctx.createBufferSource();
        arc.buffer = this.electricArcBuf;
        const startOff = Math.random() * Math.max(0.08, this.electricArcBuf.duration - bDur - 0.05);
        arc.playbackRate.value = 1.05 + Math.random() * 0.35;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1100 + Math.random() * 600, bt);
        const peak = this.ctx.createBiquadFilter();
        peak.type = 'peaking';
        peak.frequency.setValueAtTime(3400 + Math.random() * 1900, bt);
        peak.Q.value = 1.4;
        peak.gain.value = 6.0;
        const g = this.ctx.createGain();
        const amp = (intense ? 0.18 : 0.11) * (0.85 + Math.random() * 0.3);
        g.gain.setValueAtTime(0.001, bt);
        g.gain.linearRampToValueAtTime(amp, bt + 0.012);
        g.gain.setValueAtTime(amp * 0.75, bt + bDur * 0.55);
        g.gain.exponentialRampToValueAtTime(0.001, bt + bDur);
        arc.connect(hp);
        hp.connect(peak);
        peak.connect(g);
        this.connectWithAir(g, 0.25);
        arc.start(bt, startOff, bDur + 0.03);
      }
    }
  }

  /** Deep, cavernous, earth-shaking Armored Titan bellow + pressurized jaw steam hiss */
  playArmoredTitanRoar(dur = 2.95) {
    this.playOrganicFormantRoar(
      dur,
      0.56,
      0.86,
      0.44,
      [
        { f0: 130, fp: 295, fe: 105, q: 1.8, g: 0.56 },
        { f0: 265, fp: 610, fe: 210, q: 2.4, g: 0.34 },
        { f0: 580, fp: 1180, fe: 420, q: 3.0, g: 0.15 },
      ],
      [280, 680, 190],
      0.38,
      0.52,
      0.52
    );
  }

  /** Deep ceramic/bone plate armor shattering (zero cartoon triangle pitch bleeps!) */
  playArmorShatter(intensity = 1.0) {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.pinkBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    const v = Math.min(0.55, Math.max(0.16, intensity * 0.42));
    // Massive fracture impact concussion
    this.playSeismicThump(t, 260, 48, 0.28, v * 0.95, 0.35);
    // Dry brittle bone/ceramic crack front
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.whiteBuf;
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.setValueAtTime(1450, t);
    cf.frequency.exponentialRampToValueAtTime(340, t + 0.24);
    cf.Q.value = 1.1;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(v * 0.92, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    crack.connect(cf);
    cf.connect(cg);
    this.connectWithAir(cg, 0.3);
    crack.start(t);
    crack.stop(t + 0.28);
    // Realistic cascading broken bone/stone slab debris
    this.playDebrisScatter(t + 0.02, 16, v * 0.65, 0.48, 420, 2900);
  }

  /** Heavy muffled armor-lock refusal sound when pressing Z before breaking leg armor */
  playArmorLockedClick() {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    this.playSeismicThump(t, 190, 75, 0.1, 0.22, 0.06);
    this.playMetallicRing(t, 360, 620, 4.5, 0.09, 0.055, 0.04);
    this.playMetallicRing(t + 0.09, 280, 500, 4.5, 0.08, 0.06, 0.04);
  }

  /** Sharp steel-on-armor ricochet clang when Scout blades bounce off intact Armored Titan plates */
  playArmorDeflect() {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    this.playMetallicRing(t, 2450, 4120, 11.0, 0.22, 0.16, 0.22);
    this.playMetallicRing(t + 0.012, 1480, 2980, 8.5, 0.14, 0.12, 0.16);
    this.playSeismicThump(t, 240, 85, 0.08, 0.18, 0.08);
  }

  /** Massive Armored Charge launch burst */
  playArmoredChargeStart() {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    this.playGroundSlamQuake();
    this.playArmoredTitanRoar(1.45);
    // Heavy armor plates rattling as he lunges forward
    this.playDebrisScatter(t + 0.04, 10, 0.18, 0.28, 350, 1450);
  }

  /** Massive seismic earth-shattering ground slam quake */
  playGroundSlamQuake() {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    this.playSeismicThump(t, 185, 28, 0.68, 0.68, 0.46);
    const rumble = this.ctx.createBufferSource();
    rumble.buffer = this.brownBuf;
    const rf = this.ctx.createBiquadFilter();
    rf.type = 'lowpass';
    rf.frequency.setValueAtTime(340, t);
    rf.frequency.exponentialRampToValueAtTime(85, t + 0.85);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.48, t);
    rg.gain.exponentialRampToValueAtTime(0.001, t + 0.92);
    rumble.connect(rf);
    rf.connect(rg);
    this.connectWithAir(rg, 0.4);
    rumble.start(t);
    rumble.stop(t + 0.95);
    this.playArmorShatter(1.1);
  }

  /** Heavy seismic Titan footstep + ground gravel crunch */
  playTitanFootstep(intensity = 1.0) {
    if (!this.enabled || !this.ctx || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const v = Math.min(0.52, Math.max(0.14, intensity * 0.36));
    this.playSeismicThump(t, 145, 32, 0.38, v, 0.32);
    this.playDebrisScatter(t + 0.01, 5, v * 0.28, 0.16, 260, 1550);
  }

  /** Massive Titan chest/body ground slam collapse on exit/death */
  playTitanCollapse() {
    if (!this.enabled || !this.ctx || !this.brownBuf || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    this.playSeismicThump(t, 155, 26, 0.85, 0.62, 0.48);
    this.playDebrisScatter(t + 0.02, 18, 0.26, 0.62, 220, 1800);
    // Bone/joint groan + dust billow hiss
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.pinkBuf;
    const hf = this.ctx.createBiquadFilter();
    hf.type = 'bandpass';
    hf.frequency.setValueAtTime(840, t);
    hf.frequency.exponentialRampToValueAtTime(240, t + 0.95);
    hf.Q.value = 0.65;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.001, t);
    hg.gain.linearRampToValueAtTime(0.28, t + 0.05);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
    hiss.connect(hf);
    hf.connect(hg);
    this.connectWithAir(hg, 0.32);
    hiss.start(t);
    hiss.stop(t + 1.1);
  }

  /** Pressurized hot steam vent burst when exiting Titan nape */
  playTitanSteamBurst() {
    if (!this.enabled || !this.ctx || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const steam = this.ctx.createBufferSource();
    steam.buffer = this.pinkBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1750, t);
    f.frequency.exponentialRampToValueAtTime(620, t + 1.45);
    f.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.55);
    steam.connect(f);
    f.connect(g);
    this.connectWithAir(g, 0.25);
    steam.start(t);
    steam.stop(t + 1.6);
  }

  /** Visceral wet tearing flesh / sinew rip when the Titan nape/spine slits open */
  playNapeFleshRip() {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.whiteBuf || !this.brownBuf) return;
    const t = this.ctx.currentTime;

    // 1. Thick wet muscle fiber ripping apart (sweeping resonant bandpass noise bursts)
    const ripOffsets = [0, 0.085, 0.18, 0.27];
    for (let i = 0; i < ripOffsets.length; i++) {
      const rt = t + ripOffsets[i];
      const dur = 0.16 + Math.random() * 0.1;
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const baseF = 380 + i * 115;
      bp.frequency.setValueAtTime(baseF, rt);
      bp.frequency.exponentialRampToValueAtTime(baseF * 2.25, rt + dur * 0.42);
      bp.frequency.exponentialRampToValueAtTime(baseF * 0.65, rt + dur);
      bp.Q.value = 2.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, rt);
      g.gain.linearRampToValueAtTime(0.3 - i * 0.03, rt + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, rt + dur);
      src.connect(bp);
      bp.connect(g);
      this.connectWithAir(g, 0.18);
      src.start(rt, Math.random() * 0.4, dur + 0.02);
    }

    // 2. Crisp wet connective sinew snap / squelchy suction peel
    const wet = this.ctx.createBufferSource();
    wet.buffer = this.whiteBuf;
    const wetBp = this.ctx.createBiquadFilter();
    wetBp.type = 'bandpass';
    wetBp.frequency.setValueAtTime(1650, t + 0.04);
    wetBp.frequency.exponentialRampToValueAtTime(420, t + 0.36);
    wetBp.Q.value = 3.8;
    const wetG = this.ctx.createGain();
    wetG.gain.setValueAtTime(0.001, t + 0.04);
    wetG.gain.linearRampToValueAtTime(0.24, t + 0.07);
    wetG.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    wet.connect(wetBp);
    wetBp.connect(wetG);
    this.connectWithAir(wetG, 0.16);
    wet.start(t + 0.04, Math.random() * 0.5, 0.42);

    // 3. Low heavy meaty separation thud
    this.playSeismicThump(t + 0.03, 185, 58, 0.24, 0.34, 0.12);

    // 4. Damp micro-tendon tears trailing into the open nape steam
    this.playDebrisScatter(t + 0.06, 9, 0.22, 0.34, 380, 1750);
  }

  playClothingChange() {
    if (!this.enabled || !this.ctx || !this.pinkBuf || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    const rustle = this.ctx.createBufferSource();
    rustle.buffer = this.pinkBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1100, t);
    f.frequency.exponentialRampToValueAtTime(2150, t + 0.18);
    f.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    rustle.connect(f);
    f.connect(g);
    g.connect(this.out);
    rustle.start(t);
    rustle.stop(t + 0.26);
    this.playMetallicRing(t + 0.14, 1780, 2650, 7.5, 0.06, 0.08, 0.08);
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
