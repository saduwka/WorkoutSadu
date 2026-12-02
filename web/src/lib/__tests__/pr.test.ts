import { describe, expect, it } from 'vitest'
import { bestWeight, checkPR, setVolume, weightHistory, workingWeight } from '../pr'
import { workoutVolume } from '../utils'
import { greetingFor, welcomeDate } from '../welcome'
import type { Workout } from '../types'

const w = (id: string, weight: number): Workout => ({
    id,
    name: '',
    date: '2026-12-01T10:00:00Z',
    exercises: [{ id: `we-${id}`, order: 0, exerciseId: 'ex', sets: [{ id: `s-${id}`, order: 1, reps: 5, weight, isCompleted: true }] }],
})

describe('checkPR', () => {
    const set = { id: 'new', order: 1, reps: 5, weight: 100, isCompleted: true }
    it('no PR banner for the very first set of an exercise', () => {
        expect(checkPR(set, 'ex', [])).toBeNull()
    })
    it('detects weight PR against history', () => {
        expect(checkPR(set, 'ex', [w('a', 90)])?.types).toContain('weight')
    })
    it('no PR when below history', () => {
        expect(checkPR(set, 'ex', [w('a', 110)])).toBeNull()
    })
})

describe('assisted (negative) weight', () => {
    const mk = (id: string, sets: { id: string; weight: number; reps: number }[], date = '2026-01-01'): Workout =>
        ({
            id,
            name: 'A',
            date,
            startedAt: date,
            finishedAt: date,
            exercises: [{ id: `we-${id}`, exerciseId: 'pull', order: 0, sets: sets.map((s, i) => ({ ...s, order: i + 1, isCompleted: true })) }],
        }) as unknown as Workout

    it('less assistance is a weight PR, assisted sets add no volume', () => {
        const hist = [mk('w1', [{ id: 's1', weight: -30, reps: 8 }])]
        const set = { id: 's2', weight: -20, reps: 8, order: 1, isCompleted: true } as Workout['exercises'][number]['sets'][number]
        const pr = checkPR(set, 'pull', hist)
        expect(pr?.types).toEqual(['weight'])
        expect(pr?.newMaxWeight).toBe(-20)
        expect(setVolume(set)).toBe(0)
        expect(workoutVolume(mk('w2', [{ id: 'a', weight: -20, reps: 8 }, { id: 'b', weight: 10, reps: 5 }]))).toBe(50)
    })

    it('best and working weight handle assisted-only history', () => {
        const hist = [mk('w1', [{ id: 's1', weight: -30, reps: 8 }, { id: 's2', weight: -25, reps: 6 }])]
        expect(bestWeight('pull', hist)).toBe(-25)
        expect(workingWeight('pull', hist)).toEqual({ weight: -27.5, reps: 7 })
        expect(weightHistory('pull', hist)).toEqual([{ date: '2026-01-01', weight: -25 }])
    })
})

describe('welcome', () => {
    it('greets by hour like iOS', () => {
        expect(greetingFor(6)).toBe('Доброе утро')
        expect(greetingFor(13)).toBe('Добрый день')
        expect(greetingFor(20)).toBe('Добрый вечер')
        expect(greetingFor(2)).toBe('Доброй ночи')
        expect(welcomeDate(new Date(2026, 11, 2))).toBe('Среда, 2 Декабря')
    })
})
