import { digits } from '../../domain';

export type ScoreState =
  | { state: 'empty' }
  | { state: 'partial' }
  | { state: 'ok'; value: number }
  | { state: 'bad'; message: string };

/** نمرهٔ تایپ‌شده را می‌خواند: «۱۵.» در حال تایپ است و خطا نیست؛ ارقام فارسی و ممیز «٫» هم درست‌اند. */
export function readScore(input: string): ScoreState {
  let t = digits(input).replace(/[٫،,]/g, '.').replace(/\s/g, '');
  if (t === '') return { state: 'empty' };
  if (t.startsWith('.')) t = `0${t}`;
  if (/^\d{1,2}\.$/.test(t)) return { state: 'partial' };
  if (!/^\d{1,2}(\.\d)?$/.test(t)) return { state: 'bad', message: 'فقط عدد (حداکثر یک رقم اعشار) وارد کنید.' };
  const value = Number(t);
  if (value > 20) return { state: 'bad', message: 'نمره باید بین صفر تا ۲۰ باشد.' };
  return { state: 'ok', value };
}
