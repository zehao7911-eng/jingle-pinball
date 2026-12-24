import * as THREE from '../vendor/three.module.min.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function createNoise(seed = 1924) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 1. Bespoke 1024x1600 Lacquered Emerald-Velvet & Gold Filigree Christmas Pinball Playfield!
function createPlayfieldTextures() {
  const w = 1024;
  const h = 1600;
  const diff = makeCanvas(w, h);
  const ctx = diff.getContext('2d');
  const bump = makeCanvas(w, h);
  const bctx = bump.getContext('2d');

  // Deep luxury forest-emerald lacquer gradient
  const bg = ctx.createRadialGradient(w * 0.46, h * 0.42, 60, w * 0.48, h * 0.50, h * 0.68);
  bg.addColorStop(0, '#16523e');
  bg.addColorStop(0.55, '#0e3a2b');
  bg.addColorStop(1, '#082118');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  // Subtle lacquered wooden playfield grain underneath the translucent emerald finish
  const rng = createNoise(1225);
  for (let i = 0; i < 360; i++) {
    const x = rng() * w;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 232, 175, 0.025)' : 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(x, 0, 2 + rng() * 5, h);
  }

  // Ornate Art-Deco Double Gold Outer Playfield Border (left of plunger lane!)
  const pfRight = w * 0.885;
  ctx.strokeStyle = '#e5be62';
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, pfRight - 58, h - 72);
  ctx.strokeStyle = 'rgba(245, 214, 130, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(52, 52, pfRight - 90, h - 104);

  // Plunger shooter lane golden stripe (rightmost channel)
  ctx.fillStyle = 'rgba(130, 20, 28, 0.42)';
  ctx.fillRect(pfRight + 8, 220, w - pfRight - 36, h - 260);
  ctx.strokeStyle = '#e5be62';
  ctx.lineWidth = 4;
  ctx.strokeRect(pfRight + 8, 220, w - pfRight - 36, h - 260);

  // Central Vintage Golden Snowflake Starburst Medallion (around center playfield!)
  const cx = pfRight * 0.50;
  const cy = h * 0.56;
  ctx.save();
  ctx.translate(cx, cy);

  // Soft crimson-velvet center medallion disc
  const medG = ctx.createRadialGradient(0, 0, 14, 0, 0, 215);
  medG.addColorStop(0, 'rgba(166, 26, 38, 0.62)');
  medG.addColorStop(0.75, 'rgba(124, 18, 28, 0.38)');
  medG.addColorStop(1, 'rgba(124, 18, 28, 0)');
  ctx.fillStyle = medG;
  ctx.beginPath();
  ctx.arc(0, 0, 215, 0, Math.PI * 2);
  ctx.fill();

  // Concentric brass rings
  [185, 168, 108].forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx === 0 ? '#ebd082' : 'rgba(235, 200, 114, 0.55)';
    ctx.lineWidth = idx === 0 ? 5 : 2.5;
    ctx.stroke();
  });

  // 8-Pointed Golden Christmas Starburst Compass!
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(246, 208, 108, 0.72)' : 'rgba(255, 244, 210, 0.48)';
    ctx.beginPath();
    ctx.moveTo(0, -162);
    ctx.lineTo(18, -32);
    ctx.lineTo(0, -14);
    ctx.lineTo(-18, -32);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle vintage arcade lettering inside medallion
  ctx.fillStyle = '#fae19c';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('JINGLE', 0, -120);
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('NORTH POLE · 1924', 0, 142);
  ctx.restore();

  // Glowing Golden Lane Arrows pointing UP toward the Singing Bell Bumpers & Gift Targets!
  const drawArrowChevron = (ax, ay, rot, color) => {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -42);
    ctx.lineTo(30, 14);
    ctx.lineTo(0, 2);
    ctx.lineTo(-30, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  drawArrowChevron(cx - 210, h * 0.44, -0.22, 'rgba(232, 68, 52, 0.82)');
  drawArrowChevron(cx, h * 0.40, 0, 'rgba(246, 198, 72, 0.85)');
  drawArrowChevron(cx + 210, h * 0.44, 0.22, 'rgba(54, 168, 224, 0.82)');

  // Golden Flipper Zone Beat-Arc Guides near bottom!
  ctx.strokeStyle = 'rgba(255, 218, 118, 0.45)';
  ctx.lineWidth = 5;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.arc(cx, h * 0.855, 245, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.setLineDash([]);

  // Subtle playful golden snowflakes dotted across background corners
  ctx.fillStyle = 'rgba(255, 242, 200, 0.28)';
  for (let i = 0; i < 48; i++) {
    const sx = 80 + rng() * (pfRight - 140);
    const sy = 90 + rng() * (h - 180);
    const sr = 2.5 + rng() * 4;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(diff);
  const bumpMap = new THREE.CanvasTexture(bump);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, bumpMap };
}

// 2. Glossy Peppermint Candy-Cane Swirl Enamel Texture!
function createCandyCaneTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff9f0';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#c81c28';
  for (let i = -size; i < size * 2; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i + 32 - size, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }

  // Delicate gold pinstripe along candy stripes
  ctx.strokeStyle = '#f2c85b';
  ctx.lineWidth = 3;
  for (let i = -size; i < size * 2; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i + 34, 0);
    ctx.lineTo(i + 34 - size, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 3. Hand-Rubbed Victorian Mahogany / Walnut Pinball Cabinet Wood
function createCabinetWoodTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = createNoise(7788);
  ctx.fillStyle = '#3d1c12';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 240; i++) {
    const x = rng() * size;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(92, 42, 24, 0.34)' : 'rgba(18, 7, 4, 0.36)';
    ctx.fillRect(x, 0, 1.5 + rng() * 3.5, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 4. Jeweled Singing Crystal Bell Bumper Cap Medallion Texture!
function createBumperCapTexture(bgHex, ringHex, ptsText) {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const cx = 128;
  const cy = 128;

  const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 124);
  g.addColorStop(0, '#fff9e6');
  g.addColorStop(0.28, ringHex);
  g.addColorStop(0.86, bgHex);
  g.addColorStop(1, '#26120a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Scalloped snowflake filigree ring
  ctx.strokeStyle = '#fff3ca';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 106, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.fillStyle = 'rgba(255, 250, 224, 0.72)';
    ctx.beginPath();
    ctx.arc(0, -88, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = '#240f08';
  ctx.font = '900 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ptsText, cx, cy + 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 5. Glossy Festive Gift-Wrap Foil Texture (for Pop-Up Gift Box Targets!)
function createGiftWrapTexture(bgHex, stripeHex) {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = stripeHex;
  for (let x = 0; x < size; x += 24) {
    ctx.fillRect(x, 0, 8, size);
  }
  // Golden cross-ribbon wrap
  ctx.fillStyle = '#ffd966';
  ctx.fillRect(size * 0.42, 0, size * 0.16, size);
  ctx.fillRect(0, size * 0.42, size, size * 0.16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSparkTexture() {
  const c = makeCanvas(64, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,248,1)');
  g.addColorStop(0.32, 'rgba(255,224,132,0.92)');
  g.addColorStop(0.7, 'rgba(255,160,52,0.28)');
  g.addColorStop(1, 'rgba(255,130,30,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Pixar Toy-Shop Chandelier & Warm Christmas Lights PMREM Environment (Stunning chrome-ball reflections!)
function createToyshopEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  s.background = new THREE.Color('#131118');

  const topLight = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff5dc').multiplyScalar(3.2), side: THREE.DoubleSide })
  );
  topLight.position.set(0, 8, 2.5);
  topLight.lookAt(0, 0, 0);
  s.add(topLight);

  const warmLeft = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 9),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8442').multiplyScalar(2.4), side: THREE.DoubleSide })
  );
  warmLeft.position.set(-7, 3, 2);
  warmLeft.lookAt(0, 0, 0);
  s.add(warmLeft);

  const winterRight = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 9),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#8ec8ff').multiplyScalar(2.0), side: THREE.DoubleSide })
  );
  winterRight.position.set(7, 3.5, 2);
  winterRight.lookAt(0, 0, 0);
  s.add(winterRight);

  const rt = pmrem.fromScene(s, 0.04);
  pmrem.dispose();
  return rt.texture;
}

export function createPinballTextures(renderer) {
  return {
    playfield: createPlayfieldTextures(),
    candyCane: createCandyCaneTexture(),
    cabinetWood: createCabinetWoodTexture(),
    bumperRuby: createBumperCapTexture('#c41828', '#ff7066', '250'),
    bumperGold: createBumperCapTexture('#c97c14', '#ffe278', '500'),
    bumperSapphire: createBumperCapTexture('#145fa8', '#78d4ff', '250'),
    giftRed: createGiftWrapTexture('#ba1a28', '#8f121e'),
    giftBlue: createGiftWrapTexture('#195ea3', '#12467c'),
    giftGreen: createGiftWrapTexture('#1c7a44', '#135931'),
    spark: createSparkTexture(),
    envMap: createToyshopEnvMap(renderer),
  };
}
