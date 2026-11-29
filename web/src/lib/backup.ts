import { db } from './db'
import type { BackupPayload, Exercise, Template, Workout } from './types'
import { loadSettings, networkErrorMessage } from './utils'

function emptyArrays() {
    return {
        financeAccounts: [] as unknown[],
        financeTransactions: [] as unknown[],
        habits: [] as unknown[],
        habitEntries: [] as unknown[],
        todos: [] as unknown[],
        weeklyGoals: [] as unknown[],
        bodyProfiles: [] as unknown[],
        mealEntries: [] as unknown[],
    }
}

export async function buildBackupPayload(): Promise<BackupPayload> {
    const [exercises, workouts, templates] = await Promise.all([
        db.exercises.toArray(),
        db.workouts.toArray(),
        db.templates.toArray(),
    ])
    return {
        version: 1,
        exportedAt: new Date().toISOString(),
        exercises,
        workouts,
        templates,
        ...emptyArrays(),
    }
}

export async function applyBackupPayload(payload: Partial<BackupPayload>, mode: 'replace' | 'merge' = 'replace') {
    const exercises = (payload.exercises ?? []) as Exercise[]
    const workouts = (payload.workouts ?? []) as Workout[]
    const templates = (payload.templates ?? []) as Template[]

    await db.transaction('rw', db.exercises, db.workouts, db.templates, async () => {
        if (mode === 'replace') {
            await Promise.all([db.exercises.clear(), db.workouts.clear(), db.templates.clear()])
        }
        if (exercises.length) await db.exercises.bulkPut(exercises)
        if (workouts.length) await db.workouts.bulkPut(workouts)
        if (templates.length) await db.templates.bulkPut(templates)
    })

    return {
        exercises: exercises.length,
        workouts: workouts.length,
        templates: templates.length,
    }
}

export async function downloadBackupFile() {
    const payload = await buildBackupPayload()
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `workoutsadu-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
}

export async function importBackupFile(file: File) {
    const text = await file.text()
    const payload = JSON.parse(text) as BackupPayload
    return applyBackupPayload(payload, 'replace')
}

function authHeaders(token: string): HeadersInit {
    return {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
    }
}

export async function uploadToPi(): Promise<{ ok: boolean; message: string }> {
    const { baseUrl, token } = loadSettings()
    if (!token) return { ok: false, message: 'Укажи токен бэкапа в настройках' }
    if (baseUrl.startsWith('http://')) {
        return {
            ok: false,
            message: 'Нужен HTTPS URL (https://dietpi.tail73af56.ts.net/wsbackup), не http://…',
        }
    }
    try {
        const payload = await buildBackupPayload()
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/backup`, {
            method: 'POST',
            headers: authHeaders(token),
            body: JSON.stringify(payload),
        })
        if (!res.ok) {
            const text = await res.text()
            return { ok: false, message: `Ошибка ${res.status}: ${text || res.statusText}` }
        }
        return { ok: true, message: 'Бэкап сохранён на Pi' }
    } catch (e) {
        return { ok: false, message: networkErrorMessage(e) }
    }
}

export async function restoreFromPi(): Promise<{ ok: boolean; message: string }> {
    const { baseUrl, token } = loadSettings()
    if (!token) return { ok: false, message: 'Укажи токен бэкапа в настройках' }
    if (baseUrl.startsWith('http://')) {
        return {
            ok: false,
            message: 'Нужен HTTPS URL (https://dietpi.tail73af56.ts.net/wsbackup), не http://…',
        }
    }
    try {
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/latest`, {
            headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) {
            const text = await res.text()
            return { ok: false, message: `Ошибка ${res.status}: ${text || res.statusText}` }
        }
        const payload = (await res.json()) as BackupPayload
        const counts = await applyBackupPayload(payload, 'replace')
        return {
            ok: true,
            message: `Восстановлено: ${counts.workouts} тренировок, ${counts.exercises} упражнений, ${counts.templates} шаблонов`,
        }
    } catch (e) {
        return { ok: false, message: networkErrorMessage(e) }
    }
}
