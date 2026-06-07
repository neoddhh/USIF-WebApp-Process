/**
 * TargetSystem.js — Manages shooting targets across 3 difficulty levels
 *
 * Features:
 *  • Bullseye targets generated via Canvas2D (concentric rings, scores 1-10)
 *  • Three size tiers: L1 = 80 cm, L2 = 40 cm, L3 = 30 cm
 *  • Target stands (cylinder pole + flat backing board)
 *  • Per-level behaviour: L1 static, L2 sinusoidal sway, L3 random motion
 *  • Raycaster-based hit detection with ring-score calculation
 *  • Hit feedback: white flash, knockback, score popup
 *  • Miss feedback: spark particles on back wall
 *  • Internal score tracking
 */

import * as THREE from 'three';

/* ─── Constants ──────────────────────────────────────────────────────── */
const TARGET_SIZES = { 1: 0.80, 2: 0.40, 3: 0.30 };   // diameter in metres
const TARGET_Z     = -13;                               // front of back wall
const STAND_COLOR  = 0x555555;
const BACK_BOARD   = 0x3a3a3a;
const NUM_RINGS    = 10;

/* ─── Canvas target texture generator ────────────────────────────────── */
function generateTargetTexture(resolution = 512) {
  const canvas = document.createElement('canvas');
  canvas.width  = resolution;
  canvas.height = resolution;
  const ctx = canvas.getContext('2d');
  const cx = resolution / 2;
  const cy = resolution / 2;
  const maxR = resolution / 2 - 4;

  /* White background */
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, resolution, resolution);

  /* Ring colours from outside (ring 1) to center (ring 10) */
  const ringColors = [
    '#ffffff', // 1 – outer white
    '#ffffff', // 2
    '#1a1a1a', // 3 – black zone
    '#1a1a1a', // 4
    '#2277cc', // 5 – blue zone
    '#2277cc', // 6
    '#cc2222', // 7 – red zone
    '#cc2222', // 8
    '#daa520', // 9 – gold zone
    '#daa520', // 10 – bullseye
  ];

  /* Draw rings from outside in */
  for (let i = 0; i < NUM_RINGS; i++) {
    const r = maxR * ((NUM_RINGS - i) / NUM_RINGS);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = ringColors[i];
    ctx.fill();

    /* Thin ring border */
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  /* Score numbers on each ring */
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font      = `bold ${resolution * 0.04}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < NUM_RINGS; i++) {
    const ring = i + 1;
    const rOuter = maxR * ((NUM_RINGS - i) / NUM_RINGS);
    const rInner = maxR * ((NUM_RINGS - i - 1) / NUM_RINGS);
    const rMid   = (rOuter + rInner) / 2;

    /* Pick contrasting text color */
    const dark = i <= 1 || (i >= 4 && i <= 5);  // white / blue rings
    ctx.fillStyle = dark ? '#000000' : '#ffffff';

    /* Place score label at right side of ring */
    ctx.fillText(String(ring), cx + rMid, cy);
  }

  /* Cross-hairs on bullseye */
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 8, cy);
  ctx.lineTo(cx + 8, cy);
  ctx.moveTo(cx, cy - 8);
  ctx.lineTo(cx, cy + 8);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ═══════════════════════════════════════════════════════════════════════
 * Target class (single target instance)
 * ═══════════════════════════════════════════════════════════════════════ */
class Target {
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.Vector3} basePos
   * @param {number} diameter
   * @param {THREE.Texture} texture
   */
  constructor(scene, basePos, diameter, texture) {
    this.scene    = scene;
    this.basePos  = basePos.clone();
    this.diameter = diameter;
    this.radius   = diameter / 2;
    this.hit      = false;
    this.flashAge = -1;
    this._disposed = false;

    /* Motion state */
    this.motionType   = 'static';  // 'static' | 'sway' | 'random'
    this.motionPhase  = Math.random() * Math.PI * 2;
    this.motionSpeed  = 1.0;
    this.motionAmplX  = 0;
    this.motionAmplY  = 0;
    this.randomTarget = this.basePos.clone();
    this.randomTimer  = 0;

    /* Build mesh hierarchy */
    this.group = new THREE.Group();
    this.group.position.copy(basePos);

    /* Backing board (slightly larger than target face) */
    const boardGeo = new THREE.BoxGeometry(diameter * 1.15, diameter * 1.15, 0.02);
    const boardMat = new THREE.MeshStandardMaterial({
      color: BACK_BOARD,
      roughness: 0.9,
      metalness: 0.0,
    });
    this.board = new THREE.Mesh(boardGeo, boardMat);
    this.board.position.set(0, 0, -0.01);
    this.board.castShadow   = true;
    this.board.receiveShadow = true;
    this.group.add(this.board);

    /* Target face (circle) */
    const faceGeo = new THREE.CircleGeometry(this.radius, 64);
    this.faceMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.6,
      metalness: 0.0,
      side: THREE.FrontSide,
    });
    this.face = new THREE.Mesh(faceGeo, this.faceMat);
    this.face.position.set(0, 0, 0.001);
    this.face.castShadow   = true;
    this.face.receiveShadow = true;
    this.face.userData.isTarget = true;
    this.face.userData.targetRef = this;
    this.group.add(this.face);

    /* Stand pole */
    const poleH  = basePos.y;
    const poleGeo = new THREE.CylinderGeometry(0.015, 0.015, poleH, 8);
    const poleMat = new THREE.MeshStandardMaterial({
      color: STAND_COLOR,
      roughness: 0.5,
      metalness: 0.7,
    });
    this.pole = new THREE.Mesh(poleGeo, poleMat);
    this.pole.position.set(0, -poleH / 2, -0.02);
    this.pole.castShadow = true;
    this.group.add(this.pole);

    /* Base plate */
    const basePlateGeo = new THREE.CylinderGeometry(0.08, 0.10, 0.02, 16);
    const basePlate = new THREE.Mesh(basePlateGeo, poleMat);
    basePlate.position.set(0, -poleH, -0.02);
    this.group.add(basePlate);

    scene.add(this.group);
  }

  /** Remove from scene and free GPU memory */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.group.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry.dispose();
        if (obj.material.map) obj.material.map.dispose();
        obj.material.dispose();
      }
    });
    this.scene.remove(this.group);
  }

  /**
   * Calculate which ring was hit (1-10) based on UV offset from centre
   * @param {THREE.Vector2} uv  intersection uv
   * @returns {number} score  1-10, or 0 if miss
   */
  scoreFromUV(uv) {
    const dx = uv.x - 0.5;
    const dy = uv.y - 0.5;
    const dist = Math.sqrt(dx * dx + dy * dy) * 2;  // normalised 0–1 from centre
    if (dist > 1) return 0;
    const ring = Math.ceil((1 - dist) * NUM_RINGS);
    return THREE.MathUtils.clamp(ring, 1, 10);
  }

  /** Trigger hit visual feedback */
  triggerHitFlash() {
    this.flashAge = 0;
    this.faceMat.emissive.set(0xffffff);
    this.faceMat.emissiveIntensity = 2.0;
  }

  /** Per-frame update */
  update(delta) {
    /* Flash decay */
    if (this.flashAge >= 0) {
      this.flashAge += delta;
      const t = Math.min(this.flashAge / 0.25, 1);
      this.faceMat.emissiveIntensity = 2.0 * (1 - t);
      if (t >= 1) {
        this.flashAge = -1;
        this.faceMat.emissive.set(0x000000);
        this.faceMat.emissiveIntensity = 0;
      }
    }

    /* Motion */
    if (this.motionType === 'sway') {
      this.motionPhase += delta * (2 * Math.PI / 3) * this.motionSpeed;
      const ox = Math.sin(this.motionPhase) * this.motionAmplX;
      const oy = Math.sin(this.motionPhase * 0.7) * this.motionAmplY;
      this.group.position.x = this.basePos.x + ox;
      this.group.position.y = this.basePos.y + oy;
    } else if (this.motionType === 'random') {
      this.randomTimer -= delta;
      if (this.randomTimer <= 0) {
        this.randomTimer = 1.0 + Math.random() * 2.0;
        this.randomTarget.set(
          this.basePos.x + (Math.random() - 0.5) * 2.5,
          this.basePos.y + (Math.random() - 0.5) * 0.8,
          this.basePos.z,
        );
      }
      const speed = this.motionSpeed * 2.0;
      this.group.position.x = THREE.MathUtils.lerp(
        this.group.position.x, this.randomTarget.x, delta * speed,
      );
      this.group.position.y = THREE.MathUtils.lerp(
        this.group.position.y, this.randomTarget.y, delta * speed,
      );
    }

    /* Knockback recovery */
    this.group.position.z = THREE.MathUtils.lerp(this.group.position.z, this.basePos.z, delta * 5);
  }
}

/* ═══════════════════════════════════════════════════════════════════════
 * TargetSystem
 * ═══════════════════════════════════════════════════════════════════════ */
export default class TargetSystem {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this._scene   = scene;
    this._targets = [];
    this._level   = 1;
    this._score   = 0;
    this._shots   = 0;
    this._hits    = 0;

    /* Shared target textures per size */
    this._textures = {};
    this._textures[1] = generateTargetTexture(512);
    this._textures[2] = generateTargetTexture(512);
    this._textures[3] = generateTargetTexture(512);

    /* Popup container (DOM overlay) */
    this._popups = [];

    /* Default: set up level 1 */
    this.setLevel(1);
  }

  /* ═══════════════════════════════════════════════════════════════════
   * PUBLIC API
   * ═══════════════════════════════════════════════════════════════════ */

  get score() { return this._score; }
  get shots() { return this._shots; }
  get hits()  { return this._hits;  }
  get accuracy() { return this._shots > 0 ? (this._hits / this._shots * 100) : 0; }

  /**
   * Set difficulty level and rebuild targets
   * @param {1|2|3} level
   */
  setLevel(level) {
    this._level = level;
    this._clearTargets();

    const diameter = TARGET_SIZES[level];
    const tex      = this._textures[level];

    switch (level) {
      case 1: this._buildL1(diameter, tex); break;
      case 2: this._buildL2(diameter, tex); break;
      case 3: this._buildL3(diameter, tex); break;
      default: this._buildL1(TARGET_SIZES[1], this._textures[1]); break;
    }
  }

  /**
   * Check for a hit along a raycaster.
   * Call this once per shot.
   * @param {THREE.Raycaster} raycaster
   * @returns {{ hit: boolean, score: number, position: THREE.Vector3|null, normal: THREE.Vector3|null }}
   */
  checkHit(raycaster) {
    this._shots++;

    /* Collect all target face meshes */
    const faces = this._targets.map((t) => t.face);
    const intersects = raycaster.intersectObjects(faces, false);

    if (intersects.length > 0) {
      const hit = intersects[0];
      const target = hit.object.userData.targetRef;
      const ringScore = target.scoreFromUV(hit.uv);

      if (ringScore > 0) {
        this._hits++;
        this._score += ringScore;

        /* Visual feedback */
        target.triggerHitFlash();
        target.group.position.z += 0.06; // knockback

        return {
          hit: true,
          score: ringScore,
          position: hit.point.clone(),
          normal: hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 0, 1),
        };
      }
    }

    /* Check back wall hit for miss sparks */
    const wallResult = this._checkBackWall(raycaster);
    return {
      hit: false,
      score: 0,
      position: wallResult.point,
      normal: wallResult.normal,
    };
  }

  /**
   * Per-frame update
   * @param {number} delta
   */
  update(delta) {
    for (const t of this._targets) {
      t.update(delta);
    }
  }

  /** Reset score counters */
  reset() {
    this._score = 0;
    this._shots = 0;
    this._hits  = 0;
    this.setLevel(this._level);
  }

  /** Dispose everything */
  dispose() {
    this._clearTargets();
    for (const tex of Object.values(this._textures)) {
      tex.dispose();
    }
  }

  /* ═══════════════════════════════════════════════════════════════════
   * LEVEL BUILDERS
   * ═══════════════════════════════════════════════════════════════════ */

  _buildL1(diameter, tex) {
    /* 5 static targets, 10 m distance → z ≈ TARGET_Z */
    const laneWidth = 3.2;
    const startX    = -2 * laneWidth + laneWidth / 2;
    for (let i = 0; i < 5; i++) {
      const x = startX + i * laneWidth;
      const t = new Target(this._scene, new THREE.Vector3(x, 1.5, TARGET_Z), diameter, tex);
      t.motionType = 'static';
      this._targets.push(t);
    }
  }

  _buildL2(diameter, tex) {
    /* 5 targets, some swaying */
    const laneWidth = 3.2;
    const startX    = -2 * laneWidth + laneWidth / 2;
    for (let i = 0; i < 5; i++) {
      const x = startX + i * laneWidth;
      const t = new Target(this._scene, new THREE.Vector3(x, 1.5, TARGET_Z), diameter, tex);
      if (i % 2 === 0) {
        t.motionType  = 'sway';
        t.motionAmplX = 0.8 + Math.random() * 0.5;
        t.motionAmplY = 0.15;
        t.motionSpeed = 0.8 + Math.random() * 0.4;
      } else {
        t.motionType = 'static';
      }
      this._targets.push(t);
    }
  }

  _buildL3(diameter, tex) {
    /* 5 targets, all with random motion at various speeds */
    const laneWidth = 3.2;
    const startX    = -2 * laneWidth + laneWidth / 2;
    const count     = 5;
    for (let i = 0; i < count; i++) {
      const x = startX + i * laneWidth;
      const t = new Target(
        this._scene,
        new THREE.Vector3(x, 1.2 + Math.random() * 0.6, TARGET_Z),
        diameter,
        tex,
      );
      t.motionType  = 'random';
      t.motionSpeed = 1.0 + Math.random() * 1.5;
      this._targets.push(t);
    }
  }

  /* ═══════════════════════════════════════════════════════════════════
   * HELPERS
   * ═══════════════════════════════════════════════════════════════════ */

  _clearTargets() {
    for (const t of this._targets) t.dispose();
    this._targets.length = 0;
  }

  /**
   * Raycast against an invisible back-wall plane for miss-impact position
   * @param {THREE.Raycaster} raycaster
   * @returns {{ point: THREE.Vector3|null, normal: THREE.Vector3 }}
   */
  _checkBackWall(raycaster) {
    const wallPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 15); // z = -15
    const intersection = new THREE.Vector3();
    const hit = raycaster.ray.intersectPlane(wallPlane, intersection);
    return {
      point: hit ? intersection : null,
      normal: new THREE.Vector3(0, 0, 1),
    };
  }
}
