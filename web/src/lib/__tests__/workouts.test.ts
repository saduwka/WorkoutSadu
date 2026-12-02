import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { createEmptyWorkout, discardIfEmptyDraft, mutateWorkout, purgeEmptyDrafts, updateWorkoutTimes } from '../workouts'
import { fromLocalInput, toLocalInput } from '../utils'
import type { Workout } from '../types'

beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
})

describe('mutateWorkout', () => {
    it('applies concurrent mutations without losing updates', async () => {
        const id = await createEmptyWorkout()
        await mutateWorkout(id, (w) => {
            w.exercises.push({
                id: 'we',
                order: 0,
                exerciseId: 'ex',
                sets: [{ id: 's', order: 1, reps: 10, weight: 0, isCompleted: false }],
            })
        })
        await Promise.all(
            Array.from({ length: 5 }, () =>
                mutateWorkout(id, (w) => {
                    w.exercises[0].sets[0].weight += 2.5
                }),
            ),
        )
        expect((await db.workouts.get(id))!.exercises[0].sets[0].weight).toBe(12.5)
    })
})

describe('empty drafts', () => {
    it('discards an untouched draft but keeps a named one', async () => {
        const a = await createEmptyWorkout()
        const b = await createEmptyWorkout()
        await mutateWorkout(b, (w) => {
            w.name = 'Ноги'
        })
        await discardIfEmptyDraft(a)
        await discardIfEmptyDraft(b)
        expect(await db.workouts.get(a)).toBeUndefined()
        expect(await db.workouts.get(b)).toBeDefined()
    })

    it('purgeEmptyDrafts keeps started workouts', async () => {
        const a = await createEmptyWorkout()
        const b = await createEmptyWorkout()
        await mutateWorkout(b, (w) => {
            w.startedAt = new Date().toISOString()
        })
        await purgeEmptyDrafts()
        expect(await db.workouts.count()).toBe(1)
        expect(await db.workouts.get(b)).toBeDefined()
        expect(await db.workouts.get(a)).toBeUndefined()
    })
})

describe('updateWorkoutTimes', () => {
    it('sets start/end and moves date to start; rejects end before start', async () => {
        const id = 'wt-1'
        await db.workouts.put({
            id,
            name: 'T',
            date: '2026-01-01T10:00:00.000Z',
            startedAt: '2026-01-01T10:00:00.000Z',
            finishedAt: '2026-01-01T11:00:00.000Z',
            exercises: [],
        } as unknown as Workout)
        expect(await updateWorkoutTimes(id, '2026-01-02T09:00:00.000Z', '2026-01-02T08:00:00.000Z')).toBe(false)
        expect((await db.workouts.get(id))?.startedAt).toBe('2026-01-01T10:00:00.000Z')
        expect(await updateWorkoutTimes(id, '2026-01-02T09:00:00.000Z', '2026-01-02T10:15:00.000Z')).toBe(true)
        const w = await db.workouts.get(id)
        expect(w?.date).toBe('2026-01-02T09:00:00.000Z')
        expect(w?.finishedAt).toBe('2026-01-02T10:15:00.000Z')
    })

    it('round-trips datetime-local values', () => {
        const iso = new Date(2026, 11, 2, 18, 5).toISOString()
        expect(toLocalInput(iso)).toBe('2026-12-02T18:05')
        expect(fromLocalInput('2026-12-02T18:05')).toBe(iso)
        expect(fromLocalInput('')).toBeNull()
    })
})
