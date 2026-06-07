/**
 * SceneManager.js — Core Three.js scene manager for USIF VR Military Training
 *
 * Responsibilities:
 *  • WebGL renderer (antialias, shadows, ACESFilmic tone mapping)
 *  • PerspectiveCamera at first-person eye height (1.7 m)
 *  • Post-processing pipeline (UnrealBloom + optional SSAO)
 *  • Pointer-lock mouse look & optional WASD movement
 *  • Render loop with delta-time accumulation
 *  • Resize handling
 */

import * as THREE from 'three';
import { EffectComposer }   from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass }       from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass }  from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass }       from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass }       from 'three/addons/postprocessing/OutputPass.js';
import { SSAOPass }         from 'three/addons/postprocessing/SSAOPass.js';

/* ─── Constants ──────────────────────────────────────────────────────── */
const EYE_HEIGHT       = 1.7;   // metres
const MOVE_SPEED       = 4.0;   // m/s
const MOUSE_SENSITIVITY = 0.002;
const FOV              = 75;
const NEAR_CLIP        = 0.05;
const FAR_CLIP         = 200;

export default class SceneManager {
  /**
   * @param {HTMLElement} container  DOM element that will hold the canvas
   * @param {Object}      opts
   * @param {boolean}     opts.enableSSAO   enable SSAO pass (default false)
   * @param {boolean}     opts.enableWASD   enable WASD movement (default true)
   */
  constructor(container, opts = {}) {
    this._container    = container;
    this._enableSSAO   = opts.enableSSAO ?? false;
    this._enableWASD   = opts.enableWASD ?? true;
    this._running      = false;
    this._paused       = false;
    this._clock        = new THREE.Clock(false);
    this._callbacks     = [];          // update subscribers: fn(delta)

    /* ── Euler for look ─────────────────────────────────────────────── */
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');

    /* ── Movement state ─────────────────────────────────────────────── */
    this._moveForward  = false;
    this._moveBackward = false;
    this._moveLeft     = false;
    this._moveRight    = false;
    this._velocity     = new THREE.Vector3();
    this._direction    = new THREE.Vector3();

    /* ── Build renderer, scene, camera, post-processing ─────────────── */
    this._initRenderer();
    this._initScene();
    this._initCamera();
    this._initPostProcessing();
    this._initPointerLock();
    if (this._enableWASD) this._initKeyboard();
    this._initResize();
  }

  /* ═══════════════════════════════════════════════════════════════════
   * PUBLIC API
   * ═══════════════════════════════════════════════════════════════════ */

  /** Read-only accessors ------------------------------------------------ */
  get scene()    { return this._scene;    }
  get camera()   { return this._camera;   }
  get renderer() { return this._renderer; }
  get composer() { return this._composer; }
  get canvas()   { return this._renderer.domElement; }

  /** Register a function to be called every frame with (deltaTime)  */
  onUpdate(fn) { this._callbacks.push(fn); }

  /** Remove an update callback */
  offUpdate(fn) {
    const idx = this._callbacks.indexOf(fn);
    if (idx !== -1) this._callbacks.splice(idx, 1);
  }

  /** Start the render loop */
  start() {
    if (this._running) return;
    this._running = true;
    this._paused  = false;
    this._clock.start();
    this._renderer.setAnimationLoop(this._loop.bind(this));
  }

  /** Pause rendering (clock stops, loop still fires but skips) */
  pause() {
    this._paused = true;
    this._clock.stop();
  }

  /** Resume after pause */
  resume() {
    if (!this._paused) return;
    this._paused = false;
    this._clock.start();
  }

  /** Request pointer-lock on the canvas */
  requestPointerLock() {
    this._renderer.domElement.requestPointerLock();
  }

  /** Cleanup */
  dispose() {
    this._running = false;
    this._renderer.setAnimationLoop(null);
    this._renderer.dispose();
    this._composer.dispose();
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('keydown', this._onKeyDown);
    document.removeEventListener('keyup', this._onKeyUp);
  }

  /* ═══════════════════════════════════════════════════════════════════
   * INIT HELPERS
   * ═══════════════════════════════════════════════════════════════════ */

  _initRenderer() {
    const r = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.setSize(this._container.clientWidth, this._container.clientHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type    = THREE.PCFSoftShadowMap;
    r.toneMapping       = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.outputColorSpace  = THREE.SRGBColorSpace;
    this._container.appendChild(r.domElement);
    this._renderer = r;
  }

  _initScene() {
    this._scene = new THREE.Scene();
    this._scene.background = new THREE.Color(0x111111);
  }

  _initCamera() {
    const aspect = this._container.clientWidth / this._container.clientHeight;
    this._camera = new THREE.PerspectiveCamera(FOV, aspect, NEAR_CLIP, FAR_CLIP);
    this._camera.position.set(0, EYE_HEIGHT, 0);
    this._camera.lookAt(0, EYE_HEIGHT, -1);
  }

  /* ── Post-Processing ─────────────────────────────────────────────── */
  _initPostProcessing() {
    const size = new THREE.Vector2(
      this._container.clientWidth,
      this._container.clientHeight,
    );

    this._composer = new EffectComposer(this._renderer);

    /* Render pass */
    const renderPass = new RenderPass(this._scene, this._camera);
    this._composer.addPass(renderPass);

    /* SSAO (optional — costs ~1-2 ms on mid-range GPU) */
    if (this._enableSSAO) {
      const ssaoPass = new SSAOPass(this._scene, this._camera, size.x, size.y);
      ssaoPass.kernelRadius = 0.8;
      ssaoPass.minDistance   = 0.005;
      ssaoPass.maxDistance   = 0.1;
      ssaoPass.output        = SSAOPass.OUTPUT.Default;
      this._composer.addPass(ssaoPass);
      this._ssaoPass = ssaoPass;
    }

    /* Bloom — subtle glow for emissive materials (LED strips, muzzle flash) */
    const bloom = new UnrealBloomPass(size, 0.35, 0.4, 0.85);
    // strength, radius, threshold
    this._composer.addPass(bloom);
    this._bloomPass = bloom;

    /* Output pass — gamma / tone-mapping correction */
    const outputPass = new OutputPass();
    this._composer.addPass(outputPass);
  }

  /* ── Pointer Lock + Mouse Look ──────────────────────────────────── */
  _initPointerLock() {
    const canvas = this._renderer.domElement;

    canvas.addEventListener('click', () => {
      canvas.requestPointerLock();
    });

    this._onMouseMove = (e) => {
      if (document.pointerLockElement !== canvas) return;
      this._euler.setFromQuaternion(this._camera.quaternion);
      this._euler.y -= e.movementX * MOUSE_SENSITIVITY;
      this._euler.x -= e.movementY * MOUSE_SENSITIVITY;
      this._euler.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this._euler.x));
      this._camera.quaternion.setFromEuler(this._euler);
    };
    document.addEventListener('mousemove', this._onMouseMove, false);
  }

  /* ── Keyboard (WASD) ────────────────────────────────────────────── */
  _initKeyboard() {
    this._onKeyDown = (e) => this._setMoveFlag(e.code, true);
    this._onKeyUp   = (e) => this._setMoveFlag(e.code, false);
    document.addEventListener('keydown', this._onKeyDown, false);
    document.addEventListener('keyup',   this._onKeyUp,   false);
  }

  _setMoveFlag(code, v) {
    switch (code) {
      case 'KeyW': case 'ArrowUp':    this._moveForward  = v; break;
      case 'KeyS': case 'ArrowDown':  this._moveBackward = v; break;
      case 'KeyA': case 'ArrowLeft':  this._moveLeft     = v; break;
      case 'KeyD': case 'ArrowRight': this._moveRight    = v; break;
    }
  }

  /* ── Window Resize ──────────────────────────────────────────────── */
  _initResize() {
    this._onResize = () => {
      const w = this._container.clientWidth;
      const h = this._container.clientHeight;
      this._camera.aspect = w / h;
      this._camera.updateProjectionMatrix();
      this._renderer.setSize(w, h);
      this._composer.setSize(w, h);
      if (this._ssaoPass) {
        this._ssaoPass.setSize(w, h);
      }
    };
    window.addEventListener('resize', this._onResize);
  }

  /* ═══════════════════════════════════════════════════════════════════
   * RENDER LOOP
   * ═══════════════════════════════════════════════════════════════════ */
  _loop(/* timestamp */) {
    if (this._paused) return;

    const delta = Math.min(this._clock.getDelta(), 0.05); // clamp to 50 ms

    /* Movement -------------------------------------------------------- */
    if (this._enableWASD) {
      this._updateMovement(delta);
    }

    /* External subscribers -------------------------------------------- */
    for (let i = 0; i < this._callbacks.length; i++) {
      this._callbacks[i](delta);
    }

    /* Render ---------------------------------------------------------- */
    this._composer.render(delta);
  }

  _updateMovement(delta) {
    const canvas = this._renderer.domElement;
    if (document.pointerLockElement !== canvas) return;

    this._velocity.x -= this._velocity.x * 10.0 * delta;
    this._velocity.z -= this._velocity.z * 10.0 * delta;

    this._direction.z = Number(this._moveForward) - Number(this._moveBackward);
    this._direction.x = Number(this._moveRight)   - Number(this._moveLeft);
    this._direction.normalize();

    if (this._moveForward || this._moveBackward) {
      this._velocity.z -= this._direction.z * MOVE_SPEED * delta * 40;
    }
    if (this._moveLeft || this._moveRight) {
      this._velocity.x -= this._direction.x * MOVE_SPEED * delta * 40;
    }

    /* Apply velocity relative to camera heading */
    const cam = this._camera;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    right.y = 0;
    right.normalize();

    cam.position.addScaledVector(forward, -this._velocity.z * delta);
    cam.position.addScaledVector(right,   -this._velocity.x * delta);

    /* Clamp to range bounds (rough box) */
    cam.position.x = THREE.MathUtils.clamp(cam.position.x, -9.5, 9.5);
    cam.position.z = THREE.MathUtils.clamp(cam.position.z, -14.5, 14.5);
    cam.position.y = EYE_HEIGHT;
  }
}
