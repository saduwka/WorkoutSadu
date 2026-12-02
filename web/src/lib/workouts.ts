import { db, newId, nowIso } from './db'
import type { Exercise, Template, Workout, WorkoutExercise, WorkoutSet } from './types'

/**
 * Атомарно изменяет тренировку: чтение и запись в одной rw-транзакции,
 * поэтому быстрые последовательные правки не затирают друг друга.
 */
export async function mutateWorkout(id: string, mutator: (w: Workout) => void): Promise<Workout | undefined> {
    return db.transaction('rw', db.workouts, async () => {
        const current = await db.workouts.get(id)
        if (!current) return undefined
        mutator(current)
        await db.workouts.put(current)
        return current
    })
}

export function isEmptyDraft(w: Workout): boolean {
    return !w.startedAt && !w.finishedAt && w.exercises.length === 0 && !w.name.trim()
}

/** Удаляет черновик, если в нём ничего нет (созданный «+» и сразу закрытый). */
export async function discardIfEmptyDraft(id: string): Promise<void> {
    await db.transaction('rw', db.workouts, async () => {
        const w = await db.workouts.get(id)
        if (w && isEmptyDraft(w)) await db.workouts.delete(id)
    })
}

export async function purgeEmptyDrafts(exceptId?: string): Promise<void> {
    const drafts = await db.workouts.filter((w) => w.id !== exceptId && isEmptyDraft(w)).primaryKeys()
    if (drafts.length) await db.workouts.bulkDelete(drafts)
}

export async function createEmptyWorkout(): Promise<string> {
    const id = newId()
    const workout: Workout = {
        id,
        name: '',
        date: nowIso(),
        startedAt: null,
        finishedAt: null,
        exercises: [],
    }
    await db.workouts.put(workout)
    return id
}

export async function startWorkoutFromTemplate(template: Template): Promise<string> {
    const exerciseIds: Record<string, string> = {}
    const allExercises = await db.exercises.toArray()

    for (const te of template.exercises) {
        let found = allExercises.find(
            (e) => e.name.toLowerCase() === te.exerciseName.toLowerCase() && e.bodyPart === te.bodyPart,
        )
        if (!found) {
            found = {
                id: newId(),
                name: te.exerciseName,
                bodyPart: te.bodyPart,
                gifURL: null,
            }
            await db.exercises.put(found)
            allExercises.push(found)
        }
        exerciseIds[te.id] = found.id
    }

    const workoutExercises: WorkoutExercise[] = template.exercises
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((te, index) => {
            const sets: WorkoutSet[] = Array.from({ length: Math.max(1, te.defaultSets) }, (_, i) => ({
                id: newId(),
                order: i + 1,
                reps: te.defaultReps,
                weight: te.defaultWeight,
                isCompleted: false,
                completedAt: null,
            }))
            return {
                id: newId(),
                order: index,
                exerciseId: exerciseIds[te.id],
                timerSeconds: te.timerSeconds ?? null,
                sets,
            }
        })

    const id = newId()
    const workout: Workout = {
        id,
        name: template.name,
        date: nowIso(),
        startedAt: null,
        finishedAt: null,
        exercises: workoutExercises,
    }
    await db.workouts.put(workout)
    return id
}

export async function saveWorkoutAsTemplate(workout: Workout, exerciseMap: Map<string, Exercise>) {
    const template: Template = {
        id: newId(),
        name: workout.name || 'Шаблон',
        createdAt: nowIso(),
        exercises: workout.exercises
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((we, index) => {
                const ex = exerciseMap.get(we.exerciseId)
                const first = we.sets[0]
                return {
                    id: newId(),
                    order: index,
                    exerciseName: ex?.name ?? 'Упражнение',
                    bodyPart: ex?.bodyPart ?? 'Грудь',
                    defaultSets: Math.max(1, we.sets.length),
                    defaultReps: first?.reps ?? 10,
                    defaultWeight: first?.weight ?? 0,
                    timerSeconds: we.timerSeconds ?? null,
                }
            }),
    }
    await db.templates.put(template)
    return template.id
}

export async function ensureExercise(name: string, bodyPart: string): Promise<Exercise> {
    const existing = await db.exercises
        .filter((e) => e.name.toLowerCase() === name.trim().toLowerCase() && e.bodyPart === bodyPart)
        .first()
    if (existing) return existing
    const exercise: Exercise = {
        id: newId(),
        name: name.trim(),
        bodyPart,
        gifURL: null,
    }
    await db.exercises.put(exercise)
    return exercise
}

/**
 * Правка времени завершённой тренировки (как EditWorkoutTimeSheet в iOS):
 * date приравнивается к началу. Возвращает false, если конец раньше начала.
 */
export async function updateWorkoutTimes(id: string, startedAt: string, finishedAt: string): Promise<boolean> {
    if (new Date(finishedAt).getTime() < new Date(startedAt).getTime()) return false
    await mutateWorkout(id, (w) => {
        w.startedAt = startedAt
        w.finishedAt = finishedAt
        w.date = startedAt
    })
    return true
}
