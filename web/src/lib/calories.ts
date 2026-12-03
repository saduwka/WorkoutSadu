import type { Exercise, Workout } from './types'

function met(bodyPart: string): number {
    if (bodyPart === 'Кардио') return 7
    if (bodyPart === 'Ноги') return 6
    return 5
}

export function burnedCalories(
    workout: Workout,
    exerciseMap: Map<string, Exercise>,
    weightKg = 70,
): number {
    if (!workout.startedAt || !workout.finishedAt || weightKg <= 0) return 0
    const hours =
        (new Date(workout.finishedAt).getTime() - new Date(workout.startedAt).getTime()) / 3_600_000
    if (hours <= 0 || workout.exercises.length === 0) return 0
    const avgMet =
        workout.exercises.reduce((sum, we) => {
            const part = exerciseMap.get(we.exerciseId)?.bodyPart ?? ''
            return sum + met(part)
        }, 0) / workout.exercises.length
    return Math.round(avgMet * weightKg * hours)
}

/** Калории тренировки: с Apple Watch, если есть, иначе оценка по MET. */
export function workoutCalories(
    workout: Workout,
    exerciseMap: Map<string, Exercise>,
    weightKg = 70,
): { kcal: number; fromWatch: boolean } {
    const watch = workout.watch?.kcal
    if (typeof watch === 'number' && watch > 0) return { kcal: Math.round(watch), fromWatch: true }
    return { kcal: burnedCalories(workout, exerciseMap, weightKg), fromWatch: false }
}
