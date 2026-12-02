import { useState } from 'react'
import type { CardioField, WorkoutExercise } from '../lib/types'

type FieldDef = {
    key: CardioField
    label: string
    unit: string
    /** Значение в БД → значение в поле ввода */
    toInput: (v: number) => number
    /** Значение из поля ввода → значение в БД */
    fromInput: (v: number) => number
    decimals: number
}

const FIELDS: FieldDef[] = [
    { key: 'cardioTimeSeconds', label: 'ВРЕМЯ', unit: 'мин', toInput: (v) => v / 60, fromInput: (v) => Math.round(v * 60), decimals: 1 },
    { key: 'distance', label: 'ДИСТАНЦИЯ', unit: 'км', toInput: (v) => v, fromInput: (v) => v, decimals: 2 },
    { key: 'cardioHeartRateBpm', label: 'ПУЛЬС', unit: 'уд/мин', toInput: (v) => v, fromInput: (v) => Math.round(v), decimals: 0 },
    { key: 'cardioSteps', label: 'ШАГИ', unit: '', toInput: (v) => v, fromInput: (v) => Math.round(v), decimals: 0 },
    { key: 'cardioPowerWatts', label: 'МОЩНОСТЬ', unit: 'Вт', toInput: (v) => v, fromInput: (v) => v, decimals: 0 },
]

function format(v: number, decimals: number) {
    return String(Number(v.toFixed(decimals)))
}

function CardioInput({
    def,
    value,
    onCommit,
}: {
    def: FieldDef
    value: number | null | undefined
    onCommit: (key: CardioField, value: number | null) => void
}) {
    const external = value == null ? '' : format(def.toInput(value), def.decimals)
    const [draft, setDraft] = useState<string | null>(null)
    const text = draft ?? external

    function commit() {
        const normalized = text.replace(',', '.').trim()
        setDraft(null)
        if (normalized === external) return
        if (!normalized) return onCommit(def.key, null)
        const n = Number(normalized)
        if (!Number.isFinite(n) || n < 0) return
        onCommit(def.key, def.fromInput(n))
    }

    return (
        <label className="cardio-field">
            <span className="section-label">{def.label}</span>
            <span className="cardio-input-row">
                <input
                    className="field-input"
                    inputMode="decimal"
                    placeholder="—"
                    value={text}
                    onChange={(e) => setDraft(e.target.value)}
                    onFocus={() => setDraft(external)}
                    onBlur={commit}
                />
                {def.unit && <span className="muted">{def.unit}</span>}
            </span>
        </label>
    )
}

export function CardioCard({
    exercise,
    onCommit,
}: {
    exercise: WorkoutExercise
    onCommit: (key: CardioField, value: number | null) => void
}) {
    return (
        <div className="dark-card card-pad cardio-grid">
            {FIELDS.map((def) => (
                <CardioInput key={def.key} def={def} value={exercise[def.key]} onCommit={onCommit} />
            ))}
        </div>
    )
}
