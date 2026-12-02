import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
    base: '/WorkoutSadu/',
    plugins: [
        react(),
        VitePWA({
            registerType: 'prompt',
            includeAssets: ['apple-touch-icon.png', 'favicon-64.png'],
            workbox: {
                globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
            },
            manifest: {
                name: 'WorkoutSadu',
                short_name: 'WorkoutSadu',
                description: 'Тренировки',
                lang: 'ru',
                theme_color: '#0e0e12',
                background_color: '#0e0e12',
                display: 'standalone',
                orientation: 'portrait',
                scope: '/WorkoutSadu/',
                start_url: '/WorkoutSadu/',
                icons: [
                    {
                        src: 'pwa-192.png',
                        sizes: '192x192',
                        type: 'image/png',
                    },
                    {
                        src: 'pwa-512.png',
                        sizes: '512x512',
                        type: 'image/png',
                    },
                    {
                        src: 'pwa-maskable-512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'maskable',
                    },
                ],
            },
        }),
    ],
})
