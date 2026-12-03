import { beforeEach, describe, expect, it } from 'vitest'
import { httpErrorMessage } from '../backup'
import { DEFAULT_BACKUP_URL, loadSettings } from '../utils'

const store = new Map<string, string>()
globalThis.localStorage ??= {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
        return store.size
    },
} as Storage

describe('backup settings', () => {
    beforeEach(() => localStorage.clear())

    it('по умолчанию — Funnel-адрес на 8443', () => {
        expect(DEFAULT_BACKUP_URL).toBe('https://dietpi.tail73af56.ts.net:8443/wsbackup')
        expect(loadSettings().baseUrl).toBe(DEFAULT_BACKUP_URL)
    })

    it('старые адреса по умолчанию переезжают на Funnel', () => {
        for (const old of [
            'http://100.99.85.87:8787',
            'https://dietpi.tail73af56.ts.net/wsbackup',
            'https://dietpi.tail73af56.ts.net/wsbackup/',
        ]) {
            localStorage.setItem('backup.baseUrl', old)
            expect(loadSettings().baseUrl).toBe(DEFAULT_BACKUP_URL)
        }
    })

    it('свой адрес не трогаем', () => {
        localStorage.setItem('backup.baseUrl', 'https://my.example.com/backup')
        expect(loadSettings().baseUrl).toBe('https://my.example.com/backup')
    })
})

describe('httpErrorMessage', () => {
    it('401 / 429 / 502 / JSON error', async () => {
        expect(await httpErrorMessage(new Response('x', { status: 401 }))).toMatch(/Неверный токен/)
        expect(
            await httpErrorMessage(new Response('x', { status: 429, headers: { 'Retry-After': '600' } })),
        ).toMatch(/через 10 мин/)
        expect(await httpErrorMessage(new Response('', { status: 502 }))).toMatch(/не отвечает/)
        expect(
            await httpErrorMessage(new Response(JSON.stringify({ ok: false, error: 'Empty backup rejected' }), { status: 400 })),
        ).toBe('Ошибка 400: Empty backup rejected')
    })
})
