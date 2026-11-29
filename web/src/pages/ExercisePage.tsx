import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { BubbleStepper } from '../components/BubbleStepper'
import { IconCheckFilled, IconChevronUp, IconCircle, IconDumbbell, IconPlusCircle, IconTrophy } from '../components/Icons'
import { db, newId, nowIso } from '../lib/db'
import { bestWeight, checkPR, weightHistory, workingWeight, type PRResult } from '../lib/pr'
import { restTimer } from '../lib/restTimer'
import type { Workout, WorkoutSet } from '../lib/types'

function useRestTimer() {
    return useSyncExternalStore(
        (cb) => restTimer.subscribe(cb),
        () => ({
            remaining: restTimer.remaining,
            exerciseId: restTimer.exerciseId,
            alerting: restTimer.alerting,
            isRunning: restTimer.isRunning,
            timeString: restTimer.timeString(),
        }),
    )
}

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
    const allWorkouts = useLiveQuery(() => db.workouts.toArray(), []) ?? []
    const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? []
    const rest = useRestTimer()
    const [showHistory, setShowHistory] = useState(false)
    const [pr, setPr] = useState<PRResult | null>(null)

    const we = workout?.exercises.find((e) => e.id === weId)
    const exercise = exercises.find((e) => e.id === we?.exerciseId)
    const isCardio = exercise?.bodyPart === 'Кардио'

    const history = useMemo(
        () => (we ? weightHistory(we.exerciseId, allWorkouts) : []),
        [we, allWorkouts],
    )
    const best = we ? bestWeight(we.exerciseId, allWorkouts) : null
    const working = we ? workingWeight(we.exerciseId, allWorkouts) : null

    useEffect(() => {
        if (pr) {
            const t = window.setTimeout(() => setPr(null), 3000)
            return () => window.clearTimeout(t)
        }
    }, [pr])

    async function updateWorkout(mutator: (w: Workout) => void) {
        if (!workout) return
        const next = structuredClone(workout)
        mutator(next)
        await db.workouts.put(next)
    }

    async function patchSet(setId: string, patch: Partial<WorkoutSet>) {
        await updateWorkout((w) => {
            const target = w.exercises.find((e) => e.id === weId)
            const set = target?.sets.find((s) => s.id === setId)
            if (!set) return
            Object.assign(set, patch)
        })
    }

    async function completeSet(setId: string) {
        if (!we || !workout) return
        const set = we.sets.find((s) => s.id === setId)
        if (!set || set.isCompleted) return

        await updateWorkout((w) => {
            const target = w.exercises.find((e) => e.id === weId)
            const s = target?.sets.find((x) => x.id === setId)
            if (!s) return
            s.isCompleted = true
            s.completedAt = nowIso()
        })

        const updated: WorkoutSet = { ...set, isCompleted: true, completedAt: nowIso() }
        const result = checkPR(updated, we.exerciseId, allWorkouts)
        if (result) setPr(result)

        const secs = we.timerSeconds && we.timerSeconds > 0 ? we.timerSeconds : 90
        restTimer.start(secs, we.id)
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

    async function saveNote(note: string) {
        await updateWorkout((w) => {
            const target = w.exercises.find((e) => e.id === weId)
            if (target) target.note = note || null
        })
    }

    async function done() {
        await updateWorkout((w) => {
            const target = w.exercises.find((e) => e.id === weId)
            if (!target) return
            target.sets = target.sets.filter((s) => s.isCompleted)
        })
        if (rest.exerciseId === weId) restTimer.stop()
        navigate(`/workout/${id}`)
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
                <div className="nav-side" />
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
                        <button type="button" className="btn-text" style={{ marginTop: 8 }} onClick={() => restTimer.stop()}>
                            Пропустить
                        </button>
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

                {!isCardio && best != null && best > 0 && (
                    <div className="dark-card gold-border banner">
                        <IconTrophy style={{ color: 'var(--accent-gold)', width: 18, height: 18 }} />
                        <span className="title">Личный рекорд</span>
                        <span className="value text-gold">{best.toFixed(1)} кг</span>
                    </div>
                )}

                {!isCardio && working && (
                    <div className="dark-card blue-border banner">
                        <IconDumbbell style={{ color: 'var(--accent-blue)', width: 18, height: 18 }} />
                        <span className="title">Рабочий вес</span>
                        <span className="value text-blue">
                            {working.weight.toFixed(1)} кг × {working.reps}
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

                {!isCardio && (
                    <div className="dark-card">
                        <div className="row space-between" style={{ padding: '14px 16px 6px' }}>
                            <span className="section-label">СЕТЫ</span>
                            <span className="muted" style={{ fontSize: 11, paddingRight: 16 }}>
                                {doneCount} из {sorted.length}
                            </span>
                        </div>
                        {sorted.map((set, idx) => (
                            <div key={set.id}>
                                {idx > 0 && <div className="divider" />}
                                <div className={`set-row ${set.isCompleted ? 'done' : ''}`}>
                                    <div className="set-num">{idx + 1}</div>
                                    <BubbleStepper
                                        label="КГ"
                                        value={set.weight}
                                        step={2.5}
                                        decimals={1}
                                        onChange={(v) => patchSet(set.id, { weight: v })}
                                    />
                                    <BubbleStepper
                                        label="ПОВТ"
                                        value={set.reps}
                                        step={1}
                                        decimals={0}
                                        min={1}
                                        max={999}
                                        onChange={(v) => patchSet(set.id, { reps: Math.round(v) })}
                                    />
                                    <div style={{ flex: 1 }} />
                                    <button
                                        type="button"
                                        className={`check-btn ${set.isCompleted ? 'on' : ''}`}
                                        onClick={() => completeSet(set.id)}
                                        disabled={set.isCompleted}
                                    >
                                        {set.isCompleted ? <IconCheckFilled /> : <IconCircle />}
                                    </button>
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
                        value={we.note ?? ''}
                        onChange={(e) => saveNote(e.target.value)}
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
                                {pr.newMaxWeight.toFixed(1)} кг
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
