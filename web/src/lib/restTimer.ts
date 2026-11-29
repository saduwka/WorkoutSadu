type Listener = () => void

class RestTimerStore {
    remaining = 0
    total = 0
    exerciseId: string | null = null
    alerting = false
    private interval: number | null = null
    private listeners = new Set<Listener>()

    subscribe(fn: Listener) {
        this.listeners.add(fn)
        return () => this.listeners.delete(fn)
    }

    private emit() {
        this.listeners.forEach((fn) => fn())
    }

    get isRunning() {
        return this.interval != null && this.remaining > 0
    }

    start(seconds: number, exerciseId: string) {
        this.stop()
        this.total = seconds
        this.remaining = seconds
        this.exerciseId = exerciseId
        this.alerting = false
        this.interval = window.setInterval(() => {
            this.remaining -= 1
            if (this.remaining <= 0) {
                this.remaining = 0
                this.alerting = true
                if (this.interval != null) {
                    window.clearInterval(this.interval)
                    this.interval = null
                }
                try {
                    navigator.vibrate?.(200)
                } catch {
                    /* ignore */
                }
            }
            this.emit()
        }, 1000)
        this.emit()
    }

    stop() {
        if (this.interval != null) window.clearInterval(this.interval)
        this.interval = null
        this.remaining = 0
        this.total = 0
        this.exerciseId = null
        this.alerting = false
        this.emit()
    }

    timeString() {
        const m = Math.floor(this.remaining / 60)
        const s = this.remaining % 60
        return `${m}:${String(s).padStart(2, '0')}`
    }
}

export const restTimer = new RestTimerStore()
