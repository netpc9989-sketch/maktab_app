import { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';

export type ModeId = 'auto' | 'light' | 'paper' | 'dim' | 'matte';
export type ResolvedMode = Exclude<ModeId, 'auto'>;
export type ThemeId = 'blue' | 'green' | 'charcoal' | 'cream';
export type FontScale = 'sm' | 'md' | 'lg' | 'xl';

type Swatch = { bg: string; surface: string; line: string; text: string };

export const modes: { id: ModeId; label: string; hint: string; swatch: Swatch }[] = [
  { id: 'auto', label: 'خودکار', hint: 'مطابق تنظیم گوشی', swatch: { bg: 'linear-gradient(90deg,#f6f7fb 50%,#1e1d1b 50%)', surface: '#ffffff80', line: '#94a3b8', text: '#64748b' } },
  { id: 'light', label: 'روشن', hint: 'روز و نور زیاد', swatch: { bg: '#f6f7fb', surface: '#ffffff', line: '#cbd5e1', text: '#1e293b' } },
  { id: 'paper', label: 'کاغذی', hint: 'گرم، مناسب مطالعه', swatch: { bg: '#f1e9d6', surface: '#fbf6ea', line: '#d7c8a6', text: '#3b3326' } },
  { id: 'dim', label: 'تیره نرم', hint: 'آبی‌خاکستری، ملایم', swatch: { bg: '#1a2029', surface: '#232b36', line: '#3b4757', text: '#dde3ea' } },
  { id: 'matte', label: 'شب مات', hint: 'بدون سیاهی و درخشش', swatch: { bg: '#1e1d1b', surface: '#272624', line: '#403d39', text: '#d7d2c8' } },
];

export const themes: { id: ThemeId; label: string; color: string }[] = [
  { id: 'blue', label: 'آبی رسمی', color: '#315fbb' },
  { id: 'green', label: 'سبز آرام', color: '#287453' },
  { id: 'charcoal', label: 'ذغالی', color: '#596574' },
  { id: 'cream', label: 'کرم', color: '#927044' },
];

export const fontScales: { id: FontScale; label: string }[] = [
  { id: 'sm', label: 'کوچک' }, { id: 'md', label: 'متوسط' }, { id: 'lg', label: 'بزرگ' }, { id: 'xl', label: 'خیلی بزرگ' },
];

const isDarkMode = (mode: ResolvedMode) => mode === 'dim' || mode === 'matte';

export function resolveMode(mode: ModeId): ResolvedMode {
  if (mode !== 'auto') return mode;
  try { return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'matte' : 'light'; } catch { return 'light'; }
}

export function readStored<T extends string>(key: string, allowed: readonly T[]): T | null {
  try { const value = localStorage.getItem(key); return allowed.includes(value as T) ? (value as T) : null; } catch { return null; }
}

export function storeValue(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* The choice still applies for this session. */ }
}

export const MODE_KEY = 'maktab-mode';
export const FONT_KEY = 'maktab-font-scale';
export const modeIds = modes.map((item) => item.id);
export const fontIds = fontScales.map((item) => item.id);

/** Applies the chosen appearance to <html>. Dark modes keep the `dark` class so Tailwind `dark:` styles still work. */
export function applyAppearance(mode: ModeId, font: FontScale): void {
  const root = document.documentElement;
  if (root.dataset.printing) return;
  const resolved = resolveMode(mode);
  root.dataset.mode = resolved;
  root.dataset.fs = font;
  root.classList.toggle('dark', isDarkMode(resolved));
  const meta = document.querySelector('meta[name="theme-color"]');
  const colors: Record<ResolvedMode, string> = { light: '#f6f7fb', paper: '#f1e9d6', dim: '#1a2029', matte: '#1e1d1b' };
  meta?.setAttribute('content', colors[resolved]);
}

/** Re-applies automatically when the phone switches between light and dark while mode is "auto". */
export function useAutoAppearance(mode: ModeId, font: FontScale): void {
  useEffect(() => {
    applyAppearance(mode, font);
    if (mode !== 'auto') return undefined;
    let query: MediaQueryList;
    try { query = window.matchMedia('(prefers-color-scheme: dark)'); } catch { return undefined; }
    const handler = () => applyAppearance(mode, font);
    query.addEventListener('change', handler);
    return () => query.removeEventListener('change', handler);
  }, [mode, font]);
}

function Preview({ swatch }: { swatch: Swatch }) {
  return (
    <span className="mode-preview" style={{ background: swatch.bg }} aria-hidden="true">
      <span className="block rounded-md p-[5px]" style={{ background: swatch.surface, border: `1px solid ${swatch.line}` }}>
        <i style={{ background: swatch.text, width: '60%' }} />
        <i style={{ background: swatch.line, width: '85%', marginBottom: 0 }} />
      </span>
    </span>
  );
}

export function ModePicker({ mode, onChange }: { mode: ModeId; onChange: (next: ModeId) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="حالت نمایش">
      {modes.map((item) => (
        <button key={item.id} type="button" data-testid={`mode-${item.id}`} className="mode-card" aria-pressed={mode === item.id} onClick={() => onChange(item.id)}>
          <Preview swatch={item.swatch} />
          <span className="flex items-center justify-between gap-1 text-sm font-extrabold">{item.label}{mode === item.id && <Check size={15} />}</span>
          <span className="text-[11px] leading-5" style={{ color: 'var(--muted)' }}>{item.hint}</span>
        </button>
      ))}
    </div>
  );
}

export function AccentPicker({ theme, onChange }: { theme: ThemeId; onChange: (next: ThemeId) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="رنگ برنامه">
      {themes.map((item) => (
        <button key={item.id} type="button" aria-pressed={theme === item.id} onClick={() => onChange(item.id)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 text-xs font-bold" style={{ borderColor: theme === item.id ? item.color : 'var(--border)', background: 'var(--surface)', boxShadow: theme === item.id ? `0 0 0 3px ${item.color}33` : 'none' }}>
          <span className="size-4 rounded-full" style={{ background: item.color }} />{item.label}
        </button>
      ))}
    </div>
  );
}

export function FontScalePicker({ font, onChange }: { font: FontScale; onChange: (next: FontScale) => void }) {
  return (
    <div className="seg" role="group" aria-label="اندازه نوشته‌ها">
      {fontScales.map((item) => <button key={item.id} type="button" aria-pressed={font === item.id} onClick={() => onChange(item.id)}>{item.label}</button>)}
    </div>
  );
}

/** Quick appearance menu in the app header. */
export function ThemeMenu({ mode, onMode, theme, onTheme }: { mode: ModeId; onMode: (next: ModeId) => void; theme: ThemeId; onTheme: (next: ThemeId) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event: Event) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" data-testid="header-theme-toggle" aria-label="ظاهر برنامه" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"><Palette size={18} /></button>
      {open && (
        <div className="theme-popover" role="dialog" aria-label="ظاهر برنامه">
          <p className="mb-2 text-xs font-extrabold" style={{ color: 'var(--muted)' }}>حالت نمایش</p>
          <ModePicker mode={mode} onChange={onMode} />
          <p className="mb-2 mt-3 text-xs font-extrabold" style={{ color: 'var(--muted)' }}>رنگ برنامه</p>
          <AccentPicker theme={theme} onChange={onTheme} />
        </div>
      )}
    </div>
  );
}
