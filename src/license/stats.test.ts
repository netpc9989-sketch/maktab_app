import { describe, expect, it } from 'vitest';
import { emptyData, type Data, type Student } from '../domain';
import { buildSyncStats, latestYear } from './stats';

const YEAR = '1405-1406';
const student = (id: string, className: string): Student => ({ id, schoolId: 's1', firstName: id, lastName: 'x', father: 'y', className, grade: '', birth: '', studentCode: '' });

function sample(): Data {
  const data = emptyData();
  data.students.push(student('a', 'اول'), student('b', 'اول'), student('c', 'دوم'));
  for (const [studentId, score] of [['a', 18], ['b', 6]] as const) {
    for (const subjectId of ['01', '04', '05'] as const) {
      data.records.push({ studentId, year: YEAR, subjectId, scores: { first: score, second: score } });
    }
  }
  return data;
}

describe('آمار خلاصه برای ارسال به پنل', () => {
  it('تعداد، معدل و قبول/مردود را درست می‌شمارد', () => {
    const stats = buildSyncStats(sample(), YEAR);
    expect(stats.year).toBe(YEAR);
    expect(stats.students).toBe(3);
    expect(stats.classes).toBe(2);
    expect(stats.passed).toBe(1);
    expect(stats.failed).toBe(1);
    expect(stats.incomplete).toBe(1);
    expect(stats.avg).toBe(12);
    expect(stats.maktabs).toBe(0);
    expect(stats.by_class).toEqual([
      { name: 'اول', students: 2, avg: 12 },
      { name: 'دوم', students: 1, avg: null },
    ]);
  });

  it('هیچ نام یا مشخصات قرآن‌آموز در آمار نیست', () => {
    const text = JSON.stringify(buildSyncStats(sample(), YEAR));
    for (const secret of ['"firstName"', '"lastName"', '"father"', '"studentCode"', '"birth"']) expect(text).not.toContain(secret);
  });

  it('کلاس بدون نام «بدون کلاس» می‌شود و در شمار کلاس‌ها نمی‌آید', () => {
    const data = emptyData();
    data.students.push(student('a', ''));
    const stats = buildSyncStats(data, YEAR);
    expect(stats.classes).toBe(0);
    expect(stats.by_class[0]?.name).toBe('بدون کلاس');
  });

  it('جدیدترین سال تحصیلی را پیدا می‌کند', () => {
    const data = sample();
    data.records.push({ studentId: 'a', year: '1404-1405', subjectId: '01', scores: { first: 10 } });
    expect(latestYear(data, '1400-1401')).toBe(YEAR);
    expect(latestYear(emptyData(), '1400-1401')).toBe('1400-1401');
  });
});
