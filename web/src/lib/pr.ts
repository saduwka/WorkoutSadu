import type { Workout, WorkoutSet } from './types'

export type PRType = 'weight' | 'volume'

export interface PRResult {
    types: PRType[]
    newMaxWeight?: number
    newMaxVolume?: number
}

function historicalSets(
    workouts: Workout[],
    exerciseId: string,
    excludeSetId?: string,
): WorkoutSet[] {
    return workouts.flatMap((w) =>
        w.exercises
            .filter((we) => we.exerciseId === exerciseId)
            .flatMap((we) => we.sets)
            .filter((s) => s.isCompleted && s.id !== excludeSetId),
    )
}

export function checkPR(
    set: WorkoutSet,
    exerciseId: string,
    workouts: Workout[],
): PRResult | null {
    if (!set.isCompleted || set.weight === 0) return null
    const hist = historicalSets(workouts, exerciseId, set.id)
    if (!hist.length) return null
    const prevMaxWeight = hist.reduce((m, s) => Math.max(m, s.weight), 0)
    const prevMaxVolume = hist.reduce((m, s) => Math.max(m, s.weight * s.reps), 0)
    const currentVolume = set.weight * set.reps
    const types: PRType[] = []
    let newMaxWeight: number | undefined
    let newMaxVolume: number | undefined
    if (set.weight > prevMaxWeight) {
        types.push('weight')
        newMaxWeight = set.weight
    }
    if (currentVolume > prevMaxVolume) {
        types.push('volume')
        newMaxVolume = currentVolume
    }
    return types.length ? { types, newMaxWeight, newMaxVolume } : null
}

export function bestWeight(exerciseId: string, workouts: Workout[]): number | null {
    const hist = historicalSets(workouts, exerciseId)
    if (!hist.length) return null
    return hist.reduce((m, s) => Math.max(m, s.weight), 0)
}

export function workingWeight(
    exerciseId: string,
    workouts: Workout[],
): { weight: number; reps: number } | null {
    const sessions = workouts
        .map((w) => {
            const we = w.exercises.find((e) => e.exerciseId === exerciseId)
            if (!we) return null
            const completed = we.sets.filter((s) => s.isCompleted && s.weight > 0)
            if (!completed.length) return null
            return { date: w.date, sets: completed }
        })
        .filter(Boolean) as { date: string; sets: WorkoutSet[] }[]

    sessions.sort((a, b) => b.date.localeCompare(a.date))
    const last = sessions.slice(0, 5)
    if (!last.length) return null

    const points: { weight: number; reps: number }[] = []
    for (const s of last) {
        const max = s.sets.reduce((m, x) => Math.max(m, x.weight), 0)
        const working = s.sets.filter((x) => x.weight >= max * 0.7)
        for (const x of working) points.push({ weight: x.weight, reps: x.reps })
    }
    if (!points.length) return null
    const weight = points.reduce((s, p) => s + p.weight, 0) / points.length
    const reps = Math.round(points.reduce((s, p) => s + p.reps, 0) / points.length)
    return { weight: Math.round(weight * 10) / 10, reps }
}

export function weightHistory(
    exerciseId: string,
    workouts: Workout[],
): { date: string; weight: number }[] {
    const points: { date: string; weight: number }[] = []
    for (const w of workouts) {
        for (const we of w.exercises) {
            if (we.exerciseId !== exerciseId) continue
            const max = we.sets.filter((s) => s.isCompleted).reduce((m, s) => Math.max(m, s.weight), 0)
            if (max > 0) points.push({ date: w.date, weight: max })
        }
    }
    return points.sort((a, b) => a.date.localeCompare(b.date))
}
