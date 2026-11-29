import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { db } from '../lib/db'
import { completedSets, formatDate, formatElapsed, formatVolume, workoutDurationSeconds, workoutVolume } from '../lib/utils'
import { createEmptyWorkout } from '../lib/workouts'

export function WorkoutsPage() {
    const navigate = useNavigate()
    const workouts = useLiveQuery(() => db.workouts.orderBy('date').reverse().toArray(), []) ?? []
    const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? []
    const exerciseMap = new Map(exercises.map((e) => [e.id, e]))

    async function onCreate() {
        const id = await createEmptyWorkout()
        navigate(`/workout/${id}`)
    }

    return (
        <>
            <div className="topbar">
                <h1>ТРЕНИРОВКИ</h1>
                <button className="btn btn-primary" onClick={onCreate}>
                    + Новая
                </button>
            </div>
            <div className="app-content">
                {workouts.length === 0 ? (
                    <div className="empty">
                        <h2>Пока пусто</h2>
                        <p>Создай первую тренировку или восстанови бэкап в настройках</p>
                        <button className="btn btn-solid" onClick={onCreate} style={{ marginTop: 12 }}>
                            Начать
                        </button>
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
                            <Link key={w.id} to={`/workout/${w.id}`} className="card" style={{ display: 'block' }}>
                                <div className="row space-between">
                                    <div>
                                        <div style={{ fontWeight: 700 }}>{w.name || 'Тренировка'}</div>
                                        <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                                            {formatDate(w.date)}
                                        </div>
                                    </div>
                                    {dur != null && dur > 0 && <span className="pill">{formatElapsed(dur)}</span>}
                                </div>
                                {names.length > 0 && (
                                    <div className="muted" style={{ fontSize: 12, marginTop: 10 }}>
                                        {names.slice(0, 4).join(' · ')}
                                    </div>
                                )}
                                <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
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
