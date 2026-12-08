export type WorkoutOfflineSnapshot = {
 userId:string;athleteId:string;executionId:string;updatedAt:number;training:Record<string,unknown>;
 completedSets:Record<string,boolean[]>;weights:Record<number,number>;reps:Record<number,number>;currentIdx:number;seconds:number;safetyPaused:boolean;
};
export type WorkoutOperation={id:string;rpc:'fn_save_workout_set'|'fn_save_endurance_progress'|'fn_complete_workout_execution';params:Record<string,unknown>};
type Stored={snapshot?:WorkoutOfflineSnapshot;operations:WorkoutOperation[]};
const prefix='9fit:workout-offline:v1:';
export function readWorkoutOffline(userId:string):Stored {
 try{const data=JSON.parse(localStorage.getItem(prefix+userId)||'null');return {snapshot:data?.snapshot?.userId===userId?data.snapshot:undefined,operations:Array.isArray(data?.operations)?data.operations:[]};}catch{return {operations:[]};}
}
function write(userId:string,value:Stored){localStorage.setItem(prefix+userId,JSON.stringify(value));window.dispatchEvent(new Event('9fit:offline-queue'));}
export function cacheWorkout(snapshot:WorkoutOfflineSnapshot){const stored=readWorkoutOffline(snapshot.userId);write(snapshot.userId,{...stored,snapshot});}
export function resumableWorkout(userId:string){const snapshot=readWorkoutOffline(userId).snapshot;return snapshot&&Date.now()-snapshot.updatedAt<48*60*60*1000?snapshot:undefined;}
export function queueWorkout(userId:string,operation:WorkoutOperation){
 const stored=readWorkoutOffline(userId);
 if(stored.operations.some(item=>item.rpc==='fn_complete_workout_execution'&&item.params.p_execution_id===operation.params.p_execution_id)&&operation.rpc!=='fn_complete_workout_execution')throw Error('A conclusão desta sessão já está aguardando sincronização.');
 const index=stored.operations.findIndex(item=>item.id===operation.id);
 if(index>=0)stored.operations[index]=operation;else stored.operations.push(operation);
 if(stored.operations.length>2000)throw Error('Sincronize as séries pendentes antes de continuar.');
 write(userId,stored);
}
export function acknowledgeWorkout(userId:string,operation:WorkoutOperation){
 const stored=readWorkoutOffline(userId);stored.operations=stored.operations.filter(item=>item.id!==operation.id||JSON.stringify(item)!==JSON.stringify(operation));
 if(operation.rpc==='fn_complete_workout_execution'&&stored.snapshot?.executionId===operation.params.p_execution_id)stored.snapshot=undefined;
 write(userId,stored);
}
export function clearWorkoutSnapshot(userId:string,executionId:string){const stored=readWorkoutOffline(userId);if(stored.snapshot?.executionId===executionId){stored.snapshot=undefined;write(userId,stored);}}
