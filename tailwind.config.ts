import type { Config } from 'tailwindcss';
export default { darkMode: 'class', content: ['./index.html', './src/**/*.{ts,tsx}'], theme: { extend: { fontFamily: { sans: ['Vazirmatn Variable', 'Vazirmatn', 'system-ui', 'sans-serif'] } } }, plugins: [] } satisfies Config;
