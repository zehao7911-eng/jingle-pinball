// Upbeat Big-Band Christmas Swing-Jazz, Sleigh Bells & Harmonic Musical Pinball Synth Engine!

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export const PINBALL_TRACKS = [
  {
    id: 'northpole',
    name: 'NORTH POLE SWING',
    shortName: 'SWING',
    bpm: 116,
    durationSec: 46,
    rootMidi: 60, // C Major festive swing!
    starGoal: 14000,
  },
  {
    id: 'candycane',
    name: 'CANDY CANE RUSH',
    shortName: 'RUSH',
    bpm: 124,
    durationSec: 48,
    rootMidi: 62, // D Major sparkling bright!
    starGoal: 18000,
  },
  {
    id: 'starlight',
    name: 'STARLIGHT GALA',
    shortName: 'GALA',
    bpm: 132,
    durationSec: 50,
    rootMidi: 65, // F Major big-band brass!
    starGoal: 22000,
  },
];

// Joyful Major-7th Christmas Jazz Turnaround (I - vi - ii7 - V7!)
const JAZZ_CHORDS = [
  [0, 4, 7, 11, 14], // Imaj9
  [9, 12, 16, 19, 23], // vi9
  [2, 5, 9, 12, 16], // ii9
  [7, 11, 14, 17, 21], // V13
];

export class PinballAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.noiseBuf = null;
    this.muted = false;

    this.trackIndex = 0;
    this.track = PINBALL_TRACKS[0];
    this.playing = false;
    this.startTime = 0;
    this.nextStepIndex = 0;
    this.feverHeat = 0;
    this.currentChord = JAZZ_CHORDS[0];
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.90;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -13;
      comp.knee.value = 18;
      comp.ratio.value = 4.0;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.65;
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.0;

      this.musicBus.connect(comp);
      this.sfxBus.connect(comp);
      comp.connect(this.master);
      this.master.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 1.2);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.90, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  selectTrack(idx) {
    this.trackIndex = ((idx % PINBALL_TRACKS.length) + PINBALL_TRACKS.length) % PINBALL_TRACKS.length;
    this.track = PINBALL_TRACKS[this.trackIndex];
  }

  startTrack(idx = this.trackIndex) {
    this.ensureContext();
    this.selectTrack(idx);
    this.playing = true;
    this.startTime = this.ctx.currentTime + 0.05;
    this.nextStepIndex = 0;
    this.feverHeat = 0;
  }

  stopTrack() {
    this.playing = false;
  }

  getElapsed() {
    if (!this.playing || !this.ctx) return 0;
    return Math.max(0, this.ctx.currentTime - this.startTime);
  }

  getBeat() {
    return this.getElapsed() * (this.track.bpm / 60);
  }

  // Returns distance (0..0.5 beats) to nearest musical beat for Beat-Smash Flipper bonus!
  getBeatError() {
    const b = this.getBeat();
    const frac = b - Math.floor(b);
    return Math.min(frac, 1 - frac);
  }

  update(feverHeat = 0) {
    if (!this.playing || !this.ctx) return;
    this.feverHeat = feverHeat;
    const spb = 60 / this.track.bpm;
    const lookahead = 0.14;
    const now = this.ctx.currentTime;

    while (true) {
      const beatWhole = Math.floor(this.nextStepIndex / 2);
      const isOffbeat = this.nextStepIndex % 2 === 1;
      const swing = isOffbeat ? 0.62 : 0.0; // Authentic bouncy swing triplet feel!
      const stepTime = this.startTime + (beatWhole + swing) * spb;
      if (stepTime > now + lookahead) break;
      if (stepTime >= now - 0.03) {
        this._scheduleSwingStep(beatWhole, isOffbeat, stepTime, spb);
      }
      this.nextStepIndex++;
    }
  }

  _scheduleSwingStep(beat, isOffbeat, time, spb) {
    const barBeat = beat % 4;
    const barIdx = Math.floor(beat / 4);
    const root = this.track.rootMidi;
    const chord = JAZZ_CHORDS[barIdx % JAZZ_CHORDS.length];
    this.currentChord = chord;

    // 1. Warm Walking Upright Jazz Bass (walks 4 quarter notes per bar!)
    if (!isOffbeat) {
      const walkOffsets = [chord[0], chord[1], chord[2], chord[0] + 5];
      this._playWalkingBass(time, midiToFreq(root - 24 + walkOffsets[barBeat]), spb * 0.82, 0.28);
    }

    // 2. Sparkling Sleigh-Bell Swing Ride Pattern (Ting - ting-a-ting!)
    if (!isOffbeat || barBeat === 1 || barBeat === 3 || this.feverHeat > 0.5) {
      this._playSleighBell(time, isOffbeat ? 0.09 : 0.14);
    }

    // 3. Punchy Warm Kick on 1 & 3 + Crisp Jazz Brush Snare on 2 & 4
    if (!isOffbeat && (barBeat === 0 || barBeat === 2)) {
      this._playWarmKick(time, 0.30);
    }
    if (!isOffbeat && (barBeat === 1 || barBeat === 3)) {
      this._playBrushSnare(time, 0.16);
    }

    // 4. Warm Vibraphone / Brass Jazz Comping Chords on beat 1 & offbeat of 2!
    if ((!isOffbeat && barBeat === 0) || (isOffbeat && barBeat === 1)) {
      const notes = chord.slice(0, 4);
      notes.forEach((semi, i) => {
        this._playVibeChime(time + i * 0.012, midiToFreq(root + semi), spb * 0.85, 0.065 + this.feverHeat * 0.025, this.musicBus);
      });
    }
  }

  _playWalkingBass(time, freq, dur, vol) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.03, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.025);
    flt.type = 'lowpass';
    flt.frequency.value = 480;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  _playWarmKick(time, vol) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.12);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.20);
  }

  _playBrushSnare(time, vol) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3200;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.10);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.musicBus);
    src.start(time);
    src.stop(time + 0.12);
  }

  _playSleighBell(time, vol, bus = null) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, time + 0.085);
    src.connect(hp);
    hp.connect(g);
    g.connect(bus || this.musicBus);
    src.start(time);
    src.stop(time + 0.10);
  }

  _playVibeChime(time, freq, dur, vol, bus = null) {
    const ctx = this.ctx;
    [1, 2.756].forEach((mult, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * mult, time);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(idx === 0 ? vol : vol * 0.28, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, time + (idx === 0 ? dur : dur * 0.35));
      osc.connect(g);
      g.connect(bus || this.sfxBus);
      osc.start(time);
      osc.stop(time + dur + 0.04);
    });
  }

  // ---- TACTILE HARMONIC PINBALL FOLEY ----

  playFlipperSnap(isBeatSmash = false) {
    this.ensureContext();
    const ctx = this.ctx;
    const t = ctx.currentTime;
    // Crisp electromechanical solenoid CLACK!
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isBeatSmash ? 680 : 420, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.045);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.065);

    if (isBeatSmash) {
      // Blazing Beat-Smash Golden Chime Chord + Sleigh Bell Shimmer!
      const root = this.track.rootMidi + 12;
      this.currentChord.slice(0, 3).forEach((semi, idx) => {
        this._playVibeChime(t + idx * 0.02, midiToFreq(root + semi), 0.45, 0.18, this.sfxBus);
      });
      this._playSleighBell(t, 0.22, this.sfxBus);
    }
  }

  playBumperHit(bumperIdx = 0, combo = 1) {
    this.ensureContext();
    const ctx = this.ctx;
    const t = ctx.currentTime;

    // Punchy arcade pop-bumper solenoid THUMP!
    const pop = ctx.createOscillator();
    const pg = ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(240, t);
    pop.frequency.exponentialRampToValueAtTime(85, t + 0.07);
    pg.gain.setValueAtTime(0.32, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    pop.connect(pg);
    pg.connect(this.sfxBus);
    pop.start(t);
    pop.stop(t + 0.10);

    // Musical Crystal Bell Note locked in key with the LIVE Jazz Chord!
    const chord = this.currentChord || JAZZ_CHORDS[0];
    const semi = chord[(bumperIdx + combo) % chord.length];
    const octave = combo >= 8 ? 24 : 12;
    this._playVibeChime(t, midiToFreq(this.track.rootMidi + octave + semi), 0.52, 0.24, this.sfxBus);
  }

  playGiftSmash(smashedCount = 1) {
    this.ensureContext();
    const t = this.ctx.currentTime;
    const root = this.track.rootMidi + 12;
    const step = [0, 4, 7, 12][(smashedCount - 1) % 4];
    this._playVibeChime(t, midiToFreq(root + step), 0.45, 0.25, this.sfxBus);
    this._playVibeChime(t + 0.05, midiToFreq(root + step + 7), 0.48, 0.20, this.sfxBus);
  }

  playMultiballFanfare() {
    this.ensureContext();
    const t = this.ctx.currentTime;
    const root = this.track.rootMidi + 12;
    [0, 4, 7, 11, 12, 16, 19].forEach((semi, i) => {
      this._playVibeChime(t + i * 0.045, midiToFreq(root + semi), 0.85, 0.22, this.sfxBus);
    });
    this._playSleighBell(t, 0.30, this.sfxBus);
    this._playSleighBell(t + 0.14, 0.28, this.sfxBus);
  }

  playSlingshot() {
    this.ensureContext();
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.06);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.095);
  }

  playSpinnerTick(speed = 1) {
    this.ensureContext();
    const t = this.ctx.currentTime;
    const freq = 1400 + Math.min(1200, speed * 120);
    this._playVibeChime(t, freq, 0.12, 0.10, this.sfxBus);
  }

  playLaunch() {
    this.ensureContext();
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.18);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.24);
    this._playSleighBell(t + 0.04, 0.20, this.sfxBus);
  }

  playDrain() {
    this.ensureContext();
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(115, t + 0.34);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.40);
  }

  playEndingFanfare(victory = true) {
    this.ensureContext();
    const t = this.ctx.currentTime;
    const root = this.track.rootMidi + 12;
    if (victory) {
      [0, 4, 7, 12, 16, 19, 24].forEach((semi, i) => {
        this._playVibeChime(t + i * 0.06, midiToFreq(root + semi), 1.1, 0.22, this.sfxBus);
      });
      this._playSleighBell(t, 0.30, this.sfxBus);
      this._playSleighBell(t + 0.22, 0.28, this.sfxBus);
    } else {
      this.playDrain();
    }
  }
}
