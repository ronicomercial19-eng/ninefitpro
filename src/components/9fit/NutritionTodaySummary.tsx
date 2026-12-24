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
  const {athleteId}=useAthleteId();const navigate=useNavigate();
  const data=useNutritionToday(athleteId, date);
  const [form,setForm]=useState(false),[editing,setEditing]=useState<Tables<'nutrition_logs'>|null>(null);
  const [waterAmount,setWaterAmount]=useState('250'),[savingWater,setSavingWater]=useState(false);
  const [waterEditing,setWaterEditing]=useState<string|null>(null);
  const [removingWater,setRemovingWater]=useState(false);
  useEffect(()=>{setForm(false);setEditing(null);setWaterEditing(null);setWaterAmount('250');},[athleteId]);
  async function saveWater(){
    const amount=Number(waterAmount);
    if(!athleteId || savingWater)return;
    if(!Number.isInteger(amount)||amount<=0||amount>5000)return toast.error('Informe entre 1 e 5000 ml.');
    setSavingWater(true);
    try{
      const query=waterEditing ? supabase.from('hydration_logs').update({amount_ml:amount}).eq('id',waterEditing).eq('athlete_id',athleteId) : supabase.from('hydration_logs').insert({athlete_id:athleteId,log_date:date || businessDate(),amount_ml:amount});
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
  const button='min-h-11 text-sm font-semibold text-foreground/70 underline underline-offset-4';
  const primary='min-h-12 w-full rounded-full bg-primary px-5 text-sm font-bold uppercase tracking-wide text-primary-foreground';
  const read = nutritionRead(data.loading, data.error, data.updatedAt != null);
  const showNumbers = read === 'ready' || read === 'stale';
  if(!athleteId)return <p className="text-sm text-muted-foreground">Conecte seu perfil para acessar os registros nutricionais.</p>;
  return <section className="relative overflow-hidden rounded-[24px] border border-white/10 bg-background p-5 text-foreground space-y-5" aria-label="Sua alimentação hoje">
    <div aria-hidden="true" className="absolute inset-x-5 top-0 h-px bg-[hsl(var(--diet-champagne))]/60" />
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">NINE / DIETA</p>
      <h3 className="mt-1 font-serif italic text-3xl leading-none">Alimentação de hoje</h3>
      <p className="mt-2 text-xs text-foreground/60">{nutritionHeadline(read, data.diet?.diet_name)}{read==='ready'&&data.updatedAt?` · ${format(data.updatedAt,'HH:mm')}`:''}</p>
    </div>
    {(read === 'unread' || read === 'stale') && <div role="alert"><p className="text-sm">{read === 'stale' ? 'Última leitura confirmada.' : 'Alimentação de hoje não confirmada.'}</p><button className={button} onClick={()=>void data.refresh()}>Tentar novamente</button></div>}
    {showNumbers && <>
      <div>
        <p className="font-serif italic text-7xl leading-none">{Math.round(data.totals.calories)}<span className="ml-2 text-xl not-italic text-[hsl(var(--diet-champagne))]">kcal</span></p>
        <p className="mt-2 text-xs text-foreground/60">{data.meals.length} {data.meals.length===1?'refeição':'refeições'}{data.goals.calories?` · meta ${data.goals.calories} kcal`:''}</p>
        {(!data.goals.calories || !data.goals.protein || !data.goals.water) && <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">{MISSING_GOAL_LINE}</p>}
      </div>
      <div className="border-t border-white/10">
        <div className="flex items-baseline justify-between border-b border-white/[0.06] py-2"><span className="text-[10px] uppercase tracking-[0.2em] text-foreground/50">Proteína</span><span className="font-serif italic text-2xl">{Math.round(data.totals.protein)} g{data.goals.protein?<span className="ml-2 font-sans text-xs not-italic text-[hsl(var(--diet-champagne))]">de {data.goals.protein} g</span>:null}</span></div>
        <div className="flex items-baseline justify-between border-b border-white/[0.06] py-2"><span className="text-[10px] uppercase tracking-[0.2em] text-foreground/50">Água</span><span className="font-serif italic text-2xl">{data.waterMl} ml{data.goals.water?<span className="ml-2 font-sans text-xs not-italic text-[hsl(var(--diet-champagne))]">de {data.goals.water} ml</span>:null}</span></div>
        <div className="flex items-baseline justify-between py-2"><span className="text-[10px] uppercase tracking-[0.2em] text-foreground/50">Carboidratos</span><span className="font-serif italic text-2xl text-foreground/80">{Math.round(data.totals.carbs)} g</span></div>
      </div>
    </>}
    {read === 'loading' && <p className="text-sm text-foreground/60">Lendo o dia…</p>}
    <div>
      {interactive?<button className={primary} onClick={()=>{setEditing(null);setForm(true);}}>Registrar refeição</button>:<button className={primary} onClick={()=>navigate('/9fit/dieta?action=log')}>Registrar refeição</button>}
      <div className="text-center">{interactive?<button className={button} onClick={()=>document.getElementById('plano-alimentar')?.scrollIntoView({behavior:'smooth',block:'start'})}>{data.diet?'Ver meu plano':'Ver plano e registros'}</button>:<button className={button} onClick={()=>navigate('/9fit/dieta')}>Abrir dieta</button>}</div>
    </div>
    {interactive&&<>
      <fieldset id="hydration" className="space-y-2 border-t border-white/10 pt-4" disabled={savingWater}>
        <legend className="text-sm">{waterEditing?'Corrigir água':'Água'}</legend>
        <div className="flex items-center gap-3"><input aria-label="Quantidade de água em mililitros" type="number" min="1" max="5000" value={waterAmount} onChange={e=>setWaterAmount(e.target.value)} className="min-h-11 w-24 rounded-full border border-white/15 bg-transparent p-2 text-sm"/><span className="text-sm text-foreground/60">ml</span><button className="min-h-11 text-sm font-semibold text-primary underline underline-offset-4" onClick={()=>void saveWater()}>{savingWater?'Salvando…':waterEditing?'Salvar':'Registrar'}</button></div>
        {waterEditing&&<button className={button} onClick={()=>{setWaterEditing(null);setWaterAmount('250');}}>Cancelar edição</button>}
      </fieldset>
      {!data.loading && showNumbers && <div className="space-y-1 border-t border-white/10 pt-4"><h4 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-foreground/50">Registros de hoje</h4>{data.meals.length===0&&data.water.length===0&&<p className="py-2 text-xs text-foreground/60">Nenhum registro ainda.</p>}{data.meals.map(m=><div key={m.id} className="flex items-center justify-between gap-3 border-b border-white/[0.06] py-1 pr-1"><div className="min-w-0"><p className="truncate text-sm">{m.meal_name}</p><p className="text-xs text-foreground/50">{Math.round(Number(m.calories??0))} kcal · {Number(m.protein??0)} g proteína{m.adherence_status==='off_plan'?' · fora do plano':m.adherence_status==='on_plan'?' · dentro do plano':''}</p></div><button className="min-h-11 shrink-0 px-2 text-sm font-semibold text-primary" onClick={()=>{setEditing(m);setForm(true);}}>Editar</button></div>)}{data.water.map(w=><div key={w.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] py-1 pr-1 text-sm"><span>Água · {w.amount_ml} ml</span><span className="flex gap-2"><button className="min-h-11 px-2 font-semibold text-primary" onClick={()=>{setWaterEditing(w.id);setWaterAmount(String(w.amount_ml));}}>Editar</button><button className="min-h-11 px-2 text-foreground/60 underline underline-offset-4" disabled={removingWater} onClick={()=>void removeWater(w.id)}>Excluir</button></span></div>)}{data.water.length>0&&<button className={button} disabled={removingWater} onClick={()=>void removeWater()}>Zerar água do dia</button>}</div>}
      <div className="flex flex-wrap gap-x-5"><button className={button} onClick={()=>window.dispatchEvent(new CustomEvent('9fit:open-ron-concierge',{detail:{prompt:`Quero revisar minha alimentação e discutir um ajuste. ${nutritionReviewFacts(read,{dietName:data.diet?.diet_name,meals:data.meals.length,calories:data.totals.calories,protein:data.totals.protein,waterMl:data.waterMl,goals:data.goals})} Ajude a preparar a revisão, sem alterar a prescrição nem inventar metas.`}}))}>Revisar com RON</button><button className={button} onClick={()=>navigate('/9fit/staff?context=diet_review',{state:{nutritionReview:{dietName:showNumbers?(data.diet?.diet_name || 'Sem dieta ativa'):'Leitura não confirmada',summary:nutritionReviewFacts(read,{dietName:data.diet?.diet_name,meals:data.meals.length,calories:data.totals.calories,protein:data.totals.protein,waterMl:data.waterMl,goals:data.goals})}}})}>Buscar ajuste profissional</button></div>
      <p className="text-xs text-foreground/50">Prescrição só muda com revisão profissional.</p>
      <NutritionLogForm open={form} onClose={()=>setForm(false)} athleteId={athleteId} meal={editing} onSaved={()=>void data.refresh()}/>
    </>}
  </section>;
}
