import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseStudentCsv} from '../studentCsv';
import {recordMilestones,timelinePeriod} from '../recordTimeline';
import {classCalendarFile,reservedClassEvent} from '../calendarExport';
import {cacheWorkout,resumableWorkout,queueWorkout,readWorkoutOffline,acknowledgeWorkout} from '../workoutOffline';
test('CSV brasileiro aceita BOM, acentos, aspas e quebra dentro de célula',()=>{
 const parsed=parseStudentCsv('\uFEFFNome;Email;Objetivo;Nível\r\n"Ana; Maria";ANA@EXAMPLE.COM;"Força\nSaúde";Intermediário');
 assert.deepEqual(parsed.errors,[]);assert.equal(parsed.rows[0].name,'Ana; Maria');assert.equal(parsed.rows[0].email,'ana@example.com');assert.equal(parsed.rows[0].goal,'Força\nSaúde');assert.equal(parsed.rows[0].level,'intermediario');
});
test('CSV impede duplicações, dados inválidos e aspas abertas',()=>{
 assert.ok(parseStudentCsv('nome,email\nAna,a@x.com\nBia,A@X.COM').errors.some(error=>error.includes('repetido')));
 assert.ok(parseStudentCsv('nome,email\nA,invalid').errors.length===2);
 assert.throws(()=>parseStudentCsv('nome,email\n"Ana,a@x.com'));
});
test('recordes ignoram estimativas e não inventam PR quando recorte começa com carga menor',()=>{
 const rows=[{id:'1',exercise_name:'Agachamento',weight_kg:100,recorded_at:'2025-01-01T12:00:00Z'},
 {id:'2',exercise_name:'agachamento',weight_kg:80,recorded_at:'2026-01-01T12:00:00Z'},
 {id:'3',exercise_name:'Agachamento',weight_kg:110,recorded_at:'2026-02-01T12:00:00Z'},
 {id:'4',exercise_name:'Agachamento',weight_kg:150,recorded_at:'2026-03-01T12:00:00Z',origem:'estimated'}];
 assert.deepEqual(recordMilestones(rows).map(row=>row.id),['1','3']);
 assert.deepEqual(timelinePeriod(rows,[],'2026-01-01','2026-12-08').records.map(row=>row.weight_kg),[110]);
});
test('agenda exporta reserva real em UTC com UID estável e escapa conteúdo',()=>{
 const reservation={id:'abc',scheduled_at:'2026-12-09T09:00:00-03:00',duration:45,title:'Yoga, alongamento; 9FIT',status:'confirmed'};
 assert.equal(reservedClassEvent(reservation).startDateTime,'2026-12-09T12:00:00.000Z');
 const ics=classCalendarFile(reservation);assert.match(ics,/DTSTART:20261209T120000Z/);assert.match(ics,/DTEND:20261209T124500Z/);assert.match(ics,/Yoga\\, alongamento\\; 9FIT/);
 assert.throws(()=>classCalendarFile({...reservation,status:'cancelled'}));
});
test('fila offline preserva último estado da série, isola contas e conclui depois das séries',()=>{
 const storage=new Map<string,string>();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>storage.get(key)||null,setItem:(key:string,value:string)=>storage.set(key,value)}});
 Object.defineProperty(globalThis,'window',{configurable:true,value:{dispatchEvent:()=>true}});
 cacheWorkout({userId:'u1',athleteId:'a1',executionId:'e1',updatedAt:Date.now(),training:{id:'t1'},completedSets:{},weights:{},reps:{},currentIdx:0,seconds:300,safetyPaused:false});
 assert.equal(resumableWorkout('u2'),undefined);assert.equal(resumableWorkout('u1')?.executionId,'e1');
 const set={id:'e1:set:0:0',rpc:'fn_save_workout_set' as const,params:{p_execution_id:'e1',p_completed:true}};
 queueWorkout('u1',set);queueWorkout('u1',{...set,params:{...set.params,p_completed:false}});
 assert.equal(readWorkoutOffline('u1').operations.length,1);acknowledgeWorkout('u1',set);assert.equal(readWorkoutOffline('u1').operations.length,1);
 const complete={id:'e1:complete',rpc:'fn_complete_workout_execution' as const,params:{p_execution_id:'e1'}};queueWorkout('u1',complete);
 assert.throws(()=>queueWorkout('u1',set));assert.equal(readWorkoutOffline('u1').operations[1].rpc,'fn_complete_workout_execution');
 acknowledgeWorkout('u1',complete);assert.equal(resumableWorkout('u1'),undefined);
});
