import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import legacy from '@vitejs/plugin-legacy';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  base: './',
  plugins: [react(), legacy({ targets: ['Android >= 7', 'iOS >= 12', 'Chrome >= 64', 'Firefox >= 115', 'Edge >= 120', 'Safari >= 12'], modernPolyfills: true, renderLegacyChunks: true }), VitePWA({ registerType: 'prompt', includeAssets: ['favicon.svg','favicon.ico','apple-touch-icon.png'], manifest: { id: './', name: 'مدیریت مکاتب', short_name: 'مدیریت مکاتب', description: 'مدیریت آفلاین مکاتب و نتایج قرآن‌آموزان', lang: 'fa', dir: 'rtl', start_url: './', scope: './', display: 'standalone', orientation: 'any', background_color: '#f6f7fb', theme_color: '#4f46e5', categories: ['education'], icons: [{ src: 'pwa-192.png', sizes: '192x192', type: 'image/png' }, { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' }, { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, workbox: { navigateFallback: './index.html', globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'], maximumFileSizeToCacheInBytes: 5 * 1024 * 1024 } })]
});
