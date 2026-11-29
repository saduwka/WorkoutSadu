import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { downloadBackupFile, importBackupFile, restoreFromPi, uploadToPi } from '../lib/backup'
import { DEFAULT_BACKUP_URL, loadSettings, networkErrorMessage, saveSettings } from '../lib/utils'

export function SettingsPage() {
    const navigate = useNavigate()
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
            setMessage((await action()).message)
        } catch (e) {
            setMessage(networkErrorMessage(e))
        } finally {
            setBusy(false)
        }
    }

    async function onFile(file?: File) {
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
        <div className="screen">
            <div className="nav">
                <button type="button" className="nav-side" onClick={() => navigate('/')}>
                    ‹
                </button>
                <div className="nav-title">НАСТРОЙКИ</div>
                <div className="nav-side" />
            </div>
            <div className="scroll settings-stack">
                <div className="card stack">
                    <div className="label">БЭКАП НА PI</div>
                    <input
                        className="input"
                        value={baseUrl}
                        onChange={(e) => setBaseUrl(e.target.value)}
                        placeholder={DEFAULT_BACKUP_URL}
                    />
                    <input
                        className="input"
                        value={token}
                        onChange={(e) => setToken(e.target.value)}
                        placeholder="Bearer token"
                        type="password"
                        autoComplete="off"
                    />
                    <button className="btn" type="button" onClick={persist} disabled={busy}>
                        Сохранить
                    </button>
                    <button className="btn btn-primary" type="button" disabled={busy} onClick={() => run(uploadToPi)}>
                        Бэкап сейчас
                    </button>
                    <button className="btn" type="button" disabled={busy} onClick={() => run(restoreFromPi)}>
                        Восстановить с Pi
                    </button>
                    <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                        URL: {DEFAULT_BACKUP_URL}
                    </p>
                </div>

                <div className="card stack">
                    <div className="label">ФАЙЛ</div>
                    <button className="btn btn-primary" type="button" disabled={busy} onClick={() => downloadBackupFile()}>
                        Скачать JSON
                    </button>
                    <button className="btn" type="button" disabled={busy} onClick={() => fileRef.current?.click()}>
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
        </div>
    )
}
