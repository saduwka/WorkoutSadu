import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db } from '../lib/db'
import { BODY_PARTS } from '../lib/types'
import { ensureExercise } from '../lib/workouts'

type Props = {
    onPick: (exerciseId: string) => void
    onClose: () => void
}

export function ExercisePicker({ onPick, onClose }: Props) {
    const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), []) ?? []
    const [query, setQuery] = useState('')
    const [part, setPart] = useState<string>('Все')
    const [newName, setNewName] = useState('')
    const [newPart, setNewPart] = useState<string>(BODY_PARTS[0])

    const filtered = useMemo(() => {
        return exercises.filter((e) => {
            if (part !== 'Все' && e.bodyPart !== part) return false
            if (!query.trim()) return true
            return e.name.toLowerCase().includes(query.trim().toLowerCase())
        })
    }, [exercises, part, query])

    async function createAndPick() {
        if (!newName.trim()) return
        const ex = await ensureExercise(newName, newPart)
        onPick(ex.id)
    }

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
                <div className="row space-between" style={{ marginBottom: 12 }}>
                    <h2 style={{ margin: 0, fontSize: 15, letterSpacing: 1 }}>УПРАЖНЕНИЕ</h2>
                    <button className="btn-ghost" onClick={onClose}>
                        Закрыть
                    </button>
                </div>

                <input
                    className="input"
                    placeholder="Поиск"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />

                <div className="chips" style={{ marginTop: 12 }}>
                    {['Все', ...BODY_PARTS].map((p) => (
                        <button key={p} className={`chip ${part === p ? 'on' : ''}`} onClick={() => setPart(p)}>
                            {p}
                        </button>
                    ))}
                </div>

                <div className="stack" style={{ marginTop: 14 }}>
                    {filtered.map((ex) => (
                        <button
                            key={ex.id}
                            className="card"
                            style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
                            onClick={() => onPick(ex.id)}
                        >
                            <div style={{ fontWeight: 700 }}>{ex.name}</div>
                            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                                {ex.bodyPart}
                            </div>
                        </button>
                    ))}
                    {filtered.length === 0 && <div className="muted">Ничего не найдено</div>}
                </div>

                <div className="card" style={{ marginTop: 16 }}>
                    <div className="label">НОВОЕ УПРАЖНЕНИЕ</div>
                    <div className="stack">
                        <input
                            className="input"
                            placeholder="Название"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                        />
                        <select className="select" value={newPart} onChange={(e) => setNewPart(e.target.value)}>
                            {BODY_PARTS.map((p) => (
                                <option key={p} value={p}>
                                    {p}
                                </option>
                            ))}
                        </select>
                        <button className="btn btn-primary" onClick={createAndPick}>
                            Создать и добавить
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}
