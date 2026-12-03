import { db, nowIso, type LocalSnapshot } from './db'
import type { BackupPayload, Exercise, Template, Workout } from './types'
import { loadSettings, networkErrorMessage } from './utils'

/** Секции, которыми владеет только iOS-приложение. Веб их не редактирует, но обязан сохранять. */
export const FOREIGN_SECTION_KEYS = [
    'financeAccounts',
    'financeTransactions',
    'habits',
    'habitEntries',
    'todos',
    'weeklyGoals',
    'bodyProfiles',
    'mealEntries',
] as const

const OWN_KEYS = new Set(['version', 'exportedAt', 'exercises', 'workouts', 'templates'])
const FOREIGN_META_KEY = 'foreignSections'
const LAST_REMOTE_META_KEY = 'lastRemoteCounts'
const MAX_SNAPSHOTS = 3

export class BackupFormatError extends Error {
    constructor(message: string) {
        super(message)
        this.name = 'BackupFormatError'
    }
}

export interface ParsedBackup {
    exercises: Exercise[]
    workouts: Workout[]
    templates: Template[]
    foreign: Record<string, unknown>
}

export interface BackupCounts {
    exercises: number
    workouts: number
    templates: number
}

const NOT_A_BACKUP = 'Это не файл бэкапа WorkoutSadu'

function isObject(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function requireArray(root: Record<string, unknown>, key: string): unknown[] {
    const v = root[key]
    if (v === undefined) return []
    if (!Array.isArray(v)) throw new BackupFormatError(`${NOT_A_BACKUP}: поле «${key}» должно быть массивом`)
    return v
}

function requireId(item: unknown, where: string): Record<string, unknown> {
    if (!isObject(item) || typeof item.id !== 'string' || !item.id) {
        throw new BackupFormatError(`${NOT_A_BACKUP}: у элемента «${where}» нет id`)
    }
    return item
}

export function parseBackupPayload(raw: unknown): ParsedBackup {
    if (!isObject(raw)) throw new BackupFormatError(NOT_A_BACKUP)
    if (typeof raw.version !== 'number') throw new BackupFormatError(`${NOT_A_BACKUP}: нет поля version`)

    const exercises = requireArray(raw, 'exercises').map((e) => {
        const ex = requireId(e, 'exercises')
        if (typeof ex.name !== 'string') throw new BackupFormatError(`${NOT_A_BACKUP}: упражнение без названия`)
        return ex as unknown as Exercise
    })

    const workouts = requireArray(raw, 'workouts').map((w) => {
        const wo = requireId(w, 'workouts')
        if (typeof wo.date !== 'string') throw new BackupFormatError(`${NOT_A_BACKUP}: тренировка без даты`)
        const exs = Array.isArray(wo.exercises) ? wo.exercises : []
        for (const we of exs) {
            const item = requireId(we, 'workouts.exercises')
            const sets = Array.isArray(item.sets) ? item.sets : []
            for (const s of sets) {
                const set = requireId(s, 'sets')
                if (typeof set.reps !== 'number' || typeof set.weight !== 'number') {
                    throw new BackupFormatError(`${NOT_A_BACKUP}: у сета нет reps/weight`)
                }
            }
            item.sets = sets
        }
        wo.exercises = exs
        if (typeof wo.name !== 'string') wo.name = ''
        return wo as unknown as Workout
    })

    const templates = requireArray(raw, 'templates').map((t) => {
        const tp = requireId(t, 'templates')
        if (!Array.isArray(tp.exercises)) tp.exercises = []
        return tp as unknown as Template
    })

    const foreign: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(raw)) {
        if (!OWN_KEYS.has(key)) foreign[key] = value
    }

    return { exercises, workouts, templates, foreign }
}

function hasData(value: unknown): boolean {
    if (Array.isArray(value)) return value.length > 0
    return value !== undefined && value !== null
}

async function loadForeignSections(): Promise<Record<string, unknown>> {
    const entry = await db.meta.get(FOREIGN_META_KEY)
    return isObject(entry?.value) ? (entry!.value as Record<string, unknown>) : {}
}

/**
 * Обновляем только непустые чужие секции: веб-бэкап (где они пустые) не должен
 * затирать данные iOS, полученные раньше.
 */
async function storeForeignSections(incoming: Record<string, unknown>) {
    const current = await loadForeignSections()
    let changed = false
    for (const [key, value] of Object.entries(incoming)) {
        if (hasData(value)) {
            current[key] = value
            changed = true
        }
    }
    if (changed) await db.meta.put({ key: FOREIGN_META_KEY, value: current })
}

export async function localCounts(): Promise<BackupCounts> {
    const [exercises, workouts, templates] = await Promise.all([
        db.exercises.count(),
        db.workouts.count(),
        db.templates.count(),
    ])
    return { exercises, workouts, templates }
}

export async function buildBackupPayload(): Promise<BackupPayload> {
    const [exercises, workouts, templates, foreign] = await Promise.all([
        db.exercises.toArray(),
        db.workouts.toArray(),
        db.templates.toArray(),
        loadForeignSections(),
    ])
    const sections: Record<string, unknown> = {}
    for (const key of FOREIGN_SECTION_KEYS) sections[key] = []
    Object.assign(sections, foreign)
    return {
        ...(sections as Omit<BackupPayload, 'version' | 'exportedAt' | 'exercises' | 'workouts' | 'templates'>),
        version: 1,
        exportedAt: nowIso(),
        exercises,
        workouts,
        templates,
    }
}

export async function createLocalSnapshot(reason: string) {
    const [exercises, workouts, templates] = await Promise.all([
        db.exercises.toArray(),
        db.workouts.toArray(),
        db.templates.toArray(),
    ])
    if (!exercises.length && !workouts.length && !templates.length) return
    await db.snapshots.add({ createdAt: nowIso(), reason, exercises, workouts, templates })
    const all = await db.snapshots.orderBy('createdAt').primaryKeys()
    const extra = all.length - MAX_SNAPSHOTS
    if (extra > 0) await db.snapshots.bulkDelete(all.slice(0, extra))
}

export async function latestSnapshot(): Promise<LocalSnapshot | undefined> {
    return db.snapshots.orderBy('createdAt').last()
}

export async function restoreSnapshot(id: number): Promise<BackupCounts> {
    const snap = await db.snapshots.get(id)
    if (!snap) throw new Error('Снимок не найден')
    await db.transaction('rw', db.exercises, db.workouts, db.templates, async () => {
        await Promise.all([db.exercises.clear(), db.workouts.clear(), db.templates.clear()])
        await db.exercises.bulkPut(snap.exercises)
        await db.workouts.bulkPut(snap.workouts)
        await db.templates.bulkPut(snap.templates)
    })
    await db.snapshots.delete(id)
    return { exercises: snap.exercises.length, workouts: snap.workouts.length, templates: snap.templates.length }
}

export async function applyBackupPayload(raw: unknown, mode: 'replace' | 'merge' = 'replace'): Promise<BackupCounts> {
    const { exercises, workouts, templates, foreign } = parseBackupPayload(raw)

    if (!exercises.length && !workouts.length && !templates.length) {
        throw new BackupFormatError('В бэкапе нет тренировок, упражнений и шаблонов — ничего не изменено')
    }

    if (mode === 'replace') await createLocalSnapshot('Перед восстановлением')

    await db.transaction('rw', db.exercises, db.workouts, db.templates, async () => {
        if (mode === 'replace') {
            await Promise.all([db.exercises.clear(), db.workouts.clear(), db.templates.clear()])
        }
        if (exercises.length) await db.exercises.bulkPut(exercises)
        if (workouts.length) await db.workouts.bulkPut(workouts)
        if (templates.length) await db.templates.bulkPut(templates)
    })
    await storeForeignSections(foreign)

    return { exercises: exercises.length, workouts: workouts.length, templates: templates.length }
}

export async function downloadBackupFile() {
    const payload = await buildBackupPayload()
    const json = JSON.stringify(payload, null, 2)
    const filename = `workoutsadu-backup-${new Date().toISOString().slice(0, 10)}.json`
    const file = new File([json], filename, { type: 'application/json' })

    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean }
    const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches
    if (isStandalone && nav.canShare?.({ files: [file] })) {
        try {
            await nav.share({ files: [file], title: filename })
            return
        } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') return
        }
    }

    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export async function readBackupFile(file: File): Promise<unknown> {
    try {
        return JSON.parse(await file.text())
    } catch {
        throw new BackupFormatError(`${NOT_A_BACKUP}: файл не является JSON`)
    }
}

function authHeaders(token: string): HeadersInit {
    return {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
    }
}

function checkSettings(): { baseUrl: string; token: string } | { error: string } {
    const { baseUrl, token } = loadSettings()
    if (!token) return { error: 'Укажи токен бэкапа в настройках' }
    if (baseUrl.startsWith('http://')) {
        return { error: 'Нужен HTTPS URL (например, https://<pi>.ts.net:8443/wsbackup), не http://…' }
    }
    return { baseUrl: baseUrl.replace(/\/$/, ''), token }
}

export type UploadPreflight = { ok: true; warning?: string } | { ok: false; message: string }

/** Проверка перед выгрузкой: пустая база не должна затирать бэкап на Pi. */
export async function uploadPreflight(): Promise<UploadPreflight> {
    const counts = await localCounts()
    if (!counts.workouts && !counts.exercises && !counts.templates) {
        return {
            ok: false,
            message: 'В браузере нет данных — выгрузка затёрла бы бэкап на Pi. Сначала «Восстановить с Pi».',
        }
    }
    const last = (await db.meta.get(LAST_REMOTE_META_KEY))?.value as BackupCounts | undefined
    if (last && counts.workouts < last.workouts) {
        return {
            ok: true,
            warning: `В браузере ${counts.workouts} тренировок, а в последнем бэкапе с Pi было ${last.workouts}. Всё равно перезаписать бэкап на Pi?`,
        }
    }
    return { ok: true }
}

/** Понятное сообщение по HTTP-ответу сервера бэкапа. */
export async function httpErrorMessage(res: Response): Promise<string> {
    if (res.status === 401) return 'Неверный токен бэкапа. Проверь его в настройках (тот же, что BACKUP_TOKEN на Pi).'
    if (res.status === 429) {
        const wait = Number(res.headers.get('Retry-After'))
        const minutes = Number.isFinite(wait) && wait > 0 ? Math.ceil(wait / 60) : 15
        return `Слишком много попыток. Pi временно блокирует запросы, попробуй через ${minutes} мин.`
    }
    if (res.status === 502 || res.status === 503 || res.status === 504) {
        return 'Pi не отвечает: контейнер бэкапа не запущен или Pi перезагружается.'
    }
    let text = ''
    try {
        text = await res.text()
        const parsed: unknown = JSON.parse(text)
        if (parsed && typeof parsed === 'object' && 'error' in parsed && typeof parsed.error === 'string') {
            text = parsed.error
        }
    } catch {
        // не JSON — показываем как есть
    }
    return `Ошибка ${res.status}: ${text.slice(0, 200) || res.statusText}`
}

export async function uploadToPi(): Promise<{ ok: boolean; message: string }> {
    const settings = checkSettings()
    if ('error' in settings) return { ok: false, message: settings.error }
    const pre = await uploadPreflight()
    if (!pre.ok) return { ok: false, message: pre.message }
    try {
        const payload = await buildBackupPayload()
        const res = await fetch(`${settings.baseUrl}/backup`, {
            method: 'POST',
            headers: authHeaders(settings.token),
            body: JSON.stringify(payload),
        })
        if (!res.ok) return { ok: false, message: await httpErrorMessage(res) }
        await db.meta.put({
            key: LAST_REMOTE_META_KEY,
            value: {
                exercises: payload.exercises.length,
                workouts: payload.workouts.length,
                templates: payload.templates.length,
            } satisfies BackupCounts,
        })
        return { ok: true, message: 'Бэкап сохранён на Pi' }
    } catch (e) {
        return { ok: false, message: networkErrorMessage(e) }
    }
}

export async function fetchFromPi(): Promise<{ ok: true; payload: unknown; counts: BackupCounts } | { ok: false; message: string }> {
    const settings = checkSettings()
    if ('error' in settings) return { ok: false, message: settings.error }
    try {
        const res = await fetch(`${settings.baseUrl}/latest`, {
            headers: { Authorization: `Bearer ${settings.token}` },
        })
        if (!res.ok) return { ok: false, message: await httpErrorMessage(res) }
        const payload: unknown = await res.json()
        const parsed = parseBackupPayload(payload)
        return {
            ok: true,
            payload,
            counts: {
                exercises: parsed.exercises.length,
                workouts: parsed.workouts.length,
                templates: parsed.templates.length,
            },
        }
    } catch (e) {
        if (e instanceof BackupFormatError) return { ok: false, message: e.message }
        return { ok: false, message: networkErrorMessage(e) }
    }
}

export async function restorePayload(payload: unknown): Promise<{ ok: boolean; message: string }> {
    try {
        const counts = await applyBackupPayload(payload, 'replace')
        await db.meta.put({ key: LAST_REMOTE_META_KEY, value: counts })
        return {
            ok: true,
            message: `Восстановлено: ${counts.workouts} тренировок, ${counts.exercises} упражнений, ${counts.templates} шаблонов`,
        }
    } catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : String(e) }
    }
}

const AUTO_KEY = 'backup.auto'
const LAST_RESULT_KEY = 'backup.lastResult'

export interface BackupResultRecord {
    at: string
    ok: boolean
    message: string
    auto: boolean
}

export function isAutoBackupEnabled(): boolean {
    return globalThis.localStorage?.getItem(AUTO_KEY) === '1'
}

export function setAutoBackupEnabled(on: boolean) {
    localStorage.setItem(AUTO_KEY, on ? '1' : '0')
}

export function loadLastBackupResult(): BackupResultRecord | null {
    try {
        const raw = globalThis.localStorage?.getItem(LAST_RESULT_KEY)
        return raw ? (JSON.parse(raw) as BackupResultRecord) : null
    } catch {
        return null
    }
}

export function recordBackupResult(ok: boolean, message: string, auto: boolean) {
    try {
        localStorage.setItem(LAST_RESULT_KEY, JSON.stringify({ at: nowIso(), ok, message, auto } satisfies BackupResultRecord))
    } catch {
        /* ignore */
    }
}

/**
 * Тихий бэкап после завершения тренировки. Ничего не отправляет, если есть
 * хоть какие-то сомнения (пустая база или тренировок меньше, чем на Pi).
 */
export async function autoBackupAfterFinish(): Promise<void> {
    if (!isAutoBackupEnabled()) return
    if (!loadSettings().token) return
    const pre = await uploadPreflight()
    if (!pre.ok || pre.warning) {
        recordBackupResult(false, `Автобэкап пропущен: ${pre.ok ? pre.warning : pre.message}`, true)
        return
    }
    const res = await uploadToPi()
    recordBackupResult(res.ok, res.message, true)
}
