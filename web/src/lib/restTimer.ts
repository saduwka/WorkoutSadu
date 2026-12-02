import { useSyncExternalStore } from 'react'

type Listener = () => void

export interface RestTimerSnapshot {
    remaining: number
    total: number
    exerciseId: string | null
    alerting: boolean
    isRunning: boolean
    timeString: string
}

interface PersistedTimer {
    endsAt: number
    total: number
    exerciseId: string
}

const STORAGE_KEY = 'restTimer.state'

export function formatRest(seconds: number): string {
    const safe = Math.max(0, seconds)
    const m = Math.floor(safe / 60)
    const s = safe % 60
    return `${m}:${String(s).padStart(2, '0')}`
}

const IDLE: RestTimerSnapshot = {
    remaining: 0,
    total: 0,
    exerciseId: null,
    alerting: false,
    isRunning: false,
    timeString: formatRest(0),
}

function readPersisted(): PersistedTimer | null {
    try {
        const raw = globalThis.localStorage?.getItem(STORAGE_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw) as PersistedTimer
        if (typeof parsed.endsAt !== 'number' || typeof parsed.exerciseId !== 'string') return null
        return parsed
    } catch {
        return null
    }
}

function writePersisted(value: PersistedTimer | null) {
    try {
        if (value) globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(value))
        else globalThis.localStorage?.removeItem(STORAGE_KEY)
    } catch {
        /* ignore */
    }
}

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
    const Ctor =
        globalThis.AudioContext ??
        (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    if (!audioCtx) audioCtx = new Ctor()
    return audioCtx
}

/** iOS разрешает звук только после жеста пользователя — вызывать из обработчика тапа. */
export function unlockAudio() {
    try {
        const ctx = getAudioContext()
        if (ctx && ctx.state === 'suspended') void ctx.resume()
    } catch {
        /* ignore */
    }
}

function beep() {
    try {
        const ctx = getAudioContext()
        if (!ctx) return
        const now = ctx.currentTime
        for (let i = 0; i < 3; i++) {
            const osc = ctx.createOscillator()
            const gain = ctx.createGain()
            osc.frequency.value = 880
            gain.gain.setValueAtTime(0.0001, now + i * 0.3)
            gain.gain.exponentialRampToValueAtTime(0.3, now + i * 0.3 + 0.02)
            gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.3 + 0.2)
            osc.connect(gain).connect(ctx.destination)
            osc.start(now + i * 0.3)
            osc.stop(now + i * 0.3 + 0.22)
        }
    } catch {
        /* ignore */
    }
    try {
        navigator.vibrate?.(200)
    } catch {
        /* ignore */
    }
}

export class RestTimerStore {
    private endsAt: number | null = null
    private total = 0
    private exerciseId: string | null = null
    private alerting = false
    private interval: ReturnType<typeof setInterval> | null = null
    private listeners = new Set<Listener>()
    private snapshot: RestTimerSnapshot = IDLE
    private now: () => number

    constructor(options: { now?: () => number; restore?: boolean } = {}) {
        this.now = options.now ?? (() => Date.now())
        if (options.restore) {
            const saved = readPersisted()
            if (saved) {
                this.total = saved.total
                this.exerciseId = saved.exerciseId
                this.endsAt = saved.endsAt
                if (saved.endsAt > this.now()) {
                    this.startTicking()
                } else {
                    this.endsAt = null
                    writePersisted(null)
                }
            }
            this.refresh(false)
            if (typeof document !== 'undefined') {
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'visible') this.tick()
                })
            }
        }
    }

    subscribe = (fn: Listener) => {
        this.listeners.add(fn)
        return () => {
            this.listeners.delete(fn)
        }
    }

    getSnapshot = (): RestTimerSnapshot => this.snapshot

    private remainingSeconds(): number {
        if (this.endsAt == null) return 0
        return Math.max(0, Math.ceil((this.endsAt - this.now()) / 1000))
    }

    private refresh(emit = true) {
        const remaining = this.remainingSeconds()
        const isRunning = this.endsAt != null && remaining > 0
        const prev = this.snapshot
        if (
            prev.remaining === remaining &&
            prev.isRunning === isRunning &&
            prev.alerting === this.alerting &&
            prev.exerciseId === this.exerciseId &&
            prev.total === this.total
        ) {
            return
        }
        this.snapshot = {
            remaining,
            total: this.total,
            exerciseId: this.exerciseId,
            alerting: this.alerting,
            isRunning,
            timeString: formatRest(remaining),
        }
        if (emit) this.listeners.forEach((fn) => fn())
    }

    private startTicking() {
        this.stopTicking()
        this.interval = setInterval(() => this.tick(), 250)
    }

    private stopTicking() {
        if (this.interval != null) clearInterval(this.interval)
        this.interval = null
    }

    tick() {
        if (this.endsAt != null && this.remainingSeconds() <= 0) {
            this.endsAt = null
            this.alerting = true
            this.stopTicking()
            writePersisted(null)
            beep()
        }
        this.refresh()
    }

    start(seconds: number, exerciseId: string) {
        this.stopTicking()
        this.total = seconds
        this.exerciseId = exerciseId
        this.alerting = false
        this.endsAt = this.now() + seconds * 1000
        writePersisted({ endsAt: this.endsAt, total: seconds, exerciseId })
        this.startTicking()
        this.refresh()
    }

    adjust(deltaSeconds: number) {
        if (this.endsAt == null || this.exerciseId == null) return
        this.endsAt = Math.max(this.now() + 1000, this.endsAt + deltaSeconds * 1000)
        this.total = Math.max(this.total, this.remainingSeconds())
        writePersisted({ endsAt: this.endsAt, total: this.total, exerciseId: this.exerciseId })
        this.refresh()
    }

    stop() {
        this.stopTicking()
        this.endsAt = null
        this.total = 0
        this.exerciseId = null
        this.alerting = false
        writePersisted(null)
        this.refresh()
    }
}

export const restTimer = new RestTimerStore({ restore: true })

export function useRestTimer(): RestTimerSnapshot {
    return useSyncExternalStore(restTimer.subscribe, restTimer.getSnapshot)
}
