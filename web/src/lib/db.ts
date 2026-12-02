import Dexie, { type EntityTable } from 'dexie'
import type { Exercise, Template, Workout } from './types'

export interface MetaEntry {
    key: string
    value: unknown
}

export interface LocalSnapshot {
    id?: number
    createdAt: string
    reason: string
    exercises: Exercise[]
    workouts: Workout[]
    templates: Template[]
}

class WorkoutDB extends Dexie {
    exercises!: EntityTable<Exercise, 'id'>
    workouts!: EntityTable<Workout, 'id'>
    templates!: EntityTable<Template, 'id'>
    meta!: EntityTable<MetaEntry, 'key'>
    snapshots!: EntityTable<LocalSnapshot, 'id'>

    constructor() {
        super('WorkoutSaduWeb')
        this.version(1).stores({
            exercises: 'id, name, bodyPart',
            workouts: 'id, date, name',
            templates: 'id, createdAt, name',
        })
        this.version(2).stores({
            exercises: 'id, name, bodyPart',
            workouts: 'id, date, name',
            templates: 'id, createdAt, name',
            meta: 'key',
            snapshots: '++id, createdAt',
        })
    }
}

export const db = new WorkoutDB()

export function newId(): string {
    return crypto.randomUUID()
}

export function nowIso(): string {
    return new Date().toISOString()
}
