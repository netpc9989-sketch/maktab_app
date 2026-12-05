import type { Data } from '../domain';
import { buildStats } from '../features/stats/stats';
import type { SyncStats } from './api';

const round2 = (n: number | null): number | null => (n === null ? null : Math.round(n * 100) / 100);

/** جدیدترین سال تحصیلی که در اطلاعات ثبت شده؛ اگر نبود، مقدار جایگزین. */
export function latestYear(data: Data, fallback: string): string {
  const years = [...data.records.map((r) => r.year), ...data.enrollments.map((e) => e.year)].filter((y) => /^\d{4}-\d{4}$/.test(y));
  return years.length ? years.reduce((a, b) => (b > a ? b : a)) : fallback;
}

/** فقط آمار خلاصه؛ هیچ نام یا مشخصات شخصی قرآن‌آموزی در آن نیست. */
export function buildSyncStats(data: Data, year: string): SyncStats {
  const s = buildStats(data, { year });
  return {
    year,
    students: s.studentCount,
    classes: s.classes.filter((c) => c.className.trim() !== '').length,
    avg: round2(s.average),
    passed: s.passCount,
    failed: s.completeCount - s.passCount,
    incomplete: s.incompleteCount,
    maktabs: data.schools.length,
    by_class: s.classes.slice(0, 60).map((c) => ({
      name: (c.className.trim() || 'بدون کلاس').slice(0, 40),
      students: c.count,
      avg: round2(c.average),
    })),
  };
}
