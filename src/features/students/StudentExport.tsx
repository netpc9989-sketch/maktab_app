import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { FileSpreadsheet, Printer, RotateCcw, Search, Users } from 'lucide-react';
import type { Data, Signature, Student, SubjectId } from '../../domain';
import { digits, fa, normalize, signatureOf, subjects, subjectsFor, today, yearLabel } from '../../domain';
import { amountText, calculate, calculateTerm, ranks, scopeLabels, termLabels, type TermScope } from '../../utils/calc';
import SignatureEditor from '../../components/SignatureEditor';
import { createXlsx } from '../../utils/xlsx';
import { printCurrentDocument, saveFile } from '../../lib/platform';

type Props = {
  data: Data;
  defaultSchoolId: string;
  defaultYear: string;
  onSchoolChange: (schoolId: string) => void;
  onYearChange: (year: string) => void;
  onSignatureChange: (signature: Signature) => void;
};

type BaseColumn = 'row' | 'firstName' | 'lastName' | 'father' | 'grade' | 'className' | 'studentCode' | 'birth';
type SortMode = 'class' | 'name' | 'grade';
/** یک ستون خروجی؛ `group` نام درس (عنوان بالای ستون‌ها در هدر دوطبقه)، `width` نسبت عرض در جدول و `excel` عرض ستون در فایل Excel است. */
type OutputColumn = { header: string; align: 'right' | 'center'; width: number; excel: number; amount?: boolean; group?: string };

type TemplateId = 'official' | 'islamic' | 'modern' | 'classic' | 'minimal';
type OrientationPref = 'auto' | 'portrait' | 'landscape';
type Density = 'compact' | 'normal' | 'relaxed';

const baseColumns: { id: BaseColumn; label: string; width: number; align: 'right' | 'center' }[] = [
  { id: 'row', label: 'ردیف', width: 8, align: 'center' },
  { id: 'firstName', label: 'نام', width: 16, align: 'right' },
  { id: 'lastName', label: 'نام خانوادگی', width: 22, align: 'right' },
  { id: 'father', label: 'نام پدر', width: 18, align: 'right' },
  { id: 'grade', label: 'پایه تحصیلی', width: 14, align: 'center' },
  { id: 'className', label: 'کلاس', width: 12, align: 'center' },
  { id: 'studentCode', label: 'کد دانش‌آموز', width: 16, align: 'center' },
  { id: 'birth', label: 'تاریخ تولد', width: 14, align: 'center' },
];

type Template = { label: string; hint: string; accent: string; soft: string; gold: string; line: string };
const templates: Record<TemplateId, Template> = {
  official: { label: 'رسمی اداری', hint: 'نوار رنگی بالا و خط طلایی', accent: '#17365d', soft: '#edf2f8', gold: '#c4a45a', line: '#b9c4d3' },
  islamic: { label: 'آموزشی اسلامی', hint: 'قاب دوخطی با بسم‌الله', accent: '#17634b', soft: '#edf6f1', gold: '#b99745', line: '#b7d3c6' },
  modern: { label: 'مدرن', hint: 'نوار کناری پررنگ', accent: '#2563a6', soft: '#eef5fc', gold: '#8eb6da', line: '#c3d8ec' },
  classic: { label: 'کلاسیک', hint: 'قاب دوتایی ساده', accent: '#795b3b', soft: '#f7f1e7', gold: '#c9b99d', line: '#d9ccb5' },
  minimal: { label: 'مینیمال', hint: 'تمیز و کم‌رنگ، صرفه‌جویی در جوهر', accent: '#334155', soft: '#f1f5f9', gold: '#94a3b8', line: '#cbd5e1' },
};

function tint(hex: string, amount: number): string {
  const channel = (offset: number) => {
    const base = parseInt(hex.slice(offset, offset + 2), 16);
    return Math.round(base + (255 - base) * amount).toString(16).padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

type Prefs = {
  templateId: TemplateId; orientation: OrientationPref; density: Density;
  bismillah: boolean; signatures: boolean; chips: boolean; includeScores: boolean; includeAmount: boolean; includeSummary: boolean; scope: TermScope;
  columns: Record<BaseColumn, boolean>; reportTitle: string;
};
const PREFS_KEY = 'maktab-export-prefs-v2';
const defaultPrefs: Prefs = {
  templateId: 'official', orientation: 'auto', density: 'normal', bismillah: true, signatures: true, chips: true,
  includeScores: false, includeAmount: false, includeSummary: true, scope: 'all', reportTitle: 'فهرست دانش‌آموزان',
  columns: { row: true, firstName: true, lastName: true, father: true, grade: true, className: true, studentCode: true, birth: true },
};
function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<Prefs> | null;
    if (!raw || typeof raw !== 'object') return defaultPrefs;
    const merged = { ...defaultPrefs, ...raw, columns: { ...defaultPrefs.columns, ...(raw.columns ?? {}) } };
    if (!(merged.templateId in templates)) merged.templateId = 'official';
    if (!(merged.scope in scopeLabels)) merged.scope = 'all';
    if (!Object.values(merged.columns).some(Boolean)) merged.columns = defaultPrefs.columns;
    return merged;
  } catch { return defaultPrefs; }
}

const cellClass = (column?: OutputColumn) => [column?.align === 'center' ? 'cell-num' : '', column?.amount ? 'amount-cell' : ''].filter(Boolean).join(' ');

const fieldClass = 'mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950';
const panelClass = 'rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900';

function schoolName(data: Data, id: string): string {
  return data.schools.find((school) => school.id === id)?.name ?? '';
}

function signatureLine(signature: Signature): string {
  return [signature.title.trim(), signature.name.trim()].filter(Boolean).join(': ');
}

function validYear(value: string): boolean {
  const match = /^(\d{4})-(\d{4})$/.exec(value);
  return !!match && Number(match[2]) === Number(match[1]) + 1;
}

export default function StudentExport({ data, defaultSchoolId, defaultYear, onSchoolChange, onYearChange, onSignatureChange }: Props) {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [schoolId, setSchoolId] = useState(defaultSchoolId || '');
  const [year, setYear] = useState(defaultYear);
  const [yearDraft, setYearDraft] = useState(defaultYear);
  const [className, setClassName] = useState('');
  const [grade, setGrade] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortMode>('class');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(data.students.map((student) => student.id)));
  const knownStudentIds = useRef(new Set(data.students.map((student) => student.id)));
  useEffect(() => { const currentIds = new Set(data.students.map((student) => student.id)); const addedIds = [...currentIds].filter((id) => !knownStudentIds.current.has(id)); knownStudentIds.current = currentIds; setSelectedIds((current) => { const next = new Set([...current].filter((id) => currentIds.has(id))); addedIds.forEach((id) => next.add(id)); return next; }); }, [data.students]);
  const [teacher, setTeacher] = useState('');
  const [schoolOverride, setSchoolOverride] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<SubjectId[]>(['01', '02', '03', '06']);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const { templateId, orientation: orientationPref, density, bismillah, signatures, chips, includeScores, includeAmount, includeSummary, scope, columns, reportTitle } = prefs;
  const signature = signatureOf(data.settings);
  const termResult = (student: Student) => (scope === 'all' ? calculate(data, student, year) : calculateTerm(data, student, year, scope));
  const update = (patch: Partial<Prefs>) => setPrefs((current) => ({ ...current, ...patch }));
  useEffect(() => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* Preferences simply are not remembered. */ } }, [prefs]);
  const template = templates[templateId];
  useEffect(() => { setSchoolId(defaultSchoolId || ''); setYear(defaultYear); setYearDraft(defaultYear); }, [defaultSchoolId, defaultYear]);
  const selectedSchool = data.schools.find((school) => school.id === schoolId);

  const availableStudents = useMemo(
    () => data.students.filter((student) => {
      if (schoolId && student.schoolId !== schoolId) return false;
      const history = data.enrollments.filter((entry) => entry.studentId === student.id);
      // Older imported students may not have enrollment history; keep them visible rather than hiding valid legacy records.
      return history.length === 0 || history.some((entry) => entry.year <= year);
    }),
    [data.students, data.enrollments, schoolId, year],
  );
  const classes = useMemo(
    () => [...new Set(availableStudents.map((student) => student.className).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fa')),
    [availableStudents],
  );
  const grades = useMemo(
    () => [...new Set(availableStudents.map((student) => student.grade).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fa', { numeric: true })),
    [availableStudents],
  );

  const filteredStudents = useMemo(() => {
    const query = normalize(search);
    const filtered = availableStudents.filter((student) => {
      if (className && student.className !== className) return false;
      if (grade && student.grade !== grade) return false;
      if (query && !normalize(`${student.firstName} ${student.lastName} ${student.father} ${student.className} ${student.studentCode}`).includes(query)) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      if (sort === 'name') return `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'fa');
      if (sort === 'grade') return a.grade.localeCompare(b.grade, 'fa', { numeric: true }) || a.className.localeCompare(b.className, 'fa');
      return a.className.localeCompare(b.className, 'fa') || a.lastName.localeCompare(b.lastName, 'fa');
    });
  }, [availableStudents, className, grade, search, sort]);

  const chosenStudents = useMemo(
    () => filteredStudents.filter((student) => selectedIds.has(student.id)),
    [filteredStudents, selectedIds],
  );
  const chosenPositions = useMemo(() => new Map(chosenStudents.map((student, index) => [student.id, index])), [chosenStudents]);
  const rankMap = useMemo(
    () => ranks(filteredStudents.map((student) => {
      const result = termResult(student);
      return { id: student.id, subjects: subjectsFor(student, year, data.enrollments), average: result.average, complete: result.complete };
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, filteredStudents, year, scope],
  );

  const selectedBaseColumns = baseColumns.filter((column) => columns[column.id]);
  const selectedScoreSubjects = subjects.filter((subject) => selectedSubjects.includes(subject.id));
  const termHeaders = scope === 'all' ? ['اول', 'دوم', 'تابستان', 'نهایی'] : [termLabels[scope]];
  const outputColumns: OutputColumn[] = [
    ...selectedBaseColumns.map((column) => ({ header: column.label, align: column.align, excel: column.width, width: column.id === 'lastName' ? 1.5 : column.id === 'row' ? 0.6 : column.id === 'father' || column.id === 'firstName' ? 1.2 : 1 })),
    ...(includeScores || includeAmount ? selectedScoreSubjects.flatMap((subject): OutputColumn[] => [
      ...(includeAmount ? [{ header: 'مقدار', group: subject.name, align: 'right' as const, width: 2, excel: 26, amount: true }] : []),
      ...(includeScores ? termHeaders.map((term) => ({ header: term, group: subject.name, align: 'center' as const, width: scope === 'all' ? 0.65 : 1, excel: scope === 'all' ? 9 : 11 })) : []),
    ]) : []),
    ...(includeScores && includeSummary ? [{ header: 'معدل', align: 'center' as const, width: 0.7, excel: 10 }, { header: 'رتبه', align: 'center' as const, width: 0.6, excel: 8 }] : []),
  ];
  const reportColumnCount = outputColumns.length;
  const autoOrientation: 'portrait' | 'landscape' = reportColumnCount > 7 ? 'landscape' : 'portrait';
  const printOrientation: 'portrait' | 'landscape' = orientationPref === 'auto' ? autoOrientation : orientationPref;
  const reportFontSize = reportColumnCount > 15 ? '6.5pt' : reportColumnCount > 10 ? '7pt' : reportColumnCount > 7 ? '8pt' : '9pt';
  const outputHeaders = outputColumns.map((column) => column.header);
  const hasGroups = outputColumns.some((column) => column.group);
  /** سلول‌های هدر: ستون‌های هر درس زیر یک عنوان مشترک می‌آیند و بقیهٔ ستون‌ها هر دو ردیف هدر را پر می‌کنند. */
  const headerCells = outputColumns.reduce<{ group?: string; span: number; start: number }[]>((cells, column, index) => {
    const last = cells[cells.length - 1];
    if (column.group && last?.group === column.group) last.span += 1;
    else cells.push({ ...(column.group ? { group: column.group } : {}), span: 1, start: index });
    return cells;
  }, []);
  const outputWidthTotal = outputColumns.reduce((sum, column) => sum + column.width, 0) || 1;

  /** Cell values for one student. `numeric` gives real numbers for Excel, otherwise Persian-digit text for the sheet. */
  function studentValues(student: Student, index: number, numeric = false): (string | number)[] {
    const result = termResult(student);
    const num = (value: number | null | undefined): string | number => (value === null || value === undefined ? '' : numeric ? value : fa(value));
    const values: (string | number)[] = [];
    for (const column of selectedBaseColumns) {
      switch (column.id) {
        case 'row': values.push(numeric ? index + 1 : fa(index + 1)); break;
        case 'firstName': values.push(student.firstName); break;
        case 'lastName': values.push(student.lastName); break;
        case 'father': values.push(student.father); break;
        case 'grade': values.push(student.grade || ''); break;
        case 'className': values.push(student.className || ''); break;
        case 'studentCode': values.push(student.studentCode || ''); break;
        case 'birth': values.push(student.birth || ''); break;
      }
    }
    if (includeScores || includeAmount) {
      for (const subject of selectedScoreSubjects) {
        const row = result.rows.find((item) => item.id === subject.id);
        if (includeAmount) {
          // دقیقاً همان متنی که در ستون «مقدار» کارنامه چاپ می‌شود؛ بدون مقدار، سلول خالی می‌ماند.
          const text = row?.record?.amount ? amountText(row.record.amount, subject.id) : '';
          values.push(text === '—' ? '' : text);
        }
        if (includeScores) {
          if (scope === 'all') values.push(num(row?.record?.scores.first), num(row?.record?.scores.second), num(row?.record?.scores.summer), num(row?.score));
          else values.push(num(row?.score));
        }
      }
    }
    if (includeScores && includeSummary) values.push(num(result.average), num(rankMap.get(student.id)));
    return values;
  }

  const reportSchoolName = schoolOverride || selectedSchool?.name || 'همه مکاتب';
  const reportTeacher = teacher || selectedSchool?.teacher || '';
  const reportClass = className || (grade ? `همه کلاس‌های پایه ${grade}` : 'همه کلاس‌ها');
  const generatedAt = today();
  const allVisibleSelected = filteredStudents.length > 0 && filteredStudents.every((student) => selectedIds.has(student.id));
  const tplVars = {
    '--tpl-accent': template.accent, '--tpl-ink': template.accent, '--tpl-soft': template.soft, '--tpl-gold': template.gold,
    '--tpl-line': template.line, '--tpl-zebra': tint(template.accent, 0.96), '--report-font-size': reportFontSize,
  } as CSSProperties;

  function toggleVisibleSelection(checked: boolean): void {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const student of filteredStudents) {
        if (checked) next.add(student.id);
        else next.delete(student.id);
      }
      return next;
    });
  }

  async function exportExcel(): Promise<void> {
    if (!chosenStudents.length) { setNotice('ابتدا دست‌کم یک دانش‌آموز را انتخاب کنید.'); return; }
    setBusy(true);
    try {
      const rows: unknown[][] = [
        [reportTitle || 'فهرست دانش‌آموزان'],
        [`مکتب: ${reportSchoolName}${reportTeacher ? ` · استاد: ${reportTeacher}` : ''}`],
        [`سال تحصیلی: ${yearLabel(year)} · پایه: ${grade || 'همه'} · کلاس: ${className || 'همه'}${includeScores && scope !== 'all' ? ` · ${termLabels[scope]}` : ''}`],
        [`تاریخ تهیه: ${generatedAt} · تعداد دانش‌آموزان: ${fa(chosenStudents.length)}`],
        ...(hasGroups
          ? [
            outputColumns.map((column, index) => (column.group ? (outputColumns[index - 1]?.group === column.group ? '' : column.group) : column.header)),
            outputColumns.map((column) => (column.group ? column.header : '')),
          ]
          : [outputHeaders]),
        ...chosenStudents.map((student, index) => studentValues(student, index, true)),
      ];
      const headerLastRow = hasGroups ? 6 : 5;
      const groupMerges = headerCells.flatMap((cell) => (cell.group
        ? (cell.span > 1 ? [{ fromRow: 5, fromColumn: cell.start, toRow: 5, toColumn: cell.start + cell.span - 1 }] : [])
        : [{ fromRow: 5, fromColumn: cell.start, toRow: 6, toColumn: cell.start }]));
      const widths = outputColumns.map((column) => column.excel);
      const blob = createXlsx({ rows, columnWidths: widths, sheetName: 'فهرست دانش‌آموزان', headerRow: headerLastRow, freezeRows: headerLastRow, ...(hasGroups ? { groupRow: 5, extraMerges: groupMerges } : {}), accent: template.accent.slice(1), orientation: printOrientation, ...(signatures ? { footerNote: signatureLine(signature) } : {}) });
      const result = await saveFile(blob, `فهرست-دانش‌آموزان-${year}.xlsx`);
      if (result.cancelled) setNotice('ذخیره لغو شد.');
      else setNotice('');
    } catch (error) {
      setNotice(error instanceof Error ? `ساخت فایل Excel ناموفق بود: ${error.message}` : 'ساخت فایل Excel ناموفق بود.');
    } finally { setBusy(false); }
  }

  async function printList(): Promise<void> {
    if (!chosenStudents.length) { setNotice('ابتدا دست‌کم یک دانش‌آموز را انتخاب کنید.'); return; }
    const previousTitle = document.title;
    document.title = `${reportTitle} - ${year}`;
    setBusy(true);
    try {
      await printCurrentDocument(document.title, printOrientation);
      setNotice('برای ذخیره PDF در پنجره چاپ، گزینهٔ «ذخیره به‌صورت PDF» را انتخاب کنید.');
    } catch (error) {
      setNotice(error instanceof Error ? `چاپ ناموفق بود: ${error.message}` : 'باز کردن پنجره چاپ ناموفق بود.');
    } finally {
      document.title = previousTitle;
      setBusy(false);
    }
  }

  const actionButtons = (
    <div className="flex flex-wrap gap-2">
      <button type="button" data-testid="student-export-print" disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold dark:border-slate-700 dark:bg-slate-900" onClick={() => void printList()}><Printer size={17} /> چاپ / PDF</button>
      <button type="button" data-testid="student-export-xlsx" disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white" onClick={() => void exportExcel()}><FileSpreadsheet size={17} /> دریافت Excel</button>
    </div>
  );
  const orientationLabels: Record<OrientationPref, string> = { auto: `خودکار (${autoOrientation === 'landscape' ? 'افقی' : 'عمودی'})`, portrait: 'عمودی', landscape: 'افقی' };
  const densityLabels: Record<Density, string> = { compact: 'فشرده', normal: 'معمولی', relaxed: 'گشاد' };
  const toggle = (label: string, checked: boolean, onChange: (value: boolean) => void, testId?: string) => (
    <label className="option-chip"><input data-testid={testId} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />{label}</label>
  );

  return (
    <section className="space-y-4" data-testid="student-export-module">
      <div className="print-hidden flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold sm:text-2xl">فهرست و خروجی دانش‌آموزان</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">انتخاب دانش‌آموزان، ستون‌ها و سربرگ؛ سپس پیش‌نمایش، چاپ / PDF یا Excel.</p>
        </div>
        {actionButtons}
      </div>

      <div className={`print-hidden grid grid-cols-1 gap-3 ${panelClass} sm:grid-cols-2 lg:grid-cols-4`}>
        <label className="text-sm font-bold">مکتب
          <select data-testid="export-school" value={schoolId} onChange={(event) => { setSchoolId(event.target.value); onSchoolChange(event.target.value); setClassName(''); setGrade(''); }} className={fieldClass}>
            <option value="">همه مکاتب</option>
            {data.schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}
          </select>
        </label>
        <label className="text-sm font-bold">سال تحصیلی
          <input data-testid="export-year" dir="ltr" inputMode="numeric" value={yearDraft} onChange={(event) => { const next = digits(event.target.value); if (/^\d{0,4}(-\d{0,4})?$/.test(next)) setYearDraft(next); }} onBlur={() => { if (validYear(yearDraft)) { setYear(yearDraft); onYearChange(yearDraft); } else setYearDraft(year); }} className={fieldClass} />
        </label>
        <label className="text-sm font-bold">پایه تحصیلی
          <select data-testid="export-grade" value={grade} onChange={(event) => setGrade(event.target.value)} className={fieldClass}><option value="">همه پایه‌ها</option>{grades.map((item) => <option key={item}>{item}</option>)}</select>
        </label>
        <label className="text-sm font-bold">کلاس
          <select data-testid="export-class" value={className} onChange={(event) => setClassName(event.target.value)} className={fieldClass}><option value="">همه کلاس‌ها</option>{classes.map((item) => <option key={item}>{item}</option>)}</select>
        </label>
        <label className="text-sm font-bold">نوبت نمرات
          <select data-testid="export-scope" value={scope} onChange={(event) => { const next = event.target.value as TermScope; update(next === 'all' ? { scope: next } : { scope: next, includeScores: true }); }} className={fieldClass}>
            <option value="all">همه نوبت‌ها (سالانه)</option>
            {(Object.keys(termLabels) as (keyof typeof termLabels)[]).map((id) => <option key={id} value={id}>{termLabels[id]}</option>)}
          </select>
        </label>
        <label className="relative text-sm font-bold sm:col-span-2">جستجو
          <Search size={17} className="pointer-events-none absolute right-3 top-9 text-slate-400" />
          <input data-testid="export-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="نام، نام خانوادگی، نام پدر یا کد دانش‌آموز" className={`${fieldClass} pe-10`} />
        </label>
        <label className="text-sm font-bold">مرتب‌سازی
          <select value={sort} onChange={(event) => setSort(event.target.value as SortMode)} className={fieldClass}><option value="class">کلاس و نام خانوادگی</option><option value="name">نام خانوادگی</option><option value="grade">پایه و کلاس</option></select>
        </label>
        <div className="flex items-end gap-2 text-sm">
          <button type="button" className="min-h-11 flex-1 rounded-xl border border-slate-200 px-3 font-bold dark:border-slate-700" onClick={() => toggleVisibleSelection(true)}>انتخاب همه</button>
          <button type="button" className="min-h-11 flex-1 rounded-xl border border-slate-200 px-3 font-bold dark:border-slate-700" onClick={() => toggleVisibleSelection(false)}>لغو انتخاب</button>
        </div>
      </div>

      <div className="print-hidden grid grid-cols-1 gap-3 lg:grid-cols-2">
        <section className={panelClass}>
          <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-extrabold">ستون‌های فهرست</h3><span className="text-xs text-slate-500">حداقل یک ستون</span></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {baseColumns.map((column) => <label key={column.id} className="option-chip"><input type="checkbox" checked={columns[column.id]} onChange={(event) => { const enabled = Object.values(columns).filter(Boolean).length; if (!event.target.checked && columns[column.id] && enabled === 1) return; update({ columns: { ...columns, [column.id]: event.target.checked } }); }} />{column.label}</label>)}
          </div>
          <label className="mt-4 flex min-h-11 items-center gap-2 border-t border-slate-100 pt-3 text-sm font-bold dark:border-slate-800"><input data-testid="export-include-scores" type="checkbox" checked={includeScores} onChange={(event) => update({ includeScores: event.target.checked })} />درج نمرات در فهرست</label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-bold"><input data-testid="export-include-amount" type="checkbox" checked={includeAmount} onChange={(event) => update({ includeAmount: event.target.checked })} />درج مقدار درس در فهرست</label>
          {(includeScores || includeAmount) && <div className="mt-2 space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {subjects.map((subject) => <label key={subject.id} className="option-chip"><input type="checkbox" checked={selectedSubjects.includes(subject.id)} onChange={(event) => setSelectedSubjects((current) => event.target.checked ? [...current, subject.id] : current.filter((id) => id !== subject.id))} />{subject.name}</label>)}
            </div>
            {includeAmount && <p className="text-xs leading-6 text-slate-500">«مقدار» همان مقدار درسی است که در کارنامه چاپ می‌شود؛ برای هر درس انتخاب‌شده یک ستون جدا اضافه می‌شود.</p>}
            {includeScores && <>
              {scope !== 'all' && <p className="rounded-xl bg-indigo-50 px-3 py-2 text-xs leading-6 text-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">فقط نمرهٔ «{termLabels[scope]}» درج می‌شود؛ معدل و رتبه هم بر پایهٔ همین نوبت حساب می‌شود.</p>}
              {toggle('افزودن معدل و رتبه معتبر', includeSummary, (value) => update({ includeSummary: value }))}
              <p className="text-xs leading-6 text-slate-500">نمره‌های ثبت‌نشده خالی می‌مانند. معدل و رتبه فقط وقتی شرایط محاسبه معتبر باشد درج می‌شود.</p>
            </>}
          </div>}
        </section>

        <section className={panelClass}>
          <h3 className="mb-3 font-extrabold">سربرگ و صفحه‌آرایی</h3>
          <p className="mb-2 text-xs font-bold text-slate-500">قالب سربرگ</p>
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="قالب سربرگ">
            {(Object.entries(templates) as [TemplateId, Template][]).map(([id, item]) => (
              <button key={id} type="button" data-testid={`export-template-${id}`} aria-pressed={templateId === id} onClick={() => update({ templateId: id, bismillah: id === 'islamic' ? true : bismillah })} className="tpl-card">
                <span className="tpl-thumb" aria-hidden="true">
                  <i style={{ inset: '0 0 auto 0', height: id === 'minimal' ? 2 : 9, background: item.accent, ...(id === 'modern' ? { inset: '0 0 0 auto', width: 10, height: 'auto' } : {}) }} />
                  <i style={{ top: 16, right: 14, width: '55%', height: 5, background: item.accent, opacity: .75 }} />
                  <i style={{ top: 26, right: 14, width: '35%', height: 4, background: item.gold }} />
                  {(id === 'islamic' || id === 'classic') && <i style={{ inset: 3, border: `2px solid ${item.gold}`, background: 'transparent' }} />}
                </span>
                <span className="text-xs font-extrabold">{item.label}</span>
              </button>
            ))}
          </div>
          <p className="mb-3 text-[11px] leading-5 text-slate-500">{template.hint}</p>
          <label className="mb-2 block text-sm font-bold">عنوان گزارش<input value={reportTitle} onChange={(event) => update({ reportTitle: event.target.value })} className={fieldClass} /></label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="block text-sm font-bold">نام مکتب در سربرگ<input value={schoolOverride} onChange={(event) => setSchoolOverride(event.target.value)} placeholder={schoolName(data, schoolId) || 'همه مکاتب'} className={fieldClass} /></label>
            <label className="block text-sm font-bold">نام استاد در سربرگ<input value={teacher} onChange={(event) => setTeacher(event.target.value)} placeholder={selectedSchool?.teacher || 'نام استاد'} className={fieldClass} /></label>
          </div>
          <p className="mb-1 mt-4 text-xs font-bold text-slate-500">جهت صفحه چاپ و Excel</p>
          <div className="seg" role="group" aria-label="جهت صفحه">
            {(Object.keys(orientationLabels) as OrientationPref[]).map((id) => <button key={id} type="button" data-testid={`export-orientation-${id}`} aria-pressed={orientationPref === id} onClick={() => update({ orientation: id })}>{orientationLabels[id]}</button>)}
          </div>
          <p className="mb-1 mt-3 text-xs font-bold text-slate-500">تراکم ردیف‌ها</p>
          <div className="seg" role="group" aria-label="تراکم ردیف‌ها">
            {(Object.keys(densityLabels) as Density[]).map((id) => <button key={id} type="button" aria-pressed={density === id} onClick={() => update({ density: id })}>{densityLabels[id]}</button>)}
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {toggle('بسم‌الله بالای سربرگ', bismillah, (value) => update({ bismillah: value }))}
            {toggle('خلاصه (کلاس، پایه، تعداد)', chips, (value) => update({ chips: value }))}
            {toggle('جای امضا و مهر', signatures, (value) => update({ signatures: value }))}
          </div>
          <button type="button" onClick={() => { setPrefs(defaultPrefs); setSchoolOverride(''); setTeacher(''); }} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-xs font-bold text-slate-500"><RotateCcw size={14} /> بازگشت به تنظیمات پیش‌فرض</button>
        </section>
      </div>

      <SignatureEditor className="print-hidden" value={signature} onChange={onSignatureChange} />

      <div className="print-hidden flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm dark:border-indigo-900 dark:bg-indigo-950/40">
        <div className="flex items-center gap-2 font-bold"><Users size={18} /><span>انتخاب‌شده: {fa(chosenStudents.length)} از {fa(filteredStudents.length)} دانش‌آموز · چاپ {printOrientation === 'landscape' ? 'افقی' : 'عمودی'}</span></div>
        <label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={allVisibleSelected} onChange={(event) => toggleVisibleSelection(event.target.checked)} />انتخاب همه موارد نمایش‌داده‌شده</label>
      </div>

      <div className="student-list-print paper-sheet rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 sm:p-6" dir="rtl" data-orientation={printOrientation} style={tplVars}>
        <header className={`student-report-header lh lh--${templateId} mb-4`}>
          {bismillah && <div className="lh-bismillah">بسم الله الرحمن الرحیم</div>}
          <div className="lh-grid">
            {selectedSchool?.logo ? <img src={selectedSchool.logo} alt="لوگوی مکتب" className="lh-logo" /> : <span className="lh-logo-fallback" aria-hidden="true">{(reportSchoolName.trim()[0] ?? 'م')}</span>}
            <div className="lh-title">
              <h2>{reportTitle || 'فهرست دانش‌آموزان'}</h2>
              <p>{reportSchoolName}</p>
            </div>
            <div className="lh-meta">
              {reportTeacher && <div><b>استاد:</b> {reportTeacher}</div>}
              <div><b>سال تحصیلی:</b> {yearLabel(year)}</div>
              <div><b>تاریخ تهیه:</b> {generatedAt}</div>
            </div>
          </div>
          {chips && <div className="lh-chips">
            <span className="lh-chip">تعداد: <strong>{fa(chosenStudents.length)}</strong></span>
            <span className="lh-chip">پایه: <strong>{grade || 'همه'}</strong></span>
            <span className="lh-chip">{reportClass}</span>
            {includeScores && scope !== 'all' && <span className="lh-chip">{termLabels[scope]}</span>}
          </div>}
        </header>

        <div className="student-list-table-wrap overflow-x-auto">
          <table className={`student-list-table density-${density} w-full border-collapse text-right text-xs sm:text-sm`} style={{ tableLayout: 'fixed', fontSize: reportFontSize }}>
            <colgroup><col className="print-hidden" style={{ width: '8%' }} />{outputColumns.map((column, index) => <col key={`${column.header}-${index}`} style={{ width: `${column.width / outputWidthTotal * 92}%` }} />)}</colgroup>
            <thead>
              <tr>
                <th className="print-hidden" rowSpan={hasGroups ? 2 : 1}>انتخاب</th>
                {headerCells.map((cell) => (cell.group
                  ? <th key={`g-${cell.start}`} colSpan={cell.span} className="group-head">{cell.group}</th>
                  : <th key={`h-${cell.start}`} rowSpan={hasGroups ? 2 : 1} className={outputColumns[cell.start]?.align === 'center' ? 'cell-num' : ''}>{outputColumns[cell.start]?.header}</th>))}
              </tr>
              {hasGroups && <tr>{outputColumns.map((column, index) => (column.group ? <th key={`s-${index}`} className="cell-num">{column.header}</th> : null))}</tr>}
            </thead>
            <tbody>
              {filteredStudents.map((student, index) => { const isSelected = selectedIds.has(student.id); const selectedIndex = chosenPositions.get(student.id) ?? index; return <tr key={student.id} data-selected={isSelected ? 'true' : 'false'}><td className="print-hidden text-center"><input aria-label={`انتخاب ${student.firstName} ${student.lastName}`} type="checkbox" checked={isSelected} onChange={(event) => setSelectedIds((current) => { const next = new Set(current); if (event.target.checked) next.add(student.id); else next.delete(student.id); return next; })} /></td>{studentValues(student, selectedIndex).map((value, cellIndex) => <td key={`${student.id}-${cellIndex}`} className={cellClass(outputColumns[cellIndex])}>{value === '' ? '—' : value}</td>)}</tr>; })}
              {!filteredStudents.length && <tr><td colSpan={Math.max(1, outputHeaders.length + 1)} className="py-8 text-center text-slate-500">دانش‌آموزی برای نمایش پیدا نشد.</td></tr>}
            </tbody>
          </table>
        </div>
        {signatures && <div className="lh-signatures"><div>استاد مکتب{reportTeacher ? <><br /><span className="font-normal">{reportTeacher}</span></> : null}</div><div>مدیر / مسئول مکتب</div><div data-testid="list-signature">{signature.title || 'مسئول شهرستان/بخش'}{signature.name ? <><br /><span className="font-normal">{signature.name}</span></> : null}<br /><span className="font-normal">مهر و امضا</span></div></div>}
        <footer className="lh-footer"><span>سامانه مدیریت مکاتب</span><span>{reportSchoolName} · {yearLabel(year)}</span><span>تعداد ردیف‌ها: {fa(chosenStudents.length)} · تهیه‌شده در {generatedAt}</span></footer>
      </div>

      {notice && <p role="status" data-testid="student-export-notice" className="print-hidden rounded-xl bg-slate-900 px-4 py-3 text-center text-sm text-white">{notice}</p>}
    </section>
  );
}
