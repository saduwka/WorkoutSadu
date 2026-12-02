import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
    applyBackupPayload,
    BackupFormatError,
    buildBackupPayload,
    FOREIGN_SECTION_KEYS,
    parseBackupPayload,
    restoreSnapshot,
    uploadPreflight,
} from '../backup'
import { db } from '../db'

function iosPayload() {
    return {
        version: 1,
        exportedAt: '2026-12-01T22:00:00.000Z',
        exercises: [{ id: 'ex-1', name: 'Жим лёжа', bodyPart: 'Грудь', gifURL: null }],
        workouts: [
            {
                id: 'w-1',
                name: 'Грудь',
                date: '2026-12-01T10:00:00Z',
                startedAt: '2026-12-01T10:00:00Z',
                finishedAt: '2026-12-01T11:00:00Z',
                exercises: [
                    {
                        id: 'we-1',
                        order: 0,
                        exerciseId: 'ex-1',
                        timerSeconds: 90,
                        sets: [{ id: 's-1', order: 1, reps: 8, weight: 80, isCompleted: true, completedAt: null }],
                    },
                ],
            },
        ],
        templates: [],
        financeAccounts: [{ id: 'fa-1', name: 'Kaspi' }],
        financeTransactions: [{ id: 'ft-1', amount: 1000 }],
        habits: [{ id: 'h-1', name: 'Вода' }],
        habitEntries: [],
        todos: [{ id: 't-1', title: 'Купить' }],
        weeklyGoals: [],
        bodyProfiles: [{ id: 'bp-1', weightKg: 78 }],
        mealEntries: [],
    }
}

beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
})

describe('parseBackupPayload', () => {
    it.each([[[]], [{}], [null], ['str'], [{ version: 1, workouts: {} }]])('rejects %j', (raw) => {
        expect(() => parseBackupPayload(raw)).toThrow(BackupFormatError)
    })

    it('rejects iOS template export (array root)', () => {
        expect(() => parseBackupPayload([{ name: 'A', exercises: [] }])).toThrow(BackupFormatError)
    })

    it('accepts iOS backup and splits foreign sections', () => {
        const parsed = parseBackupPayload(iosPayload())
        expect(parsed.workouts).toHaveLength(1)
        expect(Object.keys(parsed.foreign).sort()).toEqual([...FOREIGN_SECTION_KEYS].sort())
    })
})

describe('applyBackupPayload', () => {
    it('does not wipe the database on an empty payload', async () => {
        await applyBackupPayload(iosPayload(), 'replace')
        await expect(applyBackupPayload({ version: 1 }, 'replace')).rejects.toThrow(BackupFormatError)
        expect(await db.workouts.count()).toBe(1)
    })

    it('round-trips iOS-only sections unchanged', async () => {
        const src = iosPayload()
        await applyBackupPayload(src, 'replace')
        const out = await buildBackupPayload()
        for (const key of FOREIGN_SECTION_KEYS) {
            expect(out[key]).toEqual(src[key])
        }
    })

    it('web export with empty iOS sections does not erase stored ones', async () => {
        await applyBackupPayload(iosPayload(), 'replace')
        const webExport = await buildBackupPayload()
        const blanked = { ...webExport, financeAccounts: [], habits: [] }
        await applyBackupPayload(blanked, 'replace')
        const out = await buildBackupPayload()
        expect(out.financeAccounts).toEqual(iosPayload().financeAccounts)
        expect(out.habits).toEqual(iosPayload().habits)
    })

    it('replace creates a snapshot that can be restored', async () => {
        await applyBackupPayload(iosPayload(), 'replace')
        const other = iosPayload()
        other.workouts[0].id = 'w-2'
        await applyBackupPayload(other, 'replace')
        expect((await db.workouts.toArray()).map((w) => w.id)).toEqual(['w-2'])
        const snap = await db.snapshots.orderBy('createdAt').last()
        await restoreSnapshot(snap!.id!)
        expect((await db.workouts.toArray()).map((w) => w.id)).toEqual(['w-1'])
    })

    it('merge keeps existing records', async () => {
        await applyBackupPayload(iosPayload(), 'replace')
        const other = iosPayload()
        other.workouts[0].id = 'w-2'
        await applyBackupPayload(other, 'merge')
        expect(await db.workouts.count()).toBe(2)
    })
})

describe('uploadPreflight', () => {
    it('blocks upload from an empty browser', async () => {
        const res = await uploadPreflight()
        expect(res.ok).toBe(false)
    })

    it('allows upload when data exists', async () => {
        await applyBackupPayload(iosPayload(), 'replace')
        expect((await uploadPreflight()).ok).toBe(true)
    })

    it('warns when local has fewer workouts than last known remote', async () => {
        await applyBackupPayload(iosPayload(), 'replace')
        await db.meta.put({ key: 'lastRemoteCounts', value: { workouts: 10, exercises: 1, templates: 0 } })
        const res = await uploadPreflight()
        expect(res.ok && res.warning).toBeTruthy()
    })
})
