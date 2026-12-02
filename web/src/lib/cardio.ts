import type { WorkoutExercise } from './types'

export function cardioSummary(we: WorkoutExercise): string {
    const parts: string[] = []
    if (we.cardioTimeSeconds) parts.push(`${Math.round(we.cardioTimeSeconds / 60)} мин`)
    if (we.distance) parts.push(`${Number(we.distance.toFixed(2))} км`)
    if (we.cardioHeartRateBpm) parts.push(`${we.cardioHeartRateBpm} уд/мин`)
    if (we.cardioSteps) parts.push(`${we.cardioSteps} шагов`)
    return parts.join(' · ')
}
