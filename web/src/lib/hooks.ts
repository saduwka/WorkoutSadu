import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

export const EMPTY_LIST: never[] = []

/**
 * Локальное состояние текстового поля с отложенной записью в БД.
 * Ввод не зависит от асинхронного useLiveQuery, поэтому символы не теряются
 * и курсор не прыгает. Запись — через `delay` мс после последнего ввода и на blur.
 */
export function useDebouncedField(external: string, commit: (value: string) => void, delay = 400) {
    const [value, setValue] = useState(external)
    const focused = useRef(false)
    const pending = useRef<string | null>(null)
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const commitRef = useRef(commit)
    useLayoutEffect(() => {
        commitRef.current = commit
    })

    useEffect(() => {
        if (!focused.current && pending.current === null) setValue(external)
    }, [external])

    const flush = useCallback(() => {
        if (timer.current) clearTimeout(timer.current)
        timer.current = null
        if (pending.current !== null) {
            const v = pending.current
            pending.current = null
            commitRef.current(v)
        }
    }, [])

    useEffect(() => flush, [flush])

    const onChange = useCallback(
        (next: string) => {
            setValue(next)
            pending.current = next
            if (timer.current) clearTimeout(timer.current)
            timer.current = setTimeout(flush, delay)
        },
        [delay, flush],
    )

    return {
        value,
        onChange,
        onFocus: () => {
            focused.current = true
        },
        onBlur: () => {
            focused.current = false
            flush()
        },
    }
}
