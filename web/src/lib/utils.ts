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
    return completedSets(workout).reduce((sum, s) => sum + s.weight * s.reps, 0)
}

export function formatVolume(v: number): string {
    if (v >= 1000) return `${(v / 1000).toFixed(1)} т`
    return `${Math.round(v)} кг`
}

export function loadSettings(): { baseUrl: string; token: string } {
    return {
        baseUrl: localStorage.getItem('backup.baseUrl') || 'http://100.99.85.87:8787',
        token: localStorage.getItem('backup.token') || '',
    }
}

export function saveSettings(baseUrl: string, token: string) {
    localStorage.setItem('backup.baseUrl', baseUrl.trim())
    localStorage.setItem('backup.token', token.trim())
}
