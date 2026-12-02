import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { createEmptyWorkout, discardIfEmptyDraft, mutateWorkout, purgeEmptyDrafts } from '../workouts'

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
