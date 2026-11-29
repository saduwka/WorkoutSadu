import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../lib/db'
import { startWorkoutFromTemplate } from '../lib/workouts'

function EmptyIcon() {
    return (
        <div className="empty-icon" aria-hidden>
            <svg viewBox="0 0 24 24">
                <path d="M8 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8" />
                <path d="M6 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h1" />
                <path d="M10 9h6M10 13h6M10 17h3" />
            </svg>
        </div>
    )
}

export function TemplatesPage() {
    const navigate = useNavigate()
    const templates = useLiveQuery(() => db.templates.orderBy('createdAt').reverse().toArray(), []) ?? []
    const isEmpty = templates.length === 0

    async function start(id: string) {
        const template = await db.templates.get(id)
        if (!template) return
        const workoutId = await startWorkoutFromTemplate(template)
        navigate(`/workout/${workoutId}`)
    }

    async function remove(id: string) {
        if (!confirm('Удалить шаблон?')) return
        await db.templates.delete(id)
    }

    return (
        <>
            <div className="topbar">
                <h1>ШАБЛОНЫ</h1>
            </div>
            <div className={`app-content${isEmpty ? ' is-empty' : ''}`}>
                {isEmpty ? (
                    <div className="empty">
                        <div className="empty-card">
                            <EmptyIcon />
                            <h2>Нет шаблонов</h2>
                            <p>Открой тренировку и нажми «Шаблон», чтобы сохранить её для быстрого старта</p>
                        </div>
                    </div>
                ) : (
                    templates.map((t) => (
                        <div key={t.id} className="card">
                            <div className="row space-between">
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div className="card-title">{t.name}</div>
                                    <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                                        {t.exercises
                                            .slice()
                                            .sort((a, b) => a.order - b.order)
                                            .map((e) => e.exerciseName)
                                            .join(' · ')}
                                    </div>
                                </div>
                                <button className="btn btn-solid" onClick={() => start(t.id)}>
                                    Старт
                                </button>
                            </div>
                            <button className="btn btn-ghost" style={{ marginTop: 4, paddingLeft: 0 }} onClick={() => remove(t.id)}>
                                Удалить
                            </button>
                        </div>
                    ))
                )}
            </div>
        </>
    )
}
