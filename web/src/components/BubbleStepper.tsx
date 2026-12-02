type Props = {
    label: string
    value: number
    step: number
    min?: number
    max?: number
    decimals?: number
    /** Получает приращение (±step); итоговое значение считается от свежих данных в БД. */
    onStep: (delta: number) => void
}

export function BubbleStepper({ label, value, step, min = -999, max = 999, decimals = 0, onStep }: Props) {
    const fmt = decimals > 0 ? value.toFixed(decimals) : String(Math.round(value))

    return (
        <div className="bubble">
            <div className="blabel">{label}</div>
            <div className="controls">
                <button
                    type="button"
                    aria-label={`Уменьшить ${label}`}
                    disabled={value - step < min}
                    onClick={() => onStep(-step)}
                >
                    −
                </button>
                <div className="val">{fmt}</div>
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
