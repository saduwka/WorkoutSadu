import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { IconDumbbell, IconPlay, IconRepeat, IconTemplate } from '../components/Icons'
import { db } from '../lib/db'
import { EMPTY_LIST } from '../lib/hooks'
import { startWorkoutFromTemplate } from '../lib/workouts'

export function TemplatesPage() {
    const navigate = useNavigate()
    const templates = useLiveQuery(() => db.templates.orderBy('createdAt').reverse().toArray(), []) ?? EMPTY_LIST

    async function start(id: string) {
        const template = await db.templates.get(id)
        if (!template) return
        const workoutId = await startWorkoutFromTemplate(template)
        navigate(`/workout/${workoutId}`)
    }

    return (
        <div className="screen">
            <div className="nav">
                <div className="nav-side" />
                <div className="nav-title">ШАБЛОНЫ</div>
                <div className="nav-side" />
            </div>
            <div className="scroll padded-bottom list-gap stagger">
                {templates.length === 0 ? (
                    <div className="empty-swift">
                        <IconTemplate />
                        <h2>Нет шаблонов</h2>
                        <p>Открой тренировку → ••• → Сохранить шаблон</p>
                    </div>
                ) : (
                    templates.map((t) => {
                        const sorted = t.exercises.slice().sort((a, b) => a.order - b.order)
                        const totalSets = sorted.reduce((s, e) => s + e.defaultSets, 0)
                        return (
                            <div key={t.id} className="dark-card card-pad">
                                <div className="row space-between" style={{ alignItems: 'flex-start' }}>
                                    <div className="grow">
                                        <div style={{ fontSize: 16, fontWeight: 700 }}>{t.name}</div>
                                        <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                                            {sorted.map((e) => e.exerciseName).join(' · ')}
                                        </div>
                                    </div>
                                    <button type="button" className="btn-capsule" onClick={() => start(t.id)}>
                                        <IconPlay style={{ width: 12, height: 12 }} /> Старт
                                    </button>
                                </div>
                                <div className="row" style={{ marginTop: 12, gap: 14 }}>
                                    <span className="stat-pill">
                                        <IconDumbbell /> {sorted.length} упр.
                                    </span>
                                    <span className="stat-pill">
                                        <IconRepeat /> {totalSets} сетов
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    className="btn-text"
                                    style={{ marginTop: 10, padding: 0 }}
                                    onClick={async () => {
                                        if (!confirm('Удалить шаблон?')) return
                                        await db.templates.delete(t.id)
                                    }}
                                >
                                    Удалить
                                </button>
                            </div>
                        )
                    })
                )}
            </div>
        </div>
    )
}
