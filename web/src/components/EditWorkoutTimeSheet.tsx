import { useState } from 'react'
import { fromLocalInput, toLocalInput } from '../lib/utils'
import type { Workout } from '../lib/types'

type Props = {
    workout: Workout
    onCancel: () => void
    onSave: (startedAt: string, finishedAt: string) => void
}

/** Порт EditWorkoutTimeSheet из iOS: правка начала и конца завершённой тренировки. */
export function EditWorkoutTimeSheet({ workout, onCancel, onSave }: Props) {
    const [start, setStart] = useState(() => {
        if (workout.startedAt) return toLocalInput(workout.startedAt)
        const d = new Date(workout.date)
        d.setHours(0, 0, 0, 0)
        return toLocalInput(d.toISOString())
    })
    const [end, setEnd] = useState(() => toLocalInput(workout.finishedAt ?? workout.date))

    const startIso = fromLocalInput(start)
    const endIso = fromLocalInput(end)
    const invalidOrder = startIso != null && endIso != null && new Date(endIso) < new Date(startIso)
    const canSave = startIso != null && endIso != null && !invalidOrder

    return (
        <div className="modal-backdrop" onClick={onCancel}>
            <div className="modal stack" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Редактировать время">
                <div className="row space-between">
                    <button type="button" className="btn-text" style={{ color: 'var(--muted)' }} onClick={onCancel}>
                        Отмена
                    </button>
                    <div className="section-label">РЕДАКТИРОВАТЬ ВРЕМЯ</div>
                    <button
                        type="button"
                        className="btn-text text-accent"
                        disabled={!canSave}
                        onClick={() => startIso && endIso && onSave(startIso, endIso)}
                    >
                        Готово
                    </button>
                </div>

                <label className="dark-card card-pad time-field">
                    <span className="section-label">НАЧАЛО ТРЕНИРОВКИ</span>
                    <input
                        className="input"
                        type="datetime-local"
                        value={start}
                        onChange={(e) => setStart(e.target.value)}
                    />
                </label>

                <label className="dark-card card-pad time-field">
                    <span className="section-label">КОНЕЦ ТРЕНИРОВКИ</span>
                    <input
                        className="input"
                        type="datetime-local"
                        value={end}
                        min={start || undefined}
                        onChange={(e) => setEnd(e.target.value)}
                    />
                </label>

                {invalidOrder && (
                    <div className="text-accent" style={{ fontSize: 12, textAlign: 'center' }}>
                        Конец должен быть позже начала
                    </div>
                )}
            </div>
        </div>
    )
}
