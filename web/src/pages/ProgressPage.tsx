import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db } from '../lib/db'
import { formatVolume, workoutVolume } from '../lib/utils'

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
    const workouts = useLiveQuery(() => db.workouts.orderBy('date').toArray(), []) ?? []
    const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? []
    const [range, setRange] = useState<Range>('Месяц')

    const filtered = useMemo(() => {
        const start = rangeStart(range)
        return workouts.filter((w) => {
            if (!start) return true
            return new Date(w.date) >= start
        })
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

    const bestByExercise = useMemo(() => {
        const exMap = new Map(exercises.map((e) => [e.id, e]))
        const best = new Map<string, { name: string; weight: number; reps: number }>()
        for (const w of filtered) {
            for (const we of w.exercises) {
                const ex = exMap.get(we.exerciseId)
                if (!ex) continue
                for (const set of we.sets) {
                    if (!set.isCompleted || set.weight <= 0) continue
                    const prev = best.get(ex.id)
                    if (!prev || set.weight > prev.weight || (set.weight === prev.weight && set.reps > prev.reps)) {
                        best.set(ex.id, { name: ex.name, weight: set.weight, reps: set.reps })
                    }
                }
            }
        }
        return [...best.values()].sort((a, b) => b.weight - a.weight).slice(0, 12)
    }, [filtered, exercises])

    return (
        <>
            <div className="topbar">
                <h1>ПРОГРЕСС</h1>
            </div>
            <div className="app-content stack">
                <div className="chips">
                    {(['7д', 'Месяц', '3М', 'Всё'] as Range[]).map((r) => (
                        <button key={r} className={`chip ${range === r ? 'on' : ''}`} onClick={() => setRange(r)}>
                            {r}
                        </button>
                    ))}
                </div>

                <div className="card">
                    <div className="row space-between">
                        <div>
                            <div className="label">ТРЕНИРОВКИ</div>
                            <div style={{ fontSize: 28, fontWeight: 800 }}>{totalWorkouts}</div>
                        </div>
                        <div>
                            <div className="label">СЕТЫ</div>
                            <div style={{ fontSize: 28, fontWeight: 800 }}>{totalSets}</div>
                        </div>
                        <div>
                            <div className="label">ОБЪЁМ</div>
                            <div style={{ fontSize: 28, fontWeight: 800 }}>{formatVolume(totalVolume)}</div>
                        </div>
                    </div>
                </div>

                <div className="card stack">
                    <div className="label">ПО ГРУППАМ</div>
                    {byPart.length === 0 && <div className="muted">Нет данных</div>}
                    {byPart.map((p) => (
                        <div key={p.name}>
                            <div className="row space-between" style={{ marginBottom: 6 }}>
                                <span>{p.name}</span>
                                <span className="muted">{p.sets}</span>
                            </div>
                            <div className="bar">
                                <span style={{ width: `${p.pct}%` }} />
                            </div>
                        </div>
                    ))}
                </div>

                <div className="card stack">
                    <div className="label">ЛУЧШИЕ ВЕСА</div>
                    {bestByExercise.length === 0 && <div className="muted">Нет данных</div>}
                    {bestByExercise.map((b) => (
                        <div key={b.name} className="row space-between">
                            <span>{b.name}</span>
                            <span style={{ color: 'var(--accent)', fontWeight: 700 }}>
                                {b.weight} кг × {b.reps}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        </>
    )
}
