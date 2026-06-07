/**
 * ShootingRange.js — Indoor shooting range environment builder
 *
 * Constructs:
 *  • 20 m × 30 m concrete floor, 4 walls (4 m high), industrial ceiling
 *  • 5 shooting lanes with wooden partitions + shelves
 *  • Target rail system at far end
 *  • Safety line (yellow stripe)
 *  • LED strips along floor edges (neon-green emissive)
 *  • Exit sign (green glow)
 *  • Lighting: 1 DirectionalLight, 5 SpotLights, 2 PointLights, AmbientLight
 *  • Exponential fog
 */

import * as THREE from 'three';

/* ─── Palette ────────────────────────────────────────────────────────── */
const COL = {
  concrete:       0x3a3a3a,
  concreteDark:   0x222222,
  wood:           0x5c3d2e,
  metal:          0x555555,
  metalDark:      0x333333,
  ceiling:        0x2c2c2c,
  safetyYellow:   0xffd700,
  ledGreen:       0x00ff88,
  exitGreen:      0x00cc66,
  warmWhite:      0xffe8d0,
  blueWhite:      0xd0e0ff,
};

/* ─── Material Factory ───────────────────────────────────────────────── */
function mat(color, roughness = 0.8, metalness = 0.0, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    side: opts.side ?? THREE.FrontSide,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    ...opts,
  });
}

export default class ShootingRange {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this._scene = scene;
    this._group = new THREE.Group();
    this._group.name = 'ShootingRange';
    scene.add(this._group);

    this._buildFloor();
    this._buildWalls();
    this._buildCeiling();
    this._buildLanes();
    this._buildTargetRails();
    this._buildSafetyLine();
    this._buildLEDStrips();
    this._buildExitSign();
    this._buildLighting();
    this._buildFog();
  }

  /** Dispose all geometries and materials */
  dispose() {
    this._group.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this._scene.remove(this._group);
  }

  /* ═══════════════════════════════════════════════════════════════════
   * GEOMETRY BUILDERS
   * ═══════════════════════════════════════════════════════════════════ */

  /* ── Floor ───────────────────────────────────────────────────────── */
  _buildFloor() {
    const geo = new THREE.PlaneGeometry(20, 30, 1, 1);
    const floorMat = mat(COL.concrete, 0.85, 0.05);
    const mesh = new THREE.Mesh(geo, floorMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    mesh.name = 'Floor';
    this._group.add(mesh);

    /* Subtle grid scratches — procedural normal variation via a tiny
       canvas texture applied as a bumpMap */
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width  = 512;
    bumpCanvas.height = 512;
    const ctx = bumpCanvas.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 512, 512);
    // random scratches
    ctx.strokeStyle = '#707070';
    ctx.lineWidth = 1;
    for (let i = 0; i < 200; i++) {
      ctx.beginPath();
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 60);
      ctx.stroke();
    }
    const bumpTex = new THREE.CanvasTexture(bumpCanvas);
    bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
    bumpTex.repeat.set(6, 9);
    floorMat.bumpMap = bumpTex;
    floorMat.bumpScale = 0.04;
    floorMat.needsUpdate = true;
  }

  /* ── Walls ───────────────────────────────────────────────────────── */
  _buildWalls() {
    const wallH   = 4;
    const wallT   = 0.3;
    const rangeW  = 20;
    const rangeD  = 30;

    const wallMat = mat(COL.concrete, 0.9, 0.02);
    const backMat = mat(COL.concreteDark, 0.95, 0.0); // bullet-catching

    const makeWall = (w, h, d, pos, rotY = 0, material = wallMat, name = 'Wall') => {
      const g = new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Mesh(g, material);
      m.position.copy(pos);
      m.rotation.y = rotY;
      m.castShadow   = true;
      m.receiveShadow = true;
      m.name = name;
      this._group.add(m);
      return m;
    };

    /* Back wall (far end, target side) z = -15 */
    makeWall(rangeW, wallH, wallT,
      new THREE.Vector3(0, wallH / 2, -rangeD / 2),
      0, backMat, 'Wall_Back');

    /* Front wall z = +15 */
    makeWall(rangeW, wallH, wallT,
      new THREE.Vector3(0, wallH / 2, rangeD / 2),
      0, wallMat, 'Wall_Front');

    /* Left wall x = -10 */
    makeWall(wallT, wallH, rangeD,
      new THREE.Vector3(-rangeW / 2, wallH / 2, 0),
      0, wallMat, 'Wall_Left');

    /* Right wall x = +10 */
    makeWall(wallT, wallH, rangeD,
      new THREE.Vector3(rangeW / 2, wallH / 2, 0),
      0, wallMat, 'Wall_Right');
  }

  /* ── Ceiling ─────────────────────────────────────────────────────── */
  _buildCeiling() {
    const geo = new THREE.PlaneGeometry(20, 30, 1, 1);
    const ceilingMat = mat(COL.ceiling, 0.7, 0.15, { side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, ceilingMat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = 4;
    mesh.receiveShadow = true;
    mesh.name = 'Ceiling';
    this._group.add(mesh);

    /* Industrial beam strips across ceiling */
    const beamMat = mat(COL.metalDark, 0.5, 0.6);
    for (let i = -12; i <= 12; i += 4) {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(20, 0.15, 0.3),
        beamMat,
      );
      beam.position.set(0, 3.92, i);
      beam.castShadow = true;
      beam.name = 'Ceiling_Beam';
      this._group.add(beam);
    }
  }

  /* ── Shooting Lanes ──────────────────────────────────────────────── */
  _buildLanes() {
    const laneWidth = 3.2;        // width per lane
    const partitionH = 2.2;
    const partitionD = 3;
    const partitionT = 0.08;
    const startX = -2 * laneWidth; // centre 5 lanes
    const shooterZ = 10;          // shooter stands at z ≈ 10

    const woodMat  = mat(COL.wood, 0.75, 0.05);
    const shelfMat = mat(COL.wood, 0.7, 0.1);

    for (let i = 0; i <= 5; i++) {
      const x = startX + i * laneWidth;

      /* Partition walls (6 total to create 5 lanes) */
      const partition = new THREE.Mesh(
        new THREE.BoxGeometry(partitionT, partitionH, partitionD),
        woodMat,
      );
      partition.position.set(x, partitionH / 2, shooterZ);
      partition.castShadow   = true;
      partition.receiveShadow = true;
      partition.name = `Partition_${i}`;
      this._group.add(partition);
    }

    /* Shelves — one per lane, centred in each lane */
    for (let i = 0; i < 5; i++) {
      const cx = startX + i * laneWidth + laneWidth / 2;
      const shelf = new THREE.Mesh(
        new THREE.BoxGeometry(laneWidth * 0.7, 0.06, 0.5),
        shelfMat,
      );
      shelf.position.set(cx, 1.0, shooterZ + 1.2);
      shelf.castShadow   = true;
      shelf.receiveShadow = true;
      shelf.name = `Shelf_${i}`;
      this._group.add(shelf);

      /* Small vertical support under shelf */
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 1.0, 0.06),
        shelfMat,
      );
      leg.position.set(cx, 0.5, shooterZ + 1.2);
      leg.name = `ShelfLeg_${i}`;
      this._group.add(leg);
    }
  }

  /* ── Target Rail System ──────────────────────────────────────────── */
  _buildTargetRails() {
    const railMat = mat(COL.metal, 0.4, 0.7);
    const railY   = 3.6;
    const railZ   = -13;          // just in front of back wall

    /* Horizontal rail across the width */
    const hRail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 18, 8),
      railMat,
    );
    hRail.rotation.z = Math.PI / 2;
    hRail.position.set(0, railY, railZ);
    hRail.name = 'Rail_Horizontal';
    this._group.add(hRail);

    /* Vertical support rods */
    for (const x of [-8, -4, 0, 4, 8]) {
      const vRod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8),
        railMat,
      );
      vRod.position.set(x, railY + 0.25, railZ);
      vRod.name = 'Rail_Support';
      this._group.add(vRod);

      /* Ceiling attachment bracket */
      const bracket = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.06, 0.12),
        railMat,
      );
      bracket.position.set(x, railY + 0.5, railZ);
      bracket.name = 'Rail_Bracket';
      this._group.add(bracket);
    }
  }

  /* ── Safety Line ─────────────────────────────────────────────────── */
  _buildSafetyLine() {
    const lineMat = mat(COL.safetyYellow, 0.6, 0.1, {
      emissive: COL.safetyYellow,
      emissiveIntensity: 0.25,
    });
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.01, 0.15),
      lineMat,
    );
    line.position.set(0, 0.005, 8.5);
    line.name = 'SafetyLine';
    this._group.add(line);
  }

  /* ── LED Strips ──────────────────────────────────────────────────── */
  _buildLEDStrips() {
    const ledMat = mat(COL.ledGreen, 0.3, 0.2, {
      emissive: COL.ledGreen,
      emissiveIntensity: 2.5,
    });

    const makeStrip = (x, z, w, d) => {
      const s = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.02, d),
        ledMat,
      );
      s.position.set(x, 0.01, z);
      s.name = 'LED_Strip';
      this._group.add(s);
    };

    /* Left edge */
    makeStrip(-9.85, 0, 0.08, 29);
    /* Right edge */
    makeStrip(9.85, 0, 0.08, 29);
    /* Back edge */
    makeStrip(0, -14.85, 19.7, 0.08);
    /* Front edge */
    makeStrip(0, 14.85, 19.7, 0.08);
  }

  /* ── Exit Sign ───────────────────────────────────────────────────── */
  _buildExitSign() {
    const signMat = mat(COL.exitGreen, 0.3, 0.1, {
      emissive: COL.exitGreen,
      emissiveIntensity: 3.0,
    });

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.3, 0.06),
      signMat,
    );
    sign.position.set(0, 3.5, 14.85);
    sign.name = 'ExitSign';
    this._group.add(sign);

    /* "EXIT" text via canvas texture */
    const canvas = document.createElement('canvas');
    canvas.width  = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#004d33';
    ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = '#00ff88';
    ctx.font = 'bold 60px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', 128, 48);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    const labelMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0x00ff88,
      emissiveIntensity: 1.5,
      emissiveMap: tex,
      roughness: 0.4,
      metalness: 0.0,
    });
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.78, 0.28),
      labelMat,
    );
    label.position.set(0, 3.5, 14.82);
    label.name = 'ExitSign_Label';
    this._group.add(label);
  }

  /* ═══════════════════════════════════════════════════════════════════
   * LIGHTING
   * ═══════════════════════════════════════════════════════════════════ */
  _buildLighting() {
    /* Ambient — very low fill */
    const ambient = new THREE.AmbientLight(0xffffff, 0.15);
    this._scene.add(ambient);

    /* Directional — overhead, slightly forward */
    const dir = new THREE.DirectionalLight(COL.warmWhite, 1.5);
    dir.position.set(0, 10, 5);
    dir.target.position.set(0, 0, -5);
    dir.castShadow          = true;
    dir.shadow.mapSize.width  = 2048;
    dir.shadow.mapSize.height = 2048;
    dir.shadow.camera.left   = -12;
    dir.shadow.camera.right  =  12;
    dir.shadow.camera.top    =  18;
    dir.shadow.camera.bottom = -18;
    dir.shadow.camera.near   =  0.5;
    dir.shadow.camera.far    =  30;
    dir.shadow.bias          = -0.0005;
    dir.shadow.normalBias    =  0.02;
    this._scene.add(dir);
    this._scene.add(dir.target);

    /* 5 SpotLights — one per lane, aimed at target positions */
    const laneWidth = 3.2;
    const startX    = -2 * laneWidth + laneWidth / 2;
    for (let i = 0; i < 5; i++) {
      const x = startX + i * laneWidth;
      const spot = new THREE.SpotLight(COL.warmWhite, 2.5, 20, 0.4, 0.5, 1.5);
      spot.position.set(x, 3.9, 5);
      spot.target.position.set(x, 1.5, -13);
      spot.castShadow          = true;
      spot.shadow.mapSize.width  = 1024;
      spot.shadow.mapSize.height = 1024;
      spot.shadow.camera.near    = 0.5;
      spot.shadow.camera.far     = 22;
      spot.shadow.bias           = -0.0005;
      this._scene.add(spot);
      this._scene.add(spot.target);
    }

    /* 2 PointLights near entrance (dim, blue-white tint) */
    const pl1 = new THREE.PointLight(COL.blueWhite, 0.6, 12, 2);
    pl1.position.set(-5, 3.2, 13);
    this._scene.add(pl1);

    const pl2 = new THREE.PointLight(COL.blueWhite, 0.6, 12, 2);
    pl2.position.set(5, 3.2, 13);
    this._scene.add(pl2);
  }

  /* ── Fog ─────────────────────────────────────────────────────────── */
  _buildFog() {
    this._scene.fog = new THREE.FogExp2(0x111111, 0.015);
  }
}
