import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../lib/db'
import { startWorkoutFromTemplate } from '../lib/workouts'

export function TemplatesPage() {
    const navigate = useNavigate()
    const templates = useLiveQuery(() => db.templates.orderBy('createdAt').reverse().toArray(), []) ?? []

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
            <div className="app-content">
                {templates.length === 0 ? (
                    <div className="empty">
                        <h2>Нет шаблонов</h2>
                        <p>Открой тренировку → «Шаблон»</p>
                    </div>
                ) : (
                    templates.map((t) => (
                        <div key={t.id} className="card">
                            <div className="row space-between">
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontWeight: 700 }}>{t.name}</div>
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
                            <button className="btn-ghost" style={{ marginTop: 8, paddingLeft: 0 }} onClick={() => remove(t.id)}>
                                Удалить
                            </button>
                        </div>
                    ))
                )}
            </div>
        </>
    )
}
