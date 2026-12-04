export type SubjectId = '01' | '02' | '03' | '04' | '05' | '06';
export type MainSubjectId = '01' | '02' | '03' | '06';
export type School = { id: string; name: string; city: string; halqeh: string; teacher: string; type: 'nazereh' | 'hifz'; code: string; field?: string; logo?: string };
export type PreviousRecord = { unitsTaken: number; unitsPassed: number; scoreSum: number };
export type Student = { id: string; schoolId: string; firstName: string; lastName: string; father: string; className: string; grade: string; birth: string; studentCode: string; photo?: string; previousRecord?: PreviousRecord };
export type AmountRow = { juz: number; toJuz?: number; fromPage?: number; toPage?: number };
export type Amount = { kind: 'noorani' | 'reading' | 'hifz' | 'book' | 'tajweed' | 'all-reading' | 'legacy'; from?: number; to?: number; rows?: AmountRow[]; book?: number; lesson?: string; level?: number; legacyText?: string };
export type Scores = { first?: number; second?: number; summer?: number };
export type RecordEntry = { studentId: string; year: string; subjectId: SubjectId; amount?: Amount; scores: Scores; note?: string };
export type Enrollment = { studentId: string; year: string; subjects: MainSubjectId[] };
export type Signature = { title: string; name: string };
export type Settings = { signature?: Signature; passing: number; method: 'average' | 'latest'; showRank: boolean; subjectSettings: Record<SubjectId, { units: number; includeInAverage: boolean }>; onlyComplete: boolean; dark: boolean };
export type Data = { version: 3; schools: School[]; students: Student[]; enrollments: Enrollment[]; records: RecordEntry[]; settings: Settings };
export const subjects: { id: SubjectId; name: string; main?: boolean }[] = [
 { id: '01', name: 'قاعده نورانی', main: true }, { id: '02', name: 'روخوانی قرآن کریم', main: true }, { id: '03', name: 'حفظ', main: true }, { id: '06', name: 'تجوید', main: true }, { id: '04', name: 'کتاب راه زندگی' }, { id: '05', name: 'انضباط' },
];
export const mainSubjects = subjects.filter((s): s is typeof s & { id: MainSubjectId } => s.main === true);
export const defaultSignature = (): Signature => ({ title: 'مسئول شهرستان/بخش', name: '' });
export const signatureOf = (settings: Settings): Signature => ({ ...defaultSignature(), ...(settings.signature ?? {}) });
export const defaultSettings = (): Settings => ({ signature: defaultSignature(), passing: 10, method: 'average', showRank: false, onlyComplete: false, dark: false, subjectSettings: { '01': { units: 1, includeInAverage: true }, '02': { units: 1, includeInAverage: true }, '03': { units: 1, includeInAverage: true }, '04': { units: 1, includeInAverage: true }, '05': { units: 1, includeInAverage: true }, '06': { units: 1, includeInAverage: true } } });
export const emptyData = (): Data => ({ version: 3, schools: [], students: [], enrollments: [], records: [], settings: defaultSettings() });
export const digits = (s: string) => s.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
export function fa(n: number): string { return String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'.charAt(Number(d))).replace('.', '٫'); }
export const normalize = (s: string) => digits(s).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\s]+/g, ' ').trim().toLowerCase();
const jalaliBreaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
function isJalaliLeapYear(year: number): boolean {
  if (year < jalaliBreaks[0]! || year >= jalaliBreaks[jalaliBreaks.length - 1]!) return false;
  let previous = jalaliBreaks[0]!;
  let jump = 0;
  for (let i = 1; i < jalaliBreaks.length; i++) {
    const next = jalaliBreaks[i]!;
    jump = next - previous;
    if (year < next) break;
    previous = next;
  }
  let n = year - previous;
  if (jump - n < 6) n = n - jump + Math.floor((jump + 4) / 33) * 33;
  let leap = ((n + 1) % 33 - 1) % 4;
  if (leap === -1) leap = 4;
  return leap === 0;
}
export function isValidJalaliDate(value: string): boolean {
  const normalized = digits(value).trim();
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(normalized);
  if (!match) return false;
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3]);
  if (year < 1 || year > 3177 || month < 1 || month > 12 || day < 1) return false;
  const maxDay = month <= 6 ? 31 : month <= 11 ? 30 : isJalaliLeapYear(year) ? 30 : 29;
  return day <= maxDay;
}
function div(a:number,b:number){return Math.floor(a/b)}
export function gregorianToJalali(gy:number,gm:number,gd:number):[number,number,number]{const gdm=[0,31,59,90,120,151,181,212,243,273,304,334];const gy2=gm>2?gy+1:gy;let days=355666+365*gy+div(gy2+3,4)-div(gy2+99,100)+div(gy2+399,400)+gd+(gdm[gm-1] ?? 0);let jy=-1595+33*div(days,12053);days%=12053;jy+=4*div(days,1461);days%=1461;if(days>365){jy+=div(days-1,365);days=(days-1)%365;}const jm=days<186?1+div(days,31):7+div(days-186,30);const jd=1+(days<186?days%31:(days-186)%30);return[jy,jm,jd]}
export function today(){const d=new Date();const [y,m,day]=gregorianToJalali(d.getFullYear(),d.getMonth()+1,d.getDate());return `${y}/${String(m).padStart(2,'0')}/${String(day).padStart(2,'0')}`}
export function currentYear(){const d=new Date();const [y,m]=gregorianToJalali(d.getFullYear(),d.getMonth()+1,d.getDate());const start=m>=7?y:y-1;return `${start}-${start+1}`}
export const yearLabel = (year: string) => digits(year).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'.charAt(Number(d))).replace('-', '–');
export function subjectsFor(student: Student, year: string, enrollments: Enrollment[]): SubjectId[] { const enrollment = enrollments.filter(e => e.studentId === student.id && e.year <= year).sort((a,b)=>b.year.localeCompare(a.year))[0]; const selected = enrollment?.subjects?.length ? enrollment.subjects : ['01' as MainSubjectId]; const mains = (['01','02','03','06'] as MainSubjectId[]).filter(id => selected.includes(id)); return [...mains, '04', '05']; }
export function newId(){return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}
