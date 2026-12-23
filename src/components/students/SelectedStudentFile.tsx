import {Component,lazy,Suspense,useState,type ReactNode} from "react";
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useSearchParams} from 'react-router-dom';
import {useAuth} from '@/contexts/AuthContext';
import {supabase} from '@/integrations/supabase/client';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {StudentPersonalData} from './tabs/StudentPersonalData';
import {StudentTraining} from './tabs/StudentTraining';
import {StudentDiet} from './tabs/StudentDiet';
import {StudentHistory} from './tabs/StudentHistory';
import {StudentMeasurements} from './tabs/StudentMeasurements';
import {StudentAnamnesis} from './tabs/StudentAnamnesis';
import {StudentPhotos} from './tabs/StudentPhotos';
import {StudentPayments} from './tabs/StudentPayments';
import {CoachStudentPanel} from './CoachStudentPanel';
import {CoachStudentNotes} from './CoachStudentNotes';
import {StudentOnboardingsPanel} from './StudentOnboardingsPanel';
import {useCoachStudentContext} from '@/hooks/useCoachStudentContext';
import {Button} from '@/components/ui/button';
import {useRealtimeTable} from '@/hooks/useRealtimeTable';
import {formatPdiScale} from '@/lib/pdiScale';
const PosturaPro = lazy(() => import("@/pages/admin/PosturaProPage"));
class PosturaBoundary extends Component<{children:ReactNode;onRetry:()=>void},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return{failed:true};}
 componentDidCatch(error:Error){console.error("[Postura Pro]",error);}
 render(){
  if(!this.state.failed)return this.props.children;
  return <div role="alert" className="space-y-3 rounded-xl border bg-card p-5">
   <p className="font-semibold">Postura Pro indisponível agora.</p>
   <p className="text-sm text-muted-foreground">O histórico de análises não carregou. O restante da ficha continua utilizável.</p>
   <Button variant="outline" onClick={()=>{this.setState({failed:false});this.props.onRetry();}}>Tentar novamente</Button>
  </div>;
 }
}
function PosturaTab({athleteId}:{athleteId:string}){
 const [attempt,setAttempt]=useState(0);
 return <PosturaBoundary key={attempt} onRetry={()=>setAttempt(v=>v+1)}>
  <Suspense fallback={<p role="status">Carregando Postura Pro…</p>}><PosturaPro key={attempt} studentId={athleteId} /></Suspense>
 </PosturaBoundary>;
}
const sections=[['dados-pessoais','Dados'],['onboardings','Entrada do aluno'],['treino','Treino'],['conteudos','Conteúdos'],['dieta','Dieta'],['observacoes','Observações'],['historico','Histórico'],['medidas','Medidas'],['anamneses','Anamneses'],['fotos','Fotos'],['postura-pro','Postura Pro'],['mensalidade','Mensalidade']];
export function SelectedStudentFile({athleteId}:{athleteId:string}){
 const {user}=useAuth(),qc=useQueryClient(),[params,setParams]=useSearchParams();
 const context=useCoachStudentContext(athleteId);
 const query=useQuery({queryKey:['coach-athlete-file',user?.id,athleteId],queryFn:async()=>{const {data,error}=await supabase.from('athletes').select('*').eq('id',athleteId).single();if(error)throw error;return data;}});
 if(query.isPending)return <p role="status">Carregando ficha do aluno…</p>;
 if(query.isError||!query.data)return <div role="alert"><p>Não foi possível carregar a ficha deste aluno.</p><Button onClick={()=>void query.refetch()}>Tentar novamente</Button></div>;
 const a=query.data,student={id:a.id,nome:a.name,email:a.email||'',objetivo:a.primary_goal||a.objetivo||'',telefone:a.phone||undefined,data_nascimento:a.birthdate||undefined,nivel_experiencia:a.experience_level||undefined,observacoes:a.injuries_limitations||undefined,peso_kg:a.peso_kg||undefined,altura_cm:a.altura_cm||undefined};
 const selected=sections.some(([key])=>key===params.get('tab'))?params.get('tab')!:'dados-pessoais';
 const updated=()=>{void qc.invalidateQueries({queryKey:['coach-athlete-file',user?.id,athleteId]});void qc.invalidateQueries({queryKey:['coach-student-context']});};
 return <section className="space-y-4" aria-label={`Ficha de ${a.name}`}><h2 className="text-xl font-semibold">Ficha de {a.name}</h2><Tabs value={selected} onValueChange={tab=>{const next=new URLSearchParams(params);next.set('tab',tab);setParams(next,{replace:true});}}>
 <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto p-1">{sections.map(([key,label])=><TabsTrigger key={key} value={key} className="min-h-11 shrink-0">{label}</TabsTrigger>)}</TabsList>
 <TabsContent value="dados-pessoais"><StudentPersonalData student={student} onStudentUpdate={updated}/></TabsContent>
 <TabsContent value="onboardings"><StudentOnboardingsPanel athleteId={athleteId}/></TabsContent>
 <TabsContent value="treino"><StudentTraining student={student} onStudentUpdate={updated}/></TabsContent>
 <TabsContent value="conteudos"><StudentContentProgress athleteId={athleteId}/></TabsContent>
 <TabsContent value="dieta"><StudentDiet student={student}/></TabsContent>
 <TabsContent value="observacoes"><CoachStudentNotes key={athleteId} athleteId={athleteId}/></TabsContent>
 <TabsContent value="historico"><div className="space-y-5"><StudentHistory studentId={athleteId}/><CoachStudentPanel athleteId={athleteId}/></div></TabsContent>
 <TabsContent value="medidas"><StudentMeasurements studentId={athleteId}/></TabsContent>
 <TabsContent value="anamneses"><div className="space-y-4">{context.data&&<section className="rounded-xl border bg-card p-4"><h3 className="font-semibold">PDI informado pelo aluno</h3><dl className="mt-3 grid gap-2 sm:grid-cols-2">{Object.entries(context.data.daily_context.profile.declared).filter(([,value])=>value!=null&&value!==''&&!(Array.isArray(value)&&!value.length)).map(([key,value])=><div key={key}><dt className="text-xs text-muted-foreground">{({goal:'Objetivo',primary_goal:'Objetivo',dietary_restrictions:'Restrições alimentares',restrictions:'Restrições',injury_zones:'Regiões com restrição',peak_window:'Horário preferido',weekly_frequency:'Frequência semanal',experience_level:'Experiência',session_minutes:'Duração da sessão',training_environment:'Ambiente',time_horizon:'Horizonte (semanas)',volume_tolerance:'Tolerância a volume',stress_sensitivity:'Sensibilidade ao estresse',recovery_rate:'Recuperação declarada',discomfort_tolerance:'Tolerância a desconforto'} as Record<string,string>)[key]||key.replace(/_/g,' ')}</dt><dd className="text-sm">{formatPdiScale(key,value,context.data.daily_context.profile.completed_at)??(Array.isArray(value)?value.join(', '):typeof value==='boolean'?(value?'Sim':'Não'):String(value))}</dd></div>)}</dl></section>}<StudentAnamnesis studentId={athleteId}/></div></TabsContent>
 <TabsContent value="postura-pro"><PosturaTab athleteId={athleteId} /></TabsContent>
 <TabsContent value="fotos"><StudentPhotos studentId={athleteId}/></TabsContent>
 <TabsContent value="mensalidade"><StudentPayments student={student} onStudentUpdate={updated}/></TabsContent>
 </Tabs></section>;
}

function StudentContentProgress({ athleteId }: { athleteId: string }) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["coach-library-progress", athleteId, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("student_library_assignments")
        .select("id,content_title,content_type,status,progress_pct,completed_at")
        .eq("athlete_id", athleteId)
        .order("assigned_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).filter(item => item.status !== "cancelled");
    },
  });
  useRealtimeTable({ table: "student_library_assignments", filter: `athlete_id=eq.${athleteId}`, enabled: !!user },
    () => void query.refetch());

  if (query.isPending) return <p role="status">Carregando conteúdos atribuídos…</p>;
  if (query.isError) return <div role="alert">
    <p>Não foi possível consultar os conteúdos deste aluno.</p>
    <Button variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button>
  </div>;

  return <section className="space-y-3 rounded-xl border bg-card p-4">
    <h3 className="font-semibold">Conteúdos atribuídos</h3>
    {!query.data?.length ? <p className="text-sm text-muted-foreground">Nenhum conteúdo atribuído ainda. Próximo passo: atribua um vídeo ou protocolo em Exercícios/HealthFlix e ele aparece aqui com o progresso.</p> :
      <ul className="divide-y divide-border">
        {query.data.map(item => {
          const progress = Math.max(0, Math.min(100, Number(item.progress_pct) || 0));
          const kind = /^(videos?|streaming|aula)$/.test(item.content_type) ? "Aula gravada"
            : /^(exercises?|exercises?|exercícios?)$/.test(item.content_type) ? "Exercício"
            : /^(protocols?|protocolos?|training)$/.test(item.content_type) ? "Protocolo de treino" : item.content_type;
          return <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div><p className="font-medium">{item.content_title}</p><p className="text-xs text-muted-foreground">{kind}</p></div>
            <span className="text-sm tabular-nums">{item.completed_at ? "Concluído" : progress > 0 ? `${Math.round(progress)}% assistido` : "Atribuído"}</span>
          </li>;
        })}
      </ul>}
  </section>;
}
