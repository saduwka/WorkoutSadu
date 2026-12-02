import { useRef, useState } from 'react'

type Props = {
    label: string
    value: number
    step: number
    min?: number
    max?: number
    decimals?: number
    /** Получает приращение (±step); итоговое значение считается от свежих данных в БД. */
    onStep: (delta: number) => void
    /** Если задан — по тапу на значение можно ввести число вручную. */
    onSet?: (value: number) => void
    /** Показать кнопку смены знака в ручном вводе (вес с помощью противовеса). */
    allowNegative?: boolean
}

function format(value: number, decimals: number) {
    const s = decimals > 0 ? value.toFixed(decimals) : String(Math.round(value))
    return s.replace('-', '−')
}

export function BubbleStepper({
    label,
    value,
    step,
    min = -999,
    max = 999,
    decimals = 0,
    onStep,
    onSet,
    allowNegative = false,
}: Props) {
    const [draft, setDraft] = useState<string | null>(null)
    const inputRef = useRef<HTMLInputElement>(null)
    const fmt = format(value, decimals)

    function startEdit() {
        if (!onSet) return
        setDraft(value === 0 ? '' : String(Number(value.toFixed(decimals))))
    }

    function commit() {
        if (draft == null) return
        const raw = draft.replace(',', '.').replace('−', '-').trim()
        setDraft(null)
        if (raw === '' || raw === '-') return
        const n = Number(raw)
        if (!Number.isFinite(n)) return
        const rounded = Number(n.toFixed(decimals))
        onSet?.(Math.min(max, Math.max(min, rounded)))
    }

    function flipSign() {
        setDraft((d) => {
            const cur = (d ?? '').trim()
            if (cur.startsWith('-') || cur.startsWith('−')) return cur.slice(1)
            return `-${cur}`
        })
        inputRef.current?.focus()
    }

    if (draft != null) {
        return (
            <div className="bubble">
                <div className="blabel">{label}</div>
                <div className="controls editing">
                    {allowNegative && (
                        <button
                            type="button"
                            aria-label="Сменить знак"
                            onPointerDown={(e) => e.preventDefault()}
                            onClick={flipSign}
                        >
                            ±
                        </button>
                    )}
                    <input
                        ref={inputRef}
                        className="val val-input"
                        inputMode="decimal"
                        enterKeyHint="done"
                        autoFocus
                        aria-label={label}
                        value={draft}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => setDraft(e.target.value)}
                        onBlur={commit}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur()
                            if (e.key === 'Escape') setDraft(null)
                        }}
                    />
                </div>
            </div>
        )
    }

    return (
        <div className="bubble">
            <div className="blabel">{value < 0 ? `${label} · ПОМОЩЬ` : label}</div>
            <div className={`controls${value < 0 ? ' negative' : ''}`}>
                <button
                    type="button"
                    aria-label={`Уменьшить ${label}`}
                    disabled={value - step < min}
                    onClick={() => onStep(-step)}
                >
                    −
                </button>
                {onSet ? (
                    <button
                        type="button"
                        className={`val${fmt.length > 5 ? ' long' : ''}`}
                        aria-label={`Ввести ${label}`}
                        onClick={startEdit}
                    >
                        {fmt}
                    </button>
                ) : (
                    <div className={`val${fmt.length > 5 ? ' long' : ''}`}>{fmt}</div>
                )}
                <button
                    type="button"
                    aria-label={`Увеличить ${label}`}
                    disabled={value + step > max}
                    onClick={() => onStep(step)}
                >
                    +
                </button>
            </div>
        </div>
    )
}
