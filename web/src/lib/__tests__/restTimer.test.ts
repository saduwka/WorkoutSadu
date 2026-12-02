import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RestTimerStore } from '../restTimer'

describe('RestTimerStore', () => {
    let now = 0
    beforeEach(() => {
        vi.useFakeTimers()
        now = 1_000_000
    })
    afterEach(() => vi.useRealTimers())

    it('returns a stable snapshot between changes (useSyncExternalStore contract)', () => {
        const t = new RestTimerStore({ now: () => now })
        const a = t.getSnapshot()
        expect(t.getSnapshot()).toBe(a)
        t.start(90, 'we')
        const b = t.getSnapshot()
        expect(b).not.toBe(a)
        expect(t.getSnapshot()).toBe(b)
        expect(b.timeString).toBe('1:30')
    })

    it('counts by wall clock, so a frozen tab shows the right time after resume', () => {
        const t = new RestTimerStore({ now: () => now })
        t.start(90, 'we')
        now += 60_000
        t.tick()
        expect(t.getSnapshot().remaining).toBe(30)
        now += 31_000
        t.tick()
        const s = t.getSnapshot()
        expect(s.isRunning).toBe(false)
        expect(s.alerting).toBe(true)
    })

    it('adjust and stop', () => {
        const t = new RestTimerStore({ now: () => now })
        t.start(60, 'we')
        t.adjust(15)
        expect(t.getSnapshot().remaining).toBe(75)
        t.stop()
        expect(t.getSnapshot().exerciseId).toBeNull()
    })
})
