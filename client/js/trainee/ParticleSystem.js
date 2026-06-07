/**
 * ParticleSystem.js — Visual particle effects
 *
 * Effects:
 *  • Muzzle flash    – burst of orange/yellow points, radial, 100 ms fade
 *  • Shell casing    – golden box, parabolic arc, one bounce
 *  • Hit sparks      – white/orange sparks at impact, 300 ms fade
 *  • Dust cloud      – semi-transparent grey sprites, 1 s fade
 *  • Smoke trail     – continuous grey sprites drifting (L3 atmosphere)
 */

import * as THREE from 'three';

/* ─── Pool helper ────────────────────────────────────────────────────── */
class ParticlePool {
  constructor(max) {
    this.max    = max;
    this.active = [];
  }
  spawn(p) {
    if (this.active.length >= this.max) return null;
    this.active.push(p);
    return p;
  }
  update(delta) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.age += delta;
      if (p.age >= p.lifetime) {
        if (p.dispose) p.dispose();
        this.active.splice(i, 1);
      }
    }
  }
}

/* ═══════════════════════════════════════════════════════════════════════
 * MAIN EXPORT
 * ═══════════════════════════════════════════════════════════════════════ */
export default class ParticleSystem {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this._scene = scene;

    /* Flash sprite texture (shared) */
    this._flashTex  = this._makeRadialGradient(0.9, 0.6, 0.1);
    this._sparkTex  = this._makeRadialGradient(1.0, 0.9, 0.7);
    this._dustTex   = this._makeRadialGradient(0.5, 0.5, 0.5);
    this._smokeTex  = this._makeRadialGradient(0.35, 0.35, 0.35);

    /* Pools */
    this._flashPool   = new ParticlePool(200);
    this._sparkPool   = new ParticlePool(400);
    this._dustPool    = new ParticlePool(120);
    this._smokePool   = new ParticlePool(150);
    this._casingPool  = new ParticlePool(30);

    /* Casing shared resources */
    this._casingGeo = new THREE.BoxGeometry(0.008, 0.025, 0.008);
    this._casingMat = new THREE.MeshStandardMaterial({
      color: 0xd4a34a,
      metalness: 0.9,
      roughness: 0.25,
      emissive: 0xd4a34a,
      emissiveIntensity: 0.1,
    });

    /* Smoke enabled flag */
    this._smokeEnabled = false;
    this._smokeTimer   = 0;
  }

  /* ═══════════════════════════════════════════════════════════════════
   * PUBLIC API
   * ═══════════════════════════════════════════════════════════════════ */

  /**
   * Muzzle flash burst at given world position
   * @param {THREE.Vector3} position
   */
  spawnMuzzleFlash(position) {
    const count = 20;
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
      positions[i * 3]     = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;
      velocities.push(new THREE.Vector3(
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 3,
      ));
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const matFlash = new THREE.PointsMaterial({
      size: 0.08,
      map: this._flashTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: 0xffaa44,
    });

    const points = new THREE.Points(geo, matFlash);
    this._scene.add(points);

    const entry = {
      age: 0,
      lifetime: 0.1,
      points,
      velocities,
      geo,
      mat: matFlash,
      dispose: () => {
        this._scene.remove(points);
        geo.dispose();
        matFlash.dispose();
      },
    };
    this._flashPool.spawn(entry);
  }

  /**
   * Shell casing ejection
   * @param {THREE.Vector3} position  start position
   * @param {THREE.Vector3} direction  ejection direction (normalised)
   */
  spawnShellCasing(position, direction) {
    const mesh = new THREE.Mesh(this._casingGeo, this._casingMat);
    mesh.position.copy(position);
    mesh.castShadow = true;
    this._scene.add(mesh);

    const vel = direction.clone().multiplyScalar(2.5);
    vel.y = 1.8 + Math.random() * 0.5;
    vel.x += (Math.random() - 0.5) * 0.6;
    vel.z += (Math.random() - 0.5) * 0.6;

    const rotSpeed = new THREE.Vector3(
      (Math.random() - 0.5) * 15,
      (Math.random() - 0.5) * 15,
      (Math.random() - 0.5) * 15,
    );

    const entry = {
      age: 0,
      lifetime: 2.5,
      mesh,
      vel,
      rotSpeed,
      bounced: false,
      dispose: () => { this._scene.remove(mesh); },
    };
    this._casingPool.spawn(entry);
  }

  /**
   * Impact sparks at hit point
   * @param {THREE.Vector3} position
   * @param {THREE.Vector3} normal  surface normal at hit point
   */
  spawnHitSparks(position, normal) {
    const count = 30;
    const positions  = new Float32Array(count * 3);
    const velocities = [];

    const tangent = new THREE.Vector3(1, 0, 0);
    if (Math.abs(normal.dot(tangent)) > 0.9) tangent.set(0, 1, 0);
    const biTangent = new THREE.Vector3().crossVectors(normal, tangent).normalize();
    tangent.crossVectors(biTangent, normal).normalize();

    for (let i = 0; i < count; i++) {
      positions[i * 3]     = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;

      const speed = 1.5 + Math.random() * 3.0;
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.3 + Math.random() * 0.7;
      const v = normal.clone().multiplyScalar(speed * spread)
        .addScaledVector(tangent, Math.cos(angle) * speed * (1 - spread))
        .addScaledVector(biTangent, Math.sin(angle) * speed * (1 - spread));
      velocities.push(v);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const matSpark = new THREE.PointsMaterial({
      size: 0.04,
      map: this._sparkTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: 0xffcc88,
    });

    const points = new THREE.Points(geo, matSpark);
    this._scene.add(points);

    const entry = {
      age: 0,
      lifetime: 0.3,
      points,
      velocities,
      geo,
      mat: matSpark,
      dispose: () => {
        this._scene.remove(points);
        geo.dispose();
        matSpark.dispose();
      },
    };
    this._sparkPool.spawn(entry);
  }

  /**
   * Dust puff at impact
   * @param {THREE.Vector3} position
   */
  spawnDust(position) {
    const count = 10;
    for (let i = 0; i < count; i++) {
      const spriteMat = new THREE.SpriteMaterial({
        map: this._dustTex,
        transparent: true,
        opacity: 0.35,
        blending: THREE.NormalBlending,
        depthWrite: false,
        color: 0x888888,
      });
      const sprite = new THREE.Sprite(spriteMat);
      const s = 0.08 + Math.random() * 0.12;
      sprite.scale.set(s, s, s);
      sprite.position.copy(position);
      this._scene.add(sprite);

      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 0.6,
        Math.random() * 0.3,
        (Math.random() - 0.5) * 0.6,
      );

      const entry = {
        age: 0,
        lifetime: 1.0,
        sprite,
        vel,
        spriteMat,
        initScale: s,
        dispose: () => {
          this._scene.remove(sprite);
          spriteMat.dispose();
        },
      };
      this._dustPool.spawn(entry);
    }
  }

  /**
   * Enable or disable ambient smoke trail (level 3 atmosphere)
   * @param {boolean} enabled
   */
  setSmokeEnabled(enabled) {
    this._smokeEnabled = enabled;
  }

  /**
   * Call every frame
   * @param {number} delta  seconds
   */
  update(delta) {
    this._updateFlashes(delta);
    this._updateSparks(delta);
    this._updateDust(delta);
    this._updateCasings(delta);
    this._updateSmoke(delta);

    this._flashPool.update(delta);
    this._sparkPool.update(delta);
    this._dustPool.update(delta);
    this._casingPool.update(delta);
    this._smokePool.update(delta);
  }

  /** Cleanup */
  dispose() {
    [this._flashPool, this._sparkPool, this._dustPool, this._casingPool, this._smokePool]
      .forEach((pool) => pool.active.forEach((p) => p.dispose && p.dispose()));
    this._casingGeo.dispose();
    this._casingMat.dispose();
    this._flashTex.dispose();
    this._sparkTex.dispose();
    this._dustTex.dispose();
    this._smokeTex.dispose();
  }

  /* ═══════════════════════════════════════════════════════════════════
   * INTERNAL UPDATE LOOPS
   * ═══════════════════════════════════════════════════════════════════ */

  _updateFlashes(delta) {
    for (const p of this._flashPool.active) {
      const posArr = p.geo.attributes.position.array;
      for (let i = 0; i < p.velocities.length; i++) {
        posArr[i * 3]     += p.velocities[i].x * delta;
        posArr[i * 3 + 1] += p.velocities[i].y * delta;
        posArr[i * 3 + 2] += p.velocities[i].z * delta;
      }
      p.geo.attributes.position.needsUpdate = true;
      p.mat.opacity = 1 - (p.age / p.lifetime);
    }
  }

  _updateSparks(delta) {
    const gravity = -9.8;
    for (const p of this._sparkPool.active) {
      const posArr = p.geo.attributes.position.array;
      for (let i = 0; i < p.velocities.length; i++) {
        p.velocities[i].y += gravity * delta;
        posArr[i * 3]     += p.velocities[i].x * delta;
        posArr[i * 3 + 1] += p.velocities[i].y * delta;
        posArr[i * 3 + 2] += p.velocities[i].z * delta;
      }
      p.geo.attributes.position.needsUpdate = true;
      p.mat.opacity = 1 - (p.age / p.lifetime);
    }
  }

  _updateDust(delta) {
    for (const p of this._dustPool.active) {
      p.sprite.position.addScaledVector(p.vel, delta);
      const t = p.age / p.lifetime;
      const scale = p.initScale * (1 + t * 3);
      p.sprite.scale.set(scale, scale, scale);
      p.spriteMat.opacity = 0.35 * (1 - t);
    }
  }

  _updateCasings(delta) {
    const gravity = -9.8;
    for (const p of this._casingPool.active) {
      p.vel.y += gravity * delta;
      p.mesh.position.addScaledVector(p.vel, delta);
      p.mesh.rotation.x += p.rotSpeed.x * delta;
      p.mesh.rotation.y += p.rotSpeed.y * delta;
      p.mesh.rotation.z += p.rotSpeed.z * delta;

      /* Bounce on floor */
      if (p.mesh.position.y <= 0.012 && !p.bounced) {
        p.bounced = true;
        p.vel.y *= -0.3;
        p.vel.x *= 0.5;
        p.vel.z *= 0.5;
        p.rotSpeed.multiplyScalar(0.3);
        p.mesh.position.y = 0.012;
      } else if (p.mesh.position.y <= 0.012 && p.bounced) {
        p.vel.set(0, 0, 0);
        p.rotSpeed.set(0, 0, 0);
        p.mesh.position.y = 0.012;
      }
    }
  }

  _updateSmoke(delta) {
    /* Spawn new smoke wisps if enabled */
    if (this._smokeEnabled) {
      this._smokeTimer += delta;
      if (this._smokeTimer >= 0.3) {
        this._smokeTimer = 0;
        this._spawnSmokeWisp();
      }
    }

    /* Update existing */
    for (const p of this._smokePool.active) {
      p.sprite.position.addScaledVector(p.vel, delta);
      const t = p.age / p.lifetime;
      const scale = p.initScale * (1 + t * 1.5);
      p.sprite.scale.set(scale, scale, scale);
      p.spriteMat.opacity = 0.12 * (1 - t);
    }
  }

  _spawnSmokeWisp() {
    const spriteMat = new THREE.SpriteMaterial({
      map: this._smokeTex,
      transparent: true,
      opacity: 0.12,
      blending: THREE.NormalBlending,
      depthWrite: false,
      color: 0x777777,
    });

    const sprite = new THREE.Sprite(spriteMat);
    const s = 0.6 + Math.random() * 1.2;
    sprite.scale.set(s, s, s);
    sprite.position.set(
      (Math.random() - 0.5) * 18,
      0.3 + Math.random() * 2.0,
      -14 + Math.random() * 10,
    );
    this._scene.add(sprite);

    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * 0.2,
      0.03 + Math.random() * 0.05,
      (Math.random() - 0.5) * 0.1,
    );

    const entry = {
      age: 0,
      lifetime: 5.0 + Math.random() * 3.0,
      sprite,
      vel,
      spriteMat,
      initScale: s,
      dispose: () => {
        this._scene.remove(sprite);
        spriteMat.dispose();
      },
    };
    this._smokePool.spawn(entry);
  }

  /* ─── Texture helpers ──────────────────────────────────────────── */
  _makeRadialGradient(r, g, b) {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width  = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
    grad.addColorStop(0, `rgba(${(r * 255) | 0},${(g * 255) | 0},${(b * 255) | 0},1)`);
    grad.addColorStop(0.4, `rgba(${(r * 255) | 0},${(g * 255) | 0},${(b * 255) | 0},0.6)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }
}
