import { describe, expect, it } from 'vitest';
import { emptyData, type Student } from '../../domain';
import { buildStats } from './stats';
const student:Student={id:'a',schoolId:'school',firstName:'علی',lastName:'رضایی',father:'حسن',className:'الف',grade:'',birth:'',studentCode:''};
describe('آمار',()=>{it('کارنامه ناقص را از میانگین و قبولی کنار می‌گذارد',()=>{const data=emptyData();data.schools=[{id:'school',name:'مکتب',city:'',halqeh:'',teacher:'',type:'nazereh',code:''}];data.students=[student];data.enrollments=[{studentId:'a',year:'1404-1405',subjects:['01','06']}];data.records=[{studentId:'a',year:'1404-1405',subjectId:'01',scores:{first:18,second:16}}];const stats=buildStats(data,{year:'1404-1405'});expect(stats.studentCount).toBe(1);expect(stats.completeCount).toBe(0);expect(stats.incompleteCount).toBe(1);expect(stats.average).toBeNull();});});
