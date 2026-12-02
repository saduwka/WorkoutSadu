import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { cardioSummary } from '../lib/cardio'
import { ExercisePicker } from '../components/ExercisePicker'
import {
    IconChevronDown,
    IconChevronRight,
    IconChevronUp,
    IconClock,
    IconMinusCircle,
    IconMore,
    IconPlay,
    IconPlusCircle,
} from '../components/Icons'
import { autoBackupAfterFinish } from '../lib/backup'
import { db, newId, nowIso } from '../lib/db'
import type { Workout, WorkoutExercise, WorkoutSet } from '../lib/types'
import { EMPTY_LIST, useDebouncedField } from '../lib/hooks'
import { restTimer, unlockAudio, useRestTimer } from '../lib/restTimer'
import { formatElapsed } from '../lib/utils'
import { discardIfEmptyDraft, mutateWorkout, saveWorkoutAsTemplate } from '../lib/workouts'

export function CreateWorkoutPage() {
    const { id } = useParams()
    const navigate = useNavigate()
    const workout = useLiveQuery(() => (id ? db.workouts.get(id) : undefined), [id])
    const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? EMPTY_LIST
    const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises])
    const [pickerOpen, setPickerOpen] = useState(false)
    const [editing, setEditing] = useState(false)
    const [menuOpen, setMenuOpen] = useState(false)
    const [elapsed, setElapsed] = useState(0)
    const [toast, setToast] = useState('')
    const rest = useRestTimer()
    const nameField = useDebouncedField(workout?.name ?? '', (value) => {
        void update((w) => {
            w.name = value
        })
    })

    useEffect(() => {
        if (!workout?.startedAt || workout.finishedAt) return
        const tick = () => {
            setElapsed(Math.max(0, Math.floor((Date.now() - new Date(workout.startedAt!).getTime()) / 1000)))
        }
        tick()
        const t = window.setInterval(tick, 1000)
        return () => window.clearInterval(t)
    }, [workout?.startedAt, workout?.finishedAt])

    useEffect(() => {
        if (workout?.finishedAt) {
            navigate(`/workout/${workout.id}/detail`, { replace: true })
        }
    }, [workout?.finishedAt, workout?.id, navigate])

    async function update(mutator: (w: Workout) => void) {
        if (!id) return
        await mutateWorkout(id, mutator)
    }

    async function goBack() {
        nameField.onBlur()
        if (id) await discardIfEmptyDraft(id)
        navigate('/')
    }

    async function start() {
        unlockAudio()
        await update((w) => {
            w.startedAt = nowIso()
        })
    }

    async function finish() {
        nameField.onBlur()
        const done = workout?.exercises.reduce((n, e) => n + e.sets.filter((s) => s.isCompleted).length, 0) ?? 0
        if (done === 0 && !confirm('Ни один сет не отмечен. Всё равно завершить тренировку?')) return
        await update((w) => {
            if (!w.startedAt) w.startedAt = nowIso()
            w.finishedAt = nowIso()
        })
        restTimer.stop()
        void autoBackupAfterFinish()
        navigate('/')
    }

    async function addExercise(exerciseId: string) {
        const picked = await db.exercises.get(exerciseId)
        const isCardio = picked?.bodyPart === 'Кардио'
        await update((w) => {
            const sets: WorkoutSet[] = Array.from({ length: isCardio ? 0 : 3 }, (_, i) => ({
                id: newId(),
                order: i + 1,
                reps: 10,
                weight: 0,
                isCompleted: false,
                completedAt: null,
            }))
            const we: WorkoutExercise = {
                id: newId(),
                order: w.exercises.length,
                exerciseId,
                timerSeconds: 90,
                note: null,
                sets,
            }
            w.exercises.push(we)
        })
        setPickerOpen(false)
    }

    async function moveExercise(weId: string, dir: -1 | 1) {
        await update((w) => {
            const list = w.exercises.slice().sort((a, b) => a.order - b.order)
            const i = list.findIndex((e) => e.id === weId)
            const j = i + dir
            if (i < 0 || j < 0 || j >= list.length) return
            ;[list[i], list[j]] = [list[j], list[i]]
            w.exercises = list.map((e, idx) => ({ ...e, order: idx }))
        })
    }

    async function removeExercise(weId: string) {
        await update((w) => {
            w.exercises = w.exercises.filter((e) => e.id !== weId).map((e, i) => ({ ...e, order: i }))
        })
    }

    async function saveTemplate() {
        if (!workout) return
        await saveWorkoutAsTemplate(workout, exerciseMap)
        setMenuOpen(false)
        setToast('Шаблон сохранён')
        window.setTimeout(() => setToast(''), 2000)
    }

    if (workout === undefined) {
        return (
            <div className="screen">
                <div className="nav">
                    <div className="nav-side" />
                    <div className="nav-title">ТРЕНИРОВКА</div>
                    <div className="nav-side" />
                </div>
            </div>
        )
    }

    if (!workout) {
        return (
            <div className="screen">
                <div className="nav">
                    <button type="button" className="nav-side" onClick={() => navigate('/')}>
                        <IconChevronDown />
                    </button>
                    <div className="nav-title">Не найдена</div>
                    <div className="nav-side" />
                </div>
            </div>
        )
    }

    if (workout.finishedAt) {
        return null
    }

    const sorted = workout.exercises.slice().sort((a, b) => a.order - b.order)
    const title = nameField.value.trim() || 'Новая тренировка'
    const started = Boolean(workout.startedAt)

    return (
        <div className="screen">
            <div className="nav nav-wrap">
                <button
                    type="button"
                    className="nav-side"
                    onClick={goBack}
                    aria-label="Назад"
                >
                    <IconChevronDown />
                </button>
                <div className="nav-title">{title}</div>
                <button type="button" className="nav-side" onClick={() => setMenuOpen((v) => !v)} aria-label="Меню">
                    <IconMore />
                </button>
                {menuOpen && (
                    <div className="menu">
                        <button type="button" onClick={finish}>
                            Завершить
                        </button>
                        <button type="button" onClick={saveTemplate}>
                            Сохранить шаблон
                        </button>
                        <button
                            type="button"
                            className="danger"
                            onClick={async () => {
                                if (!confirm('Удалить тренировку?')) return
                                await db.workouts.delete(workout.id)
                                restTimer.stop()
                                navigate('/')
                            }}
                        >
                            Удалить
                        </button>
                    </div>
                )}
            </div>

            <div className="scroll stack" onClick={() => menuOpen && setMenuOpen(false)}>
                {rest.isRunning && (
                    <div className="dark-card accent-border rest-mini anim-fade-up">
                        <span className="section-label">ОТДЫХ</span>
                        <span className="time">{rest.timeString}</span>
                        <button type="button" className="btn-text" onClick={() => restTimer.stop()}>
                            Пропустить
                        </button>
                    </div>
                )}

                {!started ? (
                    <button type="button" className="dark-card accent-border start-card" onClick={start}>
                        <IconPlay /> Начать тренировку
                    </button>
                ) : (
                    <div className="dark-card timer-card anim-fade-up">
                        <span className="clock">
                            <IconClock />
                        </span>
                        <span className="time">{formatElapsed(elapsed)}</span>
                    </div>
                )}

                <div className="dark-card card-pad field-card">
                    <div className="section-label">НАЗВАНИЕ</div>
                    <input
                        className="field-input"
                        value={nameField.value}
                        placeholder="Новая тренировка"
                        onChange={(e) => nameField.onChange(e.target.value)}
                        onFocus={nameField.onFocus}
                        onBlur={nameField.onBlur}
                    />
                </div>

                <div className="dark-card">
                    <div className="row space-between" style={{ padding: '14px 16px 8px' }}>
                        <div className="section-label">УПРАЖНЕНИЯ</div>
                        {sorted.length > 0 && (
                            <button type="button" className="btn-text" onClick={() => setEditing((v) => !v)}>
                                {editing ? 'Готово' : 'Изменить'}
                            </button>
                        )}
                    </div>

                    {sorted.map((we, idx) => {
                        const ex = exerciseMap.get(we.exerciseId)
                        const done = we.sets.filter((s) => s.isCompleted).length
                        return (
                            <div key={we.id}>
                                {idx > 0 && <div className="divider" />}
                                <div className="row" style={{ gap: 0 }}>
                                    {editing && (
                                        <button type="button" className="minus-btn" onClick={() => removeExercise(we.id)}>
                                            <IconMinusCircle />
                                        </button>
                                    )}
                                    {editing ? (
                                        <div className="exercise-row grow">
                                            <div className="grow">
                                                <div style={{ fontWeight: 600 }}>{ex?.name ?? 'Упражнение'}</div>
                                                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                                                    {ex?.bodyPart === 'Кардио'
                                                        ? cardioSummary(we) || 'Кардио'
                                                        : `${done}/${we.sets.length} сетов · ${ex?.bodyPart ?? ''}`}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                className="reorder-btn"
                                                aria-label="Выше"
                                                disabled={idx === 0}
                                                onClick={() => moveExercise(we.id, -1)}
                                            >
                                                <IconChevronUp />
                                            </button>
                                            <button
                                                type="button"
                                                className="reorder-btn"
                                                aria-label="Ниже"
                                                disabled={idx === sorted.length - 1}
                                                onClick={() => moveExercise(we.id, 1)}
                                            >
                                                <IconChevronDown />
                                            </button>
                                        </div>
                                    ) : (
                                        <Link className="exercise-row grow" to={`/workout/${workout.id}/exercise/${we.id}`}>
                                            <div className="grow">
                                                <div style={{ fontWeight: 600 }}>{ex?.name ?? 'Упражнение'}</div>
                                                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                                                    {ex?.bodyPart === 'Кардио'
                                                        ? cardioSummary(we) || 'Кардио'
                                                        : `${done}/${we.sets.length} сетов · ${ex?.bodyPart ?? ''}`}
                                                </div>
                                            </div>
                                            <span className="chevron">
                                                <IconChevronRight />
                                            </span>
                                        </Link>
                                    )}
                                </div>
                            </div>
                        )
                    })}

                    <button type="button" className="link-row" onClick={() => { setEditing(false); setPickerOpen(true) }}>
                        <IconPlusCircle /> Добавить упражнение
                    </button>
                </div>
            </div>

            {pickerOpen && <ExercisePicker onPick={addExercise} onClose={() => setPickerOpen(false)} />}
            {toast && <div className="toast">{toast}</div>}
        </div>
    )
}
