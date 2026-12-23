type Dose = { reps?: string | number; reps_range?: string | number; notes?: string };
export function formatWorkoutDose(exercise: Dose): string {
  // Dose embutida como "3x10" não duplica as séries: o campo sets é a fonte.
  const raw = String(exercise.reps ?? exercise.reps_range ?? '').trim().replace(/^\d+\s*[x×]\s*/i, '');
  const seconds = exercise.notes?.match(/isometr[^+]*?\b(\d+(?:[.,]\d+)?)\s*(?:s\b|seg)/i)?.[1];
  if (seconds && (!raw || raw === '1')) return `Isometria ${seconds} s`;
  if (!raw) return 'Dose a confirmar';
  return raw.replace(/(\d)\s*(?:segundos?|seg|s)\b/gi,'$1 s').replace(/\s*\/\s*lado\b/gi,' por lado').replace(/\b(cada lado)\b/gi,'por lado');
}
/** Duration per set is read only from an explicit time dose. */
export function prescribedDoseSeconds(value: unknown): number | null {
 const match=String(value??'').trim().toLowerCase().match(/^(\d+)(?:-(\d+))?\s*(s|seg|segundos?|min|minutos?)$/);
 if(!match)return null;
 const low=Number(match[1]),high=Number(match[2]??match[1]);
 if(low<=0||high<low)return null;
 return (low+high)/2*(match[3].startsWith('min')?60:1);
}
export function estimateWorkoutMinutes(exercises:Array<{sets?:unknown;reps?:unknown;reps_range?:unknown;rest_seconds?:unknown}>,preparationMinutes=3):number|undefined {
 if(!exercises.length)return undefined;
 const seconds=exercises.reduce((sum,e)=>{
  const sets=Math.max(1,Number(e.sets)||3);
  const rest=e.rest_seconds==null?60:Math.max(0,Number(e.rest_seconds)||0);
  return sum+sets*(prescribedDoseSeconds(e.reps??e.reps_range)??40)+(sets-1)*rest+30;
 },0);
 return Math.max(1,Math.ceil(seconds/60+preparationMinutes));
}

/**
 * Nome de exercício para exibição ao aluno: corrige grafias conhecidas e
 * traduz termos comuns do inglês. Não altera o dado gravado.
 */
const EXERCISE_NAME_FIXES: Array<[RegExp, string]> = [
  [/\blower body activation routine\b/gi, 'Ativação dos membros inferiores'],
  [/\bwall sit with reach\b/gi, 'Agachamento isométrico na parede com alcance dos braços'],
  [/\bbracing abdominal\b/gi, 'Estabilização abdominal'],
  [/\bknne\b/gi, 'joelho'],
  [/\babdmoninal\b/gi, 'abdominal'],
  [/\bknee\b/gi, 'joelho'],
  [/\bbench press\b/gi, 'supino'],
  [/\bdeadlift\b/gi, 'levantamento terra'],
  [/\bsquat\b/gi, 'agachamento'],
  [/\bpush[- ]?up\b/gi, 'flexão de braço'],
  [/\bpull[- ]?up\b/gi, 'barra fixa'],
  [/\bleg press\b/gi, 'empurrar perna'],
  [/\bcalf raise\b/gi, 'elevação de panturrilha'],
  [/\bshoulder press\b/gi, 'desenvolvimento de ombro'],
  [/\bbiceps curl\b/gi, 'rosca bíceps'],
  [/\btriceps extension\b/gi, 'extensão de tríceps'],
  [/\bhip thrust\b/gi, 'elevação de quadril'],
  [/\bglute bridge\b/gi, 'ponte de glúteo'],
  [/\bsldl\b/gi, 'levantamento terra romeno'],
  [/\bextension\b/gi, 'extensão'],
  [/\bflexion\b/gi, 'flexão'],
  [/\bshoulder\b/gi, 'ombro'],
  [/\bchest\b/gi, 'peito'],
  [/\bcalf\b/gi, 'panturrilha'],
  [/\bglute\b/gi, 'glúteo'],
  [/\bhip\b/gi, 'quadril'],
];
export function normalizeExerciseDisplayName(name: string | null | undefined): string {
  let out = String(name ?? '').trim();
  if (!out) return 'Exercício';
  for (const [pattern, replacement] of EXERCISE_NAME_FIXES) out = out.replace(pattern, replacement);
  return out;
}

/**
 * Observações para exibição sem repetir dose contraditória: a dose oficial é
 * séries × formatWorkoutDose. Remove trechos como "3x10" ou "3 séries de 10"
 * das notas; o restante da orientação permanece.
 */
export function exerciseDisplayNotes(notes: string | null | undefined): string {
  return localizeExerciseNote(notes)
    .replace(/\b\d+\s*[x×]\s*\d+(?:\s*[-–]\s*\d+)?\b/gi, '')
    .replace(/\b\d+\s*s[ée]ries?\s+de\s+\d+(?:\s*[-–]\s*\d+)?(?:\s*repeti[çc][õo]es)?\b/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.,;])/g, '$1')
    .trim();
}

export function localizeExerciseNote(notes: string | null | undefined): string {
  return String(notes ?? '').replace(/\bbracing abdominal\b/gi, 'Estabilização abdominal');
}
