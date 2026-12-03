export const BODY_PARTS = [
    'Грудь',
    'Спина',
    'Ноги',
    'Плечи',
    'Руки',
    'Пресс',
    'Кардио',
] as const

export type BodyPart = (typeof BODY_PARTS)[number]

export interface Exercise {
    id: string
    name: string
    bodyPart: string
    gifURL?: string | null
}

export interface WorkoutSet {
    id: string
    order: number
    reps: number
    weight: number
    isCompleted: boolean
    completedAt?: string | null
}

export interface WorkoutExercise {
    id: string
    order: number
    exerciseId: string
    timerSeconds?: number | null
    note?: string | null
    /** Кардио — те же имена полей, что у WorkoutExercise в iOS. */
    distance?: number | null
    cardioTimeSeconds?: number | null
    cardioHeartRateBpm?: number | null
    cardioSteps?: number | null
    cardioStepsPerMin?: number | null
    cardioPowerWatts?: number | null
    sets: WorkoutSet[]
}

export type CardioField =
    | 'cardioTimeSeconds'
    | 'distance'
    | 'cardioHeartRateBpm'
    | 'cardioSteps'
    | 'cardioPowerWatts'

/** Пульс и калории с Apple Watch (через команду iOS → Pi). */
export interface WatchData {
    avgHr?: number
    maxHr?: number
    minHr?: number
    /** Пульс по порядку, сжат до ~120 точек для графика. */
    hr?: number[]
    hrSamples: number
    kcal?: number
    receivedAt: string
}

export interface Workout {
    id: string
    name: string
    date: string
    startedAt?: string | null
    finishedAt?: string | null
    exercises: WorkoutExercise[]
    watch?: WatchData | null
}

export interface TemplateExercise {
    id: string
    order: number
    exerciseName: string
    bodyPart: string
    defaultSets: number
    defaultReps: number
    defaultWeight: number
    timerSeconds?: number | null
}

export interface Template {
    id: string
    name: string
    createdAt: string
    exercises: TemplateExercise[]
}

export interface BackupPayload {
    version: number
    exportedAt: string
    exercises: Exercise[]
    workouts: Workout[]
    templates: Template[]
    financeAccounts: unknown[]
    financeTransactions: unknown[]
    habits: unknown[]
    habitEntries: unknown[]
    todos: unknown[]
    weeklyGoals: unknown[]
    bodyProfiles: unknown[]
    mealEntries: unknown[]
}

export interface BackupSettings {
    baseUrl: string
    token: string
}
