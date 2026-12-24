import * as THREE from '../vendor/three.module.min.js';

const BALL_R = 0.20;
const GRAVITY = 12.6; // Snappy arcade pinball table slope gravity (+Z is downhill!)
const MAX_SPEED = 18.5;
const PLAY_HALF_W = 2.28;
const SHOOTER_X = 2.54;

function createStarGeometry(outerR = 0.34, innerR = 0.15, points = 5, depth = 0.08) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
}

function createFlipperMeshGeometry(length = 1.06, rBase = 0.145, rTip = 0.095, height = 0.24) {
  const s = new THREE.Shape();
  s.absarc(0, 0, rBase, Math.PI * 0.5, Math.PI * 1.5, false);
  s.lineTo(length, -rTip);
  s.absarc(length, 0, rTip, -Math.PI * 0.5, Math.PI * 0.5, false);
  s.lineTo(0, rBase);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

// Helper: closest point on 2D segment AB to point P
function closestPointOnSeg(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  let t = 0;
  if (lenSq > 1e-6) {
    t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  return { x: ax + abx * t, z: az + abz * t, t };
}

export class JinglePinballTable {
  constructor(renderer, textures, callbacks = {}) {
    this.renderer = renderer;
    this.textures = textures;
    this.cb = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#10111a');
    this.scene.fog = new THREE.FogExp2('#10111a', 0.024);
    this.scene.environment = textures.envMap;

    // 9:16 Native Portrait Pinball Camera (shows entire glowing table + Christmas Tree + Flippers!)
    this.camera = new THREE.PerspectiveCamera(42, 390 / 844, 0.1, 60);
    this.baseCamPos = new THREE.Vector3(0, 9.6, 8.2);
    this.baseLookAt = new THREE.Vector3(0, 0.1, 0.05);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseLookAt);

    // Physics & visual state
    this.balls = [];
    this.bumpers = [];
    this.gifts = [];
    this.wallSegments = [];
    this.slingshots = [];
    this.fairyBulbs = [];
    this.treeOrnaments = [];
    this.particles = [];
    this.snowflakes = [];

    this.leftPressed = false;
    this.rightPressed = false;
    this.leftFlipper = {
      px: -1.26, pz: 3.04, len: 1.06, rBase: 0.145, rTip: 0.095,
      restAngle: 0.44, upAngle: -0.48, angle: 0.44, prevAngle: 0.44, angVel: 0,
      beatBoostTimer: 0, mesh: null,
    };
    this.rightFlipper = {
      px: 1.26, pz: 3.04, len: 1.06, rBase: 0.145, rTip: 0.095,
      restAngle: Math.PI - 0.44, upAngle: Math.PI + 0.48, angle: Math.PI - 0.44, prevAngle: Math.PI - 0.44, angVel: 0,
      beatBoostTimer: 0, mesh: null,
    };

    this.spinnerAngle = 0;
    this.spinnerVel = 0;
    this.plungerPull = 0;
    this.beatPulse = 0;
    this.treeProgress = 0; // 0..1 lights up ornaments tier-by-tier!
    this.feverHeat = 0;
    this.shakeTime = 0;
    this.shakeAmp = 0;
    this.endingMode = null; // null | 'victory' | 'frozen'
    this.endingTime = 0;
    this.giftResetTimer = 0;

    this._initMaterials();
    this._initLighting();
    this._buildCabinetAndPlayfield();
    this._buildArchAndRails();
    this._buildChristmasTree();
    this._buildBumpers();
    this._buildGiftTargets();
    this._buildSlingshotsAndSpinner();
    this._buildFlippers();
    this._buildEndingSnowball();
    this._buildSnowAndParticles();
  }

  _initMaterials() {
    const t = this.textures;
    this.mats = {
      playfield: new THREE.MeshPhysicalMaterial({
        map: t.playfield.map,
        bumpMap: t.playfield.bumpMap,
        bumpScale: 0.012,
        roughness: 0.30,
        metalness: 0.05,
        clearcoat: 0.85,
        clearcoatRoughness: 0.26,
      }),
      cabinet: new THREE.MeshStandardMaterial({
        map: t.cabinetWood,
        roughness: 0.36,
        metalness: 0.08,
      }),
      candyCane: new THREE.MeshPhysicalMaterial({
        map: t.candyCane,
        roughness: 0.18,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      }),
      brass: new THREE.MeshStandardMaterial({
        color: '#f5cc6c',
        roughness: 0.22,
        metalness: 0.92,
      }),
      goldGlow: new THREE.MeshStandardMaterial({
        color: '#ffe688',
        emissive: '#e69b18',
        emissiveIntensity: 0.55,
        roughness: 0.18,
        metalness: 0.90,
      }),
      flipperRed: new THREE.MeshPhysicalMaterial({
        color: '#c91b2a',
        emissive: '#590810',
        emissiveIntensity: 0.15,
        roughness: 0.20,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      }),
      ballGold: new THREE.MeshPhysicalMaterial({
        color: '#fff0c4',
        roughness: 0.06,
        metalness: 0.98,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
      }),
      ballRuby: new THREE.MeshPhysicalMaterial({
        color: '#ff5268',
        emissive: '#750c18',
        emissiveIntensity: 0.28,
        roughness: 0.08,
        metalness: 0.88,
        clearcoat: 1.0,
      }),
      ballEmerald: new THREE.MeshPhysicalMaterial({
        color: '#52ffae',
        emissive: '#0c6b3a',
        emissiveIntensity: 0.28,
        roughness: 0.08,
        metalness: 0.88,
        clearcoat: 1.0,
      }),
      pineGreen: new THREE.MeshStandardMaterial({
        color: '#175938',
        roughness: 0.56,
        metalness: 0.04,
      }),
      snow: new THREE.MeshStandardMaterial({
        color: '#f5f8ff',
        roughness: 0.45,
        metalness: 0.02,
      }),
      velvetRed: new THREE.MeshStandardMaterial({
        color: '#8e1422',
        roughness: 0.72,
      }),
    };
  }

  _initLighting() {
    const hemi = new THREE.HemisphereLight('#fff0d6', '#1b2030', 0.92);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#ffecd0', 2.05);
    key.position.set(2.4, 10.5, 4.8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 22;
    key.shadow.camera.left = -4.2;
    key.shadow.camera.right = 4.2;
    key.shadow.camera.top = 5.6;
    key.shadow.camera.bottom = -5.6;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    // Warm golden glow over the Christmas Tree & Bumper Cluster
    this.treeLight = new THREE.PointLight('#ffca5c', 1.6, 9, 1.5);
    this.treeLight.position.set(0, 2.2, -3.4);
    this.scene.add(this.treeLight);

    // Dynamic bumper flash light
    this.flashLight = new THREE.PointLight('#ffe078', 0, 6, 1.6);
    this.flashLight.position.set(0, 1.2, -1.5);
    this.scene.add(this.flashLight);

    // Cool winter rim light on left for crisp candy-cane & chrome highlights
    const rim = new THREE.DirectionalLight('#9ec8ff', 0.85);
    rim.position.set(-5.0, 4.5, -2.0);
    this.scene.add(rim);
  }

  _buildCabinetAndPlayfield() {
    // Glossy Emerald-Velvet Playfield Surface (centered visually around x=0.14 including right shooter lane!)
    const playGeo = new THREE.PlaneGeometry(5.65, 8.9);
    const playMesh = new THREE.Mesh(playGeo, this.mats.playfield);
    playMesh.rotation.x = -Math.PI / 2;
    playMesh.position.set(0.22, 0, -0.05);
    playMesh.receiveShadow = true;
    this.scene.add(playMesh);

    // Mahogany Victorian Pinball Cabinet Outer Frame Walls
    const wallH = 0.56;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, wallH, 9.2), this.mats.cabinet);
    leftWall.position.set(-2.42, wallH * 0.5, -0.05);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, wallH, 9.2), this.mats.cabinet);
    rightWall.position.set(2.94, wallH * 0.5, -0.05);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    this.scene.add(rightWall);

    const topWall = new THREE.Mesh(new THREE.BoxGeometry(5.64, wallH + 0.25, 0.34), this.mats.cabinet);
    topWall.position.set(0.26, (wallH + 0.25) * 0.5, -4.55);
    topWall.castShadow = true;
    this.scene.add(topWall);

    // Brass trim rails along cabinet top edges
    [-2.42, 2.94].forEach((wx) => {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.05, 9.15), this.mats.brass);
      trim.position.set(wx, wallH + 0.02, -0.05);
      this.scene.add(trim);
    });

    // Warm Glowing Fairy String Bulbs lining BOTH sides of the playfield cabinet!
    const bulbGeo = new THREE.SphereGeometry(0.075, 10, 10);
    const bulbColors = ['#ff5252', '#ffe066', '#4ce0ff', '#62f58a'];
    for (let i = 0; i < 10; i++) {
      const bz = -3.8 + i * 0.84;
      [-2.30, 2.82].forEach((bx, side) => {
        const col = bulbColors[(i + side * 2) % bulbColors.length];
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.75,
          roughness: 0.2,
        });
        const b = new THREE.Mesh(bulbGeo, mat);
        b.position.set(bx, wallH + 0.08, bz);
        this.scene.add(b);
        this.fairyBulbs.push({ mesh: b, mat, idx: i + side });
      });
    }

    // Sleek sculpted Mahogany & Brass lower corner apron rails framing the drain cleanly!
    [-1, 1].forEach((side) => {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.22, 0.28), this.mats.cabinet);
      apron.position.set(side * 1.48, 0.11, 4.12);
      apron.rotation.y = side * 0.32;
      this.scene.add(apron);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.04, 0.30), this.mats.brass);
      trim.position.set(side * 1.48, 0.23, 4.12);
      trim.rotation.y = side * 0.32;
      this.scene.add(trim);
    });
  }

  _buildArchAndRails() {
    // 1. Curved Glossy Candy-Cane Top Arch guiding shooter-lane launches straight into the Crystal Bumpers!
    const archPts = [];
    const segs = 26;
    const cx = 0.26;
    const cz = -2.02;
    const rx = 2.54;
    const rz = 2.34;
    for (let i = 0; i <= segs; i++) {
      const a = Math.PI + (i / segs) * Math.PI; // left (-2.28, -2.02) -> top (0.26, -4.36) -> right (2.80, -2.02)
      archPts.push(new THREE.Vector3(cx + Math.cos(a) * rx, 0.22, cz + Math.sin(a) * rz));
    }
    const archCurve = new THREE.CatmullRomCurve3(archPts);
    const archMesh = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 44, 0.11, 12, false), this.mats.candyCane);
    archMesh.castShadow = true;
    this.scene.add(archMesh);

    // Add physics segments along the smooth curved arch
    for (let i = 0; i < segs; i++) {
      const p0 = archPts[i];
      const p1 = archPts[i + 1];
      this.wallSegments.push({ ax: p0.x, az: p0.z, bx: p1.x, bz: p1.z, r: 0.11, bounce: 0.72 });
    }

    // 2. Brass Shooter-Lane Divider Wall (x = +2.28, from z = -1.75 down to z = +4.25)
    const divLen = 6.0;
    const divMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, divLen), this.mats.brass);
    divMesh.position.set(PLAY_HALF_W, 0.16, 1.25);
    divMesh.castShadow = true;
    this.scene.add(divMesh);

    // Plunger Visual Brass Spring Rod in bottom of shooter lane
    this.plungerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.95, 14), this.mats.brass);
    this.plungerRod.rotation.x = Math.PI / 2;
    this.plungerRod.position.set(SHOOTER_X, 0.18, 3.85);
    this.scene.add(this.plungerRod);

    // 3. Smooth Brass Funnel Inlanes guiding balls cleanly onto the Left & Right Flippers!
    const addBrassRail = (ax, az, bx, bz) => {
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, len, 12), this.mats.brass);
      rail.rotation.z = Math.PI / 2;
      rail.rotation.y = -Math.atan2(dz, dx);
      rail.position.set((ax + bx) * 0.5, 0.18, (az + bz) * 0.5);
      rail.castShadow = true;
      this.scene.add(rail);
      this.wallSegments.push({ ax, az, bx, bz, r: 0.07, bounce: 0.58 });
    };

    // Left & right funnel guides right down to the flipper pivots
    addBrassRail(-2.26, 2.02, -1.28, 3.02);
    addBrassRail(2.24, 2.02, 1.28, 3.02);

    // Left outer wall (z = -2.02 -> +2.02) and Right shooter outer wall (x = 2.80)
    this.wallSegments.push({ ax: -2.28, az: -2.02, bx: -2.28, bz: 2.05, r: 0.06, bounce: 0.65 });
    this.wallSegments.push({ ax: 2.80, az: -2.02, bx: 2.80, bz: 4.20, r: 0.06, bounce: 0.65 });
    // Divider wall physics (prevents ball in playfield from falling back into shooter lane!)
    this.wallSegments.push({ ax: PLAY_HALF_W, az: -1.72, bx: PLAY_HALF_W, bz: 4.20, r: 0.06, bounce: 0.65 });
  }

  _buildChristmasTree() {
    // Sculpted Pixar Miniature Christmas Tree perched cleanly inside frame below the top HUD!
    this.treeGroup = new THREE.Group();
    this.treeGroup.position.set(0.0, 0.14, -4.18);
    this.treeGroup.scale.setScalar(0.84);
    this.scene.add(this.treeGroup);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.45, 12), this.mats.cabinet);
    trunk.position.y = 0.22;
    this.treeGroup.add(trunk);

    const tiers = [
      { y: 0.72, r: 0.88, h: 0.78 },
      { y: 1.25, r: 0.70, h: 0.70 },
      { y: 1.72, r: 0.52, h: 0.62 },
      { y: 2.12, r: 0.34, h: 0.52 },
    ];
    const ornColors = ['#ff4252', '#ffe066', '#46d8ff', '#ff9238'];

    tiers.forEach((t, ti) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 16), this.mats.pineGreen);
      cone.position.y = t.y;
      cone.castShadow = true;
      this.treeGroup.add(cone);

      // Snow frosting rim on each tier!
      const frost = new THREE.Mesh(new THREE.TorusGeometry(t.r * 0.88, 0.048, 8, 22), this.mats.snow);
      frost.rotation.x = Math.PI / 2;
      frost.position.y = t.y - t.h * 0.38;
      this.treeGroup.add(frost);

      // Glowing Ornaments around front face of each tier (light up as score grows!)
      const count = 5 - ti;
      for (let j = 0; j < count; j++) {
        const frac = count === 1 ? 0.5 : j / (count - 1);
        const ang = -Math.PI * 0.38 + frac * Math.PI * 0.76;
        const col = ornColors[(ti * 2 + j) % ornColors.length];
        const oMat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.15,
          roughness: 0.18,
          metalness: 0.45,
        });
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 12), oMat);
        orb.position.set(Math.sin(ang) * (t.r * 0.78), t.y - 0.12, Math.cos(ang) * (t.r * 0.78));
        this.treeGroup.add(orb);
        this.treeOrnaments.push({ mesh: orb, mat: oMat, threshold: (ti + 0.25) / 4.2 });
      }
    });

    // Rotating 3D Golden Star Topper crowning the Christmas Tree!
    this.starMat = new THREE.MeshStandardMaterial({
      color: '#ffe678',
      emissive: '#ffaa18',
      emissiveIntensity: 0.55,
      roughness: 0.15,
      metalness: 0.92,
    });
    this.treeStar = new THREE.Mesh(createStarGeometry(0.32, 0.14, 5, 0.08), this.starMat);
    this.treeStar.position.set(0, 2.60, 0);
    this.treeGroup.add(this.treeStar);
  }

  _buildBumpers() {
    // 3 Giant Jeweled Singing Crystal Christmas Bell Bumpers in Upper-Center Triangle!
    const configs = [
      { x: 0.00, z: -2.28, r: 0.46, pts: 500, capTex: this.textures.bumperGold, col: '#ffcf48', ringCol: '#ffe680' },
      { x: -1.06, z: -1.18, r: 0.43, pts: 250, capTex: this.textures.bumperRuby, col: '#ff4252', ringCol: '#ff7882' },
      { x: 1.06, z: -1.18, r: 0.43, pts: 250, capTex: this.textures.bumperSapphire, col: '#3ec4ff', ringCol: '#8ce2ff' },
    ];

    configs.forEach((cfg, idx) => {
      const grp = new THREE.Group();
      grp.position.set(cfg.x, 0, cfg.z);
      this.scene.add(grp);

      // Glowing crystal translucent core drum
      const coreMat = new THREE.MeshPhysicalMaterial({
        color: cfg.col,
        emissive: cfg.col,
        emissiveIntensity: 0.55,
        roughness: 0.12,
        clearcoat: 1.0,
      });
      const core = new THREE.Mesh(new THREE.CylinderGeometry(cfg.r * 0.90, cfg.r * 0.98, 0.34, 24), coreMat);
      core.position.y = 0.17;
      core.castShadow = true;
      grp.add(core);

      // Gleaming chrome-brass bounce ring skirt
      const skirt = new THREE.Mesh(new THREE.TorusGeometry(cfg.r * 0.95, 0.045, 10, 28), this.mats.brass);
      skirt.rotation.x = Math.PI / 2;
      skirt.position.y = 0.18;
      grp.add(skirt);

      // Hand-painted vintage jeweled medallion cap on top (rotated upright toward player!)
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(cfg.r * 0.86, cfg.r * 0.88, 0.06, 24),
        [this.mats.brass, new THREE.MeshStandardMaterial({ map: cfg.capTex, roughness: 0.25 }), this.mats.brass]
      );
      cap.position.y = 0.36;
      cap.rotation.y = Math.PI / 2;
      grp.add(cap);

      // Expanding halo shockwave ring on playfield under bumper!
      const haloMat = new THREE.MeshBasicMaterial({
        color: cfg.ringCol,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const halo = new THREE.Mesh(new THREE.RingGeometry(cfg.r * 0.95, cfg.r * 1.18, 32), haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.02;
      grp.add(halo);

      this.bumpers.push({
        idx,
        x: cfg.x,
        z: cfg.z,
        r: cfg.r,
        pts: cfg.pts,
        col: cfg.col,
        grp,
        coreMat,
        halo,
        haloMat,
        hitAnim: 0,
        cooldown: 0,
      });
    });
  }

  _buildGiftTargets() {
    // 4 Smashable Pop-Up Ribboned Gift Box Targets (SMASH ALL 4 -> 3-BALL MULTIBALL EXPLOSION!)
    const configs = [
      { x: -1.92, z: -0.18, tex: this.textures.giftRed, rotY: 0.18 },
      { x: -1.92, z: 0.72, tex: this.textures.giftBlue, rotY: 0.18 },
      { x: 1.92, z: -0.18, tex: this.textures.giftGreen, rotY: -0.18 },
      { x: 1.92, z: 0.72, tex: this.textures.giftRed, rotY: -0.18 },
    ];

    configs.forEach((cfg, idx) => {
      const grp = new THREE.Group();
      grp.position.set(cfg.x, 0, cfg.z);
      grp.rotation.y = cfg.rotY;
      this.scene.add(grp);

      const boxMat = new THREE.MeshPhysicalMaterial({
        map: cfg.tex,
        emissive: '#ffd25a',
        emissiveIntensity: 0.08,
        roughness: 0.24,
        clearcoat: 0.85,
      });
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.42), boxMat);
      box.position.y = 0.19;
      box.castShadow = true;
      grp.add(box);

      // Cute double golden bow loops crowning each gift box!
      [-0.07, 0.07].forEach((bx) => {
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.022, 8, 14), this.mats.goldGlow);
        bow.position.set(bx, 0.41, 0);
        bow.rotation.y = Math.PI / 2;
        grp.add(bow);
      });

      this.gifts.push({
        idx,
        x: cfg.x,
        z: cfg.z,
        r: 0.28,
        smashed: false,
        popAnim: 0,
        grp,
        boxMat,
      });
    });
  }

  _buildSlingshotsAndSpinner() {
    // Twin Glossy Candy-Cane Slingshot Kickers above the Flippers!
    const makeSling = (side) => {
      const ax = side * 1.72;
      const az = 1.52;
      const bx = side * 1.18;
      const bz = 2.40;
      const cx = side * 1.78;
      const cz = 2.38;

      const shape = new THREE.Shape();
      shape.moveTo(ax, -az);
      shape.lineTo(bx, -bz);
      shape.lineTo(cx, -cz);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02 });
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, this.mats.candyCane);
      mesh.position.y = 0.02;
      mesh.castShadow = true;
      this.scene.add(mesh);

      // Brass rubber-bumper pegs at corners
      [[ax, az], [bx, bz], [cx, cz]].forEach(([px, pz]) => {
        const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 12), this.mats.brass);
        peg.position.set(px, 0.18, pz);
        this.scene.add(peg);
      });

      // Active kicking hypotenuse + back/bottom walls
      this.slingshots.push({ ax, az, bx, bz, side, hitAnim: 0, mesh });
      this.wallSegments.push({ ax: bx, az: bz, bx: cx, bz: cz, r: 0.07, bounce: 0.65 });
      this.wallSegments.push({ ax: cx, az: cz, bx: ax, bz: az, r: 0.07, bounce: 0.65 });
    };

    makeSling(-1);
    makeSling(1);

    // Sculpted Vintage Brass Archway & Spinning Star Gate over upper-left orbit lane (-1.68, -1.95)!
    const gateGroup = new THREE.Group();
    gateGroup.position.set(-1.68, 0.0, -1.95);
    this.scene.add(gateGroup);

    [-0.36, 0.36].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.56, 10), this.mats.brass);
      post.position.set(px, 0.28, 0);
      gateGroup.add(post);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), this.mats.goldGlow);
      knob.position.set(px, 0.58, 0);
      gateGroup.add(knob);
    });
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.74, 10), this.mats.brass);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.y = 0.50;
    gateGroup.add(crossbar);

    this.spinnerMesh = new THREE.Group();
    this.spinnerMesh.position.y = 0.44;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.025), this.mats.flipperRed);
    plate.position.y = -0.10;
    this.spinnerMesh.add(plate);
    const starBadge = new THREE.Mesh(createStarGeometry(0.09, 0.042, 5, 0.03), this.mats.goldGlow);
    starBadge.position.set(0, -0.10, -0.015);
    this.spinnerMesh.add(starBadge);
    gateGroup.add(this.spinnerMesh);
  }

  _buildFlippers() {
    const fGeo = createFlipperMeshGeometry(1.06, 0.145, 0.095, 0.24);

    // Left Flipper
    const lPivot = new THREE.Group();
    lPivot.position.set(this.leftFlipper.px, 0.04, this.leftFlipper.pz);
    const lMesh = new THREE.Mesh(fGeo, this.mats.flipperRed);
    lMesh.castShadow = true;
    lPivot.add(lMesh);
    const lCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.29, 14), this.mats.brass);
    lCap.position.y = 0.14;
    lPivot.add(lCap);
    this.scene.add(lPivot);
    this.leftFlipper.mesh = lPivot;

    // Right Flipper
    const rPivot = new THREE.Group();
    rPivot.position.set(this.rightFlipper.px, 0.04, this.rightFlipper.pz);
    const rMesh = new THREE.Mesh(fGeo, this.mats.flipperRed);
    rMesh.castShadow = true;
    rPivot.add(rMesh);
    const rCap = lCap.clone();
    rPivot.add(rCap);
    this.scene.add(rPivot);
    this.rightFlipper.mesh = rPivot;

    // Glowing Golden Beat-Sync Ring beneath Flippers (pulses cleanly on every beat so player times BEAT SMASH!)
    this.beatRingMat = new THREE.MeshBasicMaterial({
      color: '#ffe278',
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.beatRing = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.58, 48, 1, Math.PI * 0.12, Math.PI * 0.76), this.beatRingMat);
    this.beatRing.rotation.x = -Math.PI / 2;
    this.beatRing.position.set(0, 0.025, 3.04);
    this.scene.add(this.beatRing);
  }

  _buildEndingSnowball() {
    this.snowball = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 2), this.mats.snow);
    this.snowball.position.set(0, 5.0, 1.4);
    this.snowball.visible = false;
    this.scene.add(this.snowball);
  }

  _buildSnowAndParticles() {
    // Gentle falling 3D winter snowflakes
    const sCount = 36;
    const sPos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) {
      const x = (Math.random() - 0.5) * 7.2;
      const y = 0.5 + Math.random() * 5.2;
      const z = (Math.random() - 0.5) * 9.5;
      sPos[i * 3] = x;
      sPos[i * 3 + 1] = y;
      sPos[i * 3 + 2] = z;
      this.snowflakes.push({ x, y, z, vy: 0.45 + Math.random() * 0.5, ph: Math.random() * 6.28 });
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const sMat = new THREE.PointsMaterial({
      map: this.textures.spark,
      color: '#eef6ff',
      size: 0.22,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(sGeo, sMat);
    this.scene.add(this.snowPoints);

    // Explosive Golden Sparks & Fireworks Pool!
    const maxP = 140;
    this.pPos = new Float32Array(maxP * 3);
    this.pCol = new Float32Array(maxP * 3);
    for (let i = 0; i < maxP; i++) {
      this.pPos[i * 3 + 1] = -999;
      this.particles.push({
        active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1, r: 1, g: 0.85, b: 0.4,
      });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    const pMat = new THREE.PointsMaterial({
      map: this.textures.spark,
      size: 0.34,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.burstPoints = new THREE.Points(pGeo, pMat);
    this.burstPoints.renderOrder = 25;
    this.scene.add(this.burstPoints);
  }

  spawnSparks(x, y, z, count = 18, hex = '#ffe078', speed = 3.2) {
    const c = new THREE.Color(hex);
    let n = 0;
    for (let i = 0; i < this.particles.length && n < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x; p.y = y; p.z = z;
        const a = Math.random() * Math.PI * 2;
        const spd = 0.8 + Math.random() * speed;
        p.vx = Math.cos(a) * spd;
        p.vy = 1.6 + Math.random() * speed * 0.9;
        p.vz = Math.sin(a) * spd;
        p.life = 0;
        p.maxLife = 0.45 + Math.random() * 0.4;
        p.r = c.r; p.g = c.g; p.b = c.b;
        n++;
      }
    }
  }

  spawnBall(mode = 'shooter', style = 'gold') {
    const mat = style === 'ruby' ? this.mats.ballRuby : (style === 'emerald' ? this.mats.ballEmerald : this.mats.ballGold);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 20, 16), mat);
    mesh.castShadow = true;
    this.scene.add(mesh);

    let x = SHOOTER_X;
    let z = 3.15;
    let vx = 0;
    let vz = -15.8 - Math.random() * 1.4; // Rockets straight up shooter lane around top arch into bumpers!
    let inShooter = true;

    if (mode === 'cannon') {
      // Bonus Multiball shoots straight out from beneath the glowing Christmas Tree!
      x = (Math.random() - 0.5) * 0.8;
      z = -3.35;
      vx = (Math.random() - 0.5) * 6.0;
      vz = 4.2 + Math.random() * 2.0;
      inShooter = false;
    }

    mesh.position.set(x, BALL_R, z);
    const ball = {
      x, z, vx, vz,
      inShooter,
      superTrail: mode === 'cannon' ? 1.5 : 0.6,
      mesh,
      trail: [],
      style,
    };
    this.balls.push(ball);
    return ball;
  }

  clearBalls() {
    this.balls.forEach((b) => this.scene.remove(b.mesh));
    this.balls = [];
  }

  resetForGame() {
    this.clearBalls();
    this.endingMode = null;
    this.endingTime = 0;
    this.treeProgress = 0;
    this.feverHeat = 0;
    this.snowball.visible = false;
    this.giftResetTimer = 0;
    this.leftPressed = false;
    this.rightPressed = false;

    this.gifts.forEach((g) => {
      g.smashed = false;
      g.popAnim = 0;
      g.grp.position.y = 0;
      g.grp.scale.setScalar(1);
      g.boxMat.emissiveIntensity = 0.08;
    });

    this.spawnBall('shooter', 'gold');
    this.plungerPull = 1.0;
  }

  triggerMultiball() {
    // Launch 2 sparkling bonus pinballs (Ruby & Emerald) from the Christmas Tree arch!
    if (this.balls.length < 3) this.spawnBall('cannon', 'ruby');
    if (this.balls.length < 3) this.spawnBall('cannon', 'emerald');
    this.spawnSparks(0, 0.6, -3.2, 34, '#ffe680', 4.5);
    this.triggerShake(0.14, 0.35);
    this.giftResetTimer = 3.2; // Pop gifts back up fresh so player can trigger Multiball again!
  }

  setLeftFlipper(down, isOnBeat = false) {
    if (down && !this.leftPressed) {
      if (isOnBeat) this.leftFlipper.beatBoostTimer = 0.32;
      if (this.cb.onFlipperSnap) this.cb.onFlipperSnap(isOnBeat);
    }
    this.leftPressed = down;
  }

  setRightFlipper(down, isOnBeat = false) {
    if (down && !this.rightPressed) {
      if (isOnBeat) this.rightFlipper.beatBoostTimer = 0.32;
      if (this.cb.onFlipperSnap) this.cb.onFlipperSnap(isOnBeat);
    }
    this.rightPressed = down;
  }

  triggerPulse(strength = 1) {
    this.beatPulse = Math.max(this.beatPulse, strength);
  }

  triggerShake(amp = 0.08, dur = 0.16) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTime = Math.max(this.shakeTime, dur);
  }

  setTreeProgress(frac) {
    this.treeProgress = THREE.MathUtils.clamp(frac, 0, 1);
  }

  startEnding(victory = true) {
    this.endingMode = victory ? 'victory' : 'frozen';
    this.endingTime = 0;
    this.leftPressed = false;
    this.rightPressed = false;
    if (!victory) {
      this.snowball.visible = true;
      this.snowball.position.set(0, 4.5, 1.2);
    } else {
      this.treeProgress = 1;
      this.spawnSparks(0, 2.8, -4.2, 42, '#ffe87c', 5.2);
    }
  }

  updateCameraAspect(aspect) {
    this.camera.aspect = aspect;
    // Dynamically frame full cabinet + Christmas Tree Star cleanly below HUD on 390x844 & 360x640!
    const zoom = THREE.MathUtils.clamp(1.29 - (aspect - 0.46) * 0.92, 0.94, 1.32);
    this.baseCamPos.set(0.18, 9.4 * zoom, 7.6 * zoom);
    this.baseLookAt.set(0.18, 0.15, -0.35);
    this.camera.updateProjectionMatrix();
  }

  projectToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z);
    v.project(this.camera);
    return { nx: v.x * 0.5 + 0.5, ny: -v.y * 0.5 + 0.5 };
  }

  // =========================================================================
  // ROCK-SOLID 8x SUB-STEPPED RIGID-BODY PINBALL PHYSICS!
  // =========================================================================
  _stepPhysics(dt, playing) {
    const subSteps = 8;
    const h = dt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      // 1. Update Flippers (smooth high-torque angular sweep!)
      this._stepSingleFlipper(this.leftFlipper, this.leftPressed, h, true);
      this._stepSingleFlipper(this.rightFlipper, this.rightPressed, h, false);

      // 2. Step Each Active Ball
      for (let bi = this.balls.length - 1; bi >= 0; bi--) {
        const b = this.balls[bi];
        b.vz += GRAVITY * h;
        b.vx *= 1 - 0.04 * h;
        b.vz *= 1 - 0.04 * h;

        const spd = Math.hypot(b.vx, b.vz);
        if (spd > MAX_SPEED) {
          const sc = MAX_SPEED / spd;
          b.vx *= sc;
          b.vz *= sc;
        }

        b.x += b.vx * h;
        b.z += b.vz * h;

        // Detect exit from shooter lane once ball curves over top arch
        if (b.inShooter && b.x < PLAY_HALF_W - BALL_R * 0.6) {
          b.inShooter = false;
        }
        // Gentle extra push if a ball stalls near very top of arch
        if (b.z < -3.6 && Math.abs(b.vx) < 1.2 && Math.abs(b.vz) < 1.2) {
          b.vx -= 2.5 * h;
          b.vz += 3.0 * h;
        }

        // Collide with static walls & smooth arch
        for (let wi = 0; wi < this.wallSegments.length; wi++) {
          const w = this.wallSegments[wi];
          // Allow ball inside shooter lane to exit smoothly above divider wall
          if (b.inShooter && w.ax === PLAY_HALF_W && b.z < -1.72) continue;
          const cp = closestPointOnSeg(b.x, b.z, w.ax, w.az, w.bx, w.bz);
          const dx = b.x - cp.x;
          const dz = b.z - cp.z;
          const dist = Math.hypot(dx, dz);
          const minD = BALL_R + w.r;
          if (dist < minD && dist > 1e-5) {
            const nx = dx / dist;
            const nz = dz / dist;
            b.x = cp.x + nx * minD;
            b.z = cp.z + nz * minD;
            const vn = b.vx * nx + b.vz * nz;
            if (vn < 0) {
              b.vx -= (1 + w.bounce) * vn * nx;
              b.vz -= (1 + w.bounce) * vn * nz;
            }
          }
        }

        // Collide with Active Candy-Cane Slingshots!
        for (let si = 0; si < this.slingshots.length; si++) {
          const sl = this.slingshots[si];
          const cp = closestPointOnSeg(b.x, b.z, sl.ax, sl.az, sl.bx, sl.bz);
          const dx = b.x - cp.x;
          const dz = b.z - cp.z;
          const dist = Math.hypot(dx, dz);
          const minD = BALL_R + 0.08;
          if (dist < minD && dist > 1e-5) {
            const nx = dx / dist;
            const nz = dz / dist;
            b.x = cp.x + nx * minD;
            b.z = cp.z + nz * minD;
            const vn = b.vx * nx + b.vz * nz;
            if (vn < 0) {
              // Snappy active slingshot kick!
              b.vx = (b.vx - 2 * vn * nx) * 0.6 + nx * 9.8;
              b.vz = (b.vz - 2 * vn * nz) * 0.6 + nz * 9.8;
              sl.hitAnim = 1.0;
              this.spawnSparks(cp.x, 0.25, cp.z, 12, '#fff0c4', 2.8);
              this.triggerShake(0.055, 0.12);
              if (this.cb.onSlingshot) this.cb.onSlingshot(cp.x, cp.z);
            }
          }
        }

        // Collide with 3 Giant Singing Crystal Bell Bumpers (with anti-pinball-trap deflection jitter & crisp cooldown!)
        for (let pi = 0; pi < this.bumpers.length; pi++) {
          const bp = this.bumpers[pi];
          const dx = b.x - bp.x;
          const dz = b.z - bp.z;
          const dist = Math.hypot(dx, dz);
          const minD = BALL_R + bp.r;
          if (dist < minD && dist > 1e-5) {
            const nx = dx / dist;
            const nz = dz / dist;
            b.x = bp.x + nx * minD;
            b.z = bp.z + nz * minD;
            // Subtle angular jitter + natural downhill play bias so balls flow dynamically onto flippers & gift targets!
            const baseAng = Math.atan2(nz, nx) + (Math.random() - 0.5) * 0.34;
            const kick = b.superTrail > 0 ? 11.4 : 9.4;
            b.vx = Math.cos(baseAng) * kick;
            b.vz = Math.sin(baseAng) * kick + 1.1;
            if (bp.cooldown <= 0) {
              bp.cooldown = 0.11;
              bp.hitAnim = 1.0;
              this.flashLight.position.set(bp.x, 1.0, bp.z);
              this.flashLight.color.set(bp.col);
              this.flashLight.intensity = 4.2;
              this.spawnSparks(bp.x + nx * bp.r, 0.32, bp.z + nz * bp.r, 20, bp.col, 3.8);
              this.triggerShake(0.075, 0.14);
              if (this.cb.onBumperHit) this.cb.onBumperHit(bp, b.superTrail > 0);
            }
          }
        }

        // Collide with 4 Smashable Ribboned Gift Box Targets!
        for (let gi = 0; gi < this.gifts.length; gi++) {
          const gf = this.gifts[gi];
          const dx = b.x - gf.x;
          const dz = b.z - gf.z;
          const dist = Math.hypot(dx, dz);
          const minD = BALL_R + gf.r;
          if (dist < minD && dist > 1e-5) {
            const nx = dx / dist;
            const nz = dz / dist;
            b.x = gf.x + nx * minD;
            b.z = gf.z + nz * minD;
            const vn = b.vx * nx + b.vz * nz;
            if (vn < 0) {
              b.vx -= 1.85 * vn * nx;
              b.vz -= 1.85 * vn * nz;
            }
            if (!gf.smashed) {
              gf.smashed = true;
              gf.popAnim = 1.0;
              gf.boxMat.emissiveIntensity = 0.95;
              this.spawnSparks(gf.x, 0.35, gf.z, 22, '#ffe47a', 4.0);
              this.triggerShake(0.09, 0.16);
              if (this.cb.onGiftSmash) this.cb.onGiftSmash(gf);
            }
          }
        }

        // Star Spinner Gate trigger at (-1.68, -1.95)
        if (Math.abs(b.x - (-1.68)) < 0.38 && Math.abs(b.z - (-1.95)) < 0.14 && Math.abs(b.vz) > 2.2) {
          if (Math.abs(this.spinnerVel) < 12) {
            this.spinnerVel = Math.sign(-b.vz) * Math.min(28, Math.abs(b.vz) * 2.4);
            if (this.cb.onSpinner) this.cb.onSpinner(b.x, b.z);
          }
        }

        // Collide with Left & Right Sculpted Flippers (with real swept angular velocity + Beat-Smash Turbo!)
        this._collideFlipper(b, this.leftFlipper);
        this._collideFlipper(b, this.rightFlipper);

        // Safety outer hard bounds
        if (b.x < -2.28 + BALL_R) { b.x = -2.28 + BALL_R; b.vx = Math.abs(b.vx) * 0.7; }
        if (b.x > 2.80 - BALL_R) { b.x = 2.80 - BALL_R; b.vx = -Math.abs(b.vx) * 0.7; }
        if (b.z < -4.35 + BALL_R) { b.z = -4.35 + BALL_R; b.vz = Math.abs(b.vz) * 0.7; }

        // Auto-kicker safeguard: if any ball ever enters the lower shooter lane, rocket it straight back out!
        if (b.x > PLAY_HALF_W && b.z > 2.65 && b.vz >= -0.8) {
          b.x = SHOOTER_X;
          b.vx = 0;
          b.vz = -16.4 - Math.random() * 1.2;
          b.inShooter = true;
          this.plungerPull = 1.0;
          if (this.cb.onLaunch) this.cb.onLaunch();
        }

        // Drain check below flippers (z > 4.45)
        if (b.z > 4.45) {
          this.scene.remove(b.mesh);
          this.balls.splice(bi, 1);
          if (playing && this.balls.length === 0) {
            // Instant auto-relaunch during active arcade timer so fun NEVER stops!
            if (this.cb.onDrain) this.cb.onDrain();
            this.spawnBall('shooter', 'gold');
            this.plungerPull = 1.0;
          }
        }
      }

      // 3. Ball-to-Ball Elastic Collisions (in 3-Ball Multiball Chaos!)
      for (let i = 0; i < this.balls.length; i++) {
        for (let j = i + 1; j < this.balls.length; j++) {
          const a = this.balls[i];
          const b = this.balls[j];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const dist = Math.hypot(dx, dz);
          const minD = BALL_R * 2;
          if (dist < minD && dist > 1e-5) {
            const nx = dx / dist;
            const nz = dz / dist;
            const overlap = (minD - dist) * 0.5;
            a.x -= nx * overlap; a.z -= nz * overlap;
            b.x += nx * overlap; b.z += nz * overlap;
            const rvx = b.vx - a.vx;
            const rvz = b.vz - a.vz;
            const vn = rvx * nx + rvz * nz;
            if (vn < 0) {
              const imp = -0.92 * vn;
              a.vx -= imp * nx; a.vz -= imp * nz;
              b.vx += imp * nx; b.vz += imp * nz;
            }
          }
        }
      }
    }
  }

  _stepSingleFlipper(f, pressed, h, isLeft) {
    f.prevAngle = f.angle;
    const target = pressed ? f.upAngle : f.restAngle;
    const speed = pressed ? 24.0 : 15.0;
    const diff = target - f.angle;
    const maxStep = speed * h;
    if (Math.abs(diff) <= maxStep) f.angle = target;
    else f.angle += Math.sign(diff) * maxStep;
    f.angVel = (f.angle - f.prevAngle) / Math.max(1e-5, h);
    if (f.beatBoostTimer > 0) f.beatBoostTimer = Math.max(0, f.beatBoostTimer - h);
  }

  _collideFlipper(b, f) {
    const tipX = f.px + Math.cos(f.angle) * f.len;
    const tipZ = f.pz + Math.sin(f.angle) * f.len;
    const cp = closestPointOnSeg(b.x, b.z, f.px, f.pz, tipX, tipZ);
    const segR = THREE.MathUtils.lerp(f.rBase, f.rTip, cp.t);
    const dx = b.x - cp.x;
    const dz = b.z - cp.z;
    const dist = Math.hypot(dx, dz);
    const minD = BALL_R + segR;

    if (dist < minD && dist > 1e-5) {
      const nx = dx / dist;
      const nz = dz / dist;
      b.x = cp.x + nx * minD;
      b.z = cp.z + nz * minD;

      // Tangent velocity of flipper at exact contact point!
      const rx = cp.x - f.px;
      const rz = cp.z - f.pz;
      const fvx = -f.angVel * rz;
      const fvz = f.angVel * rx;

      const relVx = b.vx - fvx;
      const relVz = b.vz - fvz;
      const relVn = relVx * nx + relVz * nz;

      if (relVn < 0) {
        const swingingUp = Math.abs(f.angVel) > 4.0 && fvz < 0;
        const isBeatSmash = swingingUp && f.beatBoostTimer > 0;
        const bounce = swingingUp ? (isBeatSmash ? 1.15 : 0.85) : 0.45;
        b.vx -= (1 + bounce) * relVn * nx;
        b.vz -= (1 + bounce) * relVn * nz;

        if (swingingUp) {
          // Crisp controlled upward arcade impulse!
          const power = isBeatSmash ? 1.38 : 1.06;
          b.vx += fvx * 0.55 * power;
          b.vz = Math.min(b.vz, -11.5 * power - cp.t * 4.2);
          if (isBeatSmash) {
            b.superTrail = 1.65;
            f.beatBoostTimer = 0;
            this.spawnSparks(cp.x, 0.28, cp.z, 26, '#ffe882', 4.4);
            this.triggerShake(0.11, 0.20);
            if (this.cb.onBeatSmash) this.cb.onBeatSmash(cp.x, cp.z);
          } else {
            this.spawnSparks(cp.x, 0.22, cp.z, 8, '#fff2c4', 2.2);
          }
        }
      }
    }
  }

  update(dt, time, playing, feverHeat = 0) {
    this.feverHeat = THREE.MathUtils.lerp(this.feverHeat, feverHeat, Math.min(1, dt * 5));
    this.beatPulse = Math.max(0, this.beatPulse - dt * 4.5);

    if (playing && !this.endingMode) {
      this._stepPhysics(dt, true);
    }

    // Gift reset timer after Multiball so player can chain Multiball again!
    if (this.giftResetTimer > 0) {
      this.giftResetTimer -= dt;
      if (this.giftResetTimer <= 0) {
        this.gifts.forEach((g) => {
          g.smashed = false;
          g.boxMat.emissiveIntensity = 0.08;
          g.grp.position.y = 0;
        });
      }
    }

    // Sync Ball 3D Meshes & Trail History
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      b.mesh.position.set(b.x, BALL_R, b.z);
      b.mesh.rotation.x += b.vz * dt * 4.0;
      b.mesh.rotation.z -= b.vx * dt * 4.0;
      if (b.superTrail > 0) b.superTrail = Math.max(0, b.superTrail - dt);
      b.trail.push({ x: b.x, z: b.z, super: b.superTrail > 0 });
      if (b.trail.length > 14) b.trail.shift();
    }

    // Sync Flippers 3D Rotation (Three.js +Y rot maps X to -Z, so rotY = -angle!)
    this.leftFlipper.mesh.rotation.y = -this.leftFlipper.angle;
    this.rightFlipper.mesh.rotation.y = -this.rightFlipper.angle;
    this.mats.flipperRed.emissiveIntensity = 0.14 + this.beatPulse * 0.45 + this.feverHeat * 0.22;

    // Beat-Sync Flipper Ring Glow!
    this.beatRingMat.opacity = 0.22 + this.beatPulse * 0.72;
    this.beatRing.scale.setScalar(1.0 + this.beatPulse * 0.045);

    // Plunger recoil animation
    this.plungerPull = Math.max(0, this.plungerPull - dt * 5.0);
    this.plungerRod.position.z = 3.85 + Math.sin(this.plungerPull * Math.PI) * 0.45;

    // Singing Bumper squash-and-glow animations
    for (let i = 0; i < this.bumpers.length; i++) {
      const bp = this.bumpers[i];
      if (bp.cooldown > 0) bp.cooldown = Math.max(0, bp.cooldown - dt);
      bp.hitAnim = Math.max(0, bp.hitAnim - dt * 4.8);
      const s = 1 + bp.hitAnim * 0.22 + this.beatPulse * 0.05;
      bp.grp.scale.set(s, 1 - bp.hitAnim * 0.14, s);
      bp.coreMat.emissiveIntensity = 0.50 + bp.hitAnim * 1.45 + this.beatPulse * 0.25;
      bp.halo.scale.setScalar(1.0 + (1 - bp.hitAnim) * 1.15);
      bp.haloMat.opacity = bp.hitAnim * 0.85;
    }

    // Smashed Gift Box bounce animation
    for (let i = 0; i < this.gifts.length; i++) {
      const g = this.gifts[i];
      if (g.popAnim > 0) {
        g.popAnim = Math.max(0, g.popAnim - dt * 4.0);
        g.grp.position.y = Math.sin(g.popAnim * Math.PI) * 0.28;
      }
      g.grp.scale.setScalar(g.smashed ? 0.78 : 1.0 + this.beatPulse * 0.04);
    }

    // Slingshot & Star Spinner animations
    for (let i = 0; i < this.slingshots.length; i++) {
      const sl = this.slingshots[i];
      sl.hitAnim = Math.max(0, sl.hitAnim - dt * 6.0);
      sl.mesh.position.y = 0.02 + sl.hitAnim * 0.08;
    }
    this.spinnerAngle += this.spinnerVel * dt;
    this.spinnerVel *= Math.max(0, 1 - dt * 2.2);
    this.spinnerMesh.rotation.x = this.spinnerAngle;

    // Christmas Tree Tier Ornaments & Rotating Golden Star Topper!
    for (let i = 0; i < this.treeOrnaments.length; i++) {
      const o = this.treeOrnaments[i];
      const lit = this.treeProgress >= o.threshold;
      o.mat.emissiveIntensity = lit ? (1.15 + this.beatPulse * 0.65) : 0.14;
    }
    this.treeStar.rotation.y = time * (1.2 + this.treeProgress * 2.4);
    this.starMat.emissiveIntensity = 0.45 + this.treeProgress * 1.35 + this.beatPulse * 0.45;
    this.treeLight.intensity = 1.4 + this.treeProgress * 1.8 + this.beatPulse * 0.5;

    // Fairy String Bulbs chasing wave synced to beat!
    for (let i = 0; i < this.fairyBulbs.length; i++) {
      const fb = this.fairyBulbs[i];
      const wave = 0.5 + 0.5 * Math.sin(time * 6.0 + fb.idx * 0.9);
      fb.mat.emissiveIntensity = 0.45 + wave * 0.85 + this.feverHeat * 0.45;
    }

    // Dynamic bumper light decay
    this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 14);

    // Ending Animations (Victory Christmas Fireworks vs Comical Giant Snowball!)
    if (this.endingMode) {
      this.endingTime += dt;
      if (this.endingMode === 'victory') {
        // Flippers dance happily & continuous colorful fireworks burst above the Christmas Tree!
        this.leftFlipper.mesh.rotation.y = -(0.0 + Math.sin(time * 10) * 0.35);
        this.rightFlipper.mesh.rotation.y = -(Math.PI - Math.sin(time * 10) * 0.35);
        if (Math.random() < dt * 7.5) {
          const cols = ['#ffe678', '#ff5268', '#52e0ff', '#62f58a'];
          this.spawnSparks(
            (Math.random() - 0.5) * 3.8,
            1.6 + Math.random() * 1.8,
            -3.8 + Math.random() * 2.2,
            16,
            cols[Math.floor(Math.random() * cols.length)],
            4.2
          );
        }
      } else {
        // Comical giant snowball drops & squashes onto the table!
        const drop = Math.min(1, this.endingTime * 2.8);
        this.snowball.position.y = THREE.MathUtils.lerp(4.6, 0.82, drop * drop);
        const sq = drop >= 1 ? Math.sin((this.endingTime - 0.36) * 14) * 0.12 * Math.exp(-(this.endingTime - 0.36) * 3) : 0;
        this.snowball.scale.set(1 + sq, 1 - sq, 1 + sq);
      }
    }

    // Camera micro-shake & gentle Victory showcase glide
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const f = this.shakeAmp * (this.shakeTime / 0.22);
      sx = (Math.random() - 0.5) * f;
      sy = (Math.random() - 0.5) * f;
    }
    const targetCam = this.endingMode === 'victory'
      ? new THREE.Vector3(0.12, this.baseCamPos.y * 0.72, this.baseCamPos.z * 0.72 - 1.2)
      : this.baseCamPos;
    const targetLook = this.endingMode === 'victory'
      ? new THREE.Vector3(0.0, 1.0, -2.5)
      : this.baseLookAt;
    this.camera.position.lerp(new THREE.Vector3(targetCam.x + sx, targetCam.y + sy, targetCam.z), Math.min(1, dt * 6));
    this.camera.lookAt(targetLook);

    // Gentle Snowfall
    const sAttr = this.snowPoints.geometry.attributes.position;
    for (let i = 0; i < this.snowflakes.length; i++) {
      const sf = this.snowflakes[i];
      sf.y -= sf.vy * dt;
      if (sf.y < 0.1) sf.y = 5.4;
      sAttr.setXYZ(i, sf.x + Math.sin(time * 1.1 + sf.ph) * 0.22, sf.y, sf.z);
    }
    sAttr.needsUpdate = true;

    // Burst Sparks & Fireworks Physics
    let pDirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      pDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.pPos[i * 3 + 1] = -999;
        continue;
      }
      p.vy -= 5.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const fade = 1 - p.life / p.maxLife;
      this.pPos[i * 3] = p.x;
      this.pPos[i * 3 + 1] = p.y;
      this.pPos[i * 3 + 2] = p.z;
      this.pCol[i * 3] = p.r * fade;
      this.pCol[i * 3 + 1] = p.g * fade;
      this.pCol[i * 3 + 2] = p.b * fade;
    }
    if (pDirty) {
      this.burstPoints.geometry.attributes.position.needsUpdate = true;
      this.burstPoints.geometry.attributes.color.needsUpdate = true;
    }
  }
}
