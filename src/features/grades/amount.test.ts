import { describe, expect, it } from 'vitest';
import { amountText, applyLessonInput, applyPageInput, changeJuz, juzOfPage, juzRange, nextJuz, readInt, setToJuz } from './amount';
import { readScore } from './score';

describe('محدودهٔ صفحه‌های جزءها', () => {
  it('مرز جزءها در مصحف ۶۰۴ صفحه‌ای درست است', () => {
    expect(juzRange(1)).toEqual([1, 21]);
    expect(juzRange(2)).toEqual([22, 41]);
    expect(juzRange(29)).toEqual([562, 581]);
    expect(juzRange(30)).toEqual([582, 604]);
  });

  it('جزء هر صفحه را درست پیدا می‌کند', () => {
    expect([1, 21, 22, 41, 42, 581, 582, 604].map(juzOfPage)).toEqual([1, 1, 2, 2, 3, 29, 30, 30]);
  });
});

describe('خواندن عدد', () => {
  it('ارقام فارسی و عربی و فاصله را می‌پذیرد', () => {
    expect(readInt('۱۲')).toEqual({ kind: 'ok', value: 12 });
    expect(readInt('٣٠ ')).toEqual({ kind: 'ok', value: 30 });
    expect(readInt('')).toEqual({ kind: 'empty' });
    expect(readInt('ab')).toEqual({ kind: 'bad' });
  });
});

describe('روخوانی و حفظ: از جزء، تا جزء، تا صفحه', () => {
  it('بازهٔ برعکس هم ممکن است: جزء ۳۰ تا جزء ۲۰', () => {
    expect(amountText({ kind: 'hifz', rows: [{ juz: 30, toJuz: 20 }] }, '03')).toBe('جزء ۳۰ تا ۲۰');
    expect(amountText({ kind: 'reading', rows: [{ juz: 1, toJuz: 5 }] }, '02')).toBe('جزء ۱ تا ۵');
    expect(amountText({ kind: 'reading', rows: [{ juz: 4 }] }, '02')).toBe('جزء ۴');
    expect(amountText({ kind: 'reading', rows: [{ juz: 4, toJuz: 4 }] }, '02')).toBe('جزء ۴');
  });

  it('«تا صفحه» با جزء یا بازهٔ جزء چاپ می‌شود', () => {
    expect(amountText({ kind: 'reading', rows: [{ juz: 1, toJuz: 5, toPage: 90 }] }, '02')).toBe('جزء ۱ تا ۵ — تا صفحه ۹۰');
    expect(amountText({ kind: 'hifz', rows: [{ juz: 2, toPage: 30 }] }, '03')).toBe('جزء ۲ — تا صفحه ۳۰');
  });

  it('«تا صفحه» باید در جزء پایانی باشد؛ با رقم‌به‌رقم تایپ هم کار می‌کند', () => {
    const ok = applyPageInput({ juz: 1, toJuz: 5 }, '۹').value;
    expect(ok).toBeNull();
    expect(applyPageInput({ juz: 1, toJuz: 5 }, '۹۰').value).toEqual({ juz: 1, toJuz: 5, toPage: 90 });
    const wrong = applyPageInput({ juz: 1, toJuz: 5 }, '30');
    expect(wrong.value).toBeNull();
    expect(wrong.suggestJuz).toBe(2);
    expect(wrong.hint).toContain('جزء ۵ از صفحهٔ ۸۲ تا ۱۰۱');
  });

  it('در بازهٔ برعکس، صفحه نسبت به جزء پایانی سنجیده می‌شود', () => {
    expect(applyPageInput({ juz: 30, toJuz: 20 }, '395').value).toEqual({ juz: 30, toJuz: 20, toPage: 395 });
    expect(applyPageInput({ juz: 30, toJuz: 20 }, '590').value).toBeNull();
  });

  it('عدد بیرون از ۱ تا ۶۰۴ و متن نامعتبر ثبت نمی‌شود؛ خالی‌کردن پاک می‌کند', () => {
    expect(applyPageInput({ juz: 30 }, '605').value).toBeNull();
    expect(applyPageInput({ juz: 30 }, '0').value).toBeNull();
    expect(applyPageInput({ juz: 30 }, 'x').value).toBeNull();
    expect(applyPageInput({ juz: 1, toPage: 9 }, '').value).toEqual({ juz: 1 });
  });

  it('«از صفحه»ی قدیمی با ویرایش پاک می‌شود', () => {
    expect(applyPageInput({ juz: 1, fromPage: 3, toPage: 9 }, '12').value).toEqual({ juz: 1, toPage: 12 });
  });

  it('تغییر جزء یا «تا جزء»، صفحهٔ ناسازگار را پاک می‌کند', () => {
    expect(changeJuz({ juz: 1, toPage: 9 }, 2)).toEqual({ juz: 2 });
    expect(changeJuz({ juz: 2, toPage: 30 }, 3)).toEqual({ juz: 3 });
    expect(changeJuz({ juz: 2, toJuz: 3 }, 3)).toEqual({ juz: 3 });
    expect(setToJuz({ juz: 1, toPage: 9 }, 5)).toEqual({ juz: 1, toJuz: 5 });
    expect(setToJuz({ juz: 1, toJuz: 2, toPage: 30 }, 2)).toEqual({ juz: 1, toJuz: 2, toPage: 30 });
    expect(setToJuz({ juz: 30 }, 20)).toEqual({ juz: 30, toJuz: 20 });
    expect(setToJuz({ juz: 3, toJuz: 5 }, undefined)).toEqual({ juz: 3 });
    expect(setToJuz({ juz: 3, toJuz: 5 }, 3)).toEqual({ juz: 3 });
  });

  it('ردیف بعدی در همان جهت ادامه می‌دهد', () => {
    expect(nextJuz([])).toBe(1);
    expect(nextJuz([{ juz: 1, toJuz: 5 }])).toBe(6);
    expect(nextJuz([{ juz: 30, toJuz: 25 }])).toBe(24);
    expect(nextJuz([{ juz: 30 }])).toBe(30);
    expect(nextJuz([{ juz: 1, toJuz: 1 }])).toBe(2);
  });
});

describe('درس‌های قاعده نورانی', () => {
  it('فقط «از درس» هم ثبت و چاپ می‌شود', () => {
    const res = applyLessonInput(undefined, 'from', '۳');
    expect(res.value).toEqual({ kind: 'noorani', from: 3 });
    expect(amountText(res.value ?? undefined, '01')).toBe('از درس ۳');
    expect(amountText({ kind: 'noorani', from: 4, to: 4 }, '01')).toBe('درس ۴');
    expect(amountText({ kind: 'noorani' }, '01')).toBe('کل قاعده نورانی');
  });

  it('«تا درس» کوچک‌تر از «از درس» یا بیش از ۱۶ ثبت نمی‌شود', () => {
    const start = applyLessonInput(undefined, 'from', '8').value ?? undefined;
    expect(applyLessonInput(start, 'to', '3').value).toBeNull();
    expect(applyLessonInput(start, 'to', '17').value).toBeNull();
    expect(applyLessonInput(start, 'to', '12').value).toEqual({ kind: 'noorani', from: 8, to: 12 });
  });

  it('خالی‌کردن هر دو کادر، مقدار را برمی‌دارد', () => {
    const one = applyLessonInput(undefined, 'from', '2').value ?? undefined;
    expect(applyLessonInput(one, 'from', '').value).toBeUndefined();
  });
});

describe('نمره', () => {
  it('اعشار نیمه‌کاره خطا نیست', () => {
    expect(readScore('15.')).toEqual({ state: 'partial' });
    expect(readScore('۱۵٫۵')).toEqual({ state: 'ok', value: 15.5 });
    expect(readScore('.5')).toEqual({ state: 'ok', value: 0.5 });
  });

  it('بیشتر از ۲۰ و متن نامعتبر خطا می‌دهد', () => {
    expect(readScore('21').state).toBe('bad');
    expect(readScore('20.5').state).toBe('bad');
    expect(readScore('abc').state).toBe('bad');
    expect(readScore('').state).toBe('empty');
    expect(readScore('20')).toEqual({ state: 'ok', value: 20 });
  });
});
