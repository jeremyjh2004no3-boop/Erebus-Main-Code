/**
 * Full procedural Web Audio synthesizer for Erebus Conflict (zero external audio files).
 * Provides accessible, distinct audio cues for every battle event:
 * weapons, shield ripples, armor clangs, hull breaches, subsystem disables,
 * explosions, fighter launch/dock/flyby, repairs, boarding, retreat spools,
 * Crossing the T, ammo resupply, siege warnings, and UI/victory/defeat stings.
 * Supports optional stereo panning (-1..1) and strict per-category throttling so
 * large fleet battles remain crisp, clear, and accessible without clipping.
 */
export type MusicMode = 'menu' | 'galaxy' | 'battle';

const MENU_TRACK = '/assets/aistudio/A_Throne_in_Exile_d2808712.mp3';
const GAMEPLAY_TRACKS = [
  '/assets/aistudio/The_Longest_Quiet_9dfa9a66.mp3',
  '/assets/aistudio/Crown_of_the_Fallen_Suns_1085d8b3.mp3',
  '/assets/aistudio/Beneath_an_Ancient_Sun_bc35b399.mp3',
  '/assets/aistudio/Weight_Of_A_Star_System_f676ae37.mp3',
  '/assets/aistudio/Weight_of_Empires_1b9a86c7.mp3',
] as const;

const TRACK_TITLES: Record<string, string> = {
  [MENU_TRACK]: 'A Throne in Exile',
  '/assets/aistudio/The_Longest_Quiet_9dfa9a66.mp3': 'The Longest Quiet',
  '/assets/aistudio/Crown_of_the_Fallen_Suns_1085d8b3.mp3': 'Crown of the Fallen Suns',
  '/assets/aistudio/Beneath_an_Ancient_Sun_bc35b399.mp3': 'Beneath an Ancient Sun',
  '/assets/aistudio/Weight_Of_A_Star_System_f676ae37.mp3': 'Weight of a Star System',
  '/assets/aistudio/Weight_of_Empires_1b9a86c7.mp3': 'Weight of Empires',
};

class SpaceAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private alertGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private muted = false;
  private musicMuted = false;
  private blurMuted = false;
  private battleSfxSuppressed = false;
  private spatialAudio = true;
  private volume = 0.85;
  private sfxVolume = 0.85;
  private alertVolume = 0.9;
  private uiVolume = 0.75;
  private lastPlayed: Record<string, number> = {};
  private activeVoices = 0;
  private readonly maxVoices = 24;

  // Background soundtrack state (HTMLAudioElement dual-deck crossfade)
  private musicMode: MusicMode | null = null;
  private currentMusicUrl: string | null = null;
  private activeMusicEl: HTMLAudioElement | null = null;
  private fadingMusicEl: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private musicVolume = 0.24;
  private musicUnlocked = false;
  private musicPlayInFlight = false;
  private gameplayTrackIndex = 0;
  private lastBattleStartIndex = 0;
  private gestureListenerAttached = false;
  private boundGestureHandler: (() => void) | null = null;

  // Dynamic Soundtrack Intensity Controller (combat horns peaking vs. ambient space drone low-shelf)
  private hornDroneBalance = 0; // -1..1
  private combatHornsGain = 1.0; // 0..1.5
  private combatHornsFreq = 1250; // 650..2600 Hz
  private ambientDroneGain = 1.0; // 0..1.5
  private ambientDroneCutoff = 190; // 80..360 Hz
  private dynamicIntensityEnabled = true;
  private battleIntensity = 0.0; // 0..1 live combat tension
  private previewIntensityOverride: number | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private hornsFilter: BiquadFilterNode | null = null;
  private routedMusicEls = new WeakSet<HTMLAudioElement>();

  private get effectivelyMuted(): boolean {
    return this.muted || this.blurMuted;
  }

  private get targetMusicGain(): number {
    return this.effectivelyMuted || this.musicMuted
      ? 0
      : Math.max(0, Math.min(1, this.musicVolume * this.volume));
  }

  private detachGestureUnlock(): void {
    if (!this.gestureListenerAttached || !this.boundGestureHandler || typeof window === 'undefined') return;
    window.removeEventListener('pointerdown', this.boundGestureHandler, true);
    window.removeEventListener('click', this.boundGestureHandler, true);
    window.removeEventListener('keydown', this.boundGestureHandler, true);
    this.gestureListenerAttached = false;
    this.boundGestureHandler = null;
  }

  private safePlayActive(forceFromGesture = false): void {
    const el = this.activeMusicEl;
    if (!el || !this.musicMode) return;
    if (this.effectivelyMuted || this.musicMuted) return;
    // Never interrupt an already-playing or in-flight playback attempt
    if (!el.paused || this.musicPlayInFlight) return;
    if (!forceFromGesture && !this.musicUnlocked) {
      this.attachGestureUnlock();
    }

    this.musicPlayInFlight = true;
    let promise: Promise<void> | undefined;
    try {
      promise = el.play();
    } catch {
      this.musicPlayInFlight = false;
      this.attachGestureUnlock();
      return;
    }

    if (promise && typeof promise.then === 'function') {
      promise
        .then(() => {
          this.musicPlayInFlight = false;
          this.musicUnlocked = true;
          this.detachGestureUnlock();
        })
        .catch(() => {
          this.musicPlayInFlight = false;
          // Autoplay blocked or transient abort — keep element intact and retry on next gesture
          this.attachGestureUnlock();
        });
    } else {
      this.musicPlayInFlight = false;
      this.musicUnlocked = true;
      this.detachGestureUnlock();
    }
  }

  private syncMusicElement(): void {
    const muteMusic = this.effectivelyMuted || this.musicMuted;
    if (this.activeMusicEl) {
      this.activeMusicEl.muted = muteMusic;
      // Only snap volume directly when not mid-crossfade
      if (this.fadeTimer === null) {
        this.activeMusicEl.volume = this.targetMusicGain;
      }
      if (!muteMusic && this.musicMode && this.activeMusicEl.paused && this.musicUnlocked) {
        this.safePlayActive(false);
      }
    }
    if (this.fadingMusicEl) {
      this.fadingMusicEl.muted = muteMusic;
    }
  }

  private syncChannelGains(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.effectivelyMuted ? 0 : this.volume, t, 0.02);
    }
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, t, 0.02);
    }
    if (this.alertGain) {
      this.alertGain.gain.setTargetAtTime(this.alertVolume, t, 0.02);
    }
    if (this.uiGain) {
      this.uiGain.gain.setTargetAtTime(this.uiVolume, t, 0.02);
    }
    this.syncSoundtrackEq();
  }

  private getEffectiveIntensity(): number {
    if (this.previewIntensityOverride !== null) return this.previewIntensityOverride;
    if (!this.dynamicIntensityEnabled) return 0.5;
    if (this.musicMode === 'battle') return Math.max(0.25, this.battleIntensity);
    if (this.musicMode === 'galaxy') return 0.15;
    return 0.1;
  }

  private ensureMusicEqNodes(ctx: AudioContext): boolean {
    if (this.droneFilter && this.hornsFilter) return true;
    try {
      const drone = ctx.createBiquadFilter();
      drone.type = 'lowshelf';
      drone.frequency.value = this.ambientDroneCutoff;
      drone.gain.value = 0;

      const horns = ctx.createBiquadFilter();
      horns.type = 'peaking';
      horns.Q.value = 0.9;
      horns.frequency.value = this.combatHornsFreq;
      horns.gain.value = 0;

      drone.connect(horns);
      horns.connect(ctx.destination);
      this.droneFilter = drone;
      this.hornsFilter = horns;
      this.syncSoundtrackEq();
      return true;
    } catch {
      return false;
    }
  }

  private attachMusicToEq(el: HTMLAudioElement): void {
    if (this.routedMusicEls.has(el)) return;
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (typeof this.ctx.createMediaElementSource !== 'function') return;
    if (!this.ensureMusicEqNodes(this.ctx) || !this.droneFilter) return;
    try {
      const src = this.ctx.createMediaElementSource(el);
      src.connect(this.droneFilter);
      this.routedMusicEls.add(el);
    } catch {
      // Safe fallback: leave element playing directly through browser audio output
    }
  }

  private syncSoundtrackEq(): void {
    if (!this.ctx || !this.droneFilter || !this.hornsFilter) return;
    const t = this.ctx.currentTime;
    const intensity = this.getEffectiveIntensity(); // 0..1
    const balanceTilt = this.hornDroneBalance; // -1 (drone) .. +1 (horns)
    const hornDb = Math.max(
      -12,
      Math.min(
        10,
        (this.combatHornsGain - 1) * 11 + balanceTilt * 5.5 + (intensity - 0.5) * (this.dynamicIntensityEnabled ? 4.5 : 0)
      )
    );
    const droneDb = Math.max(
      -12,
      Math.min(
        10,
        (this.ambientDroneGain - 1) * 11 - balanceTilt * 5.5 + (0.5 - intensity) * (this.dynamicIntensityEnabled ? 4.0 : 0)
      )
    );
    this.droneFilter.frequency.setTargetAtTime(this.ambientDroneCutoff, t, 0.08);
    this.droneFilter.gain.setTargetAtTime(droneDb, t, 0.08);
    this.hornsFilter.frequency.setTargetAtTime(this.combatHornsFreq, t, 0.08);
    this.hornsFilter.gain.setTargetAtTime(hornDb, t, 0.08);
  }

  public setBattleIntensity(intensity: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0));
    if (Math.abs(clamped - this.battleIntensity) < 0.03) return;
    this.battleIntensity = clamped;
    this.syncSoundtrackEq();
  }

  public setPreviewIntensityOverride(intensity: number | null): void {
    this.previewIntensityOverride =
      intensity === null ? null : Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0.5));
    this.syncSoundtrackEq();
  }

  private attachGestureUnlock(): void {
    if (this.gestureListenerAttached || typeof window === 'undefined') return;
    this.gestureListenerAttached = true;
    const onGesture = () => {
      this.ensureContext();
      if (!this.musicMode || this.effectivelyMuted || this.musicMuted) return;
      if (this.activeMusicEl) {
        // Resume the EXISTING element in place without resetting currentTime or recreating it
        if (!this.activeMusicEl.paused) {
          this.musicUnlocked = true;
          this.detachGestureUnlock();
          return;
        }
        this.safePlayActive(true);
      } else {
        this.startMusicTrack(
          this.currentMusicUrl ?? this.pickTrackForMode(this.musicMode),
          this.musicMode === 'menu',
          false
        );
      }
    };
    this.boundGestureHandler = onGesture;
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('click', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
  }

  private pickTrackForMode(mode: MusicMode): string {
    if (mode === 'menu') return MENU_TRACK;
    if (mode === 'galaxy') {
      // Favor calm ambient cue when entering galaxy, then rotate through all gameplay tracks
      this.gameplayTrackIndex = 0;
      return GAMEPLAY_TRACKS[0];
    }
    // Battle: cycle through dramatic cues across all gameplay tracks
    const dramaticIndices = [1, 2, 3, 4];
    const nextPos = (dramaticIndices.indexOf(this.lastBattleStartIndex) + 1) % dramaticIndices.length;
    const battleIndex = dramaticIndices[nextPos];
    this.lastBattleStartIndex = battleIndex;
    this.gameplayTrackIndex = battleIndex;
    return GAMEPLAY_TRACKS[battleIndex];
  }

  private clearFade(): void {
    if (this.fadeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.fadingMusicEl) {
      this.fadingMusicEl.pause();
      this.fadingMusicEl.src = '';
      this.fadingMusicEl = null;
    }
  }

  private startMusicTrack(url: string, loop: boolean, crossfade: boolean): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;

    // Never recreate or restart the track if it is already loaded with this exact URL
    if (this.activeMusicEl && this.currentMusicUrl === url && !this.activeMusicEl.error) {
      this.activeMusicEl.loop = loop;
      this.activeMusicEl.muted = this.effectivelyMuted || this.musicMuted;
      if (this.fadeTimer === null) {
        this.activeMusicEl.volume = this.targetMusicGain;
      }
      if (this.activeMusicEl.paused && !this.effectivelyMuted && !this.musicMuted) {
        this.safePlayActive(false);
      }
      return;
    }

    this.clearFade();
    this.musicPlayInFlight = false;

    const prev = this.activeMusicEl;
    const next = new Audio(url);
    next.crossOrigin = 'anonymous';
    next.preload = 'auto';
    next.loop = loop;
    next.muted = this.effectivelyMuted || this.musicMuted;
    next.volume = crossfade && prev ? 0 : this.targetMusicGain;

    next.addEventListener('playing', () => {
      if (this.activeMusicEl !== next) return;
      this.musicUnlocked = true;
      this.musicPlayInFlight = false;
      this.detachGestureUnlock();
      this.attachMusicToEq(next);
    });

    next.addEventListener('ended', () => {
      if (this.activeMusicEl !== next) return;
      if (this.musicMode === 'menu' && next.loop) return;
      if (this.musicMode === 'menu') {
        next.currentTime = 0;
        this.safePlayActive(false);
        return;
      }
      // Advance smoothly through all gameplay tracks
      this.gameplayTrackIndex = (this.gameplayTrackIndex + 1) % GAMEPLAY_TRACKS.length;
      const nextUrl = GAMEPLAY_TRACKS[this.gameplayTrackIndex];
      this.startMusicTrack(nextUrl, false, true);
    });

    this.activeMusicEl = next;
    this.currentMusicUrl = url;

    this.safePlayActive(false);

    if (crossfade && prev) {
      this.fadingMusicEl = prev;
      const steps = 20;
      const stepMs = 50; // ~1s smooth crossfade
      let step = 0;
      const startPrevVol = prev.volume;
      this.fadeTimer = window.setInterval(() => {
        step++;
        const t = Math.min(1, step / steps);
        if (this.fadingMusicEl === prev) {
          prev.volume = Math.max(0, startPrevVol * (1 - t));
        }
        if (this.activeMusicEl === next) {
          next.volume = this.targetMusicGain * t;
        }
        if (t >= 1) {
          this.clearFade();
          if (this.activeMusicEl === next) {
            next.volume = this.targetMusicGain;
          }
        }
      }, stepMs);
    } else if (prev) {
      prev.pause();
      prev.src = '';
    }
  }

  public setMusicMode(mode: MusicMode): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    if (this.musicMode === mode && this.activeMusicEl) {
      this.activeMusicEl.loop = mode === 'menu';
      if (!this.effectivelyMuted && !this.musicMuted && this.activeMusicEl.paused) {
        this.safePlayActive(false);
      }
      return;
    }
    const prevMode = this.musicMode;
    this.musicMode = mode;
    const url = this.pickTrackForMode(mode);
    if (url === this.currentMusicUrl && this.activeMusicEl) {
      this.activeMusicEl.loop = mode === 'menu';
      if (!this.effectivelyMuted && !this.musicMuted && this.activeMusicEl.paused) {
        this.safePlayActive(false);
      }
      return;
    }
    this.startMusicTrack(url, mode === 'menu', prevMode !== null);
  }

  public skipToNextTrack(): string {
    const allTracks = [MENU_TRACK, ...GAMEPLAY_TRACKS];
    const currentIdx = this.currentMusicUrl ? allTracks.indexOf(this.currentMusicUrl) : -1;
    const nextUrl =
      this.musicMode === 'menu'
        ? allTracks[(currentIdx + 1) % allTracks.length]
        : GAMEPLAY_TRACKS[(this.gameplayTrackIndex + 1) % GAMEPLAY_TRACKS.length];
    if (this.musicMode !== 'menu') {
      this.gameplayTrackIndex = (this.gameplayTrackIndex + 1) % GAMEPLAY_TRACKS.length;
    }
    this.startMusicTrack(nextUrl, this.musicMode === 'menu' && nextUrl === MENU_TRACK, true);
    return this.getCurrentTrackTitle();
  }

  public getCurrentTrackTitle(): string {
    if (!this.currentMusicUrl) return TRACK_TITLES[MENU_TRACK];
    return TRACK_TITLES[this.currentMusicUrl] ?? 'Original Score';
  }

  public setBattleSfxSuppressed(suppressed: boolean): void {
    this.battleSfxSuppressed = suppressed;
  }

  public setBlurMuted(muted: boolean): void {
    this.blurMuted = muted;
    this.syncChannelGains();
    this.syncMusicElement();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncChannelGains();
    this.syncMusicElement();
    if (!muted && !this.musicMuted && this.musicMode && this.activeMusicEl?.paused) {
      this.safePlayActive(false);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    this.syncMusicElement();
    if (!muted && !this.effectivelyMuted && this.musicMode && this.activeMusicEl?.paused) {
      this.safePlayActive(false);
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.syncChannelGains();
    this.syncMusicElement();
  }

  public setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    this.syncMusicElement();
  }

  public setSfxVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    this.syncChannelGains();
  }

  public setAlertVolume(v: number): void {
    this.alertVolume = Math.max(0, Math.min(1, v));
    this.syncChannelGains();
  }

  public setUiVolume(v: number): void {
    this.uiVolume = Math.max(0, Math.min(1, v));
    this.syncChannelGains();
  }

  public setSpatialAudio(enabled: boolean): void {
    this.spatialAudio = enabled;
  }

  public applySettings(opts: {
    masterVolume: number;
    musicVolume: number;
    musicMuted: boolean;
    sfxVolume: number;
    alertVolume: number;
    uiVolume: number;
    spatialAudio: boolean;
    hornDroneBalance?: number;
    combatHornsGain?: number;
    combatHornsFreq?: number;
    ambientDroneGain?: number;
    ambientDroneCutoff?: number;
    dynamicIntensityEnabled?: boolean;
  }): void {
    this.volume = Math.max(0, Math.min(1, opts.masterVolume));
    this.musicVolume = Math.max(0, Math.min(1, opts.musicVolume));
    this.musicMuted = opts.musicMuted;
    this.sfxVolume = Math.max(0, Math.min(1, opts.sfxVolume));
    this.alertVolume = Math.max(0, Math.min(1, opts.alertVolume));
    this.uiVolume = Math.max(0, Math.min(1, opts.uiVolume));
    this.spatialAudio = opts.spatialAudio;
    if (typeof opts.hornDroneBalance === 'number') {
      this.hornDroneBalance = Math.max(-1, Math.min(1, opts.hornDroneBalance));
    }
    if (typeof opts.combatHornsGain === 'number') {
      this.combatHornsGain = Math.max(0, Math.min(1.5, opts.combatHornsGain));
    }
    if (typeof opts.combatHornsFreq === 'number') {
      this.combatHornsFreq = Math.max(650, Math.min(2600, opts.combatHornsFreq));
    }
    if (typeof opts.ambientDroneGain === 'number') {
      this.ambientDroneGain = Math.max(0, Math.min(1.5, opts.ambientDroneGain));
    }
    if (typeof opts.ambientDroneCutoff === 'number') {
      this.ambientDroneCutoff = Math.max(80, Math.min(360, opts.ambientDroneCutoff));
    }
    if (typeof opts.dynamicIntensityEnabled === 'boolean') {
      this.dynamicIntensityEnabled = opts.dynamicIntensityEnabled;
    }
    this.syncChannelGains();
    this.syncMusicElement();
    if (this.activeMusicEl && !this.activeMusicEl.paused && this.ctx?.state === 'running') {
      this.attachMusicToEq(this.activeMusicEl);
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.effectivelyMuted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.effectivelyMuted ? 0 : this.volume;

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVolume;
        this.sfxGain.connect(this.masterGain);

        this.alertGain = this.ctx.createGain();
        this.alertGain.gain.value = this.alertVolume;
        this.alertGain.connect(this.masterGain);

        this.uiGain = this.ctx.createGain();
        this.uiGain.gain.value = this.uiVolume;
        this.uiGain.connect(this.masterGain);

        // Soft limiter/compressor to prevent clipping during massive fleet salvos
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.005;
        comp.release.value = 0.12;
        this.masterGain.connect(comp);
        comp.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getChannelDest(ctx: AudioContext, channel: 'sfx' | 'alert' | 'ui'): AudioNode {
    if (channel === 'sfx' && this.sfxGain) return this.sfxGain;
    if (channel === 'alert' && this.alertGain) return this.alertGain;
    if (channel === 'ui' && this.uiGain) return this.uiGain;
    return this.masterGain ?? ctx.destination;
  }

  private route(ctx: AudioContext, pan = 0, channel: 'sfx' | 'alert' | 'ui' = 'sfx'): AudioNode {
    const dest = this.getChannelDest(ctx, channel);
    if (this.spatialAudio && typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.02) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.9, Math.min(0.9, pan));
      p.connect(dest);
      return p;
    }
    return dest;
  }

  private canPlayBattleSfx(): boolean {
    return !this.battleSfxSuppressed && this.sfxVolume > 0.001 && !this.effectivelyMuted;
  }

  private canPlayAlertSfx(): boolean {
    return !this.battleSfxSuppressed && this.alertVolume > 0.001 && !this.effectivelyMuted;
  }

  private throttle(key: string, minGapMs: number): boolean {
    if (this.activeVoices >= this.maxVoices) return false;
    const now = performance.now();
    const prev = this.lastPlayed[key] ?? 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed[key] = now;
    return true;
  }

  private trackVoice(durationSec: number): void {
    this.activeVoices++;
    window.setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, Math.ceil(durationSec * 1000) + 20);
  }

  public unlock(): void {
    this.ensureContext();
    if (this.musicMode && this.activeMusicEl && this.activeMusicEl.paused && !this.effectivelyMuted && !this.musicMuted) {
      this.safePlayActive(true);
    }
  }

  public playWeapon(
    kind:
      | 'plasma'
      | 'ballistic'
      | 'energy'
      | 'laser'
      | 'emp'
      | 'ion'
      | 'railgun'
      | 'missile'
      | 'torpedo'
      | 'flak'
      | 'pointDefense'
      | 'beam'
      | 'supercannon'
      | 'gravityBomb'
      | 'disruptor',
    pan = 0
  ): void {
    if (!this.canPlayBattleSfx()) return;
    const gap =
      kind === 'flak' || kind === 'pointDefense'
        ? 65
        : kind === 'supercannon'
          ? 240
          : kind === 'emp'
            ? 110
            : kind === 'laser'
              ? 72
              : kind === 'plasma' || kind === 'ballistic'
                ? 48
                : 58;
    if (!this.throttle(`wpn_${kind}`, gap)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const out = this.route(ctx, pan);
    const jitter = 0.92 + Math.random() * 0.16;

    if (kind === 'missile' || kind === 'torpedo' || kind === 'gravityBomb') {
      // Filtered noise whoosh + low ignition thump
      const dur = kind === 'gravityBomb' ? 0.34 : 0.22;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(kind === 'gravityBomb' ? 280 : 620 * jitter, t);
      bp.frequency.exponentialRampToValueAtTime(160, t + dur);
      bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.092, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      noise.connect(bp);
      bp.connect(g);
      g.connect(out);
      noise.start(t);
      this.trackVoice(dur);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    let dur = 0.16;

    if (kind === 'ballistic') {
      // Punchy metallic kinetic cannon thump
      osc.type = 'square';
      osc.frequency.setValueAtTime(240 * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(58, t + 0.085);
      filter.frequency.value = 1400;
      gain.gain.setValueAtTime(0.068, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
      dur = 0.1;
    } else if (kind === 'energy') {
      // Crisp high-velocity energy bolt chirp
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880 * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(310, t + 0.095);
      filter.frequency.value = 3000;
      gain.gain.setValueAtTime(0.062, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.105);
      dur = 0.11;
    } else if (kind === 'laser') {
      // Searing harmonic continuous-beam snap
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1120 * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.155);
      filter.frequency.value = 3400;
      gain.gain.setValueAtTime(0.072, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.165);
      dur = 0.17;
    } else if (kind === 'emp') {
      // Electric descending resonant pulse
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520 * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(70, t + 0.27);
      filter.frequency.value = 1850;
      filter.Q.value = 7.5;
      gain.gain.setValueAtTime(0.092, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      dur = 0.29;
    } else if (kind === 'plasma') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340 * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(92, t + 0.11);
      filter.frequency.value = 1450;
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      dur = 0.125;
    } else if (kind === 'ion' || kind === 'beam' || kind === 'disruptor') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime((kind === 'disruptor' ? 760 : 620) * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(kind === 'beam' ? 260 : 165, t + 0.2);
      filter.frequency.value = 2100;
      gain.gain.setValueAtTime(0.088, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
      dur = 0.22;
    } else if (kind === 'railgun') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(980 * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(88, t + 0.14);
      filter.frequency.value = 2800;
      gain.gain.setValueAtTime(0.086, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.155);
      dur = 0.16;
    } else if (kind === 'supercannon') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(175, t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.78);
      filter.frequency.value = 980;
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.82);
      dur = 0.84;
      // Sub-bass boom layer
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(90, t);
      sub.frequency.exponentialRampToValueAtTime(28, t + 0.75);
      sg.gain.setValueAtTime(0.18, t);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.78);
      sub.connect(sg);
      sg.connect(out);
      sub.start(t);
      sub.stop(t + 0.8);
    } else {
      // flak / pointDefense crisp pop
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(540 * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(190, t + 0.045);
      filter.frequency.value = 2400;
      gain.gain.setValueAtTime(0.048, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.052);
      dur = 0.06;
    }

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + dur);
    this.trackVoice(dur);
  }

  public playSupercannonCharge(): void {
    if (!this.canPlayBattleSfx()) return;
    if (!this.throttle('super_charge', 900)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 1.45);
    osc2.frequency.setValueAtTime(55, t);
    osc2.frequency.exponentialRampToValueAtTime(380, t + 1.45);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(350, t);
    lp.frequency.exponentialRampToValueAtTime(1800, t + 1.4);
    gain.gain.setValueAtTime(0.008, t);
    gain.gain.linearRampToValueAtTime(0.075, t + 1.32);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    osc.connect(lp);
    osc2.connect(lp);
    lp.connect(gain);
    gain.connect(this.getChannelDest(ctx, 'sfx'));
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 1.52);
    osc2.stop(t + 1.52);
    this.trackVoice(1.52);
  }

  public playExplosion(size: 'small' | 'medium' | 'large', pan = 0): void {
    if (!this.canPlayBattleSfx()) return;
    const gap = size === 'small' ? 90 : size === 'medium' ? 120 : 180;
    if (!this.throttle(`exp_${size}`, gap)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.route(ctx, pan);
    const dur = size === 'small' ? 0.18 : size === 'medium' ? 0.4 : 0.92;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.34));
    }
    const source = ctx.createBufferSource();
    source.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(size === 'large' ? 480 : size === 'medium' ? 760 : 1200, t);
    filter.frequency.exponentialRampToValueAtTime(70, t + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(size === 'large' ? 0.18 : size === 'medium' ? 0.1 : 0.042, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    source.start(t);

    if (size === 'large' || size === 'medium') {
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(size === 'large' ? 88 : 110, t);
      sub.frequency.exponentialRampToValueAtTime(24, t + dur * 0.85);
      sg.gain.setValueAtTime(size === 'large' ? 0.16 : 0.08, t);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.9);
      sub.connect(sg);
      sg.connect(out);
      sub.start(t);
      sub.stop(t + dur * 0.92);
    }
    this.trackVoice(dur);
  }

  public playShipScuttle(isBig: boolean, pan = 0): void {
    if (!this.canPlayBattleSfx()) return;
    if (!this.throttle(isBig ? 'scuttle_big' : 'scuttle_sm', isBig ? 220 : 120)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = this.route(ctx, pan);
    const dur = isBig ? 1.15 : 0.45;

    // Low metallic shearing groan + fire crackle noise (no sharp explosion transient)
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin(Math.min(1, i / (data.length * 0.14)) * (Math.PI * 0.5)) * Math.exp(-i / (data.length * 0.52));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isBig ? 210 : 380, t);
    filter.frequency.exponentialRampToValueAtTime(75, t + dur);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isBig ? 0.12 : 0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(t);

    if (isBig) {
      const groan = ctx.createOscillator();
      const gg = ctx.createGain();
      groan.type = 'sawtooth';
      groan.frequency.setValueAtTime(68, t);
      groan.frequency.exponentialRampToValueAtTime(28, t + dur);
      const glp = ctx.createBiquadFilter();
      glp.type = 'lowpass';
      glp.frequency.value = 140;
      gg.gain.setValueAtTime(0.08, t);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      groan.connect(glp);
      glp.connect(gg);
      gg.connect(out);
      groan.start(t);
      groan.stop(t + dur + 0.02);
    }
    this.trackVoice(dur);
  }

  public playShieldRipple(pan = 0): void {
    if (!this.canPlayBattleSfx()) return;
    if (!this.throttle('shield', 110)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920 + Math.random() * 140, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.08);
    gain.gain.setValueAtTime(0.034, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(gain);
    gain.connect(this.route(ctx, pan));
    osc.start(t);
    osc.stop(t + 0.1);
    this.trackVoice(0.1);
  }

  public playArmorHit(pan = 0): void {
    if (!this.canPlayBattleSfx()) return;
    if (!this.throttle('armor_hit', 100)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(290 + Math.random() * 90, t);
    osc.frequency.exponentialRampToValueAtTime(110, t + 0.075);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 540;
    gain.gain.setValueAtTime(0.058, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.route(ctx, pan));
    osc.start(t);
    osc.stop(t + 0.09);
    this.trackVoice(0.09);
  }

  public playHullBreach(pan = 0): void {
    if (!this.canPlayBattleSfx()) return;
    if (!this.throttle('hull_hit', 135)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150 + Math.random() * 35, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.14);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.route(ctx, pan));
    osc.start(t);
    osc.stop(t + 0.16);
    this.trackVoice(0.16);
  }

  public playSubsystemDisable(kind: 'engines' | 'weapons'): void {
    if (!this.canPlayAlertSfx()) return;
    if (!this.throttle(`sub_${kind}`, 900)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = kind === 'engines' ? [480, 320, 220] : [620, 420, 310];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      osc.frequency.setValueAtTime(freq, t + i * 0.08);
      gain.gain.setValueAtTime(0.045, t + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.08 + 0.12);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.getChannelDest(ctx, 'alert'));
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.13);
    });
    this.trackVoice(0.4);
  }

  public playFighterLaunch(): void {
    if (!this.canPlayBattleSfx()) return;
    if (!this.throttle('f_launch', 280)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.18);
    gain.gain.setValueAtTime(0.032, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
    osc.connect(gain);
    gain.connect(this.getChannelDest(ctx, 'sfx'));
    osc.start(t);
    osc.stop(t + 0.22);
    this.trackVoice(0.22);
  }

  public playFighterDock(): void {
    if (!this.canPlayBattleSfx()) return;
    if (!this.throttle('f_dock', 320)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.12);
    gain.gain.setValueAtTime(0.025, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.getChannelDest(ctx, 'sfx'));
    osc.start(t);
    osc.stop(t + 0.15);
    this.trackVoice(0.15);
  }

  public playRepairPulse(): void {
    if (!this.canPlayBattleSfx()) return;
    if (!this.throttle('repair', 1100)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(510, t + 0.28);
    gain.gain.setValueAtTime(0.02, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(gain);
    gain.connect(this.getChannelDest(ctx, 'sfx'));
    osc.start(t);
    osc.stop(t + 0.32);
    this.trackVoice(0.32);
  }

  public playBoardingAlert(): void {
    if (!this.canPlayAlertSfx()) return;
    if (!this.throttle('boarding', 1400)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i === 0 ? 520 : 410, t + i * 0.11);
      gain.gain.setValueAtTime(0.032, t + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.11 + 0.09);
      osc.connect(gain);
      gain.connect(this.getChannelDest(ctx, 'alert'));
      osc.start(t + i * 0.11);
      osc.stop(t + i * 0.11 + 0.1);
    }
    this.trackVoice(0.25);
  }

  public playRetreatChime(): void {
    if (!this.canPlayAlertSfx()) return;
    if (!this.throttle('retreat', 900)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.linearRampToValueAtTime(340, t + 0.24);
    gain.gain.setValueAtTime(0.04, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    osc.connect(gain);
    gain.connect(this.getChannelDest(ctx, 'alert'));
    osc.start(t);
    osc.stop(t + 0.3);
    this.trackVoice(0.3);
  }

  public playCrossingTheT(): void {
    if (!this.canPlayAlertSfx()) return;
    if (!this.throttle('crossing_t', 4500)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [392, 587.33].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.06);
      gain.gain.setValueAtTime(0.05, t + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.06 + 0.42);
      osc.connect(gain);
      gain.connect(this.getChannelDest(ctx, 'alert'));
      osc.start(t + i * 0.06);
      osc.stop(t + i * 0.06 + 0.45);
    });
    this.trackVoice(0.5);
  }

  public playResupplyChime(): void {
    if (!this.canPlayAlertSfx()) return;
    if (!this.throttle('resupply', 2000)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [440, 554.37, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.05);
      gain.gain.setValueAtTime(0.024, t + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.05 + 0.14);
      osc.connect(gain);
      gain.connect(this.getChannelDest(ctx, 'alert'));
      osc.start(t + i * 0.05);
      osc.stop(t + i * 0.05 + 0.16);
    });
    this.trackVoice(0.28);
  }

  public previewHornCue(): void {
    if (this.effectivelyMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.activeMusicEl && !this.activeMusicEl.paused && ctx.state === 'running') {
      this.attachMusicToEq(this.activeMusicEl);
    }
    const t = ctx.currentTime;
    const intensity = this.getEffectiveIntensity();
    const hornMult = Math.max(0.15, this.combatHornsGain * (1 + this.hornDroneBalance * 0.45) * (0.75 + intensity * 0.45));
    [130.81, 196.0, 261.63, 392.0].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = idx === 0 ? Math.max(120, this.ambientDroneCutoff * 1.4) : Math.max(550, this.combatHornsFreq * 0.9);
      osc.frequency.setValueAtTime(freq, t);
      const peak = (idx === 0 ? 0.032 * Math.max(0.2, this.ambientDroneGain) : 0.022 * hornMult);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.getChannelDest(ctx, 'alert'));
      osc.start(t);
      osc.stop(t + 1.1);
    });
    this.trackVoice(1.12);
  }

  public playReinforcementHorn(): void {
    if (!this.canPlayAlertSfx()) return;
    if (!this.throttle('reinf', 2500)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const hornMult = Math.max(0.2, this.combatHornsGain * (1 + this.hornDroneBalance * 0.35));
    [261.63, 392.0, 523.25].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = Math.max(600, this.combatHornsFreq * 0.85);
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.025 * hornMult, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.getChannelDest(ctx, 'alert'));
      osc.start(t);
      osc.stop(t + 0.68);
    });
    this.trackVoice(0.7);
  }

  public playSiegeAlarm(): void {
    if (!this.canPlayAlertSfx()) return;
    if (!this.throttle('siege', 4500)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(310, t + i * 0.22);
      osc.frequency.linearRampToValueAtTime(220, t + i * 0.22 + 0.18);
      gain.gain.setValueAtTime(0.045, t + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.22 + 0.2);
      osc.connect(gain);
      gain.connect(this.getChannelDest(ctx, 'alert'));
      osc.start(t + i * 0.22);
      osc.stop(t + i * 0.22 + 0.21);
    }
    this.trackVoice(0.7);
  }

  public playStealthRadarPing(pan = 0, isCloaked = true): void {
    if (!this.canPlayAlertSfx()) return;
    if (!this.throttle('stealthPing', 1100)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const clampedPan = Math.max(-0.9, Math.min(0.9, Number.isFinite(pan) ? pan : 0));

    const outNode: AudioNode = this.getChannelDest(ctx, 'alert');
    let bus: AudioNode = outNode;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clampedPan, t);
      panner.connect(outNode);
      bus = panner;
    }

    // Primary resonant radar sonar ping (subtle rising lock-on shimmer for cloaked contacts)
    const baseFreq = isCloaked ? 1480 : 1220;
    const pingOsc = ctx.createOscillator();
    const pingGain = ctx.createGain();
    const pingBp = ctx.createBiquadFilter();
    pingBp.type = 'bandpass';
    pingBp.frequency.setValueAtTime(baseFreq, t);
    pingBp.Q.setValueAtTime(6.0, t);

    pingOsc.type = 'sine';
    pingOsc.frequency.setValueAtTime(baseFreq, t);
    pingOsc.frequency.exponentialRampToValueAtTime(isCloaked ? 1760 : 1340, t + 0.08);
    pingOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, t + 0.42);

    pingGain.gain.setValueAtTime(0.0001, t);
    pingGain.gain.linearRampToValueAtTime(isCloaked ? 0.068 : 0.052, t + 0.012);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);

    pingOsc.connect(pingBp);
    pingBp.connect(pingGain);
    pingGain.connect(bus);
    pingOsc.start(t);
    pingOsc.stop(t + 0.5);

    // Secondary sonar echo pulse
    const echoDelay = 0.19;
    const echoOsc = ctx.createOscillator();
    const echoGain = ctx.createGain();
    echoOsc.type = 'triangle';
    echoOsc.frequency.setValueAtTime(baseFreq * 1.5, t + echoDelay);
    echoOsc.frequency.exponentialRampToValueAtTime(baseFreq * 1.44, t + echoDelay + 0.28);
    echoGain.gain.setValueAtTime(0.0001, t + echoDelay);
    echoGain.gain.linearRampToValueAtTime(isCloaked ? 0.028 : 0.02, t + echoDelay + 0.012);
    echoGain.gain.exponentialRampToValueAtTime(0.0001, t + echoDelay + 0.36);

    echoOsc.connect(echoGain);
    echoGain.connect(bus);
    echoOsc.start(t + echoDelay);
    echoOsc.stop(t + echoDelay + 0.38);

    // Sub-octave tactical lock blip for cloaked threats
    if (isCloaked) {
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(520, t);
      subOsc.frequency.exponentialRampToValueAtTime(440, t + 0.18);
      subGain.gain.setValueAtTime(0.0001, t);
      subGain.gain.linearRampToValueAtTime(0.036, t + 0.01);
      subGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      subOsc.connect(subGain);
      subGain.connect(bus);
      subOsc.start(t);
      subOsc.stop(t + 0.24);
    }

    this.trackVoice(0.58);
  }

  public playUiClick(pitch = 620): void {
    if (this.uiVolume <= 0.001 || this.effectivelyMuted) return;
    if (!this.throttle('ui', 40)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.28, t + 0.04);
    gain.gain.setValueAtTime(0.028, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    osc.connect(gain);
    gain.connect(this.getChannelDest(ctx, 'ui'));
    osc.start(t);
    osc.stop(t + 0.06);
    this.trackVoice(0.06);
  }

  public playOrderConfirm(): void {
    if (this.uiVolume <= 0.001 || this.effectivelyMuted) return;
    if (!this.throttle('order', 80)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, t);
    osc.frequency.setValueAtTime(660, t + 0.045);
    gain.gain.setValueAtTime(0.032, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(gain);
    gain.connect(this.getChannelDest(ctx, 'ui'));
    osc.start(t);
    osc.stop(t + 0.13);
    this.trackVoice(0.14);
  }

  public playVictory(): void {
    if (this.uiVolume <= 0.001 || this.effectivelyMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [392, 493.88, 587.33, 783.99];
    const t0 = ctx.currentTime;
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0 + idx * 0.12);
      gain.gain.setValueAtTime(0.055, t0 + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + idx * 0.12 + 0.5);
      osc.connect(gain);
      gain.connect(this.getChannelDest(ctx, 'ui'));
      osc.start(t0 + idx * 0.12);
      osc.stop(t0 + idx * 0.12 + 0.52);
    });
    this.trackVoice(1.0);
  }

  public playDefeat(): void {
    if (this.uiVolume <= 0.001 || this.effectivelyMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [293.66, 261.63, 220.0, 174.61];
    const t0 = ctx.currentTime;
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      osc.frequency.setValueAtTime(f, t0 + idx * 0.15);
      gain.gain.setValueAtTime(0.045, t0 + idx * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + idx * 0.15 + 0.55);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.getChannelDest(ctx, 'ui'));
      osc.start(t0 + idx * 0.15);
      osc.stop(t0 + idx * 0.15 + 0.58);
    });
    this.trackVoice(1.1);
  }
}

export const audio = new SpaceAudioEngine();
