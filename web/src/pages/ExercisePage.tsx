import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { BubbleStepper } from '../components/BubbleStepper'
import { CardioCard } from '../components/CardioCard'
import {
    IconCheckFilled,
    IconChevronDown,
    IconChevronUp,
    IconCircle,
    IconDumbbell,
    IconMinusCircle,
    IconPlusCircle,
    IconTrophy,
} from '../components/Icons'
import { db, newId, nowIso } from '../lib/db'
import { bestWeight, checkPR, weightHistory, workingWeight, type PRResult } from '../lib/pr'
import { EMPTY_LIST, useDebouncedField } from '../lib/hooks'
import { restTimer, unlockAudio, useRestTimer } from '../lib/restTimer'
import type { CardioField, Workout, WorkoutSet } from '../lib/types'
import { mutateWorkout } from '../lib/workouts'
import { formatKg } from '../lib/utils'

/** Отрицательный вес — помощь противовеса (гравитрон, брусья с помощью). */
const MIN_WEIGHT = -200

function WeightChart({ points }: { points: { date: string; weight: number }[] }) {
    if (points.length < 2) return null
    const w = 320
    const h = 140
    const pad = 12
    const min = Math.min(...points.map((p) => p.weight))
    const max = Math.max(...points.map((p) => p.weight))
    const span = Math.max(1, max - min)
    const coords = points.map((p, i) => {
        const x = pad + (i / (points.length - 1)) * (w - pad * 2)
        const y = h - pad - ((p.weight - min) / span) * (h - pad * 2)
        return `${x},${y}`
    })
    const area = `${pad},${h - pad} ${coords.join(' ')} ${w - pad},${h - pad}`
    return (
        <div className="chart expand">
            <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
                <polygon points={area} fill="rgba(255,92,58,0.12)" />
                <polyline points={coords.join(' ')} fill="none" stroke="#ff5c3a" strokeWidth="2.5" />
                {coords.map((c, i) => {
                    const [x, y] = c.split(',').map(Number)
                    return <circle key={i} cx={x} cy={y} r="3" fill="#ff5c3a" />
                })}
            </svg>
        </div>
    )
}

export function ExercisePage() {
    const { id, weId } = useParams()
    const navigate = useNavigate()
    const workout = useLiveQuery(() => (id ? db.workouts.get(id) : undefined), [id])
    const allWorkouts = useLiveQuery(() => db.workouts.toArray(), []) ?? EMPTY_LIST
    const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? EMPTY_LIST
    const rest = useRestTimer()
    const [showHistory, setShowHistory] = useState(false)
    const [editingSets, setEditingSets] = useState(false)
    const [pr, setPr] = useState<PRResult | null>(null)

    const we = workout?.exercises.find((e) => e.id === weId)
    const exercise = exercises.find((e) => e.id === we?.exerciseId)
    const isCardio = exercise?.bodyPart === 'Кардио'

    const exerciseId = we?.exerciseId
    const history = exerciseId ? weightHistory(exerciseId, allWorkouts) : []
    const best = exerciseId ? bestWeight(exerciseId, allWorkouts) : null
    const working = exerciseId ? workingWeight(exerciseId, allWorkouts) : null
    const noteField = useDebouncedField(we?.note ?? '', (value) => {
        void updateWorkout((w) => {
            const target = w.exercises.find((e) => e.id === weId)
            if (target) target.note = value || null
        })
    })

    useEffect(() => {
        if (pr) {
            const t = window.setTimeout(() => setPr(null), 3000)
            return () => window.clearTimeout(t)
        }
    }, [pr])

    async function updateWorkout(mutator: (w: Workout) => void) {
        if (!id) return
        await mutateWorkout(id, mutator)
    }

    async function stepSet(setId: string, field: 'weight' | 'reps', delta: number, min: number) {
        await updateWorkout((w) => {
            const set = w.exercises.find((e) => e.id === weId)?.sets.find((s) => s.id === setId)
            if (!set) return
            const next = Number((set[field] + delta).toFixed(2))
            if (next >= min) set[field] = field === 'reps' ? Math.round(next) : next
        })
    }

    async function setSetValue(setId: string, field: 'weight' | 'reps', value: number) {
        await updateWorkout((w) => {
            const set = w.exercises.find((e) => e.id === weId)?.sets.find((s) => s.id === setId)
            if (set) set[field] = field === 'reps' ? Math.round(value) : value
        })
    }

    async function toggleSet(setId: string) {
        if (!we || !workout) return
        unlockAudio()
        let completed: WorkoutSet | null = null
        await updateWorkout((w) => {
            if (!w.startedAt && !w.finishedAt) w.startedAt = nowIso()
            const s = w.exercises.find((e) => e.id === weId)?.sets.find((x) => x.id === setId)
            if (!s) return
            if (s.isCompleted) {
                s.isCompleted = false
                s.completedAt = null
            } else {
                s.isCompleted = true
                s.completedAt = nowIso()
                completed = { ...s }
            }
        })

        if (!completed) {
            if (rest.exerciseId === we.id) restTimer.stop()
            return
        }
        const result = checkPR(completed, we.exerciseId, allWorkouts)
        if (result) setPr(result)

        if (!workout.finishedAt) {
            const secs = we.timerSeconds && we.timerSeconds > 0 ? we.timerSeconds : 90
            restTimer.start(secs, we.id)
        }
    }

    async function saveCardio(key: CardioField, value: number | null) {
        await updateWorkout((w) => {
            if (!w.startedAt && !w.finishedAt && value != null) w.startedAt = nowIso()
            const target = w.exercises.find((e) => e.id === weId)
            if (target) target[key] = value
        })
    }

    async function deleteSet(setId: string) {
        await updateWorkout((w) => {
            const target = w.exercises.find((e) => e.id === weId)
            if (!target) return
            target.sets = target.sets
                .filter((s) => s.id !== setId)
                .sort((a, b) => a.order - b.order)
                .map((s, i) => ({ ...s, order: i + 1 }))
        })
    }

    async function addSet() {
        await updateWorkout((w) => {
            const target = w.exercises.find((e) => e.id === weId)
            if (!target) return
            const last = target.sets.slice().sort((a, b) => a.order - b.order).at(-1)
            target.sets.push({
                id: newId(),
                order: (last?.order ?? 0) + 1,
                reps: last?.reps ?? 10,
                weight: last?.weight ?? 0,
                isCompleted: false,
                completedAt: null,
            })
        })
    }

    function back() {
        noteField.onBlur()
        navigate(workout?.finishedAt ? `/workout/${id}/detail` : `/workout/${id}`)
    }

    async function done() {
        noteField.onBlur()
        const completedCount = we?.sets.filter((s) => s.isCompleted).length ?? 0
        if (completedCount > 0) {
            // Как в iOS: «Готово» убирает невыполненные сеты. Если не выполнен ни один — ничего не удаляем.
            await updateWorkout((w) => {
                const target = w.exercises.find((e) => e.id === weId)
                if (!target) return
                target.sets = target.sets.filter((s) => s.isCompleted)
            })
        }
        back()
    }

    if (!workout || !we || !exercise) {
        return (
            <div className="screen">
                <div className="nav">
                    <button type="button" className="nav-side" onClick={() => navigate(-1)}>
                        ‹
                    </button>
                    <div className="nav-title">Упражнение</div>
                    <div className="nav-side" />
                </div>
            </div>
        )
    }

    const sorted = we.sets.slice().sort((a, b) => a.order - b.order)
    const doneCount = sorted.filter((s) => s.isCompleted).length
    const restForThis = rest.exerciseId === we.id

    return (
        <div className="screen">
            <div className="nav">
                <button type="button" className="nav-side" onClick={back} aria-label="Назад">
                    <IconChevronDown />
                </button>
                <div className="nav-title">{exercise.name}</div>
                <button type="button" className="nav-side wide accent btn-done" onClick={done}>
                    Готово
                </button>
            </div>

            <div className="scroll stack">
                {restForThis && rest.isRunning && (
                    <div className="dark-card accent-border rest-big anim-fade-up">
                        <div className="section-label">ОТДЫХ</div>
                        <div className="time">{rest.timeString}</div>
                        <div className="row" style={{ justifyContent: 'center', gap: 18, marginTop: 8 }}>
                            <button type="button" className="btn-text" onClick={() => restTimer.adjust(-15)}>
                                −15с
                            </button>
                            <button type="button" className="btn-text" onClick={() => restTimer.stop()}>
                                Пропустить
                            </button>
                            <button type="button" className="btn-text" onClick={() => restTimer.adjust(15)}>
                                +15с
                            </button>
                        </div>
                    </div>
                )}

                {restForThis && rest.alerting && (
                    <div className="dark-card accent-border rest-big anim-fade-up">
                        <div className="section-label">ОТДЫХ ОКОНЧЕН</div>
                        <div style={{ fontSize: 18, fontWeight: 600, marginTop: 8 }}>Время следующего сета</div>
                        <button type="button" className="btn-text" style={{ marginTop: 8 }} onClick={() => restTimer.stop()}>
                            Отключить
                        </button>
                    </div>
                )}

                {!isCardio && best != null && Number.isFinite(best) && best !== 0 && (
                    <div className="dark-card gold-border banner">
                        <IconTrophy style={{ color: 'var(--accent-gold)', width: 18, height: 18 }} />
                        <span className="title">Личный рекорд</span>
                        <span className="value text-gold">{formatKg(best)}</span>
                    </div>
                )}

                {!isCardio && working && (
                    <div className="dark-card blue-border banner">
                        <IconDumbbell style={{ color: 'var(--accent-blue)', width: 18, height: 18 }} />
                        <span className="title">Рабочий вес</span>
                        <span className="value text-blue">
                            {formatKg(working.weight)} × {working.reps}
                        </span>
                    </div>
                )}

                {!isCardio && history.length >= 2 && (
                    <div className="dark-card">
                        <button
                            type="button"
                            className="row space-between"
                            style={{ width: '100%', padding: '14px 16px' }}
                            onClick={() => setShowHistory((v) => !v)}
                        >
                            <span className="section-label">ПРОГРЕСС ВЕСА</span>
                            <IconChevronUp style={{ transform: showHistory ? undefined : 'rotate(180deg)', width: 14, height: 14, color: 'var(--muted)' }} />
                        </button>
                        {showHistory && <WeightChart points={history} />}
                    </div>
                )}

                {isCardio && <CardioCard exercise={we} onCommit={saveCardio} />}

                {!isCardio && (
                    <div className="dark-card">
                        <div className="row space-between" style={{ padding: '14px 16px 6px' }}>
                            <span className="section-label">СЕТЫ</span>
                            <span className="row" style={{ gap: 12 }}>
                                <span className="muted" style={{ fontSize: 11 }}>
                                    {doneCount} из {sorted.length}
                                </span>
                                {sorted.length > 0 && (
                                    <button type="button" className="btn-text" onClick={() => setEditingSets((v) => !v)}>
                                        {editingSets ? 'Готово' : 'Изменить'}
                                    </button>
                                )}
                            </span>
                        </div>
                        {sorted.map((set, idx) => (
                            <div key={set.id}>
                                {idx > 0 && <div className="divider" />}
                                <div className={`set-row ${set.isCompleted ? 'done' : ''}`}>
                                    {editingSets && (
                                        <button
                                            type="button"
                                            className="minus-btn"
                                            aria-label="Удалить сет"
                                            onClick={() => deleteSet(set.id)}
                                        >
                                            <IconMinusCircle />
                                        </button>
                                    )}
                                    <div className="set-num">{idx + 1}</div>
                                    <BubbleStepper
                                        label="КГ"
                                        value={set.weight}
                                        step={2.5}
                                        decimals={1}
                                        min={MIN_WEIGHT}
                                        onStep={(delta) => stepSet(set.id, 'weight', delta, MIN_WEIGHT)}
                                        onSet={(v) => setSetValue(set.id, 'weight', v)}
                                        allowNegative
                                    />
                                    <BubbleStepper
                                        label="ПОВТ"
                                        value={set.reps}
                                        step={1}
                                        decimals={0}
                                        min={1}
                                        max={999}
                                        onStep={(delta) => stepSet(set.id, 'reps', delta, 1)}
                                        onSet={(v) => setSetValue(set.id, 'reps', v)}
                                    />
                                    <div style={{ flex: 1 }} />
                                    {!editingSets && (
                                        <button
                                            type="button"
                                            className={`check-btn ${set.isCompleted ? 'on' : ''}`}
                                            onClick={() => toggleSet(set.id)}
                                            aria-label={set.isCompleted ? 'Снять отметку' : 'Отметить сет'}
                                        >
                                            {set.isCompleted ? <IconCheckFilled /> : <IconCircle />}
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                        <button type="button" className="link-row" onClick={addSet}>
                            <IconPlusCircle /> Добавить сет
                        </button>
                    </div>
                )}

                <div className="dark-card card-pad field-card">
                    <div className="section-label">ЗАМЕТКИ</div>
                    <input
                        className="field-input"
                        style={{ fontWeight: 400, fontSize: 14 }}
                        placeholder="Добавить заметку..."
                        value={noteField.value}
                        onChange={(e) => noteField.onChange(e.target.value)}
                        onFocus={noteField.onFocus}
                        onBlur={noteField.onBlur}
                    />
                </div>
            </div>

            {pr && (
                <div className="pr-overlay" onClick={() => setPr(null)}>
                    <div className="pr-card" onClick={(e) => e.stopPropagation()}>
                        <div style={{ fontSize: 64 }}>🏆</div>
                        <h2>НОВЫЙ РЕКОРД!</h2>
                        {pr.types.includes('weight') && pr.newMaxWeight != null && (
                            <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
                                {formatKg(pr.newMaxWeight)}
                            </div>
                        )}
                        {pr.types.includes('volume') && pr.newMaxVolume != null && (
                            <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
                                {Math.round(pr.newMaxVolume)} кг объём
                            </div>
                        )}
                        <div className="muted" style={{ fontSize: 12, marginTop: 12 }}>
                            Нажми чтобы закрыть
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
