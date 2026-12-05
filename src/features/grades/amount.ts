import { digits, fa, type Amount, type AmountRow, type SubjectId } from '../../domain';

/** منطق خالص «مقدار درس»: ورودی‌های ناقص هم همان‌طور که ثبت شده‌اند چاپ می‌شوند. */

export const QURAN_PAGES = 604;
export const NOORANI_LESSONS = 16;

/** محدودهٔ صفحه‌های هر جزء در مصحف ۶۰۴ صفحه‌ای: جزء ۱ صفحه ۱ تا ۲۱، جزء ۲ صفحه ۲۲ تا ۴۱ و … جزء ۳۰ صفحه ۵۸۲ تا ۶۰۴ */
export function juzRange(juz: number): [number, number] {
  return [juz <= 1 ? 1 : 2 + (juz - 1) * 20, juz >= 30 ? QURAN_PAGES : 1 + juz * 20];
}

export function juzOfPage(page: number): number {
  return Math.min(30, Math.max(1, Math.ceil((page - 1) / 20)));
}

export type IntInput = { kind: 'empty' } | { kind: 'ok'; value: number } | { kind: 'bad' };

/** عدد صحیح از متن کاربر؛ ارقام فارسی و عربی هم پذیرفته می‌شود. */
export function readInt(text: string): IntInput {
  const t = digits(text).replace(/[\s,٬،]/g, '');
  if (t === '') return { kind: 'empty' };
  if (!/^\d{1,4}$/.test(t)) return { kind: 'bad' };
  return { kind: 'ok', value: Number(t) };
}

/* ---------- متن چاپی ---------- */

function pagesText(a?: number, b?: number): string {
  if (a !== undefined && b !== undefined) return a === b ? `صفحه ${fa(a)}` : `صفحه ${fa(a)} تا ${fa(b)}`;
  if (a !== undefined) return `از صفحه ${fa(a)}`;
  if (b !== undefined) return `تا صفحه ${fa(b)}`;
  return '';
}

export function rowText(r: AmountRow): string {
  const juz = r.toJuz !== undefined && r.toJuz !== r.juz ? `جزء ${fa(r.juz)} تا ${fa(r.toJuz)}` : `جزء ${fa(r.juz)}`;
  const pages = pagesText(r.fromPage, r.toPage);
  return pages ? `${juz} — ${pages}` : juz;
}

function lessonsText(from?: number, to?: number): string {
  if (from !== undefined && to !== undefined) return from === to ? `درس ${fa(from)}` : `درس ${fa(from)} تا ${fa(to)}`;
  if (from !== undefined) return `از درس ${fa(from)}`;
  if (to !== undefined) return `تا درس ${fa(to)}`;
  return 'کل قاعده نورانی';
}

export function amountText(amount: Amount | undefined, id: SubjectId): string {
  if (!amount || id === '05') return '—';
  switch (amount.kind) {
    case 'legacy':
      return amount.legacyText ?? '—';
    case 'all-reading':
      return 'روخوانی کل قرآن کریم';
    case 'noorani':
      return lessonsText(amount.from, amount.to);
    case 'book':
      if (amount.book) return `جلد ${fa(amount.book)}${amount.lesson ? ` (درس ${amount.lesson})` : ''}`;
      return amount.lesson ? `درس ${amount.lesson}` : '—';
    case 'tajweed':
      return amount.level ? `سطح ${fa(amount.level)}${amount.lesson ? ` (درس ${amount.lesson})` : ''}` : '—';
    case 'reading':
    case 'hifz':
      return (amount.rows ?? []).map(rowText).join('\n') || '—';
    default:
      return '—';
  }
}

/* ---------- ویرایش: فقط مقدار معتبر ثبت می‌شود، ولی تایپ هیچ‌وقت رد نمی‌شود ---------- */

export type EditResult<T> = { value: T | null; hint: string | null; suggestJuz?: number };

/** جزء پایانی یک ردیف؛ «تا صفحه» باید در همین جزء باشد. */
export function endJuz(row: AmountRow): number {
  return row.toJuz ?? row.juz;
}

/** «تا صفحه»: تایپ هیچ‌وقت رد نمی‌شود؛ فقط مقدار معتبر ثبت می‌شود. «از صفحه» دیگر وجود ندارد و با هر ویرایش پاک می‌شود. */
export function applyPageInput(row: AmountRow, text: string): EditResult<AmountRow> {
  const parsed = readInt(text);
  const next: AmountRow = { ...row };
  delete next.fromPage;
  if (parsed.kind === 'empty') {
    delete next.toPage;
    return { value: next, hint: null };
  }
  if (parsed.kind === 'bad') return { value: null, hint: 'فقط عدد وارد کنید.' };

  const page = parsed.value;
  if (page < 1 || page > QURAN_PAGES) return { value: null, hint: `شمارهٔ صفحه باید بین ${fa(1)} و ${fa(QURAN_PAGES)} باشد.` };
  const last = endJuz(row);
  const [a, b] = juzRange(last);
  if (page < a || page > b) {
    const other = juzOfPage(page);
    return { value: null, suggestJuz: other, hint: `صفحهٔ ${fa(page)} در جزء ${fa(other)} است؛ جزء ${fa(last)} از صفحهٔ ${fa(a)} تا ${fa(b)} است.` };
  }
  next.toPage = page;
  return { value: next, hint: null };
}

function keepPageIfInside(row: AmountRow): AmountRow {
  const next: AmountRow = { ...row };
  delete next.fromPage;
  if (next.toPage !== undefined) {
    const [a, b] = juzRange(endJuz(next));
    if (next.toPage < a || next.toPage > b) delete next.toPage;
  }
  return next;
}

/** «از جزء» عوض شد. اگر «تا جزء» با آن یکی شد، حذف می‌شود. */
export function changeJuz(row: AmountRow, juz: number): AmountRow {
  const next: AmountRow = { ...row, juz };
  if (next.toJuz === juz) delete next.toJuz;
  return keepPageIfInside(next);
}

/** «تا جزء» می‌تواند بزرگ‌تر یا کوچک‌تر از «از جزء» باشد (مثل ۳۰ تا ۲۰). خالی = فقط همان جزء. */
export function setToJuz(row: AmountRow, toJuz: number | undefined): AmountRow {
  const next: AmountRow = { ...row };
  if (toJuz === undefined || toJuz === row.juz) delete next.toJuz;
  else next.toJuz = toJuz;
  return keepPageIfInside(next);
}

/** جزء پیشنهادی برای ردیف بعدی: ادامه در همان جهتی که ردیف قبلی رفته است. */
export function nextJuz(rows: AmountRow[]): number {
  const last = rows[rows.length - 1];
  if (!last) return 1;
  const end = endJuz(last);
  const step = last.toJuz !== undefined && last.toJuz < last.juz ? -1 : 1;
  return Math.min(30, Math.max(1, end + step));
}

export function applyLessonInput(current: Amount | undefined, field: 'from' | 'to', text: string): EditResult<Amount | undefined> {
  const parsed = readInt(text);
  const base = current?.kind === 'noorani' ? current : undefined;
  let from = base?.from;
  let to = base?.to;
  if (parsed.kind === 'bad') return { value: null, hint: 'فقط عدد وارد کنید.' };
  if (parsed.kind === 'empty') {
    if (field === 'from') from = undefined;
    else to = undefined;
  } else {
    if (parsed.value < 1 || parsed.value > NOORANI_LESSONS) return { value: null, hint: `شمارهٔ درس باید بین ${fa(1)} و ${fa(NOORANI_LESSONS)} باشد.` };
    if (field === 'from') from = parsed.value;
    else to = parsed.value;
  }
  if (from !== undefined && to !== undefined && from > to) return { value: null, hint: '«تا درس» باید بزرگ‌تر یا برابر «از درس» باشد.' };
  if (from === undefined && to === undefined) return { value: undefined, hint: null };
  return { value: { kind: 'noorani', ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) }, hint: null };
}
