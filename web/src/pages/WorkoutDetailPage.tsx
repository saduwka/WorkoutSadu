import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { cardioSummary } from '../lib/cardio'
import { EditWorkoutTimeSheet } from '../components/EditWorkoutTimeSheet'
import { WatchCard } from '../components/WatchCard'
import { IconChevronLeft, IconClock, IconFlame, IconHeart, IconMore } from '../components/Icons'
import { autoBackupAfterFinish } from '../lib/backup'
import { workoutCalories } from '../lib/calories'
import { db } from '../lib/db'
import { EMPTY_LIST } from '../lib/hooks'
import { useBodyWeight } from '../lib/profile'
import { formatDate, formatElapsed, formatKg, formatTime, workoutDurationSeconds } from '../lib/utils'
import { saveWorkoutAsTemplate, updateWorkoutTimes } from '../lib/workouts'

export function WorkoutDetailPage() {
    const { id } = useParams()
    const navigate = useNavigate()
    const workout = useLiveQuery(() => (id ? db.workouts.get(id) : undefined), [id])
    const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? EMPTY_LIST
    const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises])
    const [toast, setToast] = useState('')
    const [menuOpen, setMenuOpen] = useState(false)
    const [editingTime, setEditingTime] = useState(false)

    const showToast = useCallback((text: string) => {
        setToast(text)
        window.setTimeout(() => setToast(''), 2000)
    }, [])
    const weightKg = useBodyWeight()

    if (!workout) {
        return (
            <div className="screen">
                <div className="nav">
                    <button type="button" className="nav-side" onClick={() => navigate('/')} aria-label="Назад">
                        <IconChevronLeft />
                    </button>
                    <div className="nav-title">ТРЕНИРОВКА</div>
                    <div className="nav-side" />
                </div>
            </div>
        )
    }

    const dur = workoutDurationSeconds(workout)
    const { kcal, fromWatch } = workoutCalories(workout, exerciseMap, weightKg)
    const sorted = workout.exercises.slice().sort((a, b) => a.order - b.order)

    return (
        <div className="screen">
            <div className="nav nav-wrap">
                <button type="button" className="nav-side" onClick={() => navigate('/')} aria-label="Назад">
                    <IconChevronLeft />
                </button>
                <div className="nav-title">ТРЕНИРОВКА</div>
                <button type="button" className="nav-side" onClick={() => setMenuOpen((v) => !v)} aria-label="Меню">
                    <IconMore />
                </button>
                {menuOpen && (
                    <div className="menu">
                        <button
                            type="button"
                            onClick={() => {
                                setMenuOpen(false)
                                setEditingTime(true)
                            }}
                        >
                            Редактировать время
                        </button>
                        <button
                            type="button"
                            onClick={async () => {
                                setMenuOpen(false)
                                await saveWorkoutAsTemplate(workout, exerciseMap)
                                showToast('Шаблон сохранён')
                            }}
                        >
                            Сохранить шаблон
                        </button>
                    </div>
                )}
            </div>

            {editingTime && (
                <EditWorkoutTimeSheet
                    workout={workout}
                    onCancel={() => setEditingTime(false)}
                    onSave={async (startedAt, finishedAt) => {
                        const ok = await updateWorkoutTimes(workout.id, startedAt, finishedAt)
                        if (!ok) return
                        setEditingTime(false)
                        showToast('Время обновлено')
                        void autoBackupAfterFinish()
                    }}
                />
            )}

            <div className="scroll stack" onClick={() => menuOpen && setMenuOpen(false)}>
                <div className="dark-card card-pad anim-fade-up">
                    <div className="display" style={{ fontSize: 32 }}>
                        {workout.name || 'Тренировка'}
                    </div>
                    <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                        <span className="muted" style={{ fontSize: 12 }}>
                            {formatDate(workout.date)}
                            {workout.startedAt && workout.finishedAt
                                ? ` · ${formatTime(workout.startedAt)}–${formatTime(workout.finishedAt)}`
                                : ''}
                        </span>
                        {dur != null && dur > 0 && (
                            <span className="stat-pill text-accent">
                                <IconClock /> {formatElapsed(dur)}
                            </span>
                        )}
                        {kcal > 0 && (
                            <span
                                className="stat-pill"
                                style={{ color: 'var(--accent-gold)' }}
                                title={fromWatch ? 'С Apple Watch' : 'Оценка по длительности и весу'}
                            >
                                <IconFlame /> {fromWatch ? '' : '≈'}
                                {kcal} ккал
                            </span>
                        )}
                        {workout.watch?.avgHr != null && (
                            <span className="stat-pill text-accent">
                                <IconHeart /> {workout.watch.avgHr}
                            </span>
                        )}
                    </div>
                </div>

                <WatchCard workout={workout} durationSec={dur} onToast={showToast} />

                <div className="dark-card">
                    {sorted.map((we, idx) => {
                        const ex = exerciseMap.get(we.exerciseId)
                        const done = we.sets.filter((s) => s.isCompleted)
                        const weighted = done.filter((s) => s.weight !== 0)
                        const maxW = weighted.length ? Math.max(...weighted.map((s) => s.weight)) : 0
                        return (
                            <div key={we.id}>
                                {idx > 0 && <div className="divider" />}
                                <Link className="exercise-row" to={`/workout/${workout.id}/exercise/${we.id}`}>
                                    <div className="grow">
                                        <div style={{ fontWeight: 600 }}>{ex?.name ?? 'Упражнение'}</div>
                                        <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                                            {ex?.bodyPart === 'Кардио'
                                                ? cardioSummary(we) || 'Кардио'
                                                : `${done.length} сетов${maxW !== 0 ? ` · макс ${formatKg(maxW)}` : ''}`}
                                        </div>
                                    </div>
                                </Link>
                            </div>
                        )
                    })}
                </div>

                <button
                    type="button"
                    className="btn btn-danger"
                    onClick={async () => {
                        if (!confirm('Удалить тренировку?')) return
                        await db.workouts.delete(workout.id)
                        navigate('/')
                    }}
                >
                    Удалить тренировку
                </button>
            </div>
            {toast && <div className="toast">{toast}</div>}
        </div>
    )
}
