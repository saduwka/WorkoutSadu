import { describe, expect, it } from 'vitest'
import { checkPR } from '../pr'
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
