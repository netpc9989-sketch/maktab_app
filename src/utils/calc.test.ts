import { describe, expect, it } from 'vitest';
import { emptyData, type Student, type SubjectId } from '../domain';
import { calculate, calculateTerm, finalScore, ranks, isValidScore, amountText } from './calc';
const student:Student={id:'s',schoolId:'m',firstName:'علی',lastName:'رضایی',father:'حسن',className:'الف',grade:'',birth:'',studentCode:''};
describe('محاسبات آموزشی',()=>{
 it('دو درس اصلی به‌علاوه راه زندگی و انضباط را محاسبه می‌کند',()=>{const data=emptyData();data.students=[student];data.enrollments=[{studentId:'s',year:'1403-1404',subjects:['01','06']}];data.records=[{studentId:'s',year:'1403-1404',subjectId:'01',scores:{first:18,second:16}},{studentId:'s',year:'1403-1404',subjectId:'06',scores:{first:20,second:18}},{studentId:'s',year:'1403-1404',subjectId:'04',scores:{first:14,second:15}},{studentId:'s',year:'1403-1404',subjectId:'05',scores:{first:20,second:20}}];const result=calculate(data,student,'1403-1404');expect(result.rows.map(r=>r.id)).toEqual(['01','06','04','05']);expect(result.complete).toBe(true);expect(result.average).toBe(17.63);});
 it('صفر مجاز و نمره ناقص میانگین نهایی ندارد',()=>{expect(finalScore({first:0,second:0})).toBe(0);expect(finalScore({})).toBeNull();expect(isValidScore('0')).toBe(true);expect(isValidScore('20.1')).toBe(false)});
 it('رتبه مساوی رقابتی و فقط بین مجموعه درس‌های یکسان است',()=>{const items=[{id:'a',subjects:['01','06'] as SubjectId[],average:18,complete:true},{id:'b',subjects:['01','06'] as SubjectId[],average:18,complete:true},{id:'c',subjects:['01','06'] as SubjectId[],average:15,complete:true},{id:'d',subjects:['01'] as SubjectId[],average:20,complete:true},{id:'e',subjects:['01','06'] as SubjectId[],average:null,complete:false}];const result=ranks(items);expect(result.get('a')).toBe(1);expect(result.get('b')).toBe(1);expect(result.get('c')).toBe(3);expect(result.get('d')).toBe(1);expect(result.has('e')).toBe(false)});
 it('چند ردیف حفظ و صفحه‌ها را به ترتیب جداگانه چاپ می‌کند',()=>{expect(amountText({kind:'hifz',rows:[{juz:1,toJuz:5},{juz:30,fromPage:5,toPage:12}]},'03')).toBe('جزء ۱ تا ۵\nجزء ۳۰ — صفحه ۵ تا ۱۲')});
 it('مقدار ناقص را همان‌طور که ثبت شده چاپ می‌کند و سطح تجوید را می‌سازد',()=>{expect(amountText({kind:'noorani',from:3},'01')).toBe('از درس ۳');expect(amountText({kind:'hifz',rows:[{juz:2,fromPage:30}]},'03')).toBe('جزء ۲ — از صفحه ۳۰');expect(amountText({kind:'reading',rows:[{juz:1,toPage:10}]},'02')).toBe('جزء ۱ — تا صفحه ۱۰');expect(amountText({kind:'tajweed',level:3,lesson:'وقف'},'06')).toBe('سطح ۳ (درس وقف)')});
});

describe('کارنامه و فهرست بر پایهٔ یک نوبت', () => {
  const build = () => {
    const data = emptyData();
    const student = { id: 's1', schoolId: 'k1', firstName: 'علی', lastName: 'رضایی', father: 'حسن', className: 'اول', grade: '۳', birth: '', studentCode: '' };
    data.students.push(student);
    data.enrollments.push({ studentId: 's1', year: '1405-1406', subjects: ['01'] });
    data.records.push({ studentId: 's1', year: '1405-1406', subjectId: '01', scores: { first: 18, second: 12 } });
    data.records.push({ studentId: 's1', year: '1405-1406', subjectId: '04', scores: { first: 16 } });
    data.records.push({ studentId: 's1', year: '1405-1406', subjectId: '05', scores: { first: 20 } });
    return { data, student };
  };

  it('نمره و معدل فقط از نوبت انتخاب‌شده محاسبه می‌شود', () => {
    const { data, student } = build();
    const first = calculateTerm(data, student, '1405-1406', 'first');
    expect(first.complete).toBe(true);
    expect(first.average).toBe(18);
    expect(first.passed).toBe(true);
    expect(first.rows.map((row) => row.score)).toEqual([18, 16, 20]);
  });

  it('اگر نمرهٔ یک درس در آن نوبت نباشد، کارنامهٔ همان نوبت ناقص است', () => {
    const { data, student } = build();
    const second = calculateTerm(data, student, '1405-1406', 'second');
    expect(second.complete).toBe(false);
    expect(second.average).toBeNull();
    const summer = calculateTerm(data, student, '1405-1406', 'summer');
    expect(summer.complete).toBe(false);
  });
});
