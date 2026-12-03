import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    applyBackupPayload,
    downloadBackupFile,
    fetchFromPi,
    isAutoBackupEnabled,
    loadLastBackupResult,
    localCounts,
    recordBackupResult,
    readBackupFile,
    restorePayload,
    restoreSnapshot,
    setAutoBackupEnabled,
    uploadPreflight,
    uploadToPi,
} from '../lib/backup'
import { IconChevronLeft } from '../components/Icons'
import { db } from '../lib/db'
import {
    DEFAULT_BODY_WEIGHT,
    loadBodyWeightOverride,
    loadDisplayName,
    saveBodyWeightOverride,
    saveDisplayName,
    useIosBodyWeight,
} from '../lib/profile'
import { DEFAULT_BACKUP_URL, formatShortDateTime, loadSettings, networkErrorMessage, saveSettings } from '../lib/utils'
import { loadShortcutName, saveShortcutName, WATCH_SHORTCUT_NAME } from '../lib/watch'

const formatSnapshotDate = formatShortDateTime

export function SettingsPage() {
    const navigate = useNavigate()
    const [initial] = useState(loadSettings)
    const [baseUrl, setBaseUrl] = useState(initial.baseUrl)
    const [token, setToken] = useState(initial.token)
    const [shortcutName, setShortcutName] = useState(loadShortcutName)
    const [message, setMessage] = useState('')
    const [busy, setBusy] = useState(false)
    const fileRef = useRef<HTMLInputElement>(null)
    const snapshot = useLiveQuery(() => db.snapshots.orderBy('createdAt').last(), [])
    const [auto, setAuto] = useState(isAutoBackupEnabled)
    const [lastResult, setLastResult] = useState(loadLastBackupResult)
    const iosWeight = useIosBodyWeight()
    const [weight, setWeight] = useState(() => String(loadBodyWeightOverride() ?? ''))

    const [displayName, setDisplayName] = useState(loadDisplayName)

    function saveName() {
        saveDisplayName(displayName)
        setDisplayName(loadDisplayName())
        setMessage('Имя сохранено')
    }

    function saveWeight() {
        const n = Number(weight.replace(',', '.'))
        saveBodyWeightOverride(Number.isFinite(n) && n > 0 ? n : null)
        if (!(Number.isFinite(n) && n > 0)) setWeight('')
        setMessage('Вес сохранён')
    }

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
            const res = await uploadToPi()
            recordBackupResult(res.ok, res.message, false)
            setLastResult(loadLastBackupResult())
            return res.message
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
                    <IconChevronLeft />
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
                    <label className="row" style={{ gap: 10, fontSize: 14 }}>
                        <input
                            type="checkbox"
                            checked={auto}
                            onChange={(e) => {
                                setAuto(e.target.checked)
                                setAutoBackupEnabled(e.target.checked)
                            }}
                        />
                        Бэкап на Pi после завершения тренировки
                    </label>
                    {lastResult && (
                        <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                            {lastResult.auto ? 'Автобэкап' : 'Последний бэкап'}:{' '}
                            {formatSnapshotDate(lastResult.at)} · {lastResult.ok ? 'успешно' : lastResult.message}
                        </p>
                    )}
                    <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                        Разделы iOS (финансы, привычки, задачи, профиль, питание) сохраняются в бэкапе без изменений.
                    </p>
                </div>

                <div className="card stack">
                    <div className="label">APPLE WATCH</div>
                    <input
                        className="input"
                        value={shortcutName}
                        onChange={(e) => setShortcutName(e.target.value)}
                        onBlur={() => saveShortcutName(shortcutName)}
                        placeholder={WATCH_SHORTCUT_NAME}
                        autoCapitalize="off"
                        autoCorrect="off"
                        aria-label="Имя команды iOS"
                    />
                    <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                        Пульс и калории приходят через команду iOS на тот же Pi. Имя должно совпадать с командой в «Командах».{' '}
                        <a href="https://github.com/saduwka/WorkoutSadu/blob/main/APPLE_WATCH_SHORTCUT.md" target="_blank" rel="noreferrer">
                            Инструкция →
                        </a>
                    </p>
                </div>

                <div className="card stack">
                    <div className="label">ИМЯ (ДЛЯ ПРИВЕТСТВИЯ)</div>
                    <input
                        className="input"
                        value={displayName}
                        maxLength={40}
                        autoComplete="given-name"
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Как к тебе обращаться"
                    />
                    <button className="btn" type="button" onClick={saveName}>
                        Сохранить имя
                    </button>
                </div>

                <div className="card stack">
                    <div className="label">ВЕС ТЕЛА (ДЛЯ КАЛОРИЙ)</div>
                    <input
                        className="input"
                        inputMode="decimal"
                        value={weight}
                        onChange={(e) => setWeight(e.target.value)}
                        placeholder={`${iosWeight ?? DEFAULT_BODY_WEIGHT} кг${iosWeight ? ' — из профиля iOS' : ' — по умолчанию'}`}
                    />
                    <button className="btn" type="button" onClick={saveWeight}>
                        Сохранить вес
                    </button>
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
