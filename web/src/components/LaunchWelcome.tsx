import { useEffect, useState } from 'react'
import { loadDisplayName } from '../lib/profile'
import { greetingFor, welcomeDate } from '../lib/welcome'

/** Экран приветствия при запуске — порт LaunchWelcomeView из iOS-приложения. */

const VISIBLE_MS = 1800
const FADE_MS = 450

export function LaunchWelcome() {
    const [phase, setPhase] = useState<'in' | 'shown' | 'out' | 'gone'>('in')
    const [now] = useState(() => new Date())
    const name = loadDisplayName()

    useEffect(() => {
        const raf = requestAnimationFrame(() => setPhase('shown'))
        const t1 = setTimeout(() => setPhase((p) => (p === 'gone' ? p : 'out')), VISIBLE_MS)
        return () => {
            cancelAnimationFrame(raf)
            clearTimeout(t1)
        }
    }, [])

    useEffect(() => {
        if (phase !== 'out') return
        const t = setTimeout(() => setPhase('gone'), FADE_MS)
        return () => clearTimeout(t)
    }, [phase])

    if (phase === 'gone') return null

    return (
        <div
            className={`launch-welcome ${phase}`}
            role="presentation"
            onClick={() => setPhase('out')}
        >
            <div className="launch-welcome-inner">
                <div className="lw-date">{welcomeDate(now)}</div>
                <div className="lw-greeting">{greetingFor(now.getHours())}</div>
                {name && <div className="lw-name">{name}</div>}
            </div>
        </div>
    )
}
