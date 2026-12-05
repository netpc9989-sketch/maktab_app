import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// ساخت «بستهٔ به‌روزرسانی»: کل برنامه در یک فایل JS و یک فایل CSS (بدون PWA و بدون فایل‌های جانبی).
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'ota-pwa-stub',
      enforce: 'pre',
      resolveId: (id) => (id === 'virtual:pwa-register' ? '\0pwa-stub' : null),
      load: (id) => (id === '\0pwa-stub' ? 'export const registerSW = () => () => Promise.resolve();' : null),
    },
  ],
  build: {
    outDir: 'dist-ota',
    emptyOutDir: true,
    target: 'es2020',
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    copyPublicDir: false,
    sourcemap: false,
    rollupOptions: {
      input: 'src/start.tsx',
      output: { format: 'es', inlineDynamicImports: true, entryFileNames: 'ota.js', chunkFileNames: 'ota-[name].js', assetFileNames: 'ota[extname]' },
    },
  },
});
