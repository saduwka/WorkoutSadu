import { describe, expect, it } from 'vitest'
import { weightFromForeign } from '../profile'
import { cardioSummary } from '../cardio'
import type { WorkoutExercise } from '../types'

describe('weightFromForeign', () => {
    it('returns null for missing or malformed data', () => {
        expect(weightFromForeign(null)).toBeNull()
        expect(weightFromForeign({})).toBeNull()
        expect(weightFromForeign({ bodyProfiles: 'x' })).toBeNull()
        expect(weightFromForeign({ bodyProfiles: [{ weight: 0 }, { weight: 'a' }] })).toBeNull()
    })

    it('picks the most recently updated profile', () => {
        const foreign = {
            bodyProfiles: [
                { weight: 80, updatedAt: '2026-01-01T00:00:00Z' },
                { weight: 76.5, updatedAt: '2026-06-01T00:00:00Z' },
                { weight: 90 },
            ],
        }
        expect(weightFromForeign(foreign)).toBe(76.5)
    })
})

describe('cardioSummary', () => {
    it('formats filled cardio fields only', () => {
        const we = { cardioTimeSeconds: 1800, distance: 5.236, cardioHeartRateBpm: 145 } as WorkoutExercise
        expect(cardioSummary(we)).toBe('30 мин · 5.24 км · 145 уд/мин')
        expect(cardioSummary({} as WorkoutExercise)).toBe('')
    })
})
