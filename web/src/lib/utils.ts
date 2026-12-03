import type { Workout, WorkoutSet } from './types'

export function formatDate(iso: string): string {
    const d = new Date(iso)
    return d.toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    })
}

export function formatElapsed(totalSeconds: number): string {
    const h = Math.floor(totalSeconds / 3600)
    const m = Math.floor((totalSeconds % 3600) / 60)
    const s = totalSeconds % 60
    if (h > 0) {
        return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function workoutDurationSeconds(workout: Workout): number | null {
    if (!workout.startedAt) return null
    const end = workout.finishedAt ? new Date(workout.finishedAt) : new Date()
    const start = new Date(workout.startedAt)
    return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000))
}

export function completedSets(workout: Workout): WorkoutSet[] {
    return workout.exercises.flatMap((e) => e.sets).filter((s) => s.isCompleted)
}

export function workoutVolume(workout: Workout): number {
    return completedSets(workout).reduce((sum, s) => sum + Math.max(0, s.weight) * s.reps, 0)
}

export function formatVolume(v: number): string {
    if (v >= 1000) return `${(v / 1000).toFixed(1)} т`
    return `${Math.round(v)} кг`
}

/** Tailscale Funnel: доступен из интернета, VPN на телефоне не нужен. */
export const DEFAULT_BACKUP_URL = 'https://dietpi.tail73af56.ts.net:8443/wsbackup'

/** Старые адреса по умолчанию (http по IP и tailnet-only `tailscale serve` на 443). */
function isLegacyBackupUrl(url: string): boolean {
    const u = url.trim().replace(/\/+$/, '')
    return u.startsWith('http://100.99.85.87') || u === 'https://dietpi.tail73af56.ts.net/wsbackup'
}

export function loadSettings(): { baseUrl: string; token: string } {
    const stored = localStorage.getItem('backup.baseUrl') || ''
    return {
        baseUrl: !stored || isLegacyBackupUrl(stored) ? DEFAULT_BACKUP_URL : stored,
        token: localStorage.getItem('backup.token') || '',
    }
}

export function saveSettings(baseUrl: string, token: string) {
    localStorage.setItem('backup.baseUrl', baseUrl.trim())
    localStorage.setItem('backup.token', token.trim())
}

export function networkErrorMessage(error: unknown): string {
    const raw = error instanceof Error ? error.message : String(error ?? '')
    const lower = raw.toLowerCase()
    if (
        lower.includes('load failed') ||
        lower.includes('failed to fetch') ||
        lower.includes('access control') ||
        lower.includes('networkerror') ||
        lower.includes('mixed content') ||
        lower.includes('network request failed')
    ) {
        return `Pi недоступен или браузер заблокировал запрос. Проверь, что на Pi включён Funnel (tailscale funnel status) и URL — ${DEFAULT_BACKUP_URL}.`
    }
    return raw || 'Ошибка сети'
}

/** «3 дек., 14:51» */
export function formatShortDateTime(iso: string): string {
    return new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/** Вес в кг с одним знаком; отрицательный (помощь) — с типографским минусом. */
export function formatKg(v: number): string {
    return `${v.toFixed(1).replace('-', '−')} кг`
}

/** ISO → значение для <input type="datetime-local"> в локальном времени. */
export function toLocalInput(iso: string): string {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Значение datetime-local (локальное время) → ISO или null, если пусто/некорректно. */
export function fromLocalInput(value: string): string | null {
    if (!value) return null
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

export function formatTime(iso: string): string {
    return new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
}
