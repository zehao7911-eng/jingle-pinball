import * as THREE from '../vendor/three.module.min.js';
import { createPinballTextures } from './textures.js';
import { PINBALL_TRACKS, PinballAudio } from './audio.js';
import { PinballPostFX } from './postfx.js';
import { JinglePinballTable } from './table.js';

const IS_MOBILE = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth <= 520;
const MAX_DPR = IS_MOBILE ? 1.25 : 1.5;

const stageEl = document.getElementById('portrait-stage');
const webglCanvas = document.getElementById('webgl-canvas');
const fxCanvas = document.getElementById('fx-canvas');
const fxCtx = fxCanvas.getContext('2d');

const hudScoreEl = document.getElementById('hud-score');
const hudTimerEl = document.getElementById('hud-timer');
const hudStarFillEl = document.getElementById('hud-star-fill');
const giftPipEls = Array.from(document.querySelectorAll('.gift-pip'));
const btnSoundEl = document.getElementById('btn-sound');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');

const hudComboEl = document.getElementById('hud-combo');
const comboNumEl = document.getElementById('combo-num');
const comboMultEl = document.getElementById('combo-mult');
const eventToastEl = document.getElementById('event-toast');

const trackPillEls = Array.from(document.querySelectorAll('.track-pill'));
const btnStartEl = document.getElementById('btn-start');
const beatMeterEl = document.getElementById('beat-meter');
const beatPipL = document.getElementById('beat-pip-l');
const beatPipR = document.getElementById('beat-pip-r');
const btnFlipLeft = document.getElementById('btn-flip-left');
const btnFlipRight = document.getElementById('btn-flip-right');

const revealRankEl = document.getElementById('reveal-rank');
const revealHeadingEl = document.getElementById('reveal-heading');
const revealSubEl = document.getElementById('reveal-sub');
const statScoreEl = document.getElementById('stat-score');
const statSmashEl = document.getElementById('stat-smash');
const statComboEl = document.getElementById('stat-combo');
const btnReplayEl = document.getElementById('btn-replay');
const btnNextEl = document.getElementById('btn-next');

// Renderer setup
const renderer = new THREE.WebGLRenderer({
  canvas: webglCanvas,
  antialias: !IS_MOBILE,
  powerPreference: 'high-performance',
  alpha: false,
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const textures = createPinballTextures(renderer);
const audio = new PinballAudio();
const postFX = new PinballPostFX(renderer, 390, 844);

// Gameplay State
let state = 'ready'; // 'ready' | 'play' | 'reveal'
let trackIndex = 0;
let score = 0;
let combo = 0;
let maxCombo = 0;
let comboDecayTimer = 0;
let beatSmashes = 0;
let multiballCount = 0;
let giftsSmashed = 0;
let lastWholeBeat = -1;
let toastTimer = 0;
let comboPopTimer = 0;
let hitstopTimer = 0;
let flashAlpha = 0;
let flashColor = '255, 232, 150';

const floatingPts = [];
const burstRings = [];

function spawnFloating(wx, wz, text, color = '#ffe888', size = 17) {
  const p = table.projectToScreen(wx, 0.35, wz);
  floatingPts.push({
    x: THREE.MathUtils.clamp(p.nx * stageW, 54, stageW - 54),
    y: THREE.MathUtils.clamp(p.ny * stageH, 90, stageH - 130),
    text,
    color,
    size,
    life: 1.0,
  });
}

function spawn2DRing(wx, wz, color = '#ffe278') {
  const p = table.projectToScreen(wx, 0.25, wz);
  burstRings.push({ x: p.nx * stageW, y: p.ny * stageH, r: 10, alpha: 0.95, color });
}

function showToast(msg, dur = 1.45) {
  eventToastEl.textContent = msg;
  eventToastEl.classList.add('show');
  toastTimer = dur;
}

function triggerFlash(rgb, alpha) {
  flashColor = rgb;
  flashAlpha = Math.max(flashAlpha, alpha);
}

function addScore(pts, wx, wz, label = null, color = '#ffe888') {
  combo++;
  if (combo > maxCombo) maxCombo = combo;
  comboDecayTimer = 3.2;
  const mult = Math.min(5, 1 + Math.floor(combo / 5));
  const total = Math.round(pts * mult);
  score += total;

  hudScoreEl.textContent = score.toLocaleString();
  const track = PINBALL_TRACKS[trackIndex];
  const starFrac = THREE.MathUtils.clamp(score / track.starGoal, 0, 1);
  hudStarFillEl.style.width = `${(starFrac * 100).toFixed(1)}%`;
  table.setTreeProgress(starFrac);

  if (combo >= 2) {
    comboNumEl.textContent = String(combo);
    comboMultEl.textContent = `x${mult}`;
    hudComboEl.classList.add('show', 'pop');
    comboPopTimer = 0.16;
  }

  spawnFloating(wx, wz, label || `+${total}`, color, label ? 19 : 16);
}

function updateGiftPips() {
  giftPipEls.forEach((el, i) => {
    el.classList.toggle('lit', i < giftsSmashed);
  });
}

// Instantiate 3D Physics Table with live harmonic audio & FX hooks!
const table = new JinglePinballTable(renderer, textures, {
  onFlipperSnap: (isBeat) => audio.playFlipperSnap(isBeat),
  onLaunch: () => audio.playLaunch(),
  onBumperHit: (bp, isSuper) => {
    audio.playBumperHit(bp.idx, combo);
    const pts = isSuper ? bp.pts * 2 : bp.pts;
    addScore(pts, bp.x, bp.z, isSuper ? `+${pts} ★` : null, bp.col);
    spawn2DRing(bp.x, bp.z, bp.col);
    if (isSuper) {
      hitstopTimer = 0.022;
      triggerFlash('255, 240, 180', 0.12);
    }
  },
  onGiftSmash: (gf) => {
    giftsSmashed++;
    updateGiftPips();
    audio.playGiftSmash(giftsSmashed);
    addScore(400, gf.x, gf.z, `GIFT ${giftsSmashed}/4!`, '#ffe278');
    spawn2DRing(gf.x, gf.z, '#ffe278');
    if (giftsSmashed >= 4) {
      giftsSmashed = 0;
      multiballCount++;
      updateGiftPips();
      table.triggerMultiball();
      audio.playMultiballFanfare();
      triggerFlash('255, 224, 120', 0.24);
      showToast('★ 3-BALL MULTIBALL! ★', 2.0);
    }
  },
  onSlingshot: (x, z) => {
    audio.playSlingshot();
    addScore(120, x, z, null, '#fff0c4');
  },
  onSpinner: (x, z) => {
    audio.playSpinnerTick(Math.abs(table.spinnerVel));
    addScore(150, x, z, 'SPIN +150', '#78e0ff');
  },
  onBeatSmash: (x, z) => {
    beatSmashes++;
    hitstopTimer = 0.028;
    triggerFlash('255, 236, 160', 0.16);
    addScore(350, x, z, '⚡ BEAT SMASH!', '#fff2a0');
    spawn2DRing(x, z, '#fff2a0');
    showToast('⚡ BEAT SMASH x2!', 0.85);
  },
  onDrain: () => {
    combo = 0;
    hudComboEl.classList.remove('show');
    audio.playDrain();
    triggerFlash('120, 170, 255', 0.12);
    showToast('NEW BALL LAUNCHED!', 0.9);
  },
});

// Declare adaptiveReduced BEFORE handleResize()!
let adaptiveReduced = false;
let stageW = 390;
let stageH = 844;
let frameCount = 0;

function handleResize() {
  const rect = stageEl.getBoundingClientRect();
  stageW = Math.max(280, Math.floor(rect.width));
  stageH = Math.max(440, Math.floor(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, adaptiveReduced ? 1.15 : MAX_DPR);

  renderer.setPixelRatio(dpr);
  renderer.setSize(stageW, stageH, false);
  postFX.resize(Math.floor(stageW * dpr), Math.floor(stageH * dpr));
  table.updateCameraAspect(stageW / stageH);

  fxCanvas.width = Math.floor(stageW * dpr);
  fxCanvas.height = Math.floor(stageH * dpr);
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', handleResize);
handleResize();

function setBodyState(next) {
  state = next;
  document.body.className = `state-${next}`;
}

function selectTrack(idx) {
  trackIndex = ((idx % PINBALL_TRACKS.length) + PINBALL_TRACKS.length) % PINBALL_TRACKS.length;
  audio.selectTrack(trackIndex);
  trackPillEls.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.track) === trackIndex);
  });
}

function startGame(idx = trackIndex) {
  selectTrack(idx);
  const track = PINBALL_TRACKS[trackIndex];
  score = 0;
  combo = 0;
  maxCombo = 0;
  comboDecayTimer = 0;
  beatSmashes = 0;
  multiballCount = 0;
  giftsSmashed = 0;
  lastWholeBeat = -1;
  toastTimer = 0;
  hitstopTimer = 0;

  hudScoreEl.textContent = '0';
  hudTimerEl.textContent = `${track.durationSec}s`;
  hudStarFillEl.style.width = '0%';
  hudComboEl.classList.remove('show', 'pop');
  eventToastEl.classList.remove('show');
  updateGiftPips();

  table.resetForGame();
  audio.startTrack(trackIndex);
  audio.playLaunch();
  setBodyState('play');
}

function finishGame() {
  audio.stopTrack();
  hudComboEl.classList.remove('show', 'pop');
  eventToastEl.classList.remove('show');
  btnFlipLeft.classList.remove('active');
  btnFlipRight.classList.remove('active');

  const track = PINBALL_TRACKS[trackIndex];
  const ratio = score / track.starGoal;
  const victory = score >= 1800;
  let rank = 'C';
  if (ratio >= 1.15) rank = 'S';
  else if (ratio >= 0.72) rank = 'A';
  else if (victory) rank = 'B';

  revealRankEl.textContent = rank;
  revealRankEl.className = victory ? '' : 'frozen';
  revealHeadingEl.textContent = victory
    ? (rank === 'S' ? 'GRAND TREE LIT!' : 'HOLIDAY HIGH SCORE!')
    : 'FROZEN OUT!';
  revealSubEl.textContent = `${track.name} · ${track.bpm} BPM`;
  statScoreEl.textContent = score.toLocaleString();
  statSmashEl.textContent = String(beatSmashes);
  statComboEl.textContent = String(maxCombo);
  btnReplayEl.textContent = victory ? 'PLAY AGAIN' : 'TRY AGAIN';

  table.startEnding(victory);
  audio.playEndingFanfare(victory);
  setBodyState('reveal');
}

// =========================================================================
// MULTI-TOUCH LEFT / RIGHT FLIPPER CONTROLS (Buttons + Half-Screen + Keys!)
// =========================================================================
const leftPointers = new Set();
const rightPointers = new Set();

function syncFlipperInput(side, justPressed = false) {
  if (state !== 'play') return;
  const onBeat = justPressed && audio.getBeatError() <= 0.28;
  if (side === 'left') {
    const down = leftPointers.size > 0 || keyLeftDown;
    btnFlipLeft.classList.toggle('active', down);
    table.setLeftFlipper(down, onBeat);
  } else {
    const down = rightPointers.size > 0 || keyRightDown;
    btnFlipRight.classList.toggle('active', down);
    table.setRightFlipper(down, onBeat);
  }
}

let keyLeftDown = false;
let keyRightDown = false;

btnFlipLeft.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  leftPointers.add(e.pointerId);
  syncFlipperInput('left', true);
});
btnFlipRight.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  rightPointers.add(e.pointerId);
  syncFlipperInput('right', true);
});

webglCanvas.addEventListener('pointerdown', (e) => {
  if (state === 'ready') {
    startGame(trackIndex);
    return;
  }
  if (state !== 'play') return;
  const rect = stageEl.getBoundingClientRect();
  const x = e.clientX - rect.left;
  if (x < rect.width * 0.5) {
    leftPointers.add(e.pointerId);
    syncFlipperInput('left', true);
  } else {
    rightPointers.add(e.pointerId);
    syncFlipperInput('right', true);
  }
});

const releasePointer = (e) => {
  if (leftPointers.delete(e.pointerId)) syncFlipperInput('left', false);
  if (rightPointers.delete(e.pointerId)) syncFlipperInput('right', false);
};
window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (state === 'ready' && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    startGame(trackIndex);
    return;
  }
  if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyZ') {
    e.preventDefault();
    keyLeftDown = true;
    syncFlipperInput('left', true);
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'KeyM' || e.code === 'Slash') {
    e.preventDefault();
    keyRightDown = true;
    syncFlipperInput('right', true);
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyZ') {
    keyLeftDown = false;
    syncFlipperInput('left', false);
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'KeyM' || e.code === 'Slash') {
    keyRightDown = false;
    syncFlipperInput('right', false);
  }
});

trackPillEls.forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    selectTrack(Number(btn.dataset.track));
  });
});

btnStartEl.addEventListener('click', (e) => {
  e.stopPropagation();
  startGame(trackIndex);
});

btnReplayEl.addEventListener('click', () => startGame(trackIndex));
btnNextEl.addEventListener('click', () => startGame((trackIndex + 1) % PINBALL_TRACKS.length));

btnSoundEl.addEventListener('click', (e) => {
  e.stopPropagation();
  const muted = audio.toggleMute();
  iconSoundOn.style.display = muted ? 'none' : 'block';
  iconSoundOff.style.display = muted ? 'block' : 'none';
});

// =========================================================================
// 2D COMET TRAILS, IMPACT RINGS & FLOATING POPUPS ON #fx-canvas
// =========================================================================
function draw2DFX(dt) {
  fxCtx.clearRect(0, 0, stageW, stageH);

  if (flashAlpha > 0.005) {
    fxCtx.fillStyle = `rgba(${flashColor}, ${flashAlpha})`;
    fxCtx.fillRect(0, 0, stageW, stageH);
    flashAlpha = Math.max(0, flashAlpha - dt * 1.6);
  }

  // Blazing Pinball Comet Trails projected directly from each 3D ball's real trail!
  for (let bi = 0; bi < table.balls.length; bi++) {
    const b = table.balls[bi];
    if (b.trail.length < 2) continue;
    fxCtx.save();
    fxCtx.lineCap = 'round';
    for (let i = 1; i < b.trail.length; i++) {
      const p0 = table.projectToScreen(b.trail[i - 1].x, 0.2, b.trail[i - 1].z);
      const p1 = table.projectToScreen(b.trail[i].x, 0.2, b.trail[i].z);
      const u = i / b.trail.length;
      const isSuper = b.trail[i].super;
      fxCtx.strokeStyle = isSuper
        ? `rgba(255, 224, 96, ${u * 0.78})`
        : (b.style === 'ruby'
            ? `rgba(255, 92, 114, ${u * 0.55})`
            : (b.style === 'emerald'
                ? `rgba(92, 255, 178, ${u * 0.55})`
                : `rgba(255, 244, 200, ${u * 0.45})`));
      fxCtx.lineWidth = Math.max(1.5, u * (isSuper ? 12 : 7));
      fxCtx.beginPath();
      fxCtx.moveTo(p0.nx * stageW, p0.ny * stageH);
      fxCtx.lineTo(p1.nx * stageW, p1.ny * stageH);
      fxCtx.stroke();
    }
    fxCtx.restore();
  }

  // Expanding Hit Rings
  for (let i = burstRings.length - 1; i >= 0; i--) {
    const r = burstRings[i];
    r.r += dt * 195;
    r.alpha -= dt * 2.8;
    if (r.alpha <= 0) { burstRings.splice(i, 1); continue; }
    fxCtx.save();
    fxCtx.globalAlpha = r.alpha;
    fxCtx.strokeStyle = r.color;
    fxCtx.lineWidth = 3.2;
    fxCtx.beginPath();
    fxCtx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    fxCtx.stroke();
    fxCtx.restore();
  }

  // Floating Crispy Score Callouts
  for (let i = floatingPts.length - 1; i >= 0; i--) {
    const f = floatingPts[i];
    f.life -= dt * 1.45;
    if (f.life <= 0) { floatingPts.splice(i, 1); continue; }
    f.y -= dt * 44;
    fxCtx.save();
    fxCtx.globalAlpha = Math.min(1, f.life * 1.4);
    fxCtx.font = `900 ${f.size}px "Segoe UI", system-ui, sans-serif`;
    fxCtx.textAlign = 'center';
    fxCtx.strokeStyle = 'rgba(12, 12, 20, 0.90)';
    fxCtx.lineWidth = 4;
    fxCtx.strokeText(f.text, f.x, f.y);
    fxCtx.fillStyle = f.color;
    fxCtx.fillText(f.text, f.x, f.y);
    fxCtx.restore();
  }
}

// =========================================================================
// MAIN ANIMATION LOOP
// =========================================================================
let prevNow = performance.now();
let slowFrameCount = 0;

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.04, (now - prevNow) / 1000);
  prevNow = now;
  const elapsedSec = now / 1000;

  if (dt > 0.036) {
    slowFrameCount++;
    if (slowFrameCount > 24 && !adaptiveReduced) {
      adaptiveReduced = true;
      handleResize();
    }
  } else if (slowFrameCount > 0) {
    slowFrameCount--;
  }

  let feverHeat = 0;
  if (state === 'play') {
    const track = PINBALL_TRACKS[trackIndex];
    const playElapsed = audio.getElapsed();
    const remain = Math.max(0, Math.ceil(track.durationSec - playElapsed));
    hudTimerEl.textContent = `${remain}s`;

    feverHeat = THREE.MathUtils.clamp((table.balls.length - 1) * 0.5 + combo / 18, 0, 1);
    audio.update(feverHeat);

    const beat = audio.getBeat();
    const whole = Math.floor(beat);
    if (whole > lastWholeBeat) {
      lastWholeBeat = whole;
      table.triggerPulse(1.0);
    }

    // Update live converging Beat-Smash visual pips!
    const frac = beat - Math.floor(beat); // 0 -> 1
    const offsetPct = (1 - frac) * 44; // glides smoothly from 44% -> 0% center!
    beatPipL.style.left = `${50 - offsetPct}%`;
    beatPipR.style.left = `${50 + offsetPct}%`;
    beatMeterEl.classList.toggle('on-beat', audio.getBeatError() <= 0.28);

    if (combo > 0) {
      comboDecayTimer -= dt;
      if (comboDecayTimer <= 0) {
        combo = 0;
        hudComboEl.classList.remove('show');
      }
    }

    if (playElapsed >= track.durationSec) {
      finishGame();
    }
  }

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) eventToastEl.classList.remove('show');
  }
  if (comboPopTimer > 0) {
    comboPopTimer -= dt;
    if (comboPopTimer <= 0) hudComboEl.classList.remove('pop');
  }

  let simDt = dt;
  if (hitstopTimer > 0) {
    hitstopTimer -= dt;
    simDt = dt * 0.08;
  }

  table.update(simDt, elapsedSec, state === 'play', feverHeat);

  frameCount++;
  if (frameCount % 2 === 0) {
    renderer.shadowMap.needsUpdate = true;
  }

  const bloomFever = state === 'play' ? feverHeat : (state === 'reveal' && table.endingMode === 'victory' ? 0.65 : 0);
  postFX.render(table.scene, table.camera, bloomFever, adaptiveReduced);
  draw2DFX(dt);
}

requestAnimationFrame(tick);

window.__JINGLE_PINBALL__ = {
  getState: () => ({
    state,
    score,
    combo,
    maxCombo,
    beatSmashes,
    multiballCount,
    giftsSmashed,
    ballCount: table.balls.length,
    treeProgress: Number(table.treeProgress.toFixed(2)),
    endingMode: table.endingMode,
    stageW,
    stageH,
  }),
};
