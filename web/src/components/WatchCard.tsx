import { useCallback, useEffect, useRef, useState } from 'react'
import type { Workout } from '../lib/types'
import { isSparse, shortcutInput, shortcutUrl, syncWatchData } from '../lib/watch'
import { formatShortDateTime } from '../lib/utils'
import { IconHeart } from './Icons'

const PENDING_KEY = 'watch.pending'
const GUIDE_URL = 'https://github.com/saduwka/WorkoutSadu/blob/main/APPLE_WATCH_SHORTCUT.md'

function Sparkline({ values }: { values: number[] }) {
    if (values.length < 2) return null
    const w = 300
    const h = 56
    const min = Math.min(...values)
    const max = Math.max(...values)
    const span = Math.max(1, max - min)
    const pts = values
        .map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 4 - ((v - min) / span) * (h - 8)).toFixed(1)}`)
        .join(' ')
    return (
        <svg className="watch-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-label="График пульса">
            <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
    )
}

export function WatchCard({ workout, durationSec, onToast }: { workout: Workout; durationSec: number | null; onToast: (t: string) => void }) {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const timers = useRef<number[]>([])
    const url = shortcutUrl(workout)
    const data = workout.watch

    const sync = useCallback(
        async (quiet: boolean): Promise<boolean> => {
            setBusy(true)
            const res = await syncWatchData(workout.id)
            setBusy(false)
            if (!res.ok) {
                setError(res.message)
                return false
            }
            setError('')
            if (res.data) {
                sessionStorage.removeItem(PENDING_KEY)
                onToast('Данные с часов загружены')
                return true
            }
            if (!quiet) setError('На Pi пока нет данных для этой тренировки. Запусти команду или подожди пару секунд.')
            return false
        },
        [workout.id, onToast],
    )

    // Вернулись из «Команд» — команда могла ещё отправлять данные, пробуем несколько раз.
    useEffect(() => {
        const clear = () => {
            timers.current.forEach((t) => window.clearTimeout(t))
            timers.current = []
        }
        const onVisible = () => {
            if (document.visibilityState !== 'visible') return
            if (sessionStorage.getItem(PENDING_KEY) !== workout.id) return
            clear()
            ;[500, 3000, 8000].forEach((delay, i, all) => {
                timers.current.push(
                    window.setTimeout(async () => {
                        if (sessionStorage.getItem(PENDING_KEY) !== workout.id) return
                        const ok = await sync(i < all.length - 1)
                        if (ok) clear()
                    }, delay),
                )
            })
        }
        document.addEventListener('visibilitychange', onVisible)
        window.addEventListener('focus', onVisible)
        return () => {
            document.removeEventListener('visibilitychange', onVisible)
            window.removeEventListener('focus', onVisible)
            clear()
        }
    }, [workout.id, sync])

    async function runShortcut() {
        const input = shortcutInput(workout)
        if (!url || !input) return
        setError('')
        sessionStorage.setItem(PENDING_KEY, workout.id)
        // Текст из URL на части версий iOS не доходит до команды — дублируем в буфер обмена,
        // команда берёт данные из «Буфера обмена / Clipboard».
        try {
            await navigator.clipboard.writeText(input)
        } catch {
            // нет доступа к буферу — остаётся текст в URL
        }
        window.location.href = url
    }

    if (!url && !data) return null

    return (
        <div className="dark-card card-pad watch-card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
                <div className="label" style={{ margin: 0 }}>
                    APPLE WATCH
                </div>
                {data && (
                    <span className="muted" style={{ fontSize: 11 }}>
                        {formatShortDateTime(data.receivedAt)}
                    </span>
                )}
            </div>

            {data ? (
                <>
                    <div className="watch-stats">
                        {data.avgHr != null && (
                            <div>
                                <div className="watch-num text-accent">
                                    <IconHeart /> {data.avgHr}
                                </div>
                                <div className="watch-cap">средний</div>
                            </div>
                        )}
                        {data.maxHr != null && (
                            <div>
                                <div className="watch-num">{data.maxHr}</div>
                                <div className="watch-cap">макс</div>
                            </div>
                        )}
                        {data.minHr != null && (
                            <div>
                                <div className="watch-num">{data.minHr}</div>
                                <div className="watch-cap">мин</div>
                            </div>
                        )}
                        {data.kcal != null && (
                            <div>
                                <div className="watch-num" style={{ color: 'var(--accent-gold)' }}>
                                    {data.kcal}
                                </div>
                                <div className="watch-cap">ккал</div>
                            </div>
                        )}
                    </div>
                    {data.hr && <Sparkline values={data.hr} />}
                    {isSparse(data, durationSec) && (
                        <p className="muted watch-note">
                            Мало замеров пульса ({data.hrSamples}). Запускай «Силовую тренировку» на часах — тогда пульс пишется каждые несколько секунд.
                        </p>
                    )}
                </>
            ) : (
                <p className="muted watch-note">Пульс и калории с часов за время тренировки.</p>
            )}

            {error && <p className="watch-note watch-error">{error}</p>}

            <div className="row" style={{ gap: 8, marginTop: 10 }}>
                {url && (
                    <button type="button" className="btn btn-primary grow" disabled={busy} onClick={() => void runShortcut()}>
                        {data ? 'Отправить заново' : 'Подтянуть с часов'}
                    </button>
                )}
                <button type="button" className="btn" disabled={busy} onClick={() => void sync(false)}>
                    {busy ? '…' : 'Проверить'}
                </button>
            </div>
            {!data && (
                <a className="muted watch-note" href={GUIDE_URL} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: 8 }}>
                    Как настроить команду iOS →
                </a>
            )}
        </div>
    )
}
