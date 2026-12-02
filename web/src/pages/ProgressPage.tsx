import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db } from '../lib/db'
import { bestWeight } from '../lib/pr'
import { EMPTY_LIST } from '../lib/hooks'
import { formatVolume, workoutVolume, formatKg } from '../lib/utils'

type Range = '7д' | 'Месяц' | '3М' | 'Всё'

function rangeStart(range: Range): Date | null {
    const now = new Date()
    if (range === 'Всё') return null
    const d = new Date(now)
    if (range === '7д') d.setDate(d.getDate() - 7)
    if (range === 'Месяц') d.setMonth(d.getMonth() - 1)
    if (range === '3М') d.setMonth(d.getMonth() - 3)
    return d
}

export function ProgressPage() {
    const allWorkouts = useLiveQuery(() => db.workouts.orderBy('date').toArray(), []) ?? EMPTY_LIST
    const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? EMPTY_LIST
    const workouts = useMemo(() => allWorkouts.filter((w) => w.finishedAt), [allWorkouts])
    const [range, setRange] = useState<Range>('Месяц')
    const [tab, setTab] = useState(0)

    const filtered = useMemo(() => {
        const start = rangeStart(range)
        return workouts.filter((w) => (!start ? true : new Date(w.date) >= start))
    }, [workouts, range])

    const totalWorkouts = filtered.length
    const totalVolume = filtered.reduce((s, w) => s + workoutVolume(w), 0)
    const totalSets = filtered.reduce(
        (s, w) => s + w.exercises.flatMap((e) => e.sets).filter((x) => x.isCompleted).length,
        0,
    )

    const byPart = useMemo(() => {
        const map = new Map<string, number>()
        const exMap = new Map(exercises.map((e) => [e.id, e]))
        for (const w of filtered) {
            for (const we of w.exercises) {
                const part = exMap.get(we.exerciseId)?.bodyPart ?? 'Другое'
                const sets = we.sets.filter((s) => s.isCompleted).length
                map.set(part, (map.get(part) ?? 0) + sets)
            }
        }
        const max = Math.max(1, ...map.values())
        return [...map.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([name, sets]) => ({ name, sets, pct: (sets / max) * 100 }))
    }, [filtered, exercises])

    const records = useMemo(() => {
        const list: { id: string; name: string; weight: number; bodyPart: string }[] = []
        for (const ex of exercises) {
            const best = bestWeight(ex.id, workouts)
            if (best != null && Number.isFinite(best) && best !== 0) list.push({ id: ex.id, name: ex.name, weight: best, bodyPart: ex.bodyPart })
        }
        return list.sort((a, b) => b.weight - a.weight)
    }, [exercises, workouts])

    return (
        <div className="screen">
            <div className="nav">
                <div className="nav-side" />
                <div className="nav-title">ПРОГРЕСС</div>
                <div className="nav-side" />
            </div>

            <div className="chips" style={{ padding: '0 16px' }}>
                {['Статистика', 'Рекорды'].map((label, i) => (
                    <button key={label} type="button" className={`chip ${tab === i ? 'on' : ''}`} onClick={() => setTab(i)}>
                        {label}
                    </button>
                ))}
            </div>

            <div className="scroll padded-bottom stack">
                {tab === 0 && (
                    <>
                        <div className="chips">
                            {(['7д', 'Месяц', '3М', 'Всё'] as Range[]).map((r) => (
                                <button key={r} type="button" className={`chip ${range === r ? 'on' : ''}`} onClick={() => setRange(r)}>
                                    {r}
                                </button>
                            ))}
                        </div>

                        <div className="dark-card card-pad">
                            <div className="row space-between">
                                <div>
                                    <div className="section-label">ТРЕНИРОВКИ</div>
                                    <div className="display" style={{ fontSize: 34, marginTop: 6 }}>
                                        {totalWorkouts}
                                    </div>
                                </div>
                                <div>
                                    <div className="section-label">СЕТЫ</div>
                                    <div className="display" style={{ fontSize: 34, marginTop: 6 }}>
                                        {totalSets}
                                    </div>
                                </div>
                                <div>
                                    <div className="section-label">ОБЪЁМ</div>
                                    <div className="display" style={{ fontSize: 34, marginTop: 6 }}>
                                        {formatVolume(totalVolume)}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="dark-card card-pad stack">
                            <div className="section-label">ПО ГРУППАМ</div>
                            {byPart.length === 0 && <div className="muted">Нет данных</div>}
                            {byPart.map((p) => (
                                <div key={p.name}>
                                    <div className="row space-between" style={{ marginBottom: 6 }}>
                                        <span>{p.name}</span>
                                        <span className="muted">{p.sets}</span>
                                    </div>
                                    <div style={{ height: 8, borderRadius: 999, background: 'var(--surface2)', overflow: 'hidden' }}>
                                        <div style={{ width: `${p.pct}%`, height: '100%', background: 'var(--accent)' }} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}

                {tab === 1 && (
                    <div className="dark-card">
                        {records.length === 0 && (
                            <div className="empty-swift">
                                <h2>Нет рекордов</h2>
                                <p>Заверши сеты с весом</p>
                            </div>
                        )}
                        {records.map((r, i) => (
                            <div key={r.id}>
                                {i > 0 && <div className="divider" />}
                                <div className="row space-between" style={{ padding: '14px 16px' }}>
                                    <div>
                                        <div style={{ fontWeight: 600 }}>{r.name}</div>
                                        <div className="muted" style={{ fontSize: 12 }}>
                                            {r.bodyPart}
                                        </div>
                                    </div>
                                    <div className="text-gold" style={{ fontWeight: 700 }}>
                                        {formatKg(r.weight)}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}
