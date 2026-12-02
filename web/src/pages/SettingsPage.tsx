import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    applyBackupPayload,
    downloadBackupFile,
    fetchFromPi,
    localCounts,
    readBackupFile,
    restorePayload,
    restoreSnapshot,
    uploadPreflight,
    uploadToPi,
} from '../lib/backup'
import { db } from '../lib/db'
import { DEFAULT_BACKUP_URL, loadSettings, networkErrorMessage, saveSettings } from '../lib/utils'

function formatSnapshotDate(iso: string) {
    return new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function SettingsPage() {
    const navigate = useNavigate()
    const [initial] = useState(loadSettings)
    const [baseUrl, setBaseUrl] = useState(initial.baseUrl)
    const [token, setToken] = useState(initial.token)
    const [message, setMessage] = useState('')
    const [busy, setBusy] = useState(false)
    const fileRef = useRef<HTMLInputElement>(null)
    const snapshot = useLiveQuery(() => db.snapshots.orderBy('createdAt').last(), [])

    function persist() {
        saveSettings(baseUrl, token)
        setMessage('Настройки сохранены')
    }

    async function guarded(action: () => Promise<string | null>) {
        setBusy(true)
        setMessage('')
        try {
            saveSettings(baseUrl, token)
            const result = await action()
            if (result) setMessage(result)
        } catch (e) {
            setMessage(e instanceof Error ? e.message : networkErrorMessage(e))
        } finally {
            setBusy(false)
        }
    }

    const onUpload = () =>
        guarded(async () => {
            const pre = await uploadPreflight()
            if (!pre.ok) return pre.message
            if (pre.warning && !confirm(pre.warning)) return 'Отменено'
            return (await uploadToPi()).message
        })

    const onRestore = () =>
        guarded(async () => {
            const remote = await fetchFromPi()
            if (!remote.ok) return remote.message
            const local = await localCounts()
            const ok = confirm(
                `Заменить данные в браузере бэкапом с Pi?\n\n` +
                    `Сейчас: ${local.workouts} тренировок, ${local.templates} шаблонов.\n` +
                    `В бэкапе: ${remote.counts.workouts} тренировок, ${remote.counts.templates} шаблонов.\n\n` +
                    `Текущие данные сохранятся в локальный снимок, их можно будет вернуть.`,
            )
            if (!ok) return 'Отменено'
            return (await restorePayload(remote.payload)).message
        })

    async function onFile(file?: File) {
        if (!file) return
        await guarded(async () => {
            try {
                const payload = await readBackupFile(file)
                const local = await localCounts()
                const ok = confirm(
                    `Заменить данные в браузере содержимым файла «${file.name}»?\n\n` +
                        `Сейчас: ${local.workouts} тренировок. Текущие данные сохранятся в локальный снимок.\n` +
                        `Чтобы добавить, не заменяя, используй импорт на главном экране.`,
                )
                if (!ok) return 'Отменено'
                const counts = await applyBackupPayload(payload, 'replace')
                return `Импорт: ${counts.workouts} тренировок, ${counts.exercises} упражнений, ${counts.templates} шаблонов`
            } finally {
                if (fileRef.current) fileRef.current.value = ''
            }
        })
    }

    const onUndo = () =>
        guarded(async () => {
            if (snapshot?.id == null) return null
            const ok = confirm(
                `Вернуть данные из снимка от ${formatSnapshotDate(snapshot.createdAt)} (${snapshot.workouts.length} тренировок)? Текущие данные будут заменены.`,
            )
            if (!ok) return 'Отменено'
            const counts = await restoreSnapshot(snapshot.id)
            return `Возвращено: ${counts.workouts} тренировок, ${counts.templates} шаблонов`
        })

    return (
        <div className="screen">
            <div className="nav">
                <button type="button" className="nav-side" onClick={() => navigate('/')} aria-label="Назад">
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
                        inputMode="url"
                        autoCapitalize="off"
                        autoCorrect="off"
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
                    <button className="btn btn-primary" type="button" disabled={busy} onClick={onUpload}>
                        Бэкап сейчас
                    </button>
                    <button className="btn" type="button" disabled={busy} onClick={onRestore}>
                        Восстановить с Pi
                    </button>
                    <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                        Разделы iOS (финансы, привычки, задачи, профиль, питание) сохраняются в бэкапе без изменений.
                    </p>
                </div>

                <div className="card stack">
                    <div className="label">ФАЙЛ</div>
                    <button className="btn btn-primary" type="button" disabled={busy} onClick={() => downloadBackupFile()}>
                        Скачать JSON
                    </button>
                    <button className="btn" type="button" disabled={busy} onClick={() => fileRef.current?.click()}>
                        Заменить из JSON
                    </button>
                    <input
                        ref={fileRef}
                        type="file"
                        accept="application/json,.json"
                        hidden
                        onChange={(e) => onFile(e.target.files?.[0])}
                    />
                </div>

                {snapshot && (
                    <div className="card stack">
                        <div className="label">ЛОКАЛЬНЫЙ СНИМОК</div>
                        <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                            {snapshot.reason} · {formatSnapshotDate(snapshot.createdAt)} · {snapshot.workouts.length} тренировок
                        </p>
                        <button className="btn" type="button" disabled={busy} onClick={onUndo}>
                            Откатить последнее восстановление
                        </button>
                    </div>
                )}

                {message && <div className="card">{message}</div>}
            </div>
        </div>
    )
}
