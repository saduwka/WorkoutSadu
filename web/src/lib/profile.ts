import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'

export const DEFAULT_BODY_WEIGHT = 70
const OVERRIDE_KEY = 'profile.weightKg'
const NAME_KEY = 'profile.displayName'

/** Имя для экрана приветствия (как userDisplayName в iOS). */
export function loadDisplayName(): string {
    return (globalThis.localStorage?.getItem(NAME_KEY) ?? '').trim()
}

export function saveDisplayName(name: string) {
    const v = name.trim()
    if (v) localStorage.setItem(NAME_KEY, v)
    else localStorage.removeItem(NAME_KEY)
}

export function loadBodyWeightOverride(): number | null {
    const raw = globalThis.localStorage?.getItem(OVERRIDE_KEY)
    const n = raw ? Number(raw) : NaN
    return Number.isFinite(n) && n > 0 ? n : null
}

export function saveBodyWeightOverride(value: number | null) {
    if (value && value > 0) localStorage.setItem(OVERRIDE_KEY, String(value))
    else localStorage.removeItem(OVERRIDE_KEY)
}

/** Последний вес из профиля iOS (секция bodyProfiles бэкапа). */
export function weightFromForeign(foreign: unknown): number | null {
    if (!foreign || typeof foreign !== 'object') return null
    const profiles = (foreign as { bodyProfiles?: unknown }).bodyProfiles
    if (!Array.isArray(profiles)) return null
    const valid = profiles
        .filter((p): p is { weight: number; updatedAt?: string } => typeof p?.weight === 'number' && p.weight > 0)
        .sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')))
    return valid[0]?.weight ?? null
}

export function useIosBodyWeight(): number | null {
    return useLiveQuery(async () => weightFromForeign((await db.meta.get('foreignSections'))?.value), []) ?? null
}

export function useBodyWeight(): number {
    const ios = useIosBodyWeight()
    return loadBodyWeightOverride() ?? ios ?? DEFAULT_BODY_WEIGHT
}
