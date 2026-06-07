/**
 * GunController.js — First-person procedural gun with shooting mechanics
 *
 * Features:
 *  • Procedural gun model (body, barrel, magazine, stock, scope)
 *  • Positioned in bottom-right of camera view (standard FPS)
 *  • Left-click fires  (raycaster from camera centre)
 *  • Recoil animation  (kick up, spring back)
 *  • Muzzle flash      (PointLight pulse + orange sprite)
 *  • Shell casing ejection  (via ParticleSystem)
 *  • Bullet trail line
 *  • Reload system      (R key, 2 s animation, magazine swap)
 *  • 30-round magazine
 *
 * Integrates with: TargetSystem, ParticleSystem, AudioManager
 */

import * as THREE from 'three';

/* ─── Constants ──────────────────────────────────────────────────────── */
const MAG_SIZE      = 30;
const RELOAD_TIME   = 2.0;  // seconds
const RECOIL_KICK   = 0.035;
const RECOIL_RETURN = 8.0;  // spring stiffness
const FIRE_RATE     = 0.1;  // minimum seconds between shots
const MUZZLE_FLASH_DURATION = 0.05;

/* Gun position relative to camera (FPS viewmodel offset) */
const GUN_OFFSET    = new THREE.Vector3(0.28, -0.22, -0.45);

/* ═══════════════════════════════════════════════════════════════════════
 * EXPORT
 * ═══════════════════════════════════════════════════════════════════════ */
export default class GunController {
  /**
   * @param {THREE.Camera}    camera
   * @param {THREE.Scene}     scene
   * @param {import('./TargetSystem.js').default}   targetSystem
   * @param {import('./ParticleSystem.js').default}  particleSystem
   * @param {import('./AudioManager.js').default}    audioManager
   */
  constructor(camera, scene, targetSystem, particleSystem, audioManager) {
    this._camera         = camera;
    this._scene          = scene;
    this._targetSystem   = targetSystem;
    this._particleSystem = particleSystem;
    this._audioManager   = audioManager;

    /* State */
    this._ammo           = MAG_SIZE;
    this._reloading      = false;
    this._reloadTimer    = 0;
    this._recoilOffset   = 0;
    this._fireCooldown   = 0;
    this._muzzleFlashAge = -1;

    /* Raycaster for shooting (always from screen centre) */
    this._raycaster = new THREE.Raycaster();
    this._screenCentre = new THREE.Vector2(0, 0);

    /* Build gun model */
    this._buildGun();

    /* Muzzle flash light */
    this._muzzleLight = new THREE.PointLight(0xff8833, 0, 6, 2);
    this._muzzleLight.position.set(0, 0, -0.6);
    this._gunGroup.add(this._muzzleLight);

    /* Muzzle flash sprite */
    this._muzzleSprite = this._createMuzzleSprite();
    this._muzzleSprite.visible = false;
    this._gunGroup.add(this._muzzleSprite);

    /* Bullet trail pool */
    this._bulletTrails = [];

    /* Attach gun to camera */
    this._camera.add(this._gunGroup);

    /* Input binding */
    this._onMouseDown  = this._handleMouseDown.bind(this);
    this._onKeyDown    = this._handleKeyDown.bind(this);
    document.addEventListener('mousedown', this._onMouseDown, false);
    document.addEventListener('keydown',   this._onKeyDown,   false);
  }

  /* ═══════════════════════════════════════════════════════════════════
   * PUBLIC API
   * ═══════════════════════════════════════════════════════════════════ */

  getAmmo()      { return this._ammo; }
  isReloading()  { return this._reloading; }
  getMaxAmmo()   { return MAG_SIZE; }

  /** Fire one round (called externally or internally) */
  shoot() {
    if (this._reloading) return;
    if (this._ammo <= 0) return;
    if (this._fireCooldown > 0) return;

    this._ammo--;
    this._fireCooldown = FIRE_RATE;

    /* ── Raycaster from camera centre ──────────────────────────────── */
    this._raycaster.setFromCamera(this._screenCentre, this._camera);

    /* ── Hit detection via TargetSystem ─────────────────────────────── */
    const result = this._targetSystem.checkHit(this._raycaster);

    /* ── Audio ─────────────────────────────────────────────────────── */
    this._audioManager.play('gunshot', { pitchVar: true });

    /* ── Recoil ────────────────────────────────────────────────────── */
    this._recoilOffset = RECOIL_KICK;

    /* ── Muzzle flash ──────────────────────────────────────────────── */
    this._muzzleFlashAge = 0;
    this._muzzleLight.intensity = 5;
    this._muzzleSprite.visible = true;

    /* World-space muzzle position for particles */
    const muzzleWorld = new THREE.Vector3(0, 0, -0.6);
    this._gunGroup.localToWorld(muzzleWorld);
    this._camera.localToWorld(muzzleWorld); // gun is child of camera
    // Recompute properly:
    const muzzlePos = new THREE.Vector3(0, 0, -0.6);
    muzzlePos.applyMatrix4(this._gunGroup.matrixWorld);
    this._particleSystem.spawnMuzzleFlash(muzzlePos);

    /* ── Shell casing ──────────────────────────────────────────────── */
    const shellPos = new THREE.Vector3(0.05, 0.03, -0.15);
    shellPos.applyMatrix4(this._gunGroup.matrixWorld);
    const ejectDir = new THREE.Vector3(1, 0.3, 0).applyQuaternion(this._camera.quaternion).normalize();
    this._particleSystem.spawnShellCasing(shellPos, ejectDir);
    setTimeout(() => {
      this._audioManager.play('shellDrop', { volume: 0.2 });
    }, 400 + Math.random() * 200);

    /* ── Bullet trail ──────────────────────────────────────────────── */
    this._spawnBulletTrail(muzzlePos, result.position);

    /* ── Impact effects ────────────────────────────────────────────── */
    if (result.hit) {
      this._audioManager.play('hitTarget');
      if (result.position && result.normal) {
        this._particleSystem.spawnHitSparks(result.position, result.normal);
      }
    } else {
      if (result.position) {
        this._audioManager.play('hitWall');
        this._particleSystem.spawnHitSparks(result.position, result.normal || new THREE.Vector3(0, 0, 1));
        this._particleSystem.spawnDust(result.position);
      }
    }

    /* ── Auto-prompt reload ────────────────────────────────────────── */
    if (this._ammo <= 0) {
      // HUD will show "PRESS R TO RELOAD" via getAmmo() === 0
    }
  }

  /** Trigger reload animation */
  reload() {
    if (this._reloading) return;
    if (this._ammo >= MAG_SIZE) return;

    this._reloading   = true;
    this._reloadTimer = 0;
    this._audioManager.play('reload');

    /* Schedule bolt sound near end of reload */
    setTimeout(() => {
      this._audioManager.play('bolt');
    }, (RELOAD_TIME - 0.35) * 1000);
  }

  /**
   * Per-frame update
   * @param {number} delta  seconds
   */
  update(delta) {
    /* Fire cooldown */
    if (this._fireCooldown > 0) {
      this._fireCooldown -= delta;
    }

    /* Recoil spring */
    if (this._recoilOffset > 0.0005) {
      this._recoilOffset = THREE.MathUtils.lerp(this._recoilOffset, 0, RECOIL_RETURN * delta);
      this._gunGroup.rotation.x = -this._recoilOffset * 8;
      this._gunGroup.position.z = GUN_OFFSET.z + this._recoilOffset * 2;
    } else {
      this._recoilOffset = 0;
      this._gunGroup.rotation.x = 0;
      this._gunGroup.position.z = GUN_OFFSET.z;
    }

    /* Muzzle flash decay */
    if (this._muzzleFlashAge >= 0) {
      this._muzzleFlashAge += delta;
      if (this._muzzleFlashAge >= MUZZLE_FLASH_DURATION) {
        this._muzzleFlashAge = -1;
        this._muzzleLight.intensity = 0;
        this._muzzleSprite.visible = false;
      } else {
        const t = this._muzzleFlashAge / MUZZLE_FLASH_DURATION;
        this._muzzleLight.intensity = 5 * (1 - t);
        this._muzzleSprite.material.opacity = 1 - t;
      }
    }

    /* Reload timer */
    if (this._reloading) {
      this._reloadTimer += delta;

      /* Reload animation: drop & raise */
      const t = this._reloadTimer / RELOAD_TIME;
      if (t < 0.3) {
        // Magazine drops — gun slides down
        const dropT = t / 0.3;
        this._gunGroup.position.y = GUN_OFFSET.y - dropT * 0.12;
      } else if (t < 0.6) {
        // Magazine inserted — gun comes back
        const insertT = (t - 0.3) / 0.3;
        this._gunGroup.position.y = GUN_OFFSET.y - 0.12 + insertT * 0.12;
      } else if (t < 0.85) {
        // Bolt pull — slight z shift
        const boltT = (t - 0.6) / 0.25;
        this._gunGroup.position.z = GUN_OFFSET.z + Math.sin(boltT * Math.PI) * 0.04;
      } else {
        this._gunGroup.position.y = GUN_OFFSET.y;
        this._gunGroup.position.z = GUN_OFFSET.z;
      }

      if (this._reloadTimer >= RELOAD_TIME) {
        this._reloading = false;
        this._ammo = MAG_SIZE;
        this._gunGroup.position.set(GUN_OFFSET.x, GUN_OFFSET.y, GUN_OFFSET.z);
      }
    }

    /* Idle sway (subtle breathing) */
    if (!this._reloading && this._recoilOffset <= 0.0005) {
      const time = performance.now() * 0.001;
      this._gunGroup.position.y = GUN_OFFSET.y + Math.sin(time * 1.8) * 0.003;
      this._gunGroup.position.x = GUN_OFFSET.x + Math.sin(time * 1.1) * 0.002;
    }

    /* Bullet trail updates */
    this._updateBulletTrails(delta);
  }

  /** Cleanup */
  dispose() {
    document.removeEventListener('mousedown', this._onMouseDown);
    document.removeEventListener('keydown',   this._onKeyDown);
    this._camera.remove(this._gunGroup);
    this._gunGroup.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
    });
    this._muzzleSprite.material.map?.dispose();
    this._muzzleSprite.material.dispose();
    for (const trail of this._bulletTrails) {
      this._scene.remove(trail.line);
      trail.geo.dispose();
      trail.mat.dispose();
    }
  }

  /* ═══════════════════════════════════════════════════════════════════
   * GUN MODEL BUILDER
   * ═══════════════════════════════════════════════════════════════════ */

  _buildGun() {
    this._gunGroup = new THREE.Group();
    this._gunGroup.position.copy(GUN_OFFSET);

    const darkMetal = new THREE.MeshStandardMaterial({
      color: 0x2a2a2a,
      roughness: 0.3,
      metalness: 0.8,
    });
    const lightMetal = new THREE.MeshStandardMaterial({
      color: 0x3d3d3d,
      roughness: 0.35,
      metalness: 0.75,
    });

    /* Main body / receiver */
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.055, 0.28),
      darkMetal,
    );
    body.position.set(0, 0, -0.08);
    body.castShadow = true;
    this._gunGroup.add(body);

    /* Upper receiver rail */
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.008, 0.22),
      lightMetal,
    );
    rail.position.set(0, 0.031, -0.07);
    this._gunGroup.add(rail);

    /* Barrel */
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.012, 0.32, 12),
      lightMetal,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.005, -0.38);
    barrel.castShadow = true;
    this._gunGroup.add(barrel);

    /* Barrel shroud / handguard */
    const shroud = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.04, 0.18),
      darkMetal,
    );
    shroud.position.set(0, 0, -0.3);
    this._gunGroup.add(shroud);

    /* Front sight */
    const frontSight = new THREE.Mesh(
      new THREE.BoxGeometry(0.003, 0.018, 0.003),
      lightMetal,
    );
    frontSight.position.set(0, 0.044, -0.38);
    this._gunGroup.add(frontSight);

    /* Rear sight */
    const rearSight = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.015, 0.005),
      lightMetal,
    );
    rearSight.position.set(0, 0.043, 0.02);
    this._gunGroup.add(rearSight);

    /* Magazine */
    const mag = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.12, 0.04),
      darkMetal,
    );
    mag.position.set(0, -0.085, -0.05);
    mag.rotation.x = 0.05; // slight tilt
    mag.castShadow = true;
    this._gunGroup.add(mag);
    this._magazine = mag;

    /* Trigger guard */
    const triggerGuard = new THREE.Mesh(
      new THREE.TorusGeometry(0.018, 0.003, 6, 12, Math.PI),
      lightMetal,
    );
    triggerGuard.position.set(0, -0.035, -0.04);
    triggerGuard.rotation.x = Math.PI;
    this._gunGroup.add(triggerGuard);

    /* Trigger */
    const trigger = new THREE.Mesh(
      new THREE.BoxGeometry(0.003, 0.016, 0.006),
      lightMetal,
    );
    trigger.position.set(0, -0.035, -0.04);
    this._gunGroup.add(trigger);

    /* Stock */
    const stock = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.05, 0.16),
      darkMetal,
    );
    stock.position.set(0, -0.01, 0.14);
    stock.castShadow = true;
    this._gunGroup.add(stock);

    /* Stock butt plate */
    const buttPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.065, 0.01),
      lightMetal,
    );
    buttPlate.position.set(0, -0.005, 0.225);
    this._gunGroup.add(buttPlate);

    /* Scope */
    const scopeBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.1, 12),
      lightMetal,
    );
    scopeBody.rotation.x = Math.PI / 2;
    scopeBody.position.set(0, 0.048, -0.05);
    this._gunGroup.add(scopeBody);

    /* Scope front lens */
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0x88ccff,
      roughness: 0.1,
      metalness: 0.3,
      emissive: 0x2266aa,
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.6,
    });
    const lensFront = new THREE.Mesh(
      new THREE.CircleGeometry(0.012, 16),
      lensMat,
    );
    lensFront.position.set(0, 0.048, -0.1);
    this._gunGroup.add(lensFront);

    /* Scope rear lens */
    const lensRear = new THREE.Mesh(
      new THREE.CircleGeometry(0.01, 16),
      lensMat,
    );
    lensRear.position.set(0, 0.048, 0.0);
    lensRear.rotation.y = Math.PI;
    this._gunGroup.add(lensRear);

    /* Scope mount rings */
    for (const z of [-0.08, -0.02]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.014, 0.003, 8, 12),
        darkMetal,
      );
      ring.position.set(0, 0.048, z);
      ring.rotation.y = Math.PI / 2;
      this._gunGroup.add(ring);
    }

    /* Bolt handle (right side) */
    const bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.025, 8),
      lightMetal,
    );
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(0.035, 0.015, 0.0);
    this._gunGroup.add(bolt);

    /* Forward grip */
    const grip = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.045, 0.022),
      darkMetal,
    );
    grip.position.set(0, -0.04, -0.28);
    grip.rotation.x = 0.15;
    this._gunGroup.add(grip);

    /* Muzzle brake */
    const muzzleBrake = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.012, 0.04, 12),
      lightMetal,
    );
    muzzleBrake.rotation.x = Math.PI / 2;
    muzzleBrake.position.set(0, 0.005, -0.54);
    this._gunGroup.add(muzzleBrake);
  }

  /* ═══════════════════════════════════════════════════════════════════
   * MUZZLE SPRITE
   * ═══════════════════════════════════════════════════════════════════ */

  _createMuzzleSprite() {
    const canvas = document.createElement('canvas');
    canvas.width  = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const cx = 32;
    const cy = 32;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 32);
    grad.addColorStop(0,   'rgba(255,200,80,1)');
    grad.addColorStop(0.3, 'rgba(255,140,30,0.8)');
    grad.addColorStop(0.7, 'rgba(255,80,0,0.3)');
    grad.addColorStop(1,   'rgba(255,40,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    const tex = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 1,
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(0.12, 0.12, 0.12);
    sprite.position.set(0, 0.005, -0.56);
    return sprite;
  }

  /* ═══════════════════════════════════════════════════════════════════
   * BULLET TRAIL
   * ═══════════════════════════════════════════════════════════════════ */

  _spawnBulletTrail(from, to) {
    if (!to) return;

    const points = [from.clone(), to.clone()];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({
      color: 0xffcc66,
      transparent: true,
      opacity: 0.6,
      linewidth: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    this._scene.add(line);
    this._bulletTrails.push({ line, geo, mat, age: 0, lifetime: 0.08 });
  }

  _updateBulletTrails(delta) {
    for (let i = this._bulletTrails.length - 1; i >= 0; i--) {
      const trail = this._bulletTrails[i];
      trail.age += delta;
      trail.mat.opacity = 0.6 * (1 - trail.age / trail.lifetime);
      if (trail.age >= trail.lifetime) {
        this._scene.remove(trail.line);
        trail.geo.dispose();
        trail.mat.dispose();
        this._bulletTrails.splice(i, 1);
      }
    }
  }

  /* ═══════════════════════════════════════════════════════════════════
   * INPUT HANDLERS
   * ═══════════════════════════════════════════════════════════════════ */

  _handleMouseDown(e) {
    if (e.button !== 0) return;                         // left click only
    if (!document.pointerLockElement) return;            // only when pointer is locked
    this.shoot();
  }

  _handleKeyDown(e) {
    if (e.code === 'KeyR') {
      this.reload();
    }
  }
}
