import { describe, expect, it } from 'vitest';
import { migrateV2, validData } from './storage';
import { emptyData } from './domain';
describe('مهاجرت نسخه ۲ به ۳',()=>{it('برنامه‌ها را به مجموعه درس تبدیل و تجوید را اضافه می‌کند',()=>{const migrated=migrateV2({version:2,schools:[{id:'m',name:'مکتب',city:'',halqeh:'',teacher:'',type:'hifz',code:''}],students:[{id:'s',schoolId:'m',firstName:'علی',lastName:'رضایی',father:'حسن',className:'الف',grade:'',birth:'',studentCode:''}],enrollments:[{studentId:'s',year:'1404-1405',programId:'hifz9'}],records:[{studentId:'s',year:'1404-1405',subjectId:'03',amount:{kind:'range',from:1,to:5},scores:{first:18,second:19}}],settings:{passing:10,method:'average',field:'عمومی مکاتب',showRank:true,onlyComplete:false,dark:false,parts:Array(9).fill('متن قدیمی'),subjectSettings:{'01':{units:1,includeInAverage:true},'02':{units:1,includeInAverage:true},'03':{units:1,includeInAverage:true},'04':{units:1,includeInAverage:true},'05':{units:1,includeInAverage:true}}}});expect(migrated.version).toBe(3);expect(migrated.enrollments[0]?.subjects).toEqual(['03']);expect(migrated.records[0]?.amount).toEqual({kind:'hifz',rows:[{juz:1,toJuz:5}]});expect(migrated.settings.subjectSettings['06'].units).toBe(1);expect(validData(migrated)).toBe(true)});
 it('half و part را به متن legacy تبدیل می‌کند تا حذف نشوند',()=>{const migrated=migrateV2({version:2,schools:[],students:[],enrollments:[],records:[{studentId:'x',year:'1404-1405',subjectId:'03',amount:{kind:'part',part:2},scores:{}}],settings:{passing:10,method:'average',showRank:false,onlyComplete:false,dark:false,parts:['الف','ب'],subjectSettings:{}}});expect(migrated.records[0]?.amount).toEqual({kind:'legacy',legacyText:'بخش 2: ب'})});
});


describe('اعتبارسنجی یکپارچگی اطلاعات',()=>{
 it('ساختار خالی اولیه را معتبر می‌داند',()=>{expect(validData(emptyData())).toBe(true)});
 it('رکورد با شناسه قرآن‌آموز ناموجود را رد می‌کند',()=>{const data=emptyData();data.records.push({studentId:'missing',year:'1405-1406',subjectId:'01',scores:{first:18}});expect(validData(data)).toBe(false)});
 it('نمره خارج از بازه را رد می‌کند',()=>{const data=emptyData();data.schools.push({id:'school-1',name:'مکتب',city:'',halqeh:'',teacher:'',type:'nazereh',code:''});data.students.push({id:'student-1',schoolId:'school-1',firstName:'علی',lastName:'رضایی',father:'حسن',className:'الف',grade:'',birth:'',studentCode:''});data.records.push({studentId:'student-1',year:'1405-1406',subjectId:'01',scores:{first:21}});expect(validData(data)).toBe(false)});
 it('محدوده سال تحصیلی نامعتبر را رد می‌کند',()=>{const data=emptyData();data.schools.push({id:'school-1',name:'مکتب',city:'',halqeh:'',teacher:'',type:'nazereh',code:''});data.students.push({id:'student-1',schoolId:'school-1',firstName:'علی',lastName:'رضایی',father:'حسن',className:'الف',grade:'',birth:'',studentCode:''});data.enrollments.push({studentId:'student-1',year:'1405',subjects:['01']});expect(validData(data)).toBe(false)});
});

describe('مهاجرت مقدار کل حفظ',()=>{it('کل قرآن را به بازه جزء ۱ تا ۳۰ تبدیل می‌کند',()=>{const migrated=migrateV2({version:2,schools:[{id:'m',name:'مکتب',type:'hifz'}],students:[{id:'s',schoolId:'m',firstName:'علی',lastName:'رضایی'}],enrollments:[],records:[{studentId:'s',year:'1405-1406',subjectId:'03',amount:{kind:'all'},scores:{}}],settings:{}});expect(migrated.records[0]?.amount).toEqual({kind:'hifz',rows:[{juz:1,toJuz:30}]});expect(validData(migrated)).toBe(true)});});

describe('مقدار روخوانی و حفظ با جزء برعکس', () => {
  const raw = {version:2,schools:[{id:'m',name:'مکتب',city:'',halqeh:'',teacher:'',type:'hifz',code:''}],students:[{id:'s',schoolId:'m',firstName:'علی',lastName:'رضایی',father:'حسن',className:'الف',grade:'',birth:'',studentCode:''}],enrollments:[{studentId:'s',year:'1404-1405',programId:'hifz9'}],records:[{studentId:'s',year:'1404-1405',subjectId:'03',amount:{kind:'range',from:1,to:5},scores:{first:18,second:19}}],settings:{passing:10,method:'average',field:'عمومی مکاتب',showRank:true,onlyComplete:false,dark:false,parts:Array(9).fill('متن قدیمی'),subjectSettings:{'01':{units:1,includeInAverage:true},'02':{units:1,includeInAverage:true},'03':{units:1,includeInAverage:true},'04':{units:1,includeInAverage:true},'05':{units:1,includeInAverage:true}}}};
  const withAmount = (amount: unknown) => {
    const migrated = migrateV2(raw);
    const record = migrated.records[0];
    if (record) record.amount = amount as never;
    return migrated;
  };

  it('بازهٔ برعکس (جزء ۳۰ تا ۲۰) با «تا صفحه» پذیرفته می‌شود', () => {
    expect(validData(withAmount({ kind: 'hifz', rows: [{ juz: 30, toJuz: 20, toPage: 395 }] }))).toBe(true);
    expect(validData(withAmount({ kind: 'hifz', rows: [{ juz: 1, toJuz: 5, toPage: 90 }] }))).toBe(true);
  });

  it('جزء یا صفحهٔ بیرون از محدوده هنوز رد می‌شود', () => {
    expect(validData(withAmount({ kind: 'hifz', rows: [{ juz: 31 }] }))).toBe(false);
    expect(validData(withAmount({ kind: 'hifz', rows: [{ juz: 1, toJuz: 31 }] }))).toBe(false);
    expect(validData(withAmount({ kind: 'hifz', rows: [{ juz: 1, toPage: 605 }] }))).toBe(false);
  });
});
