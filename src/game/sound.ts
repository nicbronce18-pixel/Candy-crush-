// Velvet-Smooth Studio Candy Crush Web Audio Engine
// Architecture: Warm Lowpass Silk Filter -> Studio Mastering Compressor -> Stereo Hall Reverb
// Zero harsh sawtooth/static artifacts; pure cosine-smoothed sine/triangle chorus & warm pink air.

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private bgmBus: GainNode | null = null;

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

    // Premium AAA Studio SFX Mastering Chain: warm plush body + silky glass clarity + smooth 6.4kHz ceiling
    const warmBody = ctx.createBiquadFilter();
    warmBody.type = 'peaking';
    warmBody.frequency.value = 220;
    warmBody.Q.value = 0.78;
    warmBody.gain.value = 1.9;

    const glassAir = ctx.createBiquadFilter();
    glassAir.type = 'peaking';
    glassAir.frequency.value = 2600;
    glassAir.Q.value = 0.75;
    glassAir.gain.value = 0.95;

    const silkCeiling = ctx.createBiquadFilter();
    silkCeiling.type = 'lowpass';
    silkCeiling.frequency.value = 6400;
    silkCeiling.Q.value = 0.5;

    warmBody.connect(glassAir);
    glassAir.connect(silkCeiling);
    silkCeiling.connect(comp);

    // Dry SFX Bus (rich, polished studio balance alongside BGM)
    const sfxBus = ctx.createGain();
    sfxBus.gain.value = 1.02;
    sfxBus.connect(warmBody);

    // Pure Noise-Free Crystal Stereo Studio Echo (ZERO random noise/hiss/'frrr' artifacts!)
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.28;

    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 2800;

    const delayL = ctx.createDelay(0.5);
    delayL.delayTime.value = 0.11;
    const delayR = ctx.createDelay(0.5);
    delayR.delayTime.value = 0.185;

    const fbL = ctx.createGain();
    fbL.gain.value = 0.24;
    const fbR = ctx.createGain();
    fbR.gain.value = 0.22;

    const wetOut = ctx.createGain();
    wetOut.gain.value = 0.55;

    reverbSend.connect(echoFilter);
    echoFilter.connect(delayL);
    echoFilter.connect(delayR);
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);

    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      panL.pan.value = -0.35;
      const panR = ctx.createStereoPanner();
      panR.pan.value = 0.35;
      delayL.connect(panL);
      panL.connect(wetOut);
      delayR.connect(panR);
      panR.connect(wetOut);
    } else {
      delayL.connect(wetOut);
      delayR.connect(wetOut);
    }
    wetOut.connect(comp);

    // Plush Low-Passed BGM Bus (unchanged — warm velvety music-box BGM!)
    const bgmFilter = ctx.createBiquadFilter();
    bgmFilter.type = 'lowpass';
    bgmFilter.frequency.value = 2500;
    bgmFilter.Q.value = 0.5;
    bgmFilter.connect(comp);

    const bgmBus = ctx.createGain();
    bgmBus.gain.value = this.musicEnabled && !this.muted ? 0.12 : 0.0001;
    bgmBus.connect(bgmFilter);

    this.masterGain = master;
    this.sfxBus = sfxBus;
    this.reverbSend = reverbSend;
    this.bgmBus = bgmBus;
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

  // Studio Acoustic Voice: physical-modeled glassy marimba / liquid-candy pop with fast-decaying mallet sheen
  private playStudioVoice(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    options?: {
      pitchStartMult?: number;
      pitchGlideSec?: number;
      pan?: number;
      reverbWet?: number;
      octaveGain?: number;
      malletSheen?: number;
      chorus?: boolean;
      attack?: number;
    }
  ): void {
    if (!this.sfxBus || !this.reverbSend) return;
    const safeFreq = Math.min(freq, 2200);
    const attack = options?.attack ?? 0.008;

    let outNode: AudioNode = this.sfxBus;
    if (options?.pan && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.46, Math.min(0.46, options.pan)), startTime);
      panner.connect(this.sfxBus);
      outNode = panner;
    }

    // Smooth RC-curved studio envelope (tactile, plush, zero clicks)
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.setTargetAtTime(volume, startTime, attack * 0.42);
    const releaseStart = startTime + attack;
    const decayTau = Math.max(0.038, (duration - attack) * 0.33);
    env.gain.setTargetAtTime(0.0001, releaseStart, decayTau);
    env.connect(outNode);

    const wetAmount = options?.reverbWet ?? 0.38;
    if (wetAmount > 0) {
      const wet = ctx.createGain();
      wet.gain.value = wetAmount;
      env.connect(wet);
      wet.connect(this.reverbSend);
    }

    const stopAt = startTime + duration + decayTau * 4.5 + 0.05;

    const spawnTone = (f: number, detuneCents: number, scale: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const pMult = options?.pitchStartMult ?? 1.0;
      osc.frequency.setValueAtTime(Math.min(3000, f * pMult), startTime);
      if (detuneCents !== 0) osc.detune.setValueAtTime(detuneCents, startTime);
      if (pMult !== 1.0) {
        osc.frequency.setTargetAtTime(f, startTime, (options?.pitchGlideSec ?? 0.036) * 0.44);
      }
      if (scale < 1) {
        const g = ctx.createGain();
        g.gain.value = scale;
        osc.connect(g);
        g.connect(env);
      } else {
        osc.connect(env);
      }
      osc.start(startTime);
      osc.stop(stopAt);
    };

    if (options?.chorus) {
      spawnTone(safeFreq, -3.2, 0.56);
      spawnTone(safeFreq, 3.2, 0.56);
    } else {
      spawnTone(safeFreq, 0, 1);
    }

    // Layer 2: Pure 2x musical octave warmth (blooms & fades gently like a real celesta/harp)
    const octGain = options?.octaveGain ?? 0;
    if (octGain > 0) {
      const h2 = ctx.createOscillator();
      const h2Env = ctx.createGain();
      h2.type = 'sine';
      h2.frequency.setValueAtTime(Math.min(4200, safeFreq * 2.0), startTime);
      const h2Tau = Math.max(0.028, decayTau * 0.52);
      h2Env.gain.setValueAtTime(0.0001, startTime);
      h2Env.gain.setTargetAtTime(volume * octGain, startTime, attack * 0.45);
      h2Env.gain.setTargetAtTime(0.0001, releaseStart, h2Tau);
      h2.connect(h2Env);
      h2Env.connect(outNode);
      h2.start(startTime);
      h2.stop(startTime + duration + h2Tau * 4 + 0.04);
    }

    // Layer 3: Real acoustic glass-marimba mallet kiss (4x harmonic decaying fast in ~32ms — pure AAA polish!)
    const mallet = options?.malletSheen ?? 0;
    if (mallet > 0) {
      const h4 = ctx.createOscillator();
      const h4Env = ctx.createGain();
      h4.type = 'sine';
      h4.frequency.setValueAtTime(Math.min(5400, safeFreq * 3.98), startTime);
      h4Env.gain.setValueAtTime(0.0001, startTime);
      h4Env.gain.setTargetAtTime(volume * mallet, startTime, 0.0025);
      h4Env.gain.setTargetAtTime(0.0001, startTime + 0.007, 0.016);
      h4.connect(h4Env);
      h4Env.connect(outNode);
      h4.start(startTime);
      h4.stop(startTime + 0.095);
    }
  }

  // --- 1. Studio Glossy Glass-Pearl Tap (Select / UI) ---
  public playSelect(): void {
    this.unlocked = true;
    if (!this.canTrigger('select', 52)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playStudioVoice(ctx, 660, now, 0.13, 0.12, {
      pitchStartMult: 0.78,
      pitchGlideSec: 0.038,
      attack: 0.009,
      octaveGain: 0.14,
      malletSheen: 0.08,
      reverbWet: 0.34,
    });
  }

  // --- 2. Silky Tactile Candy-Glide Swap (100% Pure Tonal, Zero Noise!) ---
  public playSwap(): void {
    this.unlocked = true;
    if (!this.canTrigger('swap', 60)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playStudioVoice(ctx, 460, now, 0.14, 0.105, {
      pitchStartMult: 0.75,
      pitchGlideSec: 0.068,
      attack: 0.012,
      reverbWet: 0.3,
    });
    this.playStudioVoice(ctx, 620, now + 0.042, 0.15, 0.08, {
      pitchStartMult: 0.86,
      pitchGlideSec: 0.05,
      attack: 0.012,
      octaveGain: 0.1,
      malletSheen: 0.06,
      reverbWet: 0.34,
    });
  }

  // --- 3. Cushioned Elastic Candy Bounce-Back (Invalid Swap) ---
  public playInvalidSwap(): void {
    this.unlocked = true;
    if (!this.canTrigger('invalid', 125)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playStudioVoice(ctx, 215, now, 0.14, 0.12, {
      pitchStartMult: 1.2,
      pitchGlideSec: 0.065,
      attack: 0.014,
      reverbWet: 0.22,
    });
    this.playStudioVoice(ctx, 168, now + 0.095, 0.17, 0.11, {
      pitchStartMult: 1.15,
      pitchGlideSec: 0.08,
      attack: 0.014,
      reverbWet: 0.26,
    });
  }

  // --- 4. Plush Glazed-Marble Candy Landing Droplets ---
  public playDrop(count = 3): void {
    if (!this.canTrigger('drop', 72)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const taps = Math.min(4, Math.max(1, count));
    const notes = [392.0, 440.0, 493.88, 523.25];
    for (let i = 0; i < taps; i++) {
      const t = now + i * 0.036;
      const pan = (i % 2 === 0 ? -1 : 1) * 0.16;
      this.playStudioVoice(ctx, notes[i % notes.length], t, 0.095, 0.042, {
        pitchStartMult: 1.12,
        pitchGlideSec: 0.032,
        attack: 0.01,
        malletSheen: 0.06,
        pan,
        reverbWet: 0.24,
      });
    }
  }

  // --- 5. Premium AAA Studio Candy Crash: Tactile Liquid-Candy Pop + Concert Marimba-Harp Cascade ---
  public playMatch(comboStep: number): void {
    this.unlocked = true;
    if (!this.canTrigger('match', 80)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Signature joyous Candy Kingdom ascending studio scale (effortless musical lift on every cascade!)
    const scale = [
      523.25,  // C5 (1x)
      587.33,  // D5 (2x)
      659.25,  // E5 (3x)
      783.99,  // G5 (4x)
      880.0,   // A5 (5x)
      987.77,  // B5 (6x)
      1046.5,  // C6 (7x)
      1174.66, // D6 (8x)
      1318.51, // E6 (9x+)
    ];
    const stepIdx = Math.min(Math.max(0, comboStep - 1), scale.length - 1);
    const root = scale[stepIdx];
    const energy = Math.min(1.22, 0.98 + comboStep * 0.035);

    // Layer 1: Tactile glossy double candy-burst "bloop-pop!" (stereo left -> right)
    this.playStudioVoice(ctx, root * 0.88, now, 0.115, 0.145 * energy, {
      pitchStartMult: 0.62,
      pitchGlideSec: 0.036,
      attack: 0.007,
      malletSheen: 0.11,
      pan: -0.22,
      reverbWet: 0.28,
    });
    this.playStudioVoice(ctx, root * 1.12, now + 0.032, 0.125, 0.12 * energy, {
      pitchStartMult: 0.68,
      pitchGlideSec: 0.034,
      attack: 0.0075,
      malletSheen: 0.1,
      pan: 0.22,
      reverbWet: 0.34,
    });

    // Layer 2: Warm plush candy-body cushion (makes every match feel rich & satisfying on phone speakers)
    this.playStudioVoice(ctx, Math.max(145, root * 0.32), now, 0.11, 0.115 * energy, {
      pitchStartMult: 1.32,
      pitchGlideSec: 0.04,
      attack: 0.008,
      reverbWet: 0.12,
    });

    // Layer 3: Concert Glass-Marimba & Harp Studio Chime (root + glowing fifth + sparkle octave on 2x+)
    this.playStudioVoice(ctx, root, now + 0.012, 0.42, 0.175 * energy, {
      attack: 0.009,
      pan: -0.1,
      reverbWet: 0.42,
      octaveGain: 0.16,
      malletSheen: 0.13,
      chorus: true,
    });
    this.playStudioVoice(ctx, root * 1.5, now + 0.052, 0.44, 0.108 * energy, {
      attack: 0.012,
      pan: 0.16,
      reverbWet: 0.48,
      octaveGain: 0.1,
      malletSheen: 0.08,
      chorus: comboStep >= 2,
    });

    if (comboStep >= 2) {
      this.playStudioVoice(ctx, Math.min(root * 2.0, 2100), now + 0.086, 0.48, 0.075 * energy, {
        attack: 0.015,
        pan: -0.18,
        reverbWet: 0.56,
        chorus: true,
      });
    }
  }

  // --- 6. Studio Magical Harp-Celesta Swirl When Crafting Special Candies ---
  public playSpecialCreate(
    special: 'striped-h' | 'striped-v' | 'wrapped' | 'color-bomb' = 'striped-h'
  ): void {
    if (!this.canTrigger('special', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes =
      special === 'color-bomb'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
        : special === 'wrapped'
          ? [440, 554.37, 659.25, 880, 1108.73]
          : [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      const t = now + i * 0.042;
      this.playStudioVoice(ctx, freq, t, 0.46, 0.112, {
        attack: 0.011,
        pan: (i % 2 === 0 ? -1 : 1) * 0.22,
        reverbWet: 0.52,
        octaveGain: 0.12,
        malletSheen: 0.09,
        chorus: true,
      });
    });
  }

  // --- 7. Glossy Studio Liquid-Jelly Pop & Droplet ---
  public playJellyClear(): void {
    if (!this.canTrigger('jelly', 110)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playStudioVoice(ctx, 840, now, 0.18, 0.14, {
      pitchStartMult: 0.52,
      pitchGlideSec: 0.072,
      attack: 0.009,
      octaveGain: 0.12,
      malletSheen: 0.09,
      reverbWet: 0.4,
    });
  }

  // --- 8. Pure Smooth Caramel-Woodblock / Frosting Pop (Zero Noise/Static!) ---
  public playCrunch(): void {
    if (!this.canTrigger('crunch', 110)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Clean tactile dual-tone marimba-wafer snap (100% pure harmonic, zero 'frrr' static!)
    this.playStudioVoice(ctx, 156, now, 0.12, 0.18, {
      pitchStartMult: 1.55,
      pitchGlideSec: 0.048,
      attack: 0.007,
      malletSheen: 0.08,
      reverbWet: 0.18,
    });
    this.playStudioVoice(ctx, 360, now + 0.022, 0.095, 0.11, {
      pitchStartMult: 1.38,
      pitchGlideSec: 0.036,
      attack: 0.007,
      pan: 0.16,
      malletSheen: 0.1,
      reverbWet: 0.24,
    });
    this.playStudioVoice(ctx, 540, now + 0.046, 0.11, 0.08, {
      pitchStartMult: 1.18,
      pitchGlideSec: 0.032,
      attack: 0.008,
      pan: -0.14,
      reverbWet: 0.28,
    });
  }

  // --- 9. Pure Crystal Striped Candy Star-Beam Sweep ---
  public playLaser(): void {
    if (!this.canTrigger('laser', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.duckBgm(0.42);

    this.playStudioVoice(ctx, 98, now, 0.28, 0.22, {
      pitchStartMult: 1.75,
      pitchGlideSec: 0.1,
      attack: 0.011,
      reverbWet: 0.22,
    });
    this.playStudioVoice(ctx, 390, now, 0.4, 0.16, {
      pitchStartMult: 2.55,
      pitchGlideSec: 0.22,
      attack: 0.012,
      reverbWet: 0.48,
      octaveGain: 0.14,
      malletSheen: 0.09,
      chorus: true,
    });
    this.playStudioVoice(ctx, 660, now + 0.024, 0.36, 0.11, {
      pitchStartMult: 2.1,
      pitchGlideSec: 0.2,
      attack: 0.014,
      pan: 0.22,
      reverbWet: 0.52,
      octaveGain: 0.08,
    });
  }

  // --- 10. Cinema-Grade Plush Wrapped Candy BOOM + Golden Chime Scatter ---
  public playBlast(): void {
    if (!this.canTrigger('blast', 125)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.duckBgm(0.5);

    this.playStudioVoice(ctx, 56, now, 0.46, 0.31, {
      pitchStartMult: 2.5,
      pitchGlideSec: 0.15,
      attack: 0.012,
      reverbWet: 0.26,
    });
    this.playStudioVoice(ctx, 118, now + 0.015, 0.28, 0.17, {
      pitchStartMult: 1.9,
      pitchGlideSec: 0.11,
      attack: 0.011,
      reverbWet: 0.24,
    });
    [587.33, 783.99, 1046.5, 1318.51].forEach((f, idx) => {
      this.playStudioVoice(ctx, f, now + 0.038 + idx * 0.038, 0.4, 0.098, {
        attack: 0.011,
        pan: -0.24 + idx * 0.16,
        reverbWet: 0.54,
        octaveGain: 0.11,
        malletSheen: 0.1,
        chorus: idx >= 2,
      });
    });
  }

  // --- 11. Orchestral Rainbow Color Bomb Harp-Celesta Symphony ---
  public playColorBomb(): void {
    if (!this.canTrigger('bomb', 150)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.duckBgm(0.68);

    this.playStudioVoice(ctx, 130.81, now, 0.68, 0.21, {
      pitchStartMult: 1.35,
      pitchGlideSec: 0.11,
      attack: 0.022,
      reverbWet: 0.42,
      chorus: true,
    });

    const freqs = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98, 1975.53];
    freqs.forEach((f, i) => {
      const t = now + i * 0.04;
      const pan = -0.32 + (i / (freqs.length - 1)) * 0.64;
      this.playStudioVoice(ctx, f, t, 0.54, 0.112, {
        attack: 0.012,
        pan,
        reverbWet: 0.6,
        octaveGain: 0.12,
        malletSheen: 0.09,
        chorus: true,
      });
    });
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
