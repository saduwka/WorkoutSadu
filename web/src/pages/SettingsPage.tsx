import { useRef, useState } from 'react'
import { downloadBackupFile, importBackupFile, restoreFromPi, uploadToPi } from '../lib/backup'
import { loadSettings, saveSettings } from '../lib/utils'

export function SettingsPage() {
    const initial = loadSettings()
    const [baseUrl, setBaseUrl] = useState(initial.baseUrl)
    const [token, setToken] = useState(initial.token)
    const [message, setMessage] = useState('')
    const [busy, setBusy] = useState(false)
    const fileRef = useRef<HTMLInputElement>(null)

    function persist() {
        saveSettings(baseUrl, token)
        setMessage('Настройки сохранены')
    }

    async function run(action: () => Promise<{ ok: boolean; message: string }>) {
        setBusy(true)
        setMessage('')
        try {
            saveSettings(baseUrl, token)
            const result = await action()
            setMessage(result.message)
        } catch (e) {
            setMessage(e instanceof Error ? e.message : 'Ошибка сети')
        } finally {
            setBusy(false)
        }
    }

    async function onFile(file: File | undefined) {
        if (!file) return
        setBusy(true)
        try {
            const counts = await importBackupFile(file)
            setMessage(
                `Импорт: ${counts.workouts} тренировок, ${counts.exercises} упражнений, ${counts.templates} шаблонов`,
            )
        } catch (e) {
            setMessage(e instanceof Error ? e.message : 'Не удалось прочитать файл')
        } finally {
            setBusy(false)
            if (fileRef.current) fileRef.current.value = ''
        }
    }

    return (
        <>
            <div className="topbar">
                <h1>НАСТРОЙКИ</h1>
            </div>
            <div className="app-content stack">
                <div className="card stack">
                    <div className="label">БЭКАП НА PI</div>
                    <input
                        className="input"
                        value={baseUrl}
                        onChange={(e) => setBaseUrl(e.target.value)}
                        placeholder="https://dietpi… или http://100.99.85.87:8787"
                    />
                    <input
                        className="input"
                        value={token}
                        onChange={(e) => setToken(e.target.value)}
                        placeholder="Bearer token"
                        type="password"
                        autoComplete="off"
                    />
                    <button className="btn" onClick={persist} disabled={busy}>
                        Сохранить
                    </button>
                    <button className="btn btn-primary" disabled={busy} onClick={() => run(uploadToPi)}>
                        Бэкап сейчас
                    </button>
                    <button className="btn" disabled={busy} onClick={() => run(restoreFromPi)}>
                        Восстановить с Pi
                    </button>
                    <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                        Для GitHub Pages нужен HTTPS до Pi (Tailscale Serve). Телефон должен быть в Tailscale.
                    </p>
                </div>

                <div className="card stack">
                    <div className="label">ФАЙЛ</div>
                    <button className="btn btn-primary" disabled={busy} onClick={() => downloadBackupFile()}>
                        Скачать JSON
                    </button>
                    <button className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>
                        Импорт JSON
                    </button>
                    <input
                        ref={fileRef}
                        type="file"
                        accept="application/json,.json"
                        hidden
                        onChange={(e) => onFile(e.target.files?.[0])}
                    />
                </div>

                {message && <div className="card">{message}</div>}
            </div>
        </>
    )
}
