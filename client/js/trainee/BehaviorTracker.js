/**
 * BehaviorTracker — Records all user interactions for research analytics
 * 
 * Features:
 *   - Auto-tracks clicks, mouse movement, page views, keyboard, scrolls
 *   - Buffers events and sends to /api/behavior/batch every 10s
 *   - Falls back to localStorage if server is unavailable (offline mode)
 *   - Exposes getAllLogs() and getAnalytics() for instructor/admin dashboards
 *   - Shares live data via BroadcastChannel for cross-tab instructor view
 */
export class BehaviorTracker {
    constructor() {
        this.userId = null;
        this.sessionId = null;
        this.buffer = [];
        this.allLogs = [];        // In-memory complete log (for analytics)
        this.flushInterval = null;
        this.isEnabled = true;
        this.startTime = Date.now();
        this._lastMouseSample = 0;
        this._mouseTrail = [];
        this._pageTimers = {};    // Track time per page
        this._currentPage = null;
        this._shotLog = [];       // Separate shot tracking
        this._keyPresses = {};    // Key frequency counter

        // Load existing logs from localStorage
        this._loadFromStorage();

        // Global click listener
        document.addEventListener('click', (e) => this.trackClick(e), true);
        document.addEventListener('mousemove', (e) => this.trackMouseSample(e), { passive: true });
        document.addEventListener('keydown', (e) => this._trackKeyDown(e), true);
        document.addEventListener('scroll', () => this._trackScroll(), { passive: true });

        // Start periodic flush (every 10 seconds)
        this.flushInterval = setInterval(() => this.flush(), 10000);

        // Save to localStorage periodically (every 5 seconds)
        this._saveInterval = setInterval(() => this._saveToStorage(), 5000);

        // Flush on page unload
        window.addEventListener('beforeunload', () => {
            this._endPageTimer();
            this.flush();
            this._saveToStorage();
        });

        // BroadcastChannel for cross-tab communication (instructor can listen)
        try {
            this._channel = new BroadcastChannel('usif-behavior');
        } catch (e) {
            this._channel = null;
        }

        this._scrollCount = 0;
        this._lastScrollTime = 0;
    }

    setUserId(id) { 
        this.userId = id;
        // Tag all buffered events
        this.buffer.forEach(ev => { if (!ev.user_id) ev.user_id = id; });
    }
    setSessionId(id) { this.sessionId = id; }

    /**
     * Track a custom event
     */
    track(eventType, data = {}) {
        if (!this.isEnabled) return;
        const event = {
            user_id: this.userId,
            session_id: this.sessionId,
            timestamp: new Date().toISOString(),
            ts: Date.now(),
            event_type: eventType,
            page: data.page || this._getCurrentPage(),
            element_id: data.element || null,
            element_text: data.text || null,
            click_x: data.x ?? null,
            click_y: data.y ?? null,
            viewport_w: window.innerWidth,
            viewport_h: window.innerHeight,
            extra_data: data
        };
        this.buffer.push(event);
        this.allLogs.push(event);

        // Keep allLogs capped
        if (this.allLogs.length > 5000) {
            this.allLogs = this.allLogs.slice(-3000);
        }

        // Broadcast to instructor tab
        this._broadcast(event);

        // Track page changes
        if (eventType === 'page_view') {
            this._endPageTimer();
            this._currentPage = data.page;
            this._pageTimers[data.page] = { start: Date.now(), total: this._pageTimers[data.page]?.total || 0 };
        }

        // Track shots
        if (eventType === 'shot' || eventType === 'shoot') {
            this._shotLog.push({
                ts: Date.now(),
                hit: data.hit || false,
                score: data.score || 0,
                level: data.level || 1,
                accuracy_x: data.accuracy_x,
                accuracy_y: data.accuracy_y
            });
        }
    }

    /**
     * Auto-track clicks with element info
     */
    trackClick(e) {
        if (!this.isEnabled) return;
        const el = e.target;
        this.track('click', {
            element: el.id || el.className?.toString()?.split(' ')[0] || el.tagName,
            text: (el.textContent || '').substring(0, 50),
            x: e.clientX,
            y: e.clientY,
            path: this._getElementPath(el)
        });
    }

    /**
     * Sample mouse position every 500ms for heatmap
     */
    trackMouseSample(e) {
        const now = Date.now();
        if (now - this._lastMouseSample < 500) return;
        this._lastMouseSample = now;
        this._mouseTrail.push({ x: e.clientX, y: e.clientY, t: now });
        // Keep last 120 samples (1 minute)
        if (this._mouseTrail.length > 120) this._mouseTrail.shift();
    }

    /**
     * Track key presses (frequency count)
     */
    _trackKeyDown(e) {
        const key = e.key.toLowerCase();
        this._keyPresses[key] = (this._keyPresses[key] || 0) + 1;
    }

    /**
     * Track scroll events (throttled)
     */
    _trackScroll() {
        const now = Date.now();
        if (now - this._lastScrollTime < 2000) return;
        this._lastScrollTime = now;
        this._scrollCount++;
    }

    /**
     * End current page timer
     */
    _endPageTimer() {
        if (this._currentPage && this._pageTimers[this._currentPage]?.start) {
            const elapsed = Date.now() - this._pageTimers[this._currentPage].start;
            this._pageTimers[this._currentPage].total += elapsed;
            this._pageTimers[this._currentPage].start = null;
        }
    }

    /**
     * Get element path for click identification
     */
    _getElementPath(el) {
        const parts = [];
        let node = el;
        let depth = 0;
        while (node && node !== document.body && depth < 4) {
            let id = node.tagName?.toLowerCase() || '';
            if (node.id) id += '#' + node.id;
            else if (node.className && typeof node.className === 'string') id += '.' + node.className.split(' ')[0];
            parts.unshift(id);
            node = node.parentElement;
            depth++;
        }
        return parts.join(' > ');
    }

    /**
     * Flush buffer to server (with localStorage fallback)
     */
    async flush() {
        if (this.buffer.length === 0) return;

        const events = [...this.buffer];
        this.buffer = [];

        // Include mouse trail if available
        if (this._mouseTrail.length > 0) {
            events.push({
                user_id: this.userId,
                session_id: this.sessionId,
                timestamp: new Date().toISOString(),
                ts: Date.now(),
                event_type: 'mouse_trail',
                page: this._getCurrentPage(),
                extra_data: { trail: [...this._mouseTrail] }
            });
            this._mouseTrail = [];
        }

        try {
            const resp = await fetch('/api/behavior/batch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ events })
            });
            if (!resp.ok) throw new Error('Server returned ' + resp.status);
        } catch (err) {
            // Server unavailable — save to localStorage fallback
            console.warn('[BehaviorTracker] Server unavailable, saving locally:', err.message);
            this._saveToStorage();
        }
    }

    // ============ LOCAL STORAGE FALLBACK ============

    _saveToStorage() {
        try {
            const data = {
                userId: this.userId,
                sessionId: this.sessionId,
                logs: this.allLogs.slice(-2000), // Keep last 2000
                shotLog: this._shotLog,
                keyPresses: this._keyPresses,
                pageTimers: this._getPageDurations(),
                scrollCount: this._scrollCount,
                savedAt: new Date().toISOString()
            };
            localStorage.setItem('usif_behavior_data', JSON.stringify(data));
        } catch (e) {
            // localStorage full — truncate
            this.allLogs = this.allLogs.slice(-500);
        }
    }

    _loadFromStorage() {
        try {
            const raw = localStorage.getItem('usif_behavior_data');
            if (raw) {
                const data = JSON.parse(raw);
                this.allLogs = data.logs || [];
                this._shotLog = data.shotLog || [];
                this._keyPresses = data.keyPresses || {};
                this._scrollCount = data.scrollCount || 0;
                // Restore page timers
                if (data.pageTimers) {
                    for (const [page, dur] of Object.entries(data.pageTimers)) {
                        this._pageTimers[page] = { start: null, total: dur * 1000 };
                    }
                }
            }
        } catch (e) { /* ignore */ }
    }

    // ============ BROADCAST CHANNEL ============

    _broadcast(event) {
        if (this._channel) {
            try {
                this._channel.postMessage({
                    type: 'behavior_event',
                    userId: this.userId,
                    event
                });
            } catch (e) { /* ignore */ }
        }
    }

    // ============ ANALYTICS API ============

    /**
     * Get all recorded logs (for analysis)
     */
    getAllLogs() {
        return this.allLogs;
    }

    /**
     * Get page duration map { page: seconds }
     */
    _getPageDurations() {
        this._endPageTimer();
        const result = {};
        for (const [page, data] of Object.entries(this._pageTimers)) {
            result[page] = Math.round(data.total / 1000);
        }
        // Restart current page timer
        if (this._currentPage) {
            this._pageTimers[this._currentPage].start = Date.now();
        }
        return result;
    }

    /**
     * Get comprehensive analytics summary
     */
    getAnalytics() {
        const logs = this.allLogs;
        const clicks = logs.filter(e => e.event_type === 'click');
        const pageViews = logs.filter(e => e.event_type === 'page_view');
        const sessions = [...new Set(logs.map(e => e.session_id).filter(Boolean))];

        // Click heatmap data
        const heatmap = clicks
            .filter(e => e.click_x != null && e.click_y != null)
            .map(e => ({ x: e.click_x, y: e.click_y, page: e.page }));

        // Page flow (sequence of pages visited)
        const pageFlow = pageViews.map(e => ({
            page: e.extra_data?.page || e.page,
            ts: e.ts || new Date(e.timestamp).getTime()
        }));

        // Page duration
        const pageDurations = this._getPageDurations();

        // Most clicked elements
        const elementCounts = {};
        clicks.forEach(e => {
            const key = e.element_id || e.extra_data?.element || 'unknown';
            elementCounts[key] = (elementCounts[key] || 0) + 1;
        });
        const topElements = Object.entries(elementCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 15)
            .map(([el, count]) => ({ element: el, count }));

        // Shot analytics
        const totalShots = this._shotLog.length;
        const hits = this._shotLog.filter(s => s.hit).length;
        const accuracy = totalShots > 0 ? (hits / totalShots * 100).toFixed(1) : 0;
        const avgScore = totalShots > 0 ? (this._shotLog.reduce((s, x) => s + x.score, 0) / totalShots).toFixed(1) : 0;

        // Response time (time between consecutive events)
        const responseTimes = [];
        for (let i = 1; i < clicks.length; i++) {
            const dt = (clicks[i].ts || new Date(clicks[i].timestamp).getTime()) - 
                       (clicks[i-1].ts || new Date(clicks[i-1].timestamp).getTime());
            if (dt > 0 && dt < 30000) responseTimes.push(dt);
        }
        const avgResponseTime = responseTimes.length > 0 ? 
            (responseTimes.reduce((s, t) => s + t, 0) / responseTimes.length / 1000).toFixed(2) : 0;

        // Events timeline (events per minute)
        const timeline = {};
        logs.forEach(e => {
            const min = Math.floor(((e.ts || new Date(e.timestamp).getTime()) - this.startTime) / 60000);
            timeline[min] = (timeline[min] || 0) + 1;
        });

        // Session duration
        const sessionDuration = Math.round((Date.now() - this.startTime) / 1000);

        return {
            summary: {
                totalEvents: logs.length,
                totalClicks: clicks.length,
                totalPageViews: pageViews.length,
                sessionCount: sessions.length || 1,
                sessionDuration,
                scrollCount: this._scrollCount,
                avgResponseTime: parseFloat(avgResponseTime)
            },
            heatmap,
            pageFlow,
            pageDurations,
            topElements,
            shooting: {
                totalShots,
                hits,
                misses: totalShots - hits,
                accuracy: parseFloat(accuracy),
                avgScore: parseFloat(avgScore),
                shotLog: this._shotLog
            },
            keyPresses: this._keyPresses,
            timeline,
            eventTypes: this._countByField(logs, 'event_type'),
            pageDistribution: this._countByField(logs, 'page')
        };
    }

    _countByField(arr, field) {
        const counts = {};
        arr.forEach(item => {
            const val = item[field] || 'unknown';
            counts[val] = (counts[val] || 0) + 1;
        });
        return counts;
    }

    /**
     * Export all data as JSON (for download)
     */
    exportJSON() {
        return JSON.stringify({
            metadata: {
                userId: this.userId,
                sessionId: this.sessionId,
                exportedAt: new Date().toISOString(),
                sessionDuration: Math.round((Date.now() - this.startTime) / 1000)
            },
            analytics: this.getAnalytics(),
            rawLogs: this.allLogs
        }, null, 2);
    }

    _getCurrentPage() {
        const path = window.location.pathname;
        if (path.includes('trainee')) return 'trainee';
        if (path.includes('instructor')) return 'instructor';
        if (path.includes('admin')) return 'admin';
        if (path.includes('survey')) return 'survey';
        return 'index';
    }

    destroy() {
        this._endPageTimer();
        this.flush();
        this._saveToStorage();
        clearInterval(this.flushInterval);
        clearInterval(this._saveInterval);
        if (this._channel) this._channel.close();
        this.isEnabled = false;
    }
}
