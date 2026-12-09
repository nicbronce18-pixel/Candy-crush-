// Velvet-Smooth Studio Candy Crush Web Audio Engine
// Architecture: Warm Lowpass Silk Filter -> Studio Mastering Compressor -> Stereo Hall Reverb
// Zero harsh sawtooth/static artifacts; pure cosine-smoothed sine/triangle chorus & warm pink air.

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private pinkNoiseBuf: AudioBuffer | null = null;

  private muted = false;
  private musicEnabled = true;
  private unlocked = false;
  private listenersAttached = false;

  // Cooldown map to prevent rapid overlapping sound stacking
  private lastPlayed: Record<string, number> = {};

  // Sample-accurate lookahead scheduler for silky Candy Kingdom BGM
  private bgmTimer: number | null = null;
  private bgmNextNoteTime = 0;
  private bgmStep = 0;

  constructor() {
    this.attachLifecycleListeners();
  }

  private attachLifecycleListeners(): void {
    if (this.listenersAttached || typeof window === 'undefined') return;
    this.listenersAttached = true;

    const unlockHandler = () => {
      this.unlocked = true;
      if (!this.muted) {
        const ctx = this.ensureContext();
        if (ctx && this.musicEnabled) {
          this.startMusicLoop();
        }
      }
      window.removeEventListener('pointerdown', unlockHandler);
      window.removeEventListener('keydown', unlockHandler);
    };

    window.addEventListener('pointerdown', unlockHandler, { passive: true });
    window.addEventListener('keydown', unlockHandler, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) {
        this.ctx.suspend().catch(() => {});
      } else if (!this.muted) {
        this.ctx.resume().catch(() => {});
      }
    });
  }

  private canTrigger(key: string, cooldownMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayed[key] ?? 0;
    if (now - prev < cooldownMs) return false;
    this.lastPlayed[key] = now;
    return true;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.88, now, 0.045);
    }
    if (muted) {
      this.stopMusicLoop();
    } else if (this.unlocked && this.musicEnabled) {
      const ctx = this.ensureContext();
      if (ctx) this.startMusicLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.ctx && this.bgmBus) {
      const now = this.ctx.currentTime;
      this.bgmBus.gain.cancelScheduledValues(now);
      this.bgmBus.gain.setTargetAtTime(enabled && !this.muted ? 0.12 : 0.0001, now, 0.12);
    }
    if (!enabled) {
      this.stopMusicLoop();
    } else if (this.unlocked && !this.muted) {
      const ctx = this.ensureContext();
      if (ctx) this.startMusicLoop();
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  private buildAudioGraph(ctx: AudioContext): void {
    // Master output fader (smooth fade-in, zero clicks)
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0.0001 : 0.88;
    master.connect(ctx.destination);

    // Gentle Studio Mastering Limiter/Compressor for creamy, even loudness
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 24;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.008;
    comp.release.value = 0.22;
    comp.connect(master);

    // Velvet Warmth EQ: gentle body at 240Hz + silky lowpass rolloff at 6.8kHz (zero piercing harshness)
    const warmBody = ctx.createBiquadFilter();
    warmBody.type = 'peaking';
    warmBody.frequency.value = 260;
    warmBody.Q.value = 0.8;
    warmBody.gain.value = 2.0;

    const silkCeiling = ctx.createBiquadFilter();
    silkCeiling.type = 'lowpass';
    silkCeiling.frequency.value = 6800;
    silkCeiling.Q.value = 0.5;

    warmBody.connect(silkCeiling);
    silkCeiling.connect(comp);

    // Dry SFX Bus
    const sfxBus = ctx.createGain();
    sfxBus.gain.value = 1.0;
    sfxBus.connect(warmBody);

    // Silky Stereo Studio Hall Reverb (velvet smooth tail, warm high damping)
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.3;
    const convolver = ctx.createConvolver();
    convolver.buffer = this.createVelvetHallImpulse(ctx, 1.1, 3.1);
    const reverbWarmth = ctx.createBiquadFilter();
    reverbWarmth.type = 'lowpass';
    reverbWarmth.frequency.value = 3600;
    reverbSend.connect(convolver);
    convolver.connect(reverbWarmth);
    reverbWarmth.connect(comp);

    // Plush Low-Passed BGM Bus (sits warmly behind SFX like velvet silk)
    const bgmFilter = ctx.createBiquadFilter();
    bgmFilter.type = 'lowpass';
    bgmFilter.frequency.value = 2500;
    bgmFilter.Q.value = 0.5;
    bgmFilter.connect(comp);

    const bgmBus = ctx.createGain();
    bgmBus.gain.value = this.musicEnabled && !this.muted ? 0.12 : 0.0001;
    bgmBus.connect(bgmFilter);

    // Pre-generate ultra-smooth warm pink noise buffer once
    this.pinkNoiseBuf = this.createSmoothPinkNoise(ctx, 0.8);

    this.masterGain = master;
    this.sfxBus = sfxBus;
    this.reverbSend = reverbSend;
    this.bgmBus = bgmBus;
  }

  private createVelvetHallImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const buf = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp1 = 0;
      let lp2 = 0;
      const fadeInSamples = Math.floor(rate * 0.015);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const attack = i < fadeInSamples ? i / fadeInSamples : 1;
        const env = attack * Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // Double-pole smoothing for silky, non-grainy acoustic bloom
        lp1 = lp1 * 0.68 + white * 0.32;
        lp2 = lp2 * 0.65 + lp1 * 0.35;
        data[i] = lp2 * env;
      }
    }
    return buf;
  }

  private createSmoothPinkNoise(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buf;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.buildAudioGraph(this.ctx);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && this.unlocked && this.musicEnabled && this.bgmTimer === null) {
      this.startMusicLoop();
    }
    return this.ctx;
  }

  private duckBgm(holdSec = 0.5): void {
    if (!this.ctx || !this.bgmBus || !this.musicEnabled || this.muted) return;
    const now = this.ctx.currentTime;
    this.bgmBus.gain.cancelScheduledValues(now);
    this.bgmBus.gain.setTargetAtTime(0.045, now, 0.06);
    this.bgmBus.gain.setTargetAtTime(0.12, now + holdSec, 0.35);
  }

  // Velvet-smooth tonal voice with gentle attack, optional stereo chorus shimmer & hall bloom
  private playVelvetTone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    options?: {
      type?: OscillatorType;
      attack?: number;
      pitchEnd?: number;
      pitchTime?: number;
      overtoneRatio?: number;
      overtoneGain?: number;
      chorus?: boolean;
      pan?: number;
      reverbWet?: number;
      dest?: AudioNode;
    }
  ): void {
    if (!this.sfxBus || !this.reverbSend) return;
    const dest = options?.dest ?? this.sfxBus;
    const attack = options?.attack ?? 0.016;
    const safeFreq = Math.min(freq, 2200); // Keep top register silky, never piercing

    // Optional soft stereo placement for lush width
    let outNode: AudioNode = dest;
    let panner: StereoPannerNode | null = null;
    if (options?.pan && typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.5, Math.min(0.5, options.pan)), startTime);
      panner.connect(dest);
      outNode = panner;
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(volume, startTime + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(attack + 0.04, duration));
    env.connect(outNode);

    const wetAmount = options?.reverbWet ?? 0.4;
    if (wetAmount > 0) {
      const wet = ctx.createGain();
      wet.gain.value = wetAmount;
      env.connect(wet);
      wet.connect(this.reverbSend);
    }

    const spawnOsc = (f: number, oscType: OscillatorType, detuneCents = 0, scaleGain = 1) => {
      const osc = ctx.createOscillator();
      osc.type = oscType;
      osc.frequency.setValueAtTime(f, startTime);
      if (detuneCents !== 0) osc.detune.setValueAtTime(detuneCents, startTime);
      if (options?.pitchEnd !== undefined) {
        const pt = options.pitchTime ?? Math.min(duration * 0.75, 0.16);
        osc.frequency.exponentialRampToValueAtTime(Math.max(32, options.pitchEnd), startTime + pt);
      }
      if (scaleGain < 1) {
        const sg = ctx.createGain();
        sg.gain.value = scaleGain;
        osc.connect(sg);
        sg.connect(env);
      } else {
        osc.connect(env);
      }
      osc.start(startTime);
      osc.stop(startTime + duration + 0.04);
    };

    const primaryType = options?.type ?? 'sine';
    if (options?.chorus) {
      // Plush ±4 cent stereo studio shimmer
      spawnOsc(safeFreq, primaryType, -4, 0.56);
      spawnOsc(safeFreq, primaryType, 4, 0.56);
    } else {
      spawnOsc(safeFreq, primaryType, 0, 1);
    }

    // Gentle pure musical harmonic (2x octave or 3x soft fifth) that blooms & fades smoothly
    const ovGain = options?.overtoneGain ?? 0.12;
    if (ovGain > 0) {
      const ovRatio = options?.overtoneRatio ?? 2.0;
      const ovFreq = Math.min(safeFreq * ovRatio, 3600);
      const ov = ctx.createOscillator();
      const ovEnv = ctx.createGain();
      ov.type = 'sine';
      ov.frequency.setValueAtTime(ovFreq, startTime);
      const ovDur = Math.max(0.06, duration * 0.42);
      ovEnv.gain.setValueAtTime(0.0001, startTime);
      ovEnv.gain.linearRampToValueAtTime(volume * ovGain, startTime + Math.min(0.012, attack));
      ovEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + ovDur);
      ov.connect(ovEnv);
      ovEnv.connect(outNode);
      ov.start(startTime);
      ov.stop(startTime + ovDur + 0.03);
    }
  }

  // Silky sculpted pink-air sweep (zero gritty static)
  private playSilkAir(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q = 0.9
  ): void {
    if (!this.sfxBus || !this.pinkNoiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), startTime + duration);
    }

    const gain = ctx.createGain();
    const fadeIn = Math.min(0.022, duration * 0.28);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + fadeIn);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    if (this.reverbSend) {
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      gain.connect(wet);
      wet.connect(this.reverbSend);
    }
    src.start(startTime, Math.random() * 0.18, duration + 0.04);
  }

  // --- 1. Velvety Pearl-Drop Select / UI Tap ---
  public playSelect(): void {
    this.unlocked = true;
    if (!this.canTrigger('select', 48)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playVelvetTone(ctx, 540, now, 0.13, 0.12, {
      type: 'sine',
      attack: 0.012,
      pitchEnd: 740,
      pitchTime: 0.065,
      overtoneRatio: 2.0,
      overtoneGain: 0.14,
      reverbWet: 0.36,
    });
    this.playVelvetTone(ctx, 1320, now + 0.014, 0.11, 0.032, {
      type: 'sine',
      attack: 0.014,
      overtoneGain: 0,
      reverbWet: 0.58,
    });
  }

  // --- 2. Silky Ribbon-Air Candy Swap ---
  public playSwap(): void {
    this.unlocked = true;
    if (!this.canTrigger('swap', 55)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playSilkAir(ctx, now, 0.14, 0.09, 'bandpass', 460, 1450, 0.85);
    this.playVelvetTone(ctx, 330, now, 0.14, 0.11, {
      type: 'sine',
      attack: 0.018,
      pitchEnd: 530,
      pitchTime: 0.11,
      overtoneRatio: 2.0,
      overtoneGain: 0.08,
      reverbWet: 0.28,
    });
    this.playVelvetTone(ctx, 495, now + 0.032, 0.11, 0.055, {
      type: 'sine',
      attack: 0.016,
      pitchEnd: 620,
      pitchTime: 0.08,
      overtoneGain: 0,
      reverbWet: 0.35,
    });
  }

  // --- 3. Cushioned Soft Rubbery Bounce-Back ---
  public playInvalidSwap(): void {
    this.unlocked = true;
    if (!this.canTrigger('invalid', 110)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playVelvetTone(ctx, 250, now, 0.13, 0.13, {
      type: 'sine',
      attack: 0.018,
      pitchEnd: 175,
      pitchTime: 0.1,
      overtoneGain: 0,
      reverbWet: 0.18,
    });
    this.playVelvetTone(ctx, 196, now + 0.095, 0.16, 0.11, {
      type: 'sine',
      attack: 0.018,
      pitchEnd: 138,
      pitchTime: 0.13,
      overtoneGain: 0,
      reverbWet: 0.22,
    });
  }

  // --- 4. Soft Wooden-Pearl Candy Landing Raindrops ---
  public playDrop(count = 3): void {
    if (!this.canTrigger('drop', 65)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const taps = Math.min(4, Math.max(1, count));
    const notes = [329.63, 392.0, 440.0, 523.25];
    for (let i = 0; i < taps; i++) {
      const t = now + i * 0.034;
      const pan = (i % 2 === 0 ? -1 : 1) * 0.16;
      this.playVelvetTone(ctx, notes[i % notes.length], t, 0.085, 0.034, {
        type: 'sine',
        attack: 0.014,
        pitchEnd: notes[i % notes.length] * 0.86,
        pitchTime: 0.06,
        overtoneGain: 0,
        pan,
        reverbWet: 0.24,
      });
    }
  }

  // --- 5. Iconic Smooth Escalating Candy Crush Harmonics ---
  public playMatch(comboStep: number): void {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm, silky C-Major ascending chime scale (stays lush & musical even at high combos)
    const scale = [
      440.0,  // A4
      493.88, // B4
      523.25, // C5
      587.33, // D5
      659.25, // E5
      783.99, // G5
      880.0,  // A5
      987.77, // B5
      1046.5, // C6
      1174.66,// D6
    ];
    const stepIdx = Math.min(Math.max(0, comboStep - 1), scale.length - 1);
    const root = scale[stepIdx];

    // Layer A: Smooth rounded water-bubble pop
    this.playVelvetTone(ctx, root * 1.18, now, 0.075, 0.095, {
      type: 'sine',
      attack: 0.01,
      pitchEnd: root * 0.62,
      pitchTime: 0.055,
      overtoneGain: 0,
      reverbWet: 0.2,
    });

    // Layer B: Warm stereo-chorused marimba & celesta triad
    const triad = comboStep >= 4 ? [1, 1.25, 1.5, 2.0] : [1, 1.25, 1.5];
    const pans = [-0.22, 0.18, -0.1, 0.24];
    triad.forEach((mult, idx) => {
      const t0 = now + idx * 0.028;
      const vol = (0.13 / (1 + idx * 0.42)) * Math.min(1.15, 0.96 + comboStep * 0.03);
      this.playVelvetTone(ctx, root * mult, t0, 0.36 + idx * 0.05, vol, {
        type: 'sine',
        attack: 0.016,
        overtoneRatio: 2.0,
        overtoneGain: idx === 0 ? 0.16 : 0.08,
        chorus: idx <= 1,
        pan: pans[idx],
        reverbWet: 0.48 + idx * 0.08,
      });
    });

    // Layer C: Soft velvety stardust shimmer on 3x+ cascades
    if (comboStep >= 3) {
      this.playVelvetTone(ctx, Math.min(root * 2.0, 1760), now + 0.08, 0.44, 0.048, {
        type: 'sine',
        attack: 0.025,
        chorus: true,
        reverbWet: 0.72,
      });
    }
  }

  // --- 6. Smooth Magical Harp Chime When Crafting Special Candies ---
  public playSpecialCreate(
    special: 'striped-h' | 'striped-v' | 'wrapped' | 'color-bomb' = 'striped-h'
  ): void {
    if (!this.canTrigger('special', 100)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes =
      special === 'color-bomb'
        ? [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98]
        : special === 'wrapped'
          ? [440, 554.37, 659.25, 880, 1108.73]
          : [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      const t = now + i * 0.038;
      this.playVelvetTone(ctx, freq, t, 0.38, 0.088, {
        type: 'sine',
        attack: 0.018,
        overtoneRatio: 2.0,
        overtoneGain: 0.1,
        chorus: i >= notes.length - 2,
        pan: ((i % 2 === 0 ? -1 : 1) * 0.2),
        reverbWet: 0.68,
      });
    });
  }

  // --- 7. Glossy Smooth Liquid-Jelly Bubble Pop ---
  public playJellyClear(): void {
    if (!this.canTrigger('jelly', 75)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playVelvetTone(ctx, 410, now, 0.14, 0.115, {
      type: 'sine',
      attack: 0.014,
      pitchEnd: 920,
      pitchTime: 0.11,
      overtoneGain: 0.06,
      reverbWet: 0.5,
    });
    this.playSilkAir(ctx, now + 0.018, 0.11, 0.055, 'bandpass', 1800, 3200, 1.0);
  }

  // --- 8. Smooth Crisp Meringue / Frosting Cookie Snap ---
  public playCrunch(): void {
    if (!this.canTrigger('crunch', 75)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm cookie-snap body + smooth velvety wafer crumble (zero harsh hiss)
    this.playVelvetTone(ctx, 185, now, 0.11, 0.15, {
      type: 'sine',
      attack: 0.01,
      pitchEnd: 74,
      pitchTime: 0.09,
      overtoneGain: 0,
      reverbWet: 0.2,
    });
    this.playSilkAir(ctx, now, 0.1, 0.14, 'bandpass', 1650, 720, 0.95);
    this.playSilkAir(ctx, now + 0.03, 0.11, 0.09, 'bandpass', 2400, 1100, 0.85);
  }

  // --- 9. Silky Striped Candy Star-Beam Sweep ---
  public playLaser(): void {
    if (!this.canTrigger('laser', 80)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.duckBgm(0.38);

    // Warm velvety sub bloom
    this.playVelvetTone(ctx, 140, now, 0.22, 0.19, {
      type: 'sine',
      attack: 0.015,
      pitchEnd: 52,
      pitchTime: 0.18,
      overtoneGain: 0,
      reverbWet: 0.18,
    });
    // Silky dual-harmonic starbeam glide (no harsh sawtooth!)
    this.playVelvetTone(ctx, 1080, now, 0.34, 0.13, {
      type: 'triangle',
      attack: 0.018,
      pitchEnd: 310,
      pitchTime: 0.28,
      chorus: true,
      overtoneRatio: 2.0,
      overtoneGain: 0.08,
      reverbWet: 0.56,
    });
    this.playVelvetTone(ctx, 1560, now + 0.012, 0.28, 0.075, {
      type: 'sine',
      attack: 0.018,
      pitchEnd: 520,
      pitchTime: 0.24,
      overtoneGain: 0,
      reverbWet: 0.65,
    });
    // Soft luminous air swoosh
    this.playSilkAir(ctx, now, 0.3, 0.11, 'bandpass', 2800, 780, 0.9);
  }

  // --- 10. Creamy Deep Wrapped Candy Boom + Chime Bloom ---
  public playBlast(): void {
    if (!this.canTrigger('blast', 90)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.duckBgm(0.48);

    // Deep plush sub-bass cushion
    this.playVelvetTone(ctx, 145, now, 0.42, 0.27, {
      type: 'sine',
      attack: 0.016,
      pitchEnd: 40,
      pitchTime: 0.32,
      overtoneRatio: 2.0,
      overtoneGain: 0.12,
      reverbWet: 0.28,
    });
    // Soft muffled air-puff shockwave
    this.playSilkAir(ctx, now, 0.32, 0.18, 'lowpass', 1900, 320, 0.7);
    // Warm sparkling scatter chimes
    [659.25, 880.0, 1174.66].forEach((f, idx) => {
      this.playVelvetTone(ctx, f, now + 0.05 + idx * 0.036, 0.32, 0.058, {
        type: 'sine',
        attack: 0.018,
        chorus: true,
        pan: (idx - 1) * 0.24,
        reverbWet: 0.68,
      });
    });
  }

  // --- 11. Dreamy Rainbow Color Bomb Harp Symphony ---
  public playColorBomb(): void {
    if (!this.canTrigger('bomb', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.duckBgm(0.65);

    // Warm velvety bass pad
    this.playVelvetTone(ctx, 130.81, now, 0.68, 0.17, {
      type: 'sine',
      attack: 0.035,
      overtoneRatio: 2.0,
      overtoneGain: 0.2,
      chorus: true,
      reverbWet: 0.45,
    });

    // Lush silk harp glissando in stereo hall
    const freqs = [
      523.25, 659.25, 783.99, 987.77,
      1046.5, 1318.51, 1567.98, 1975.53,
    ];
    freqs.forEach((f, i) => {
      const t = now + i * 0.036;
      this.playVelvetTone(ctx, f, t, 0.48, 0.092, {
        type: 'sine',
        attack: 0.018,
        overtoneRatio: 2.0,
        overtoneGain: 0.09,
        chorus: true,
        pan: -0.3 + (i / (freqs.length - 1)) * 0.6,
        reverbWet: 0.74,
      });
    });

    // Soft shimmering stardust breath
    this.playSilkAir(ctx, now, 0.48, 0.085, 'bandpass', 1200, 3600, 0.9);
  }

  // --- 12. Warm Celebratory Combo Callout Chord Swell ---
  public playComboCallout(tier = 1): void {
    if (!this.canTrigger('callout', 160)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clamped = Math.min(4, Math.max(0, tier));
    const chords: number[][] = [
      [523.25, 659.25, 783.99],
      [587.33, 739.99, 880.0, 1174.66],
      [659.25, 830.61, 987.77, 1318.51],
      [698.46, 880.0, 1046.5, 1396.91],
      [523.25, 659.25, 783.99, 1046.5, 1567.98],
    ];
    const chord = chords[clamped];
    chord.forEach((freq, i) => {
      this.playVelvetTone(ctx, freq, now + i * 0.038, 0.5, 0.078, {
        type: 'sine',
        attack: 0.022,
        overtoneRatio: 2.0,
        overtoneGain: 0.1,
        chorus: true,
        pan: ((i % 2 === 0 ? -1 : 1) * 0.22),
        reverbWet: 0.7,
      });
    });
  }

  // --- 13. Lush Velvet Candy Kingdom Victory Fanfare ---
  public playVictory(): void {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.duckBgm(1.2);

    const melody: { f: number; t: number; d: number; v: number }[] = [
      { f: 523.25, t: 0.0, d: 0.28, v: 0.13 },
      { f: 659.25, t: 0.095, d: 0.28, v: 0.13 },
      { f: 783.99, t: 0.19, d: 0.3, v: 0.14 },
      { f: 1046.5, t: 0.29, d: 0.48, v: 0.16 },
      { f: 987.77, t: 0.43, d: 0.22, v: 0.12 },
      { f: 1046.5, t: 0.54, d: 0.85, v: 0.18 },
    ];
    melody.forEach((n, idx) => {
      this.playVelvetTone(ctx, n.f, now + n.t, n.d, n.v, {
        type: 'sine',
        attack: 0.02,
        overtoneRatio: 2.0,
        overtoneGain: 0.14,
        chorus: true,
        pan: (idx % 2 === 0 ? -0.14 : 0.14),
        reverbWet: 0.65,
      });
    });

    // Warm dreamy major-9th finale bloom
    [523.25, 659.25, 783.99, 1174.66, 1567.98].forEach((f, idx) => {
      this.playVelvetTone(ctx, f, now + 0.54 + idx * 0.024, 1.05, 0.075, {
        type: 'sine',
        attack: 0.032,
        chorus: true,
        pan: -0.3 + idx * 0.15,
        reverbWet: 0.8,
      });
    });
  }

  // --- 14. Soft Warm Music-Box Out-of-Moves Cadence ---
  public playDefeat(): void {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.duckBgm(1.0);

    const notes = [
      { f: 440.0, t: 0.0, d: 0.36 },
      { f: 392.0, t: 0.16, d: 0.36 },
      { f: 349.23, t: 0.32, d: 0.38 },
      { f: 293.66, t: 0.5, d: 0.42 },
      { f: 261.63, t: 0.68, d: 0.72 },
    ];
    notes.forEach((n) => {
      this.playVelvetTone(ctx, n.f, now + n.t, n.d, 0.11, {
        type: 'sine',
        attack: 0.024,
        overtoneRatio: 2.0,
        overtoneGain: 0.08,
        chorus: true,
        reverbWet: 0.62,
      });
    });
  }

  // --- 15. Velvety Candy Kingdom Music-Box & Soft Harp BGM ---
  private startMusicLoop(): void {
    if (this.bgmTimer !== null || this.muted || !this.musicEnabled) return;
    if (!this.ctx || !this.bgmBus) return;
    this.bgmNextNoteTime = this.ctx.currentTime + 0.14;
    this.bgmTimer = window.setInterval(() => this.scheduleBgmSteps(), 110);
  }

  private stopMusicLoop(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private scheduleBgmSteps(): void {
    if (!this.ctx || !this.bgmBus || this.muted || !this.musicEnabled || document.hidden) {
      return;
    }
    const stepDur = 0.295; // Relaxed ~102 BPM soothing Candy Kingdom bounce
    const lookahead = 0.26;

    const melody: (number | null)[] = [
      523.25, null, 659.25, 783.99, 659.25, null, 880.0, 783.99,
      698.46, null, 659.25, 587.33, 659.25, null, 523.25, null,
      440.0,  null, 523.25, 659.25, 587.33, null, 698.46, 659.25,
      587.33, null, 523.25, 493.88, 523.25, null, null, null,
    ];
    const bass: (number | null)[] = [
      130.81, null, null, null, 196.0, null, null, null,
      174.61, null, null, null, 130.81, null, 196.0, null,
      220.0,  null, null, null, 146.83, null, null, null,
      196.0,  null, null, null, 130.81, null, null, null,
    ];
    const chords: Record<number, number[]> = {
      0: [261.63, 329.63, 392.0],
      8: [349.23, 440.0, 523.25],
      16: [220.0, 261.63, 329.63],
      24: [196.0, 246.94, 349.23],
    };

    while (this.bgmNextNoteTime < this.ctx.currentTime + lookahead) {
      const idx = this.bgmStep % melody.length;
      const t = this.bgmNextNoteTime;

      const mFreq = melody[idx];
      if (mFreq) {
        this.playVelvetTone(this.ctx, mFreq, t, 0.44, 0.2, {
          type: 'sine',
          attack: 0.028,
          overtoneRatio: 2.0,
          overtoneGain: 0.07,
          pan: -0.14 + (idx % 4) * 0.09,
          reverbWet: 0.24,
          dest: this.bgmBus,
        });
      }

      const bFreq = bass[idx];
      if (bFreq) {
        this.playVelvetTone(this.ctx, bFreq, t, 0.46, 0.28, {
          type: 'sine',
          attack: 0.032,
          overtoneGain: 0,
          reverbWet: 0.08,
          dest: this.bgmBus,
        });
      }

      const chord = chords[idx];
      if (chord) {
        chord.forEach((cf, ci) => {
          this.playVelvetTone(this.ctx!, cf, t + ci * 0.022, 1.05, 0.095, {
            type: 'sine',
            attack: 0.045,
            overtoneGain: 0,
            reverbWet: 0.22,
            dest: this.bgmBus!,
          });
        });
      }

      this.bgmNextNoteTime += stepDur;
      this.bgmStep = (this.bgmStep + 1) % melody.length;
    }
  }
}

export const soundEngine = new SoundEngine();
