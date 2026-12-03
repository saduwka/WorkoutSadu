import { httpErrorMessage } from './backup'
import { db } from './db'
import type { WatchData, Workout } from './types'
import { loadSettings, networkErrorMessage } from './utils'

/** Имя команды в приложении «Команды» — должно совпадать один в один. */
export const WATCH_SHORTCUT_NAME = 'WorkoutSadu Watch'
const NAME_KEY = 'watch.shortcutName'
/** Запас по краям тренировки: часы пишут пульс с задержкой. */
const MARGIN_MS = 2 * 60_000

export function loadShortcutName(): string {
    return localStorage.getItem(NAME_KEY)?.trim() || WATCH_SHORTCUT_NAME
}

export function saveShortcutName(name: string) {
    const v = name.trim()
    if (!v || v === WATCH_SHORTCUT_NAME) localStorage.removeItem(NAME_KEY)
    else localStorage.setItem(NAME_KEY, v)
}

function pad(n: number): string {
    return String(n).padStart(2, '0')
}

/** Локальное время «YYYY-MM-DD HH:mm» — так «Команды» надёжно распознают дату. */
export function shortcutDate(ms: number): string {
    const d = new Date(ms)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Текст для команды: id, начало и конец — каждое с новой строки (Split Text → New Lines). null — нет времени. */
export function shortcutInput(workout: Pick<Workout, 'id' | 'startedAt' | 'finishedAt'>): string | null {
    if (!workout.startedAt || !workout.finishedAt) return null
    const start = new Date(workout.startedAt).getTime()
    const end = new Date(workout.finishedAt).getTime()
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null
    return [workout.id, shortcutDate(start - MARGIN_MS), shortcutDate(end + MARGIN_MS)].join('\n')
}

export function shortcutUrl(workout: Pick<Workout, 'id' | 'startedAt' | 'finishedAt'>, name = loadShortcutName()): string | null {
    const input = shortcutInput(workout)
    if (!input) return null
    return `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${encodeURIComponent(input)}`
}

type RawRecord = Partial<WatchData> & { workoutId?: string }

function num(v: unknown): number | undefined {
    return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}

export function toWatchData(raw: RawRecord): WatchData | null {
    const hr = Array.isArray(raw.hr) ? raw.hr.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)) : []
    const data: WatchData = {
        hrSamples: num(raw.hrSamples) ?? hr.length,
        receivedAt: typeof raw.receivedAt === 'string' ? raw.receivedAt : new Date().toISOString(),
    }
    if (num(raw.avgHr) != null) data.avgHr = num(raw.avgHr)
    if (num(raw.maxHr) != null) data.maxHr = num(raw.maxHr)
    if (num(raw.minHr) != null) data.minHr = num(raw.minHr)
    if (hr.length) data.hr = hr.slice(0, 200)
    if (num(raw.kcal) != null) data.kcal = num(raw.kcal)
    if (data.avgHr == null && data.kcal == null) return null
    return data
}

export type WatchFetch = { ok: true; data: WatchData | null } | { ok: false; message: string }

/** Забрать с Pi данные часов для тренировки и сохранить в неё. */
export async function syncWatchData(workoutId: string): Promise<WatchFetch> {
    const { baseUrl, token } = loadSettings()
    if (!token) return { ok: false, message: 'Укажи токен бэкапа в настройках' }
    try {
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/watch?id=${encodeURIComponent(workoutId)}`, {
            headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) return { ok: false, message: await httpErrorMessage(res) }
        const body = (await res.json()) as { records?: Record<string, RawRecord> }
        const raw = body.records?.[workoutId]
        const data = raw ? toWatchData(raw) : null
        if (data) {
            const updated = await db.workouts.update(workoutId, { watch: data })
            if (!updated) return { ok: false, message: 'Тренировка не найдена' }
        }
        return { ok: true, data }
    } catch (e) {
        return { ok: false, message: networkErrorMessage(e) }
    }
}

/** Мало точек пульса — на часах не была запущена тренировка. */
export function isSparse(data: WatchData, durationSec: number | null): boolean {
    if (!data.hrSamples || !durationSec) return false
    return durationSec > 15 * 60 && data.hrSamples < durationSec / 120
}
