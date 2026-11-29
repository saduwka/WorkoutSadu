import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ExercisePicker } from '../components/ExercisePicker'
import { db, newId, nowIso } from '../lib/db'
import type { Workout, WorkoutExercise, WorkoutSet } from '../lib/types'
import { formatElapsed } from '../lib/utils'
import { saveWorkoutAsTemplate } from '../lib/workouts'

export function WorkoutPage() {
    const { id } = useParams()
    const navigate = useNavigate()
    const workout = useLiveQuery(() => (id ? db.workouts.get(id) : undefined), [id])
    const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? []
    const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises])
    const [pickerOpen, setPickerOpen] = useState(false)
    const [elapsed, setElapsed] = useState(0)
    const [toast, setToast] = useState('')

    useEffect(() => {
        if (!workout?.startedAt || workout.finishedAt) return
        const tick = () => {
            const start = new Date(workout.startedAt!).getTime()
            setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)))
        }
        tick()
        const t = window.setInterval(tick, 1000)
        return () => window.clearInterval(t)
    }, [workout?.startedAt, workout?.finishedAt])

    async function update(mutator: (w: Workout) => void) {
        if (!workout) return
        const next = structuredClone(workout)
        mutator(next)
        await db.workouts.put(next)
    }

    async function start() {
        await update((w) => {
            w.startedAt = nowIso()
            if (!w.date) w.date = nowIso()
        })
    }

    async function finish() {
        await update((w) => {
            if (!w.startedAt) w.startedAt = nowIso()
            w.finishedAt = nowIso()
        })
        navigate('/')
    }

    async function addExercise(exerciseId: string) {
        await update((w) => {
            const sets: WorkoutSet[] = Array.from({ length: 3 }, (_, i) => ({
                id: newId(),
                order: i,
                reps: 10,
                weight: 0,
                isCompleted: false,
                completedAt: null,
            }))
            const we: WorkoutExercise = {
                id: newId(),
                order: w.exercises.length,
                exerciseId,
                timerSeconds: null,
                sets,
            }
            w.exercises.push(we)
        })
        setPickerOpen(false)
    }

    async function removeExercise(weId: string) {
        await update((w) => {
            w.exercises = w.exercises
                .filter((e) => e.id !== weId)
                .map((e, i) => ({ ...e, order: i }))
        })
    }

    async function addSet(weId: string) {
        await update((w) => {
            const we = w.exercises.find((e) => e.id === weId)
            if (!we) return
            const last = we.sets[we.sets.length - 1]
            we.sets.push({
                id: newId(),
                order: we.sets.length,
                reps: last?.reps ?? 10,
                weight: last?.weight ?? 0,
                isCompleted: false,
                completedAt: null,
            })
        })
    }

    async function patchSet(weId: string, setId: string, patch: Partial<WorkoutSet>) {
        await update((w) => {
            const we = w.exercises.find((e) => e.id === weId)
            const set = we?.sets.find((s) => s.id === setId)
            if (!set) return
            Object.assign(set, patch)
            if (patch.isCompleted === true) set.completedAt = nowIso()
            if (patch.isCompleted === false) set.completedAt = null
        })
    }

    async function saveTemplate() {
        if (!workout) return
        await saveWorkoutAsTemplate(workout, exerciseMap)
        setToast('Шаблон сохранён')
        window.setTimeout(() => setToast(''), 2000)
    }

    async function removeWorkout() {
        if (!workout) return
        if (!confirm('Удалить тренировку?')) return
        await db.workouts.delete(workout.id)
        navigate('/')
    }

    if (workout === undefined) {
        return (
            <>
                <div className="topbar">
                    <button className="btn-ghost" onClick={() => navigate('/')}>
                        ←
                    </button>
                    <h1>ТРЕНИРОВКА</h1>
                    <span />
                </div>
                <div className="app-content muted">Загрузка…</div>
            </>
        )
    }

    if (!workout) {
        return (
            <>
                <div className="topbar">
                    <button className="btn-ghost" onClick={() => navigate('/')}>
                        ←
                    </button>
                    <h1>ТРЕНИРОВКА</h1>
                    <span />
                </div>
                <div className="app-content empty">
                    <h2>Не найдена</h2>
                </div>
            </>
        )
    }

    const sorted = workout.exercises.slice().sort((a, b) => a.order - b.order)
    const started = Boolean(workout.startedAt) && !workout.finishedAt

    return (
        <>
            <div className="topbar">
                <button className="btn-ghost" onClick={() => navigate('/')}>
                    ←
                </button>
                <h1>ТРЕНИРОВКА</h1>
                <button className="btn-ghost" onClick={saveTemplate}>
                    Шаблон
                </button>
            </div>
            <div className="app-content stack">
                {!workout.startedAt ? (
                    <button className="btn btn-primary card-accent" onClick={start}>
                        Начать тренировку
                    </button>
                ) : (
                    <div className="card row space-between">
                        <span className="muted">Таймер</span>
                        <span style={{ color: 'var(--accent)', fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>
                            {formatElapsed(
                                workout.finishedAt
                                    ? Math.max(
                                          0,
                                          Math.floor(
                                              (new Date(workout.finishedAt).getTime() -
                                                  new Date(workout.startedAt!).getTime()) /
                                                  1000,
                                          ),
                                      )
                                    : elapsed,
                            )}
                        </span>
                    </div>
                )}

                <div className="card">
                    <div className="label">НАЗВАНИЕ</div>
                    <input
                        className="input"
                        value={workout.name}
                        placeholder="Новая тренировка"
                        onChange={(e) => update((w) => { w.name = e.target.value })}
                    />
                </div>

                {sorted.map((we) => {
                    const ex = exerciseMap.get(we.exerciseId)
                    return (
                        <div key={we.id} className="card stack">
                            <div className="row space-between">
                                <div>
                                    <div style={{ fontWeight: 700 }}>{ex?.name ?? 'Упражнение'}</div>
                                    <div className="muted" style={{ fontSize: 12 }}>
                                        {ex?.bodyPart}
                                    </div>
                                </div>
                                <button className="btn-ghost" onClick={() => removeExercise(we.id)}>
                                    ✕
                                </button>
                            </div>
                            <div className="set-grid muted" style={{ fontSize: 11, fontWeight: 700 }}>
                                <span>#</span>
                                <span>КГ</span>
                                <span>ПОВТ</span>
                                <span />
                            </div>
                            {we.sets
                                .slice()
                                .sort((a, b) => a.order - b.order)
                                .map((set, idx) => (
                                    <div key={set.id} className="set-grid">
                                        <span className="muted" style={{ textAlign: 'center' }}>
                                            {idx + 1}
                                        </span>
                                        <input
                                            className="input"
                                            type="number"
                                            inputMode="decimal"
                                            value={set.weight}
                                            onChange={(e) =>
                                                patchSet(we.id, set.id, { weight: Number(e.target.value) || 0 })
                                            }
                                        />
                                        <input
                                            className="input"
                                            type="number"
                                            inputMode="numeric"
                                            value={set.reps}
                                            onChange={(e) =>
                                                patchSet(we.id, set.id, { reps: Number(e.target.value) || 0 })
                                            }
                                        />
                                        <button
                                            className={`check ${set.isCompleted ? 'on' : ''}`}
                                            onClick={() => patchSet(we.id, set.id, { isCompleted: !set.isCompleted })}
                                        >
                                            ✓
                                        </button>
                                    </div>
                                ))}
                            <button className="btn" onClick={() => addSet(we.id)}>
                                + Сет
                            </button>
                        </div>
                    )
                })}

                <button className="btn btn-primary" onClick={() => setPickerOpen(true)}>
                    + Упражнение
                </button>

                {started && (
                    <button className="btn btn-solid" onClick={finish}>
                        Завершить
                    </button>
                )}

                <button className="btn btn-danger" onClick={removeWorkout}>
                    Удалить тренировку
                </button>
            </div>

            {pickerOpen && <ExercisePicker onPick={addExercise} onClose={() => setPickerOpen(false)} />}
            {toast && <div className="toast">{toast}</div>}
        </>
    )
}
