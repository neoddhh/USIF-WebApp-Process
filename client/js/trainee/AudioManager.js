/**
 * AudioManager.js — Sound effects manager for the shooting range
 *
 * Uses Howler.js for audio playback with:
 *  • Spatial audio via Web Audio API panner
 *  • Random pitch variation on gunshots
 *  • Per-level ambient loops
 *  • Graceful fallback when audio files are missing (try/catch)
 *
 * Sound roster:
 *  gunshot, reload, bolt, shellDrop, hitTarget, hitWall,
 *  ambientL1, ambientL2, ambientL3
 */

import { Howl, Howler } from 'howler';

/* ─── Sound definitions (paths relative to /public) ──────────────── */
const SOUND_DEFS = {
  gunshot: {
    src: ['/audio/sfx/gunshot.webm', '/audio/sfx/gunshot.mp3'],
    volume: 0.6,
    rate: 1.0,
    spatial: true,
  },
  reload: {
    src: ['/audio/sfx/reload.webm', '/audio/sfx/reload.mp3'],
    volume: 0.5,
    rate: 1.0,
    spatial: true,
  },
  bolt: {
    src: ['/audio/sfx/bolt.webm', '/audio/sfx/bolt.mp3'],
    volume: 0.45,
    rate: 1.0,
    spatial: true,
  },
  shellDrop: {
    src: ['/audio/sfx/shell_drop.webm', '/audio/sfx/shell_drop.mp3'],
    volume: 0.25,
    rate: 1.0,
    spatial: true,
  },
  hitTarget: {
    src: ['/audio/sfx/hit_target.webm', '/audio/sfx/hit_target.mp3'],
    volume: 0.55,
    rate: 1.0,
    spatial: true,
  },
  hitWall: {
    src: ['/audio/sfx/hit_wall.webm', '/audio/sfx/hit_wall.mp3'],
    volume: 0.35,
    rate: 1.0,
    spatial: true,
  },
  ambientL1: {
    src: ['/audio/ambient/room_tone.webm', '/audio/ambient/room_tone.mp3'],
    volume: 0.2,
    loop: true,
    spatial: false,
  },
  ambientL2: {
    src: ['/audio/ambient/distant_gunfire.webm', '/audio/ambient/distant_gunfire.mp3'],
    volume: 0.25,
    loop: true,
    spatial: false,
  },
  ambientL3: {
    src: ['/audio/ambient/battlefield.webm', '/audio/ambient/battlefield.mp3'],
    volume: 0.3,
    loop: true,
    spatial: false,
  },
};

export default class AudioManager {
  constructor() {
    /** @type {Map<string, Howl>} */
    this._sounds         = new Map();
    this._currentAmbient = null;
    this._masterVolume   = 1.0;
    this._muted          = false;

    /* Try to initialise every sound; gracefully skip on error */
    for (const [name, def] of Object.entries(SOUND_DEFS)) {
      try {
        const howl = new Howl({
          src:    def.src,
          volume: def.volume ?? 0.5,
          loop:   def.loop  ?? false,
          html5:  !def.spatial,   // spatial needs WebAudio, non-spatial can use html5
          preload: true,
          onloaderror: (id, err) => {
            console.warn(`[AudioManager] Failed to load "${name}":`, err);
          },
          onplayerror: (id, err) => {
            console.warn(`[AudioManager] Play error "${name}":`, err);
          },
        });
        this._sounds.set(name, howl);
      } catch (err) {
        console.warn(`[AudioManager] Could not create Howl for "${name}":`, err);
      }
    }
  }

  /* ═══════════════════════════════════════════════════════════════════
   * PUBLIC API
   * ═══════════════════════════════════════════════════════════════════ */

  /**
   * Play a named sound
   * @param {string}  soundName
   * @param {Object}  [opts]
   * @param {number}  [opts.volume]     override volume (0-1)
   * @param {number}  [opts.rate]       playback rate
   * @param {boolean} [opts.pitchVar]   add random pitch variation ±10 %
   * @param {THREE.Vector3} [opts.pos]  3D position for spatial panning
   * @returns {number|null}  Howl sound id or null
   */
  play(soundName, opts = {}) {
    const howl = this._sounds.get(soundName);
    if (!howl) return null;

    try {
      /* Rate / pitch variation */
      let rate = opts.rate ?? SOUND_DEFS[soundName]?.rate ?? 1.0;
      if (opts.pitchVar) {
        rate *= 0.9 + Math.random() * 0.2;  // 0.9 – 1.1
      }
      howl.rate(rate);

      /* Volume */
      if (opts.volume !== undefined) {
        howl.volume(opts.volume * this._masterVolume);
      } else {
        howl.volume((SOUND_DEFS[soundName]?.volume ?? 0.5) * this._masterVolume);
      }

      const id = howl.play();

      /* Spatial positioning */
      if (opts.pos && SOUND_DEFS[soundName]?.spatial) {
        howl.pos(opts.pos.x, opts.pos.y, opts.pos.z, id);
        howl.pannerAttr({
          panningModel: 'HRTF',
          refDistance: 1,
          rolloffFactor: 2.5,
          distanceModel: 'inverse',
          maxDistance: 50,
        }, id);
      }

      return id;
    } catch (err) {
      console.warn(`[AudioManager] Error playing "${soundName}":`, err);
      return null;
    }
  }

  /**
   * Switch ambient loop to match training level
   * @param {1|2|3} level
   */
  setAmbient(level) {
    /* Fade out current ambient */
    if (this._currentAmbient) {
      const prev = this._sounds.get(this._currentAmbient);
      if (prev) {
        prev.fade(prev.volume(), 0, 800);
        setTimeout(() => prev.stop(), 850);
      }
    }

    const name = `ambientL${level}`;
    const howl = this._sounds.get(name);
    if (howl) {
      howl.volume(0);
      howl.play();
      howl.fade(0, (SOUND_DEFS[name]?.volume ?? 0.2) * this._masterVolume, 1200);
      this._currentAmbient = name;
    }
  }

  /**
   * Set master volume
   * @param {number} v  0 – 1
   */
  setVolume(v) {
    this._masterVolume = Math.max(0, Math.min(1, v));
    Howler.volume(this._masterVolume);
  }

  /** Toggle global mute */
  mute(force) {
    this._muted = force !== undefined ? force : !this._muted;
    Howler.mute(this._muted);
  }

  /** Stop all sounds and unload */
  dispose() {
    for (const howl of this._sounds.values()) {
      try {
        howl.unload();
      } catch { /* ignore */ }
    }
    this._sounds.clear();
  }
}
