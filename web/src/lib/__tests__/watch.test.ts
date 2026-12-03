import { describe, expect, it } from 'vitest'
import { workoutCalories } from '../calories'
import { isSparse, shortcutDate, shortcutInput, shortcutUrl, toWatchData } from '../watch'
import type { Workout } from '../types'

const w: Workout = {
    id: 'w-1',
    name: 'Грудь',
    date: '2026-12-03T09:00:00.000Z',
    startedAt: new Date(2026, 11, 3, 14, 0).toISOString(),
    finishedAt: new Date(2026, 11, 3, 15, 5).toISOString(),
    exercises: [],
}

describe('watch shortcut', () => {
    it('локальная дата без секунд', () => {
        expect(shortcutDate(new Date(2026, 0, 5, 7, 3, 59).getTime())).toBe('2026-01-05 07:03')
    })
    it('вход команды с запасом 2 мин', () => {
        expect(shortcutInput(w)).toBe('w-1\n2026-12-03 13:58\n2026-12-03 15:07')
    })
    it('без времени или с концом раньше начала — null', () => {
        expect(shortcutInput({ ...w, finishedAt: null })).toBeNull()
        expect(shortcutInput({ ...w, finishedAt: w.startedAt })).toBeNull()
    })
    it('URL с кодированием имени и текста', () => {
        expect(shortcutUrl(w, 'WorkoutSadu Watch')).toBe(
            'shortcuts://run-shortcut?name=WorkoutSadu%20Watch&input=text&text=w-1%0A2026-12-03%2013%3A58%0A2026-12-03%2015%3A07',
        )
    })
})

describe('toWatchData', () => {
    it('берёт только числа', () => {
        const d = toWatchData({ avgHr: 120, maxHr: 150, hr: [100, 'x' as unknown as number, 140], hrSamples: 3, kcal: 300, receivedAt: 'r' })
        expect(d).toEqual({ avgHr: 120, maxHr: 150, hr: [100, 140], hrSamples: 3, kcal: 300, receivedAt: 'r' })
    })
    it('пустая запись — null', () => {
        expect(toWatchData({ hrSamples: 0 })).toBeNull()
    })
    it('редкие точки', () => {
        expect(isSparse({ hrSamples: 10, receivedAt: '' }, 3600)).toBe(true)
        expect(isSparse({ hrSamples: 600, receivedAt: '' }, 3600)).toBe(false)
    })
})

describe('workoutCalories', () => {
    it('калории часов важнее оценки', () => {
        const m = new Map()
        expect(workoutCalories({ ...w, watch: { kcal: 412.4, hrSamples: 0, receivedAt: '' } }, m, 80)).toEqual({ kcal: 412, fromWatch: true })
        expect(workoutCalories(w, m, 80).fromWatch).toBe(false)
    })
})
