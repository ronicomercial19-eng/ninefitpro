import { DietCycles } from "./DietCycles";
import { dietPlanSourceLine, DIET_PLAN_ANCHOR_ID, dietPlanAction } from "./nutritionTodayCopy";
import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { useAthleteId } from '@/hooks/useAthleteId';
import { useNutritionToday } from '@/hooks/useNutritionToday';
import { supabase } from '@/integrations/supabase/client';
import { NutritionLogForm } from './NutritionLogForm';
import { toast } from 'sonner';
import type { Tables } from '@/integrations/supabase/types';
import { businessDate } from '@/services/dailyContextRules';
import { MISSING_GOAL_LINE, nutritionHeadline, nutritionRead, nutritionReviewFacts } from './nutritionTodayCopy';

export function NutritionTodaySummary({ interactive = false, date }: {interactive?:boolean; date?:string}) {
  const {athleteId,loading:athleteLoading,error:athleteError,retry:retryAthlete}=useAthleteId();const navigate=useNavigate();
  const openPlan = () => {
    const target = document.getElementById(DIET_PLAN_ANCHOR_ID);
    const action = dietPlanAction(!!target);
    if (action.kind === 'navigate') navigate(action.to);
    else target?.scrollIntoView({behavior:'smooth',block:'start'});
  };

  const data=useNutritionToday(athleteId, date);
  const [form,setForm]=useState(false),[editing,setEditing]=useState<Tables<'nutrition_logs'>|null>(null);
  const [waterAmount,setWaterAmount]=useState('250'),[savingWater,setSavingWater]=useState(false);
  const [waterEditing,setWaterEditing]=useState<string|null>(null);
  const [removingWater,setRemovingWater]=useState(false);
  useEffect(()=>{setForm(false);setEditing(null);setWaterEditing(null);setWaterAmount('250');},[athleteId]);
  async function saveWater(quick=false){
    const amount=quick?250:Number(waterAmount);
    if(!athleteId || savingWater)return;
    if(!Number.isInteger(amount)||amount<=0||amount>5000)return toast.error('Informe entre 1 e 5000 ml.');
    setSavingWater(true);
    try{
      const query=waterEditing && !quick ? supabase.from('hydration_logs').update({amount_ml:amount}).eq('id',waterEditing).eq('athlete_id',athleteId) : supabase.from('hydration_logs').insert({athlete_id:athleteId,log_date:date || businessDate(),amount_ml:amount});
      const {error}=await query.select('id').single();if(error)throw error;
      setWaterEditing(null);setWaterAmount('250');window.dispatchEvent(new Event('9fit:hydration-updated'));window.dispatchEvent(new Event('9fit:water-updated'));window.dispatchEvent(new Event('9fit:sync_updated'));toast.success('Hidratação atualizada');
    }catch{toast.error('Não foi possível salvar a hidratação.');}finally{setSavingWater(false);}
  }
  async function removeWater(id?: string){
    if(!athleteId || removingWater)return;
    if(!window.confirm(id ? 'Excluir este registro de água?' : 'Zerar toda a água registrada neste dia?'))return;
    setRemovingWater(true);
    try{
      let query=supabase.from('hydration_logs').delete().eq('athlete_id',athleteId);
      query = id ? query.eq('id',id) : query.eq('log_date',date || businessDate());
      const {data:removed,error}=await query.select('id');
      if(error || !removed?.length)throw error ?? new Error('not_removed');
      if(waterEditing && (!id || waterEditing===id)){setWaterEditing(null);setWaterAmount('250');}
      window.dispatchEvent(new Event('9fit:hydration-updated'));window.dispatchEvent(new Event('9fit:water-updated'));window.dispatchEvent(new Event('9fit:sync_updated'));
      toast.success(id ? 'Registro de água excluído' : 'Água do dia zerada');
    }catch{toast.error('Não foi possível excluir o registro de água. Tente novamente.');}
    finally{setRemovingWater(false);}
  }
  const button='min-h-11 text-sm text-primary underline underline-offset-4';
  const primary='min-h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground';
  const read = nutritionRead(data.loading, data.error, data.updatedAt != null);
  const showNumbers = read === 'ready' || read === 'stale';
  if(athleteLoading)return <p role="status" className="text-sm text-muted-foreground">Carregando seu perfil de alimentação…</p>;
  if(athleteError)return <div role="alert"><p className="text-sm">Não foi possível confirmar seu perfil de alimentação.</p><button className={button} onClick={()=>void retryAthlete()}>Tentar novamente</button></div>;
  if(!athleteId)return <p className="text-sm text-muted-foreground">Conecte seu perfil para acessar os registros nutricionais.</p>;
  return <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-background p-5 space-y-4" aria-label="Sua alimentação hoje"><div aria-hidden="true" className="absolute inset-x-5 top-0 h-px" style={{background:"hsl(var(--champagne) / 0.6)"}} />
    <div><p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">Dieta</p><h3 className="mt-1 font-serif italic text-3xl text-foreground">Alimentação de hoje</h3><p className="text-xs text-muted-foreground mt-1">{nutritionHeadline(read, data.diet?.diet_name)}{read==='ready'&&data.updatedAt?` · atualizado às ${format(data.updatedAt,'HH:mm')}`:''}</p>{showNumbers&&<p className="text-xs text-muted-foreground mt-0.5">{dietPlanSourceLine(data.diet?.diet_name)}</p>}</div>
    {(read === 'unread' || read === 'stale') && <div role="alert"><p className="text-sm">{read === 'stale' ? 'A atualização não voltou. Os números abaixo são a última leitura confirmada.' : 'Não foi possível confirmar a alimentação de hoje.'}</p><button className={button} onClick={()=>void data.refresh()}>Tentar novamente</button></div>}
    {interactive && date && read==='ready' && <DietCycles key={athleteId+date} athleteId={athleteId} date={date} data={data} water={()=>void saveWater(true)} savingWater={savingWater}/>}
    {showNumbers && <>
      <div>
        <p className="font-serif italic text-7xl leading-none text-foreground">{data.meals.some(m=>m.calories!=null) ? Math.round(data.totals.calories) : "—"}<span className="ml-2 text-xl text-champagne">kcal registradas</span></p>
        <p className="mt-2 text-xs text-muted-foreground">{data.meals.length} {data.meals.length===1?'refeição':'refeições'}{data.goals.calories?` · meta ${data.goals.calories} kcal`:''}</p>
      </div>
      <div className="border-t border-white/10">
        <div className="flex items-baseline justify-between border-b border-white/[0.06] py-2"><span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">Proteína</span><span className="font-serif italic text-2xl text-foreground">{data.meals.some(m=>m.protein!=null) ? `${Math.round(data.totals.protein)} g` : "—"}{data.goals.protein?<span className="ml-2 text-xs not-italic font-sans text-champagne">de {data.goals.protein} g</span>:null}</span></div>
        <div className="flex items-baseline justify-between border-b border-white/[0.06] py-2"><span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">Água</span><span className="font-serif italic text-2xl text-foreground">{data.waterMl} ml{data.goals.water?<span className="ml-2 text-xs not-italic font-sans text-champagne">de {data.goals.water} ml</span>:null}</span></div>
        <div className="flex items-baseline justify-between py-2"><span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">Carboidratos</span><span className="font-serif italic text-2xl text-foreground/80">{data.meals.some(m=>m.carbs!=null) ? `${Math.round(data.totals.carbs)} g` : "—"}</span></div>
      </div>
      {(!data.goals.calories || !data.goals.protein || !data.goals.water) && <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">{MISSING_GOAL_LINE}</p>}
    </>}
    {read === 'loading' && <p className="text-sm text-muted-foreground">Lendo refeições, água e plano. Ausência de resposta não é dia vazio.</p>}
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
      {interactive?<button className={primary} onClick={()=>{setEditing(null);setForm(true);}}>Registrar refeição</button>:<button className={primary} onClick={()=>navigate('/9fit/dieta?action=log')}>Registrar refeição</button>}
      {interactive?<button className={button} onClick={openPlan}>{data.diet?'Ver meu plano':'Ver plano e registros'}</button>:<button className={button} onClick={()=>navigate('/9fit/dieta')}>Abrir dieta</button>}
    </div>
    {interactive&&<>
      <fieldset id="hydration" className="space-y-2 border-t border-white/10 pt-3" disabled={savingWater}>
        <legend className="text-sm">{waterEditing?'Corrigir registro de água':'Registrar água'}</legend>
        <div className="flex gap-2"><input aria-label="Quantidade de água em mililitros" type="number" min="1" max="5000" value={waterAmount} onChange={e=>setWaterAmount(e.target.value)} className="min-w-0 w-24 rounded-lg bg-card border border-border p-2 text-sm"/><span className="self-center text-sm">ml</span><button className={button} onClick={()=>void saveWater()}>{savingWater?'Salvando…':waterEditing?'Salvar':'Registrar'}</button></div>
        {waterEditing&&<button className="text-xs" onClick={()=>{setWaterEditing(null);setWaterAmount('250');}}>Cancelar edição</button>}
      </fieldset>
      {!data.loading && showNumbers && <div className="space-y-2"><h4 className="text-sm font-semibold">Registros de hoje</h4>{data.meals.length===0&&data.water.length===0&&<p className="text-xs text-muted-foreground">Nenhum registro ainda.</p>}{data.meals.map(m=><div key={m.id} className="flex items-center justify-between gap-3 border-t border-white/[0.06] py-3 pr-20"><div><p className="text-sm">{m.meal_name}</p><p className="text-xs text-muted-foreground">{m.calories==null?"Sem kcal informadas":Math.round(m.calories)+" kcal"}{m.protein!=null?" · "+m.protein+" g proteína":""} · {Number(m.carbs??0)} g carboidrato{m.adherence_status==='off_plan'?' · fora do plano':m.adherence_status==='on_plan'?' · dentro do plano':''}</p></div><button className="min-h-11 shrink-0 text-sm font-semibold text-primary underline underline-offset-4" onClick={()=>{setEditing(m);setForm(true);}}>Editar</button></div>)}{data.water.map(w=><div key={w.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] py-3 pr-20 text-xs"><span>Água · {w.amount_ml} ml</span><span className="flex gap-3"><button className="min-h-11 text-sm font-semibold text-primary underline underline-offset-4" onClick={()=>{setWaterEditing(w.id);setWaterAmount(String(w.amount_ml));}}>Editar</button><button className="min-h-8 text-destructive" disabled={removingWater} onClick={()=>void removeWater(w.id)}>Excluir</button></span></div>)}{data.water.length>0&&<button className="min-h-9 text-xs font-semibold text-destructive underline" disabled={removingWater} onClick={()=>void removeWater()}>Zerar água do dia</button>}</div>}
      <div className="flex flex-wrap gap-2"><button className={button} onClick={()=>window.dispatchEvent(new CustomEvent('9fit:open-ron-concierge',{detail:{prompt:`Quero revisar minha alimentação e discutir um ajuste. ${nutritionReviewFacts(read,{dietName:data.diet?.diet_name,meals:data.meals.length,calories:data.totals.calories,protein:data.totals.protein,waterMl:data.waterMl,goals:data.goals})} Ajude a preparar a revisão, sem alterar a prescrição nem inventar metas.`}}))}>Revisar com RON</button><button className={button} onClick={()=>navigate('/9fit/staff?context=diet_review',{state:{nutritionReview:{dietName:showNumbers?(data.diet?.diet_name || 'Sem dieta ativa'):'Leitura não confirmada',summary:nutritionReviewFacts(read,{dietName:data.diet?.diet_name,meals:data.meals.length,calories:data.totals.calories,protein:data.totals.protein,waterMl:data.waterMl,goals:data.goals})}}})}>Buscar ajuste profissional</button></div>
      <p className="text-xs text-muted-foreground">A dieta completa contém as refeições prescritas. Mudanças na prescrição precisam de revisão profissional.</p>
      <NutritionLogForm open={form} onClose={()=>setForm(false)} athleteId={athleteId} meal={editing} onSaved={()=>void data.refresh()}/>
    </>}
  </section>;
}
