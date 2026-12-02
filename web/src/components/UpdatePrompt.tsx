import { useRegisterSW } from 'virtual:pwa-register/react'

const CHECK_INTERVAL_MS = 60 * 60 * 1000

/** Новая версия не перезагружает страницу сама (чтобы не сбить тренировку) — пользователь жмёт «Обновить». */
export function UpdatePrompt() {
    const {
        needRefresh: [needRefresh, setNeedRefresh],
        updateServiceWorker,
    } = useRegisterSW({
        onRegisteredSW(_url, registration) {
            if (!registration) return
            setInterval(() => {
                if (navigator.onLine) void registration.update()
            }, CHECK_INTERVAL_MS)
        },
    })

    if (!needRefresh) return null

    return (
        <div className="update-banner" role="status">
            <span>Доступна новая версия</span>
            <button type="button" className="btn-text" onClick={() => setNeedRefresh(false)}>
                Позже
            </button>
            <button type="button" className="btn-capsule" onClick={() => updateServiceWorker(true)}>
                Обновить
            </button>
        </div>
    )
}
