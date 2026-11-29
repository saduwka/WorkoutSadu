type Props = {
    label: string
    value: number
    step: number
    min?: number
    max?: number
    decimals?: number
    onChange: (value: number) => void
}

export function BubbleStepper({
    label,
    value,
    step,
    min = -999,
    max = 999,
    decimals = 0,
    onChange,
}: Props) {
    const fmt = decimals > 0 ? value.toFixed(decimals) : String(Math.round(value))

    return (
        <div className="bubble">
            <div className="blabel">{label}</div>
            <div className="controls">
                <button
                    type="button"
                    onClick={() => {
                        const next = value - step
                        if (next >= min) onChange(Number(next.toFixed(2)))
                    }}
                >
                    −
                </button>
                <div className="val">{fmt}</div>
                <button
                    type="button"
                    onClick={() => {
                        const next = value + step
                        if (next <= max) onChange(Number(next.toFixed(2)))
                    }}
                >
                    +
                </button>
            </div>
        </div>
    )
}
