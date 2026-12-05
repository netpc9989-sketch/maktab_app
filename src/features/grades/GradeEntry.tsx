import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, CircleAlert, Search } from 'lucide-react';
import { digits, fa, normalize, subjects, subjectsFor, type Data, type MainSubjectId, type RecordEntry, type Scores, type Student, type SubjectId } from '../../domain';
import { recordKey, recordValue } from '../../utils/calc';
import AmountEditor from './AmountEditor';
import { readScore } from './score';

type Props = { data: Data; schoolId: string; year: string; setYear: (year: string) => void; onChange: (entry: RecordEntry) => void; saved: boolean };

const input = 'min-h-11 rounded-xl border border-slate-200 bg-white px-2 py-2 text-center text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900';
const omitKey = (record: Record<string, string>, key: string): Record<string, string> => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
const mainFilter: [string, MainSubjectId][] = [['قاعده نورانی', '01'], ['روخوانی', '02'], ['حفظ', '03'], ['تجوید', '06']];

export default function GradeEntry({ data, schoolId, year, setYear, onChange, saved }: Props) {
  const [yearDraft, setYearDraft] = useState(year);
  useEffect(() => setYearDraft(year), [year]);
  const [className, setClassName] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [term, setTerm] = useState<keyof Scores>('first');
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const all = useMemo(
    () => data.students.filter((s) => s.schoolId === schoolId).sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName)),
    [data.students, schoolId],
  );
  const classes = [...new Set(all.map((s) => s.className).filter(Boolean))];
  const needle = normalize(query.trim());
  const visible = all.filter(
    (s) =>
      (!className || s.className === className) &&
      (!subjectFilter || subjectsFor(s, year, data.enrollments).includes(subjectFilter as SubjectId)) &&
      (!needle || normalize(`${s.firstName} ${s.lastName}`).includes(needle)),
  );
  const current = visible[Math.min(index, Math.max(0, visible.length - 1))];
  const lookup = useMemo(() => new Map(data.records.map((r) => [recordKey(r.studentId, r.year, r.subjectId), r])), [data.records]);
  const existing = (student: Student, sub: SubjectId) => lookup.get(recordKey(student.id, year, sub));
  const commit = (student: Student, sub: SubjectId, patch: Partial<RecordEntry>) =>
    onChange({ studentId: student.id, subjectId: sub, year, scores: {}, ...existing(student, sub), ...patch });

  const termDone = (student: Student) => subjectsFor(student, year, data.enrollments).every((sub) => existing(student, sub)?.scores[term] !== undefined);
  const doneCount = visible.filter(termDone).length;
  const currentIndex = current ? visible.indexOf(current) : 0;

  const go = (next: number) => {
    setIndex(Math.max(0, Math.min(visible.length - 1, next)));
    setDrafts({});
  };
  const goNextIncomplete = () => {
    for (let step = 1; step <= visible.length; step += 1) {
      const candidate = (currentIndex + step) % visible.length;
      const student = visible[candidate];
      if (student && !termDone(student)) return go(candidate);
    }
  };

  function onScore(student: Student, sub: SubjectId, text: string) {
    const key = `${student.id}|${year}|${sub}|${term}`;
    setDrafts((d) => ({ ...d, [key]: text }));
    const result = readScore(text);
    if (result.state !== 'ok' && result.state !== 'empty') return;
    const scores = { ...existing(student, sub)?.scores };
    if (result.state === 'empty') delete scores[term];
    else scores[term] = result.value;
    commit(student, sub, { scores });
  }

  function gradeRow(student: Student, sub: SubjectId) {
    const row = existing(student, sub);
    const key = `${student.id}|${year}|${sub}|${term}`;
    const value = drafts[key] ?? recordValue(row, term);
    const state = readScore(value);
    const done = row?.scores[term] !== undefined;
    const failing = state.state === 'ok' && state.value < data.settings.passing;
    const tone = state.state === 'bad' ? 'border-red-500 text-red-600' : failing ? 'border-amber-500 text-amber-700' : state.state === 'ok' ? 'border-emerald-500 text-emerald-700' : '';
    const name = subjects.find((s) => s.id === sub)?.name ?? '';
    return (
      <div key={sub} className="grid gap-2 border-b border-slate-100 py-3 last:border-b-0 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-bold">
            {done ? <Check size={17} className="text-emerald-600" /> : <CircleAlert size={17} className="text-amber-500" />}
            {name}
          </span>
          <input
            data-testid={`grade-${student.id}-${sub}`}
            data-grade-input
            aria-label={`نمره ${name}`}
            inputMode="decimal"
            type="text"
            placeholder="نمره"
            value={value}
            onChange={(e) => onScore(student, sub, e.target.value)}
            onBlur={() => setDrafts((d) => omitKey(d, key))}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              const inputs = [...document.querySelectorAll<HTMLInputElement>('[data-grade-input]')].filter((el) => el.getClientRects().length > 0);
              const next = inputs[inputs.indexOf(e.currentTarget) + 1];
              if (next) next.focus();
              else {
                goNextIncomplete();
                requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[data-grade-input]')?.focus());
              }
            }}
            className={`${input} w-24 text-lg font-bold ${tone}`}
          />
        </div>
        {state.state === 'bad' && <span role="alert" className="text-xs text-red-600">{state.message}</span>}
        {state.state === 'partial' && <span className="text-xs text-slate-500">رقم اعشار را بنویسید…</span>}
        {failing && <span className="text-xs text-amber-700">زیر حد قبولی ({fa(data.settings.passing)}) است.</span>}
        <AmountEditor key={`${student.id}|${sub}`} subject={sub} amount={row?.amount} onChange={(amount) => commit(student, sub, { amount })} />
      </div>
    );
  }

  const percent = visible.length ? Math.round((doneCount / visible.length) * 100) : 0;
  return (
    <section>
      <div className="mb-4 flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <label className="text-xs">
          سال تحصیلی
          <input
            data-testid="grade-year"
            dir="ltr"
            aria-label="سال تحصیلی"
            value={yearDraft}
            onChange={(e) => {
              const v = digits(e.target.value);
              if (/^\d{0,4}(-\d{0,4})?$/.test(v)) setYearDraft(v);
            }}
            onBlur={() => {
              const m = /^(\d{4})-(\d{4})$/.exec(yearDraft);
              if (m && Number(m[2]) === Number(m[1]) + 1) setYear(yearDraft);
              else setYearDraft(year);
            }}
            className={`${input} mt-1 block w-36`}
          />
        </label>
        <label className="text-xs">
          کلاس
          <select data-testid="grade-class" value={className} onChange={(e) => { setClassName(e.target.value); go(0); }} className={`${input} mt-1 block`}>
            <option value="">همه کلاس‌ها</option>
            {classes.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="text-xs">
          درس
          <select data-testid="grade-subject" value={subjectFilter} onChange={(e) => { setSubjectFilter(e.target.value); go(0); }} className={`${input} mt-1 block`}>
            <option value="">همه درس‌ها</option>
            {mainFilter.map(([label, id]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="text-xs">
          نوبت
          <select data-testid="grade-term" value={term} onChange={(e) => { setTerm(e.target.value as keyof Scores); setDrafts({}); }} className={`${input} mt-1 block`}>
            <option value="first">نوبت اول</option>
            <option value="second">نوبت دوم</option>
            <option value="summer">پایان دوره تابستان</option>
          </select>
        </label>
        <label className="relative min-w-40 flex-1 text-xs">
          جستجوی نام
          <Search size={16} className="pointer-events-none absolute bottom-3.5 right-3 text-slate-400" />
          <input data-testid="grade-search" aria-label="جستجوی نام قرآن‌آموز" value={query} onChange={(e) => { setQuery(e.target.value); go(0); }} placeholder="نام یا نام خانوادگی" className={`${input} mt-1 block w-full pr-9 text-right`} />
        </label>
      </div>

      {!!visible.length && (
        <div className="mb-3" aria-label="پیشرفت ثبت نمره">
          <div className="mb-1 flex justify-between text-xs text-slate-500">
            <span>{fa(doneCount)} از {fa(visible.length)} قرآن‌آموز در این نوبت کامل شده</span>
            <span>{fa(percent)}٪</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}

      {!visible.length ? (
        <div className="rounded-2xl bg-white p-10 text-center text-slate-500 dark:bg-slate-900">قرآن‌آموزی برای این انتخاب پیدا نشد.</div>
      ) : (
        current && (
          <>
            <article data-testid="grade-student-card" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex justify-between gap-2">
                <div>
                  <h3 className="text-lg font-extrabold">{current.firstName} {current.lastName}</h3>
                  <p className="text-xs text-slate-500">{current.className}</p>
                </div>
                <span className="text-xs text-slate-500">{saved ? 'ذخیره شد ✓' : 'در حال ذخیره…'}</span>
              </div>
              {subjectsFor(current, year, data.enrollments).map((sub) => gradeRow(current, sub))}
              <p className="mt-3 text-sm text-slate-500">
                {fa(subjectsFor(current, year, data.enrollments).filter((sub) => existing(current, sub)?.scores[term] !== undefined).length)} از {fa(subjectsFor(current, year, data.enrollments).length)} نمرهٔ این نوبت ثبت شده
              </p>
            </article>
            <div className="mt-3 flex gap-2">
              <button data-testid="grade-prev" disabled={currentIndex <= 0} onClick={() => go(currentIndex - 1)} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-white font-bold disabled:opacity-40 dark:bg-slate-900">
                <ChevronRight size={18} />قبلی
              </button>
              <button data-testid="grade-next" disabled={currentIndex >= visible.length - 1} onClick={() => go(currentIndex + 1)} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 font-bold text-white disabled:opacity-40">
                بعدی<ChevronLeft size={18} />
              </button>
            </div>
            <button data-testid="grade-next-incomplete" disabled={doneCount === visible.length} onClick={goNextIncomplete} className="mt-2 min-h-11 w-full rounded-xl border border-indigo-200 bg-indigo-50 font-bold text-indigo-700 disabled:opacity-50 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
              {doneCount === visible.length ? 'همهٔ نمره‌های این نوبت کامل است ✓' : 'رفتن به قرآن‌آموز ناقص بعدی'}
            </button>
            <p className="mt-2 text-center text-sm text-slate-500">{fa(currentIndex + 1)} از {fa(visible.length)} قرآن‌آموز</p>
          </>
        )
      )}
    </section>
  );
}
