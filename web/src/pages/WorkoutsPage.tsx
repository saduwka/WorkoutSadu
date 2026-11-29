import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { db } from '../lib/db'
import { completedSets, formatDate, formatElapsed, formatVolume, workoutDurationSeconds, workoutVolume } from '../lib/utils'
import { createEmptyWorkout } from '../lib/workouts'

function EmptyIcon() {
    return (
        <div className="empty-icon" aria-hidden>
            <svg viewBox="0 0 24 24">
                <path d="M6 8v8M18 8v8M4 10v4M20 10v4M8 12h8M6 8h2M16 8h2M6 16h2M16 16h2" />
            </svg>
        </div>
    )
}

export function WorkoutsPage() {
    const navigate = useNavigate()
    const workouts = useLiveQuery(() => db.workouts.orderBy('date').reverse().toArray(), []) ?? []
    const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? []
    const exerciseMap = new Map(exercises.map((e) => [e.id, e]))
    const isEmpty = workouts.length === 0

    async function onCreate() {
        const id = await createEmptyWorkout()
        navigate(`/workout/${id}`)
    }

    return (
        <>
            <div className="topbar">
                <h1>ТРЕНИРОВКИ</h1>
                {!isEmpty && (
                    <button className="btn-top" onClick={onCreate}>
                        + Новая
                    </button>
                )}
            </div>
            <div className={`app-content${isEmpty ? ' is-empty' : ''}`}>
                {isEmpty ? (
                    <div className="empty">
                        <div className="empty-card">
                            <EmptyIcon />
                            <h2>Пока пусто</h2>
                            <p>Создай первую тренировку или восстанови бэкап в настройках</p>
                            <button className="btn btn-solid btn-block" onClick={onCreate}>
                                Начать тренировку
                            </button>
                        </div>
                    </div>
                ) : (
                    workouts.map((w) => {
                        const names = w.exercises
                            .slice()
                            .sort((a, b) => a.order - b.order)
                            .map((we) => exerciseMap.get(we.exerciseId)?.name ?? '…')
                            .filter(Boolean)
                        const sets = completedSets(w).length
                        const vol = workoutVolume(w)
                        const dur = workoutDurationSeconds(w)
                        return (
                            <Link key={w.id} to={`/workout/${w.id}`} className="card">
                                <div className="row space-between">
                                    <div>
                                        <div className="card-title">{w.name || 'Тренировка'}</div>
                                        <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                                            {formatDate(w.date)}
                                        </div>
                                    </div>
                                    {dur != null && dur > 0 && <span className="pill">{formatElapsed(dur)}</span>}
                                </div>
                                {names.length > 0 && (
                                    <div className="muted" style={{ fontSize: 12, marginTop: 12 }}>
                                        {names.slice(0, 4).join(' · ')}
                                    </div>
                                )}
                                <div className="row" style={{ marginTop: 14, gap: 8, flexWrap: 'wrap' }}>
                                    {sets > 0 && <span className="pill pill-muted">{sets} сетов</span>}
                                    {vol > 0 && <span className="pill pill-muted">{formatVolume(vol)}</span>}
                                    {!w.finishedAt && w.startedAt && <span className="pill">В процессе</span>}
                                </div>
                            </Link>
                        )
                    })
                )}
            </div>
        </>
    )
}
