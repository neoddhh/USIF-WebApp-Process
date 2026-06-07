/**
 * USIF Trainee Main Entry — Orchestrates all stages
 */
import * as THREE from 'three';
import SceneManager from './SceneManager.js';
import ShootingRange from './ShootingRange.js';
import TargetSystem from './TargetSystem.js';
import GunController from './GunController.js';
import ParticleSystem from './ParticleSystem.js';
import AudioManager from './AudioManager.js';
import { BehaviorTracker } from './BehaviorTracker.js';

class TraineeApp {
    constructor() {
        this.currentStage = 'login';
        this.userName = '';
        this.userId = null;
        this.sessionId = null;
        this.currentLevel = 1;
        this.sessionTimer = 0;
        this.timerInterval = null;
        this.simulatedHR = 68;
        this.simulatedRMSSD = 42;
        this.hrTarget = 68;

        // Modules (initialized later)
        this.sceneManager = null;
        this.shootingRange = null;
        this.targetSystem = null;
        this.gunController = null;
        this.particleSystem = null;
        this.audioManager = null;
        this.tracker = new BehaviorTracker();

        this.init();
    }

    init() {
        // Login
        document.getElementById('btn-login').addEventListener('click', () => this.handleLogin());
        document.getElementById('trainee-name').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this.handleLogin();
        });

        // Enter range button → now goes to weapon prep first
        document.getElementById('btn-enter-range').addEventListener('click', () => this.enterWeaponPrep());

        // Weapon ready event → proceed to 3D range
        window.addEventListener('weapon-ready', () => this.enterRange());

        // Lock screen click
        document.getElementById('lock-screen').addEventListener('click', () => this.startShooting());

        // Level buttons
        document.querySelectorAll('.hud-lvl-btn').forEach(btn => {
            btn.addEventListener('click', () => this.setLevel(parseInt(btn.dataset.level)));
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (this.currentStage !== 'range') return;
            if (e.key === '1') this.setLevel(1);
            if (e.key === '2') this.setLevel(2);
            if (e.key === '3') this.setLevel(3);
            // R key handled by GunController directly
        });

        // Survey button
        document.getElementById('btn-survey')?.addEventListener('click', () => {
            window.location.href = `/survey.html?userId=${this.userId}&name=${encodeURIComponent(this.userName)}`;
        });

        // Track page view
        this.tracker.track('page_view', { page: 'trainee_login' });
    }

    // ===== STAGE MANAGEMENT =====
    switchStage(stageName) {
        document.querySelectorAll('.stage').forEach(s => s.classList.remove('active'));
        const stageId = {
            'login': 'stage-login',
            'hr': 'stage-hr',
            'weapon': 'stage-weapon',
            'range': 'stage-range',
            'breathing': 'stage-breathing',
            'complete': 'stage-complete'
        }[stageName];
        document.getElementById(stageId).classList.add('active');
        this.currentStage = stageName;
        this.tracker.track('page_view', { page: `trainee_${stageName}` });
    }

    // ===== STAGE 0: LOGIN =====
    async handleLogin() {
        const nameInput = document.getElementById('trainee-name');
        const name = nameInput.value.trim();
        if (!name) {
            nameInput.style.borderColor = '#ff3366';
            nameInput.placeholder = '请输入姓名 / Please enter your name';
            return;
        }
        this.userName = name;
        this.tracker.track('click', { element: 'btn-login', page: 'login' });

        // API login
        try {
            const res = await fetch('/api/users/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name })
            });
            if (res.ok) {
                const data = await res.json();
                this.userId = data.user.id;
                this.tracker.setUserId(this.userId);
                const sRes = await fetch('/api/sessions/start', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ userId: this.userId })
                });
                if (sRes.ok) {
                    const sData = await sRes.json();
                    this.sessionId = sData.session.id;
                    this.tracker.setSessionId(this.sessionId);
                }
            }
        } catch (err) {
            console.warn('API not available, running in offline mode:', err.message);
            this.userId = Date.now();
            this.tracker.setUserId(this.userId);
        }

        this.switchStage('hr');
        this.startHRSimulation();
    }

    // ===== STAGE 1: HR CONNECTION =====
    startHRSimulation() {
        const steps = ['step-scan', 'step-pair', 'step-baseline', 'step-ready'];
        let i = 0;
        const ecgCanvas = document.getElementById('ecg-canvas');
        const ctx = ecgCanvas.getContext('2d');
        let ecgData = [];

        const stepInterval = setInterval(() => {
            if (i >= steps.length) {
                clearInterval(stepInterval);
                document.getElementById('btn-enter-range').style.display = 'block';
                return;
            }
            if (i > 0) document.getElementById(steps[i - 1]).classList.remove('active');
            document.getElementById(steps[i]).classList.add('done');
            if (i < steps.length - 1) document.getElementById(steps[i + 1]).classList.add('active');
            if (i === 2) {
                document.getElementById('hr-bpm').textContent = '68';
                document.getElementById('stat-rmssd').textContent = '42.3 ms';
                document.getElementById('stat-hrv').textContent = 'Normal';
                document.getElementById('stat-baseline').textContent = '68 BPM';
            }
            i++;
        }, 1200);

        let ecgX = 0;
        const drawECG = () => {
            if (this.currentStage !== 'hr') return;
            const w = ecgCanvas.width;
            const h = ecgCanvas.height;
            const mid = h / 2;

            ecgX += 2;
            const cycle = ecgX % 80;
            let y = mid;
            if (cycle > 25 && cycle < 30) y = mid - 8;
            else if (cycle > 33 && cycle < 35) y = mid + 5;
            else if (cycle > 35 && cycle < 38) y = mid - 35;
            else if (cycle > 38 && cycle < 41) y = mid + 15;
            else if (cycle > 45 && cycle < 55) y = mid - 6;

            ecgData.push(y);
            if (ecgData.length > w / 2) ecgData.shift();

            ctx.clearRect(0, 0, w, h);
            ctx.strokeStyle = '#00ff88';
            ctx.lineWidth = 2;
            ctx.shadowColor = '#00ff88';
            ctx.shadowBlur = 6;
            ctx.beginPath();
            ecgData.forEach((val, idx) => {
                if (idx === 0) ctx.moveTo(idx * 2, val);
                else ctx.lineTo(idx * 2, val);
            });
            ctx.stroke();
            ctx.shadowBlur = 0;

            ctx.strokeStyle = 'rgba(0,255,136,0.05)';
            ctx.lineWidth = 1;
            for (let gy = 0; gy < h; gy += 20) {
                ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
            }

            if (Math.random() < 0.05) {
                const hr = 68 + Math.floor(Math.random() * 6 - 3);
                document.getElementById('hr-bpm').textContent = hr;
            }

            requestAnimationFrame(drawECG);
        };
        requestAnimationFrame(drawECG);
    }

    // ===== STAGE 1.5: WEAPON PREPARATION =====
    enterWeaponPrep() {
        this.tracker.track('click', { element: 'btn-enter-range', page: 'hr_connection' });
        this.switchStage('weapon');
        this.tracker.track('page_view', { page: 'weapon_preparation' });
    }

    // ===== STAGE 2: ENTER RANGE =====
    async enterRange() {
        this.tracker.track('click', { element: 'btn-weapon-ready', page: 'weapon_preparation' });
        this.switchStage('range');

        const container = document.getElementById('three-container');

        try {
            // 1. Scene
            this.sceneManager = new SceneManager(container);

            // 2. Environment
            this.shootingRange = new ShootingRange(this.sceneManager.scene);

            // 3. Targets
            this.targetSystem = new TargetSystem(this.sceneManager.scene);
            this.targetSystem.setLevel(1);

            // 4. Particles
            this.particleSystem = new ParticleSystem(this.sceneManager.scene);

            // 5. Audio
            this.audioManager = new AudioManager();

            // 6. Gun — takes (camera, scene, targetSystem, particleSystem, audioManager)
            this.gunController = new GunController(
                this.sceneManager.camera,
                this.sceneManager.scene,
                this.targetSystem,
                this.particleSystem,
                this.audioManager
            );

            // Register per-frame update via SceneManager.onUpdate(fn)
            this.sceneManager.onUpdate((delta) => {
                this.targetSystem.update(delta);
                this.gunController.update(delta);
                this.particleSystem.update(delta);
                this.updateHUD();
                this.updateSimulatedHR(delta);
            });

            this.sceneManager.start();
            console.log('✅ Three.js scene initialized successfully');
        } catch (err) {
            console.error('❌ Failed to initialize 3D scene:', err);
            container.innerHTML = `<div style="color:#ff3366;text-align:center;padding-top:40vh;font-family:monospace;">
                <h2>3D Scene Error</h2>
                <p>${err.message}</p>
                <pre style="color:#888;font-size:0.7rem;max-width:600px;margin:10px auto;text-align:left;white-space:pre-wrap;">${err.stack}</pre>
                <p>Please check browser console (F12) for details.</p>
            </div>`;
        }
    }

    startShooting() {
        const lock = document.getElementById('lock-screen');
        lock.classList.add('hidden');
        document.getElementById('hud').style.display = 'block';

        if (this.sceneManager) {
            this.sceneManager.requestPointerLock();
        }

        this.sessionTimer = 0;
        this.timerInterval = setInterval(() => {
            this.sessionTimer++;
            const m = Math.floor(this.sessionTimer / 60).toString().padStart(2, '0');
            const s = (this.sessionTimer % 60).toString().padStart(2, '0');
            document.getElementById('hud-timer').textContent = `${m}:${s}`;
        }, 1000);

        this.audioManager?.setAmbient(1);
        this.tracker.track('ui_interaction', { element: 'lock-screen', action: 'click_to_start' });
    }

    // ===== HUD UPDATE (reads stats from targetSystem & gunController) =====
    updateHUD() {
        if (!this.gunController || !this.targetSystem) return;

        const ammo = this.gunController.getAmmo();
        const ammoEl = document.getElementById('hud-ammo');
        ammoEl.textContent = ammo;
        ammoEl.className = 'hud-ammo-current' + (ammo <= 5 ? ' low' : '') + (ammo === 0 ? ' empty' : '');

        // Show/hide reload prompt
        if (ammo <= 0 && !this.gunController.isReloading()) {
            document.getElementById('hud-reload').style.display = 'block';
        } else {
            document.getElementById('hud-reload').style.display = 'none';
        }

        // Stats from TargetSystem
        const shots = this.targetSystem.shots;
        const hits = this.targetSystem.hits;
        const miss = shots - hits;
        document.getElementById('hud-fired').textContent = shots;
        document.getElementById('hud-hits').textContent = hits;
        document.getElementById('hud-miss').textContent = miss;

        // Accuracy & Score
        const acc = this.targetSystem.accuracy.toFixed(1);
        document.getElementById('hud-accuracy').textContent = acc + '%';
        document.getElementById('hud-score').textContent = this.targetSystem.score;

        // HR
        document.getElementById('hud-hr-val').textContent = Math.round(this.simulatedHR);

        // Stress bar
        const stressPct = Math.min(100, Math.max(0, (this.simulatedHR - 60) / 80 * 100));
        const stressFill = document.getElementById('hud-stress-fill');
        stressFill.style.width = stressPct + '%';
        if (stressPct < 30) {
            stressFill.style.background = '#00ff88';
            document.getElementById('hud-stress-label').textContent = 'Stress: LOW';
        } else if (stressPct < 60) {
            stressFill.style.background = '#ff6b35';
            document.getElementById('hud-stress-label').textContent = 'Stress: MODERATE';
        } else {
            stressFill.style.background = '#ff3366';
            document.getElementById('hud-stress-label').textContent = 'Stress: HIGH';
        }

        // Increase HR slightly when shooting
        if (shots > this._lastShotCount) {
            this.hrTarget += (shots - this._lastShotCount) * 0.5;
        }
        this._lastShotCount = shots;
    }

    updateSimulatedHR(delta) {
        this.simulatedHR += (this.hrTarget - this.simulatedHR) * delta * 0.5;
        this.simulatedHR += (Math.random() - 0.5) * 0.5;

        this.simulatedRMSSD = Math.max(10, 60 - (this.simulatedHR - 60) * 0.8 + (Math.random() - 0.5) * 3);

        if (this.simulatedRMSSD < 15 && this.currentStage === 'range') {
            this.triggerBreathing();
        }

        if (this.hrTarget > 70) this.hrTarget -= delta * 0.3;
    }

    // ===== LEVEL SWITCHING =====
    setLevel(level) {
        this.currentLevel = level;
        this.targetSystem?.setLevel(level);
        this.audioManager?.setAmbient(level);

        const names = { 1: 'Familiarization', 2: 'Controlled Exposure', 3: 'Full Stress' };
        document.getElementById('hud-level').textContent = `L${level}`;
        document.getElementById('hud-level-name').textContent = names[level];

        document.querySelectorAll('.hud-lvl-btn').forEach(b => {
            b.classList.toggle('active', parseInt(b.dataset.level) === level);
        });

        this.hrTarget = { 1: 72, 2: 95, 3: 115 }[level];

        this.showHUDMessage(`LEVEL ${level}: ${names[level].toUpperCase()}`, 1500);
        this.tracker.track('level_change', { level, name: names[level] });
    }

    // ===== BREATHING =====
    triggerBreathing() {
        this.switchStage('breathing');
        this.sceneManager?.pause();
        this.tracker.track('breathing_start', { hr: this.simulatedHR, rmssd: this.simulatedRMSSD });

        const phases = [
            { name: 'INHALE', cls: 'inhale', duration: 4, step: 'inhale' },
            { name: 'HOLD', cls: 'hold', duration: 7, step: 'hold' },
            { name: 'EXHALE', cls: 'exhale', duration: 8, step: 'exhale' }
        ];
        let phaseIdx = 0;
        let cycles = 0;
        const maxCycles = 2;

        const runPhase = () => {
            if (cycles >= maxCycles) {
                this.endBreathing();
                return;
            }
            const phase = phases[phaseIdx];
            const circle = document.getElementById('breath-circle');
            const phaseEl = document.getElementById('breath-phase');
            const timerEl = document.getElementById('breath-timer');

            circle.className = 'breathing-circle ' + phase.cls;
            phaseEl.textContent = phase.name;
            phaseEl.style.color = phase.cls === 'inhale' ? '#00d4ff' : phase.cls === 'hold' ? '#ff6b35' : '#00ff88';

            document.querySelectorAll('.bstep').forEach(s => s.classList.remove('active'));
            document.querySelector(`.bstep[data-step="${phase.step}"]`).classList.add('active');

            let count = phase.duration;
            timerEl.textContent = count;
            const countInterval = setInterval(() => {
                count--;
                if (count <= 0) {
                    clearInterval(countInterval);
                    phaseIdx++;
                    if (phaseIdx >= phases.length) { phaseIdx = 0; cycles++; }
                    runPhase();
                } else {
                    timerEl.textContent = count;
                }
            }, 1000);
        };
        runPhase();
    }

    endBreathing() {
        this.hrTarget = 75;
        this.simulatedHR = 78;
        this.simulatedRMSSD = 38;
        this.tracker.track('breathing_end', { hr: this.simulatedHR, rmssd: this.simulatedRMSSD });
        this.switchStage('range');
        this.sceneManager?.resume();
    }

    // ===== UTILS =====
    showHUDMessage(text, duration = 1000) {
        const msg = document.getElementById('hud-msg');
        msg.textContent = text;
        msg.classList.add('show');
        setTimeout(() => msg.classList.remove('show'), duration);
    }

    endSession() {
        clearInterval(this.timerInterval);
        this.sceneManager?.pause();

        const statsEl = document.getElementById('final-stats');
        const acc = this.targetSystem ? this.targetSystem.accuracy.toFixed(1) : '0';
        const shots = this.targetSystem?.shots ?? 0;
        const hits = this.targetSystem?.hits ?? 0;
        const score = this.targetSystem?.score ?? 0;

        statsEl.innerHTML = `
            <div class="stat-row"><span>Trainee</span><span>${this.userName}</span></div>
            <div class="stat-row"><span>Duration</span><span>${Math.floor(this.sessionTimer / 60)}m ${this.sessionTimer % 60}s</span></div>
            <div class="stat-row"><span>Total Shots</span><span>${shots}</span></div>
            <div class="stat-row"><span>Hits</span><span>${hits}</span></div>
            <div class="stat-row"><span>Accuracy</span><span>${acc}%</span></div>
            <div class="stat-row"><span>Score</span><span>${score}</span></div>
            <div class="stat-row"><span>Max Level</span><span>L${this.currentLevel}</span></div>
        `;

        this.switchStage('complete');
        this.saveSession();
    }

    async saveSession() {
        if (!this.sessionId) return;
        try {
            await fetch(`/api/sessions/${this.sessionId}/end`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    total_duration_sec: this.sessionTimer,
                    total_shots: this.targetSystem?.shots ?? 0,
                    hits: this.targetSystem?.hits ?? 0,
                    misses: (this.targetSystem?.shots ?? 0) - (this.targetSystem?.hits ?? 0),
                    accuracy: this.targetSystem?.accuracy ?? 0
                })
            });
        } catch (err) {
            console.warn('Failed to save session:', err.message);
        }
        this.tracker.flush();
    }
}

// Initialize
const app = new TraineeApp();
app._lastShotCount = 0;
window.__usif = app;
