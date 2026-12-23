import { assessmentPeriod } from "../../lib/assessmentPeriod";
import { CheckinCorporalCard } from '@/components/9fit/CheckinCorporalCard';
import { StrengthReferenceHints } from './StrengthReferenceHints';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { withTimeout } from '@/lib/withTimeout';
import { Link, useNavigate } from 'react-router-dom';
import { AssessmentGoalCard } from './AssessmentGoalCard';
import { AttemptVelocityChart } from './AttemptVelocityChart';
import { MetricHistory } from './MetricHistory';
import { MetasSection } from '@/components/9fit/MetasSection';
import { Activity, ArrowLeft, ArrowUpRight, CalendarDays, CheckCircle2, ChevronDown, FileDown, Fingerprint, HeartPulse, RefreshCw, ShieldCheck, Target, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { invalidateAssessmentHub, loadAssessmentDetail, loadAssessmentHub, permissionMessage, saveAssessmentPreferences, type AssessmentDetail, type AssessmentHub, type AssessmentRow, type Trust } from '@/services/assessmentHubService';
import { assessmentMetrics, compareRow, compatibleMetric, extra, fmt, fullDate, goalProjection, isSelf, metricRecord, metricValue, officialRows, pillars, referenceFor, trustFor, type Metric } from '@/services/assessmentMetrics';
import { AssessmentPhotos } from './AssessmentPhotos';
import './assessment-workspace.css';
import './assessment-v2.css';
import './progress-art.css';

type View = 'resumo' | 'capacidades' | 'historico' | 'meta' | 'reavaliacao' | 'fontes';
const trustLabels: Record<Trust,string> = { CONFIRMADO:'Medido',DERIVADO:'Calculado',ESTIMADO:'Estimado',NAO_DISPONIVEL:'Não disponível' };
// Peso da avaliação no score global (vem do banco: fn_assessment_weight). Professor/oficial = 1; autoavaliação < 1; sem score válido (ou 1RM fora do plausível) = 0.
const weightOf=(r:AssessmentRow):number=>{const w=Number((r as unknown as {peso_score?:number|string|null}).peso_score??(r.oficial?1:0));return Number.isFinite(w)?w:0};
const measuresCount=(r:AssessmentRow)=>assessmentMetrics.filter(m=>metricValue(r,m.key)!==null).length;
// Checkpoint master = data da última avaliação do professor (peso 1). Autoavaliações anteriores a ele ficam no histórico, mas fora do score.
const masterDateOf=(rows:AssessmentRow[])=>rows.filter(r=>weightOf(r)>=1).map(r=>r.data_avaliacao.slice(0,10)).sort().at(-1)??null;
export function TrustBadge({ trust, self = false }: { trust:Trust; self?:boolean }) { return <span className={`aw-trust aw-trust-${trust.toLowerCase()}`}>{self && trust==='CONFIRMADO'?'Informado por você':trustLabels[trust]}</span>; }
export function DeltaChip({ value, unit = 'pts' }: { value:number|null; unit?:string }) { return value===null?<span className="aw-muted">Sem comparação</span>:<span className="aw-delta">{value>0?'+':''}{fmt(value)} {unit}</span>; }
export function CompareToggle({ value, onChange }: { value:'primeira'|'anterior'; onChange:(v:'primeira'|'anterior')=>void }) { return <div className="aw-compare"><span>Comparar com</span>{(['primeira','anterior'] as const).map(v=><button type="button" aria-pressed={value===v} key={v} onClick={()=>onChange(v)}>{v==='primeira'?'Primeira':'Anterior'}</button>)}</div>; }
export function PeriodChips({ value,onChange }: {value:number;onChange:(value:number)=>void}) {return <div className="aw-chips" aria-label="Período">{[[7,'7 dias'],[30,'30 dias'],[90,'90 dias'],[0,'Tudo']].map(([days,label])=><button type="button" key={days} aria-pressed={value===days} onClick={()=>onChange(Number(days))}>{label}</button>)}</div>}
export function TabBarProgresso({value,onChange}:{value:View;onChange:(view:View)=>void}) { return <nav className="aw-tabs" aria-label="Minhas avaliações">{([['resumo','Resumo'],['capacidades','Capacidades'],['historico','Histórico']] as const).map(([id,label])=><button type="button" aria-current={value===id?'page':undefined} key={id} onClick={()=>onChange(id)}>{label}</button>)}</nav> }
function Card({children,className=''}:{children:ReactNode;className?:string}) {return <section className={`aw-card ${className}`}>{children}</section>}
function Empty({children}:{children:ReactNode}) {return <div className="aw-empty">{children}</div>}
export function AssessmentChart({ points,label,estimated=false,weights }: {points:{date:string;value:number}[];label:string;estimated?:boolean;weights?:number[]}) {
 if(!points.length) return <Empty>Ainda não há registros para este gráfico.</Empty>;
 const vals=points.map(p=>p.value),lo=Math.min(...vals),hi=Math.max(...vals),span=Math.max(hi-lo,1);
 const xy=(p:typeof points[number],i:number)=>({x:points.length===1?180:35+i*290/(points.length-1),y:145-(p.value-lo)/span*100});
 return <figure className="aw-chart"><svg viewBox="0 0 360 190" role="img" aria-label={`${label}: ${points.map(p=>`${fullDate(p.date)}, ${fmt(p.value)}`).join('; ')}`}>
 {[45,95,145].map(y=><line key={y} x1="30" x2="330" y1={y} y2={y} className="aw-grid-line"/>)}
 {points.length>1&&<polyline points={points.map((p,i)=>{const {x,y}=xy(p,i);return `${x},${y}`}).join(' ')} fill="none" className="aw-line" strokeWidth="3" strokeDasharray={estimated?'6 5':undefined}/>}
 {points.map((p,i)=>{const {x,y}=xy(p,i);const w=weights?.[i];const lowWeight=w!==undefined&&w<1;return <g key={`${p.date}-${i}`}><circle cx={x} cy={y} r={lowWeight?3:4.5} className="aw-dot" opacity={lowWeight?0.65:1}/><title>{fullDate(p.date)}: {fmt(p.value)}{w!==undefined?` · peso ${Math.round(w*100)}%`:''}</title>{(points.length<=6||i===0||i===points.length-1)&&<><text x={x} y={y-12} textAnchor="middle" className="aw-chart-value">{fmt(p.value)}</text><text x={x} y="180" textAnchor="middle" className="aw-chart-date">{new Date(`${p.date.slice(0,10)}T12:00:00`).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})}</text></>}</g>})}
 </svg><figcaption>{label}{points.length===1?' · ponto de partida':` · ${points.length} registros`}{estimated?' · valores estimados':''}</figcaption></figure>;
}
function Radar({current,previous}:{current:AssessmentRow|null;previous:AssessmentRow|null}) {
 const vertex=(i:number,value:number)=>{const angle=-Math.PI/2+i*2*Math.PI/5;return `${160+Math.cos(angle)*value},${130+Math.sin(angle)*value}`};
 const polygon=(row:AssessmentRow|null)=>pillars.map(([key],i)=>vertex(i,Math.max(0,Math.min(100,metricValue(row,`score_${key}`)??0))*.85)).join(' ');
 return <figure className="aw-radar"><svg viewBox="0 0 320 265" role="img" aria-label="Mapa dos cinco pilares. A lista abaixo apresenta todos os valores.">
 {[.25,.5,.75,1].map(scale=><polygon key={scale} points={pillars.map((_,i)=>vertex(i,85*scale)).join(' ')} fill="none" className="aw-grid-line"/>)}
 {pillars.map(([key,label],i)=><g key={key}><line x1="160" y1="130" x2={vertex(i,85).split(',')[0]} y2={vertex(i,85).split(',')[1]} className="aw-grid-line"/><text x={vertex(i,115).split(',')[0]} y={Number(vertex(i,110).split(',')[1])+4} textAnchor="middle" className="aw-chart-date">{label}</text></g>)}
 {previous&&<polygon points={polygon(previous)} className="aw-radar-previous" fill="none" strokeDasharray="5 4"/>}{current&&<polygon points={polygon(current)} className="aw-radar-current"/>}
 </svg><figcaption>Atual — linha contínua · comparação — linha tracejada. Pilares sem teste aparecem como “Não avaliado” na lista.</figcaption></figure>;
}
function Score({row,previous}:{row:AssessmentRow|null;previous:AssessmentRow|null}) {
 const score=metricValue(row,'score_global'),old=row&&previous&&compatibleMetric(row,previous,'score_global')?metricValue(previous,'score_global'):null;
 return <div className="aw-score"><svg viewBox="0 0 120 120" className="aw-score-ring" role="img" aria-label={score===null?'Sem score oficial':`Score oficial ${fmt(score)} de 100`}><circle cx="60" cy="60" r="50" className="aw-ring-track"/><circle cx="60" cy="60" r="50" pathLength="100" className="aw-ring-value" strokeDasharray={`${Math.max(0,Math.min(100,score??0))} 100`} transform="rotate(-90 60 60)"/><text x="60" y="70" textAnchor="middle">{score===null?'—':fmt(score,0)}</text></svg><div className="aw-score-copy"><p className="aw-muted">Score global · oficial</p><p className="aw-score-change">{score!==null&&old!==null?<DeltaChip value={score-old}/>:<span className="aw-muted">Ponto de partida</span>}</p><p>{row?fullDate(row.data_avaliacao):'Aguardando avaliação com professor'}</p></div></div>;
}
// Score global ponderado: avaliação do professor pesa mais; autoavaliações entram com peso menor e decaem com o tempo.
function WeightedScore({data,officialRow}:{data:{value:number;prof:number;self:number};officialRow:AssessmentRow|null}) {
 const score=data.value;
 return <div className="aw-score"><svg viewBox="0 0 120 120" className="aw-score-ring" role="img" aria-label={`Score global ponderado ${fmt(score)} de 100`}><circle cx="60" cy="60" r="50" className="aw-ring-track"/><circle cx="60" cy="60" r="50" pathLength="100" className="aw-ring-value" strokeDasharray={`${Math.max(0,Math.min(100,score))} 100`} transform="rotate(-90 60 60)"/><text x="60" y="70" textAnchor="middle">{fmt(score,0)}</text></svg><div className="aw-score-copy"><p className="aw-muted">Indicador combinado · acompanhamento</p><p className="aw-score-change"><span className="aw-muted">{data.prof} com professor · {data.self} autoavaliaç{data.self===1?'ão':'ões'}</span></p><p>{officialRow?`Checkpoint master: ${fullDate(officialRow.data_avaliacao)}`:'Ainda sem checkpoint master · autoavaliações pesam menos'}</p></div></div>;
}
type CapacityProfile={master:{id:string;date:string;score:number|null}|null;pillars:Record<string,{value:number;date:string;source:string}>;weakest_pillar:{key:string;value:number;source:string}|null;rm1_refs:Record<string,{kg:number;date:string;source:string}>};
// Perfil de capacidade: o que o sistema sabe do atleta (master + dados guiados desde o master). Vem do banco: fn_athlete_capacity_profile.
function CapacityCard({profile,onRetry}:{profile:CapacityProfile|null;onRetry:()=>void}) {
 if(!profile)return <Card><p>Não foi possível consultar seu perfil de capacidade.</p><button type="button" onClick={onRetry}>Tentar novamente</button></Card>;
 const weak=profile.weakest_pillar,weakLabel=weak?pillars.find(([k])=>k===weak.key)?.[1]??weak.key:null;
 const rmCount=Object.keys(profile.rm1_refs??{}).length;
 const sourceLabel=(s:string)=>s==='professor'?'professor':'autoavaliação';
 return <Card><h3>Perfil de capacidade</h3>
 <p className="aw-list-line"><strong>Checkpoint master</strong><span>{profile.master?`${fullDate(profile.master.date)} · avaliação com professor`:'Ainda sem avaliação com professor'}</span></p>
 <p className="aw-list-line"><strong>Pilar mais fraco</strong><span>{weak&&weakLabel?`${weakLabel} · ${fmt(weak.value)} pontos (${sourceLabel(weak.source)})`:'Sem pilar avaliado'}</span></p>
 <p className="aw-list-line"><strong>Referências de 1RM válidas</strong><span>{rmCount?`${rmCount} em uso`:'Nenhuma ainda'}</span></p>
 <p className="aw-note">Esses dados orientam seu plano. A avaliação com professor recalibra a base; autoavaliações depois dela refinam o perfil com peso menor.</p></Card>;
}
function ScoreTrend({rows}:{rows:AssessmentRow[]}) {
 const values=rows.flatMap(row=>{const value=Number(row.score_global);return Number.isFinite(value)&&value>0?[value]:[]});
 if(values.length<2)return null;
 const low=Math.min(...values),span=Math.max(1,Math.max(...values)-low);
 const position=(v:number,i:number)=>`${8+i*304/(values.length-1)},${40-(v-low)/span*32}`;
 return <svg viewBox="0 0 320 48" className="aw-score-trend" role="img" aria-label={`Score global: ${values.map(v=>fmt(v)).join(', ')}`}><polyline points={values.map(position).join(' ')} fill="none" stroke="var(--aw-accent)" strokeWidth="3" strokeLinecap="round"/><circle cx="312" cy={40-(values.at(-1)!-low)/span*32} r="4" fill="var(--aw-accent)"/></svg>;
}
function MetricCard({row,previous,metric,refs,history}:{row:AssessmentRow;previous:AssessmentRow|null;metric:Metric;refs:AssessmentHub['references'];history:AssessmentRow[]}) {
 const value=metricValue(row,metric.key),before=previous && compatibleMetric(row,previous,metric.key) && ['CONFIRMADO','DERIVADO'].includes(trustFor(previous,metric)) ? metricValue(previous,metric.key) : null;if(value===null)return null;
 const trust=trustFor(row,metric),reference=referenceFor(row,metric,refs),record=metricRecord(row,metric,history);
 return <div className="aw-metric"><div><h4>{metric.label}</h4><div className="aw-badges"><TrustBadge trust={trust} self={isSelf(row)}/>{record&&<span className="aw-trust"><Trophy size={12}/> Recorde medido</span>}{reference&&<span className="aw-trust">{reference.label}</span>}</div>{reference&&<a href={reference.source} target="_blank" rel="noreferrer" className="aw-reference">Fonte: {reference.protocol}</a>}</div><div className="aw-number"><strong>{fmt(value)} <small>{metric.unit}</small></strong><DeltaChip value={before===null||trust==='ESTIMADO'?null:value-before} unit={metric.unit==='%'?'pp':metric.unit}/></div></div>;
}
function useHub(athleteId:string) {
 useEffect(()=>{
  const refresh=()=>{invalidateAssessmentHub(athleteId);window.dispatchEvent(new Event('9fit:sync_updated'));};
  let channel=supabase.channel(`assessment-hub-${athleteId}`);
  for(const table of ['avaliacoes_unificadas','workout_executions','treinos_realizados','registros_carga','personal_records'])channel=channel.on('postgres_changes',{event:'*',schema:'public',table,filter:`athlete_id=eq.${athleteId}`},refresh);
  channel.subscribe();
  const onFocus=()=>invalidateAssessmentHub(athleteId);
  window.addEventListener('focus',onFocus);
  return()=>{void supabase.removeChannel(channel);window.removeEventListener('focus',onFocus);};
 },[athleteId]);

 const [hub,setHub]=useState<AssessmentHub|null>(null),[error,setError]=useState<string|null>(null),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0);
 useEffect(()=>{const refresh=()=>setRevision(r=>r+1);['9fit:sync_updated','9fit:profile-updated','9fit:workout-updated','focus'].forEach(e=>window.addEventListener(e,refresh));return()=>['9fit:sync_updated','9fit:profile-updated','9fit:workout-updated','focus'].forEach(e=>window.removeEventListener(e,refresh));},[]);
 const hubAthlete=useRef<string|null>(null);
 useEffect(()=>{let active=true;setLoading(true);setError(null);if(hubAthlete.current!==athleteId){hubAthlete.current=athleteId;setHub(null);}loadAssessmentHub(athleteId).then(data=>{if(active)setHub(data)}).catch(e=>{if(active)setError(permissionMessage(e))}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[athleteId,revision]);
 return {hub,error,loading,revision,refresh:()=>{invalidateAssessmentHub(athleteId);setRevision(r=>r+1)}};
}
// mode='professional': professor vê o aluno selecionado. Ações de autoatendimento (check-in corporal, metas, preferências, autoavaliação)
// operam sobre o usuário logado ou pertencem ao aluno, então ficam ocultas; o registro segue pelo fluxo profissional (registerPath).
export function AssessmentWorkspace({athleteId,initialView='resumo',basePath='/9fit/progresso',assessmentPath='/9fit/avaliacao',guidedPath='/9fit/avaliacao-guiada?returnTo=progresso',mode='self',registerPath,athleteName}:{athleteId:string;initialView?:View;basePath?:string;assessmentPath?:string;guidedPath?:string;mode?:'self'|'professional';registerPath?:string;athleteName?:string}) {
 const professional=mode==='professional';
 const routerNavigate=useNavigate();
 const {hub:rawHub,error,loading,revision,refresh}=useHub(athleteId);
 const hub=useMemo(()=>rawHub&&professional?{...rawHub,can_manage:false}:rawHub,[rawHub,professional]);
 const registerLink=professional&&registerPath?<Link className="aw-button" to={registerPath}>Registrar avaliação profissional</Link>:null;const [view,setViewState]=useState<View>(initialView),[period,setPeriod]=useState(0),[compare,setCompare]=useState<'primeira'|'anterior'>('primeira'),[filter,setFilter]=useState('todas'),[openPillar,setOpenPillar]=useState<string|null>('forca');
 useEffect(()=>setViewState(initialView),[initialView]);
 const setView=(next:View)=>{setViewState(next);routerNavigate(next==='resumo'?basePath:`${basePath}/${next}`)};
 const rows=hub?.assessments??[],official=officialRows(rows),current=official.at(-1)??null,previous=current?compareRow(official,current,compare):null;
 const inPeriod=assessmentPeriod(period);
 const shown=rows.filter(r=>(inPeriod(r.data_avaliacao))&&(filter==='todas'||(filter==='professor'?!isSelf(r):isSelf(r))));
 const scoreRows=official.filter(r=>(inPeriod(r.data_avaliacao))&&(!current||compatibleMetric(current,r,'score_global')));
 // Score ponderado: todas as avaliações com peso > 0 (professor + autoavaliação válida), na ordem cronológica.
 const weightedRows=rows.filter(r=>weightOf(r)>0&&(inPeriod(r.data_avaliacao)));
 const combined=hub?.weighted_score as {score:number|null;professor_count:number;self_count:number;master_date:string|null}|null;
 const weighted=combined?.score!=null?{value:Number(combined.score),prof:combined.professor_count,self:combined.self_count}:null;
 const masterDate=combined?.master_date??masterDateOf(rows);
 const focus=pillars.flatMap(([key,label])=>{const v=metricValue(current,`score_${key}`);return v===null?[]:[{key,label,value:v}]}).sort((a,b)=>a.value-b.value)[0];
 const navigate=setView;
 if (view === 'resumo' || view === 'historico') return <div className={`assessment-workspace ${professional ? "" : "progress-art"}`} data-testid="assessment-workspace">
  {!professional&&<Link className="aw-button" to="/9fit/progresso/recordes"><Trophy size={18} aria-hidden="true"/>Meus recordes · compartilhar card ou vídeo</Link>}
   <header className="aw-header"><div>{!professional&&<p className="pa-kicker">NINE PRO / PROGRESSO</p>}<h2>{professional?`Avaliação física${athleteName?` · ${athleteName}`:''}`:<>Sua evolução,<br/>com perspectiva.</>}</h2><p className="aw-muted">{professional?'Histórico, métricas e detalhes do aluno':'Suas métricas, em um só lugar'}</p></div><button className="aw-icon" type="button" onClick={refresh} aria-label="Atualizar métricas"><RefreshCw size={18} className={loading ? 'animate-spin' : ''}/></button></header>
   {loading && !hub && <p className="aw-empty" role="status">{professional?'Carregando métricas do aluno…':'Carregando suas métricas…'}</p>}
   {error && <div className="aw-error" role="alert">{hub?'A atualização não voltou. Os números abaixo são a última leitura confirmada. ':''}{error}<button type="button" onClick={refresh}>Tentar novamente</button></div>}
   {hub && <>{!professional&&<nav className="pa-route-grid" aria-label="Explorar progresso">{[{route:'meta',title:'Minhas metas',text:'Objetivos e projeções',Icon:Target},{route:'capacidades',title:'Capacidades',text:'Seu mapa de desempenho',Icon:Activity},{route:'reavaliacao',title:'Reavaliação',text:'Planeje o próximo registro',Icon:CalendarDays}].map(({route,title,text,Icon})=><Link key={route} to={`${basePath}/${route}`}><Icon size={21} aria-hidden="true"/><span><strong>{title}</strong><small>{text}</small></span><ArrowUpRight size={15} aria-hidden="true"/></Link>)}</nav>}<MetricHistory hub={hub} assessmentPath={assessmentPath}/>{hub.can_manage && <CheckinCorporalCard onSaved={refresh}/>}{hub.can_manage && <Link className="aw-button" to={guidedPath}>Registrar avaliação</Link>}{registerLink}<footer className="aw-module-footer"><Link to={`${basePath}/meta`}>Metas</Link><Link to={`${basePath}/capacidades`}>Capacidades</Link><Link to={`${basePath}/reavaliacao`}>Reavaliação</Link>{!professional&&<Link to={`${basePath}/fontes`}>Fontes e privacidade</Link>}</footer></>}
 </div>;
 return <div className={`assessment-workspace ${professional ? "" : "progress-art"}`} data-testid="assessment-workspace">
 <header className="aw-header"><div>{!professional&&<p className="pa-kicker">NINE PRO / PROGRESSO</p>}<h2>{professional?'Avaliação física':view==='meta'?'Um objetivo. Seu caminho.':'Progresso'}</h2><p className="aw-muted">{professional?athleteName??'Avaliações do aluno':'Minhas avaliações'}</p></div><button className="aw-icon" type="button" onClick={refresh} aria-label="Atualizar avaliações"><RefreshCw size={18} className={loading?'animate-spin':''}/></button></header>
 {hub?.unavailable_features?.length ? <p role="status" className="aw-note">Alguns indicadores estão temporariamente indisponíveis. <button type="button" onClick={refresh}>Tentar novamente</button></p> : null}
 {view!=='meta'&&<TabBarProgresso value={view} onChange={navigate}/>}
 {loading&&!hub&&<p className="aw-empty" role="status">{professional?'Carregando avaliações do aluno…':'Carregando suas avaliações…'}</p>}
 {error&&<div className="aw-error" role="alert">{hub?'A atualização não voltou. Os números abaixo são a última leitura confirmada. ':''}{error}<button type="button" onClick={refresh}>Tentar novamente</button></div>}
 {hub&&<>
 {view==='capacidades'&&<><header><h3>{professional?'Capacidades do aluno':'Minhas capacidades'}</h3><p className="aw-muted">Medidas dos seus testes, com data e evolução. Avaliações guiadas e profissionais aparecem juntas.</p></header><MetricHistory hub={hub} assessmentPath={assessmentPath} capacityOnly/>{hub.can_manage && <Link className="aw-button" to={guidedPath}>Registrar avaliação</Link>}{registerLink}</>}
 {view==='meta'&&<><Back onClick={()=>navigate('resumo')}/><div className="pa-section-heading"><div><p className="pa-kicker">DIREÇÃO / CONSISTÊNCIA / EVOLUÇÃO</p><h3>Metas e projeções</h3></div><Target size={24} aria-hidden="true"/></div>{!hub.goals.length&&<Empty>Cadastre sua primeira meta para acompanhar o caminho até ela.</Empty>}{hub.goals.map(goal=><AssessmentGoalCard key={goal.id} goal={goal} rows={rows} onReassessment={()=>navigate('reavaliacao')}/>)}{hub.can_manage&&<details className="aw-card pa-goal-manage"><summary>Adicionar meta ou atualizar valores <ChevronDown size={18} aria-hidden="true"/></summary><MetasSection/></details>}</>}
 {view==='reavaliacao'&&<><Back onClick={()=>setView('resumo')}/><Reassessment hub={hub} athleteId={athleteId} current={current}/></>}
 {view==='fontes'&&!professional&&<><Back onClick={()=>setView('resumo')}/><Sources hub={hub} athleteId={athleteId}/></>}

 <footer className="aw-module-footer"><Link to={`${basePath}/meta`}>Metas e projeções</Link><Link to={`${basePath}/historico`}>Abrir histórico</Link><Link to={`${basePath}/capacidades`}>Ver capacidades</Link>{!professional&&<Link to={`${basePath}/fontes`}>Fontes e privacidade</Link>}</footer>
 </>}
 </div>;
}
function Back({onClick}:{onClick:()=>void}) {return <button type="button" className="aw-text-button" onClick={onClick}><ArrowLeft size={16}/> Voltar ao resumo</button>}
function nextAssessmentDate(row:AssessmentRow,weeks:number) {const d=new Date(`${row.data_avaliacao}T12:00:00`);d.setDate(d.getDate()+weeks*7);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function Asymmetry({row}:{row:AssessmentRow}) {const l=metricValue(row,'core_side_plank_esq_seg'),r=metricValue(row,'core_side_plank_dir_seg');return l!==null&&r!==null&&Math.max(l,r)>0?<p className="aw-note"><TrustBadge trust="DERIVADO"/> Assimetria esquerda–direita: {fmt(Math.abs(l-r)/Math.max(l,r)*100)}%. Diferença relativa ao maior tempo; a interpretação depende do protocolo do professor.</p>:null}
function Reassessment({hub,athleteId,current}:{hub:AssessmentHub;athleteId:string;current:AssessmentRow|null}) {
 const [weeks,setWeeks]=useState(hub.settings.interval_weeks),[reminder,setReminder]=useState(hub.settings.reminder_enabled),[saving,setSaving]=useState(false);
 const save=async()=>{setSaving(true);try{await saveAssessmentPreferences(athleteId,{p_interval_weeks:weeks,p_reminder:reminder});toast.success('Preferências da reavaliação atualizadas')}catch(e){toast.error(permissionMessage(e))}finally{setSaving(false)}};
 return <><h3>Próxima reavaliação</h3><Card className="aw-hero"><p className="aw-eyebrow">Data sugerida · confirme com seu professor</p><p className="aw-kpi-value">{current?fullDate(nextAssessmentDate(current,weeks)):'Aguardando avaliação inicial'}</p><p className="aw-muted">Intervalo de {weeks} semanas desde a última avaliação oficial.</p>{hub.can_manage&&<><label className="aw-label">Intervalo em semanas<input type="number" min="2" max="52" value={weeks} onChange={e=>setWeeks(Number(e.target.value))}/></label><label className="aw-check"><input type="checkbox" checked={reminder} onChange={e=>setReminder(e.target.checked)}/>Avisar-me 3 dias antes na central de notificações</label><button className="aw-button" type="button" disabled={saving||weeks<2||weeks>52} onClick={save}>{saving?'Salvando…':'Salvar preferência'}</button></>}</Card><Card><h3>Testes do seu protocolo</h3>{current?pillars.map(([key,label])=><p key={key} className="aw-list-line"><strong>{label}</strong><span>{assessmentMetrics.filter(m=>m.pillar===key&&metricValue(current,m.key)!==null).map(m=>m.label).join(', ')||'Definir com seu professor'}</span></p>):<p className="aw-muted">O protocolo será apresentado a partir da primeira avaliação.</p>}</Card><Card><h3>Como se preparar</h3><ol className="aw-preparation"><li>Confirme com o professor a orientação sobre treinos intensos nas 24 horas anteriores.</li><li>Mantenha sua hidratação habitual.</li><li>Use roupa leve e tênis adequados aos testes.</li><li>Leve exames recentes, se o professor solicitar.</li></ol></Card></>;
}
function Sources({hub,athleteId}:{hub:AssessmentHub;athleteId:string}) {
 const [saving,setSaving]=useState<string|null>(null),[erasure,setErasure]=useState<string|null>(null);
 const update=async(source:string,values:{p_source_status?:string;p_share_coach?:boolean})=>{setSaving(source);try{await saveAssessmentPreferences(athleteId,{p_source:source,...values});toast.success(values.p_source_status==='erasure_requested'?'Solicitação de exclusão registrada; os dados permanecem preservados até atendimento.':'Preferência da fonte atualizada');setErasure(null)}catch(e){toast.error(permissionMessage(e))}finally{setSaving(null)}};
 return <><h3>Fontes de dados</h3><p className="aw-muted">Veja de onde vêm suas medidas e controle o compartilhamento desta área com seu professor.</p>{hub.sources.length?hub.sources.map(s=><Card key={s.tipo}><div className="aw-section-title"><h4>{s.tipo==='avaliacao_guiada'?'Autoavaliação guiada':s.tipo==='peso_avulso'?'Peso registrado por você':s.tipo==='manual'?'Avaliação com professor':s.tipo}</h4><Fingerprint size={20}/></div><p className="aw-muted">{s.registros} registros · última medida {fullDate(s.ultima)}</p><p>{s.status==='active'?'Ativa':s.status==='disconnected'?'Desconectada · histórico preservado':'Exclusão solicitada · aguardando atendimento'}</p>{hub.can_manage&&<><label className="aw-check"><input type="checkbox" checked={s.escopo_professor} disabled={saving===s.tipo} onChange={e=>update(s.tipo,{p_share_coach:e.target.checked})}/>Compartilhar esta fonte no painel de avaliações do professor</label><button type="button" className="aw-secondary" disabled={saving===s.tipo} onClick={()=>update(s.tipo,{p_source_status:s.status==='active'?'disconnected':'active'})}>{s.status==='active'?'Desconectar mantendo histórico':'Reativar fonte'}</button><button type="button" className="aw-text-button" onClick={()=>setErasure(s.tipo)}>Solicitar exclusão dos dados desta fonte</button>{erasure===s.tipo&&<div className="aw-note"><p>Esta solicitação será registrada para atendimento. Nenhuma avaliação será apagada automaticamente.</p><button className="aw-secondary" type="button" onClick={()=>update(s.tipo,{p_source_status:'erasure_requested'})}>Registrar solicitação de exclusão</button><button className="aw-text-button" type="button" onClick={()=>setErasure(null)}>Cancelar</button></div>}</>}</Card>):<Empty>Nenhuma fonte de avaliação registrada.</Empty>}<Card><h3>Integrações do protocolo</h3><p className="aw-list-line"><span>Relógio ou pulseira</span><small>O histórico de treinos já recebe sessões concluídas do FitPro. Medidas de relógio só serão exibidas quando o dispositivo enviar dados identificados.</small></p><p className="aw-list-line"><span>Sensor de velocidade da barra</span><small>Disponível no detalhe quando houver tentativas reais com origem do sensor.</small></p><p className="aw-list-line"><span>Exames laboratoriais</span><small>Arquivos e resultados já vinculados à avaliação aparecem no detalhe. Peça ao professor para incluir o laudo no fluxo de avaliação existente.</small></p></Card><p className="aw-note">A preferência de compartilhamento vale para este painel. Os registros e acessos de outros módulos permanecem sujeitos às permissões próprias de cada sistema.</p></>;
}
export function AssessmentDetailView({athleteId,assessmentId,section='detalhe',basePath='/9fit/progresso',assessmentPath='/9fit/avaliacao'}:{athleteId:string;assessmentId:string;section?:string;basePath?:string;assessmentPath?:string}) {
 const [compare,setCompare]=useState<'primeira'|'anterior'>('anterior'),[detail,setDetail]=useState<AssessmentDetail|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState<string|null>(null),[revision,setRevision]=useState(0);
 useEffect(()=>{let active=true;setLoading(true);setError(null);loadAssessmentDetail(athleteId,assessmentId,compare).then(r=>{if(active)setDetail(r)}).catch(e=>{if(active)setError(permissionMessage(e))}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[athleteId,assessmentId,compare,revision]);
 const row=detail?.avaliacao??null,previous=detail?.comparacao??null;
 const exams=row?.exames;
 const hasExams=Array.isArray(exams)?exams.length>0:typeof exams==='object'&&exams!==null?Object.keys(exams).length>0:typeof exams==='string'?!!exams.trim()&&exams.trim()!=='[]'&&exams.trim()!=='{}':false;
 const selected=assessmentMetrics.filter(m=>section==='cardio'?m.pillar==='cardio':section==='composicao'?m.pillar==='composicao':section==='1rm'?m.key.startsWith('rm1_'):true);
 return <article className="assessment-workspace assessment-print"><Link className="aw-text-button" to={`${basePath}/historico`}><ArrowLeft size={16}/> Histórico</Link>{loading&&<p role="status" className="aw-empty">Carregando avaliação…</p>}{error&&<div role="alert" className="aw-error">{error}<button type="button" onClick={()=>setRevision(r=>r+1)}>Tentar novamente</button></div>}{!loading&&!error&&row&&detail&&<>
 <header className="aw-header"><div><p className="aw-eyebrow">{section==='cardio'?'Cardio':section==='composicao'?'Composição corporal':section==='1rm'?'Testes de 1RM':'Detalhe da avaliação'}</p><h2>Avaliação de {fullDate(row.data_avaliacao)}</h2><p className="aw-muted">{isSelf(row)?(weightOf(row)>0?`Autoavaliação · entra no score com peso ${Math.round(weightOf(row)*100)}%`:'Autoavaliação · sem score válido'):row.avaliador_nome?`Com ${row.avaliador_nome}`:'Avaliação registrada com professor'}{row.avaliador_cref?` · CREF ${row.avaliador_cref}`:''}</p></div><CheckCircle2 size={28}/></header>
 <CompareToggle value={compare} onChange={setCompare}/>{previous&&<p className="aw-muted">Referência: {fullDate(previous.data_avaliacao)}{row.protocolo_alterado?' · protocolo alterado; interprete as diferenças com seu professor.':''}</p>}
 {row.oficial?<Card className="aw-hero"><Score row={row} previous={previous}/></Card>:<p className="aw-note">{isSelf(row)?'Registro informado por você. Entra no score global com peso menor que a avaliação oficial com seu professor, e não a substitui.':'Esta avaliação não tem um score oficial válido. As medidas registradas continuam disponíveis.'}</p>}
 {section==='cardio'&&<><Card><h3>VO₂ máximo estimado</h3><TrustBadge trust="ESTIMADO"/><AssessmentChart points={detail.historico.flatMap(r=>{const value=metricValue(r,'vo2_estimado');return value===null?[]:[{date:r.data_avaliacao,value}]})} label="VO₂ estimado · ml/kg/min" estimated/><p className="aw-note">Aproximação do protocolo registrado. Não entra em score oficial nem recorde. {String(extra(row).protocolo_cardio||'Protocolo não informado.')}</p></Card>{metricValue(row,'fc_recuperacao_1min')===null&&<Empty>Recuperação em 1 minuto não registrada nesta avaliação.</Empty>}</>}
 {section==='composicao'&&<CompositionMethods row={row} history={detail.historico}/>}
 {section==='1rm'&&<Card><AttemptVelocityChart attempts={detail.tentativas}/></Card>}
 <Card><h3>{section==='1rm'?'Resultados finais avaliados':'Medidas e testes registrados'}</h3>{selected.map(metric=><MetricCard key={metric.key} row={row} previous={previous} metric={metric} refs={detail.references} history={detail.historico}/>)}{!selected.some(m=>metricValue(row,m.key)!==null)&&<Empty>Nenhuma medida deste grupo foi avaliada.</Empty>}{section==='detalhe'&&<Asymmetry row={row}/>}</Card>
 {section==='1rm'&&<Card><h3>Tentativa a tentativa</h3>{detail.tentativas.length?<><div className="aw-table-wrap"><table><thead><tr><th>Teste</th><th>Tentativa</th><th>Carga</th><th>Reps</th><th>Técnica válida</th><th>Velocidade</th></tr></thead><tbody>{detail.tentativas.map(t=><tr key={t.id}><td>{assessmentMetrics.find(m=>m.key===t.teste)?.label||t.teste}</td><td>{t.ordem}</td><td>{fmt(t.carga_kg)} kg</td><td>{t.reps}</td><td>{t.valida?'Sim':'Não completou / inválida'}</td><td>{t.velocidade_ms===null?'Não medida':`${fmt(t.velocidade_ms,2)} m/s · ${t.origem_velocidade}`}</td></tr>)}</tbody></table></div><p className="aw-note">O 1RM oficial continua sendo o resultado final validado pelo professor. A velocidade é informação extra e não altera esse valor.</p></>:<Empty>Há somente o resultado final do teste. Tentativas e velocidade da barra serão mostradas quando forem registradas por um dispositivo real.</Empty>}</Card>}
 {section==='detalhe'&&<><div className="aw-link-grid"><Link to={`${assessmentPath}/${row.id}/1rm`}><Trophy/><span>Teste de 1RM em detalhe<small>Resultados, tentativas e sensor, quando disponíveis</small></span><ArrowUpRight/></Link><Link to={`${assessmentPath}/${row.id}/composicao`}><Activity/><span>Gordura por dois métodos<small>Dobras e bioimpedância, quando registradas</small></span><ArrowUpRight/></Link><Link to={`${assessmentPath}/${row.id}/cardio`}><HeartPulse/><span>Cardio em detalhe<small>Repouso, sprint, recuperação e estimativa de VO₂</small></span><ArrowUpRight/></Link></div>{row.observacoes&&<Card><h3>Observações da avaliação</h3><p className="aw-pre-wrap">{row.observacoes}</p></Card>}{hasExams&&<Card><h3>Exames vinculados</h3><pre className="aw-pre-wrap">{typeof row.exames==='string'?row.exames:JSON.stringify(row.exames,null,2)}</pre></Card>}<button type="button" className="aw-button aw-no-print" onClick={()=>window.print()}><FileDown size={18}/> Exportar avaliação em PDF</button></>}
 {section==='detalhe'&&<AssessmentPhotos row={row}/>}<p className="aw-note">{extra(row).score_formula_version==='coverage_v2'?'Score interno · fórmula v2 com cobertura dos testes informada.':'Score legado · fórmula original preservada; não recalculado.'} Não é uma classificação clínica. Comparações exigem a mesma versão e cobertura de pilares.</p>
 <Card><h3>O que significam os selos</h3><p className="aw-note"><strong>Medido:</strong> valor registrado no teste. Autoavaliações são identificadas como informadas por você. <strong>Calculado:</strong> resultado de fórmula sobre medidas. <strong>Estimado:</strong> aproximação, fora do score oficial e dos recordes. <strong>Faixa:</strong> aparece somente com protocolo, idade, sexo e fonte de referência compatíveis.</p></Card>
 </>}</article>;
}
function CompositionMethods({row,history}:{row:AssessmentRow;history:AssessmentRow[]}) {
 const method=extra(row).metodo_gordura_score,skin=method==='dobras'?metricValue(row,'gordura_corporal'):metricValue(row,'gordura_dobras'),bio=metricValue(row,'gordura_bioimpedancia');
 return <Card><h3>Gordura corporal por método</h3><p className="aw-note">Método que alimenta o registro principal: {method==='dobras'?'dobras cutâneas':method==='bioimpedancia'?'bioimpedância':'não informado; confirme com seu professor'}.</p><div className="aw-methods"><div><h4>Dobras cutâneas</h4><strong>{skin===null?'Não disponível':`${fmt(skin)}%`}</strong><TrustBadge trust={skin===null?'NAO_DISPONIVEL':'DERIVADO'}/></div><div><h4>Bioimpedância</h4><strong>{bio===null?'Não disponível':`${fmt(bio)}%`}</strong><TrustBadge trust={bio===null?'NAO_DISPONIVEL':'DERIVADO'}/></div></div>{skin!==null&&bio!==null&&<p className="aw-note">Diferença entre métodos: {fmt(Math.abs(skin-bio))} pp. A interpretação depende do protocolo e das condições de medição.</p>}<AssessmentChart points={history.flatMap(r=>{const v=extra(r).metodo_gordura_score==='dobras'?metricValue(r,'gordura_corporal'):metricValue(r,'gordura_dobras');return v===null?[]:[{date:r.data_avaliacao,value:v}]})} label="Dobras cutâneas · %"/><AssessmentChart points={history.flatMap(r=>{const value=metricValue(r,'gordura_bioimpedancia');return value===null?[]:[{date:r.data_avaliacao,value}]})} label="Bioimpedância · %"/></Card>;
}
