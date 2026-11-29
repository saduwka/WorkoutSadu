import Dexie, { type EntityTable } from 'dexie'
import type { Exercise, Template, Workout } from './types'

class WorkoutDB extends Dexie {
    exercises!: EntityTable<Exercise, 'id'>
    workouts!: EntityTable<Workout, 'id'>
    templates!: EntityTable<Template, 'id'>

    constructor() {
        super('WorkoutSaduWeb')
        this.version(1).stores({
            exercises: 'id, name, bodyPart',
            workouts: 'id, date, name',
            templates: 'id, createdAt, name',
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
